/**
 * 遠征（ローグライト）の進行。純粋関数とシード付き乱数だけで作る（同じシードなら同じ地図・同じ報酬）。
 * 地図は左から右へ進む階層（floor）。各階に2〜3マス、隣の階のマスと道でつながる。最後の階はボス。
 * パーティのHPは戦闘をまたいで持ち越す（倒れた仲間は休息で復活）。
 */
import { Rng } from '../core/rng';
import type { Difficulty } from '../core/types';
import { BLESSING_LIST } from '../data/blessings';
import type { BlessingId } from '../data/blessings';
import { STAGES } from '../data/stages';
import type { PilotId } from '../data/pilots';
import type { TankId } from '../data/tanks';

export type NodeKind = 'battle' | 'elite' | 'rest' | 'treasure' | 'boss';

export interface MapNode {
  id: number;
  floor: number;
  lane: number;
  kind: NodeKind;
  /** 次の階でつながっているマス */
  next: number[];
}

export interface RunMember {
  tankId: TankId;
  pilotId: PilotId | null;
  /** 残りHP（最大HPに対する割合 0〜1。0は戦闘不能） */
  hp: number;
}

export interface RunState {
  seed: number;
  /** 深度（クリアするたびに上がる。敵が強く・報酬が多く） */
  depth: number;
  nodes: MapNode[];
  /** いま居るマス（null は出発前） */
  current: number | null;
  visited: number[];
  party: RunMember[];
  gold: number;
  blessings: BlessingId[];
  /** 選択待ちの報酬（祝福の3択） */
  pending: { choices: BlessingId[] } | null;
  /** 直前の出来事の知らせ */
  log: string;
  over: 'victory' | 'defeat' | null;
}

export const EXPEDITION = {
  floors: 8, // ボスの前までの階数
  gold: { battle: 45, elite: 100, treasure: 70, boss: 220, perFloor: 5 },
  rest: { heal: 0.35, revive: 0.3 },
  /** 遠征を終えて持ち帰る金貨の割合 */
  bankRate: { victory: 1, defeat: 0.5 },
};

const KIND_LABEL: Record<NodeKind, string> = { battle: '戦闘', elite: '強敵', rest: '休息', treasure: '宝箱', boss: 'ボス' };
export const kindLabel = (k: NodeKind) => KIND_LABEL[k];

/** 地図を作る */
export function generateMap(seed: number, floors = EXPEDITION.floors): MapNode[] {
  const rng = new Rng(seed ^ 0x5eed);
  const nodes: MapNode[] = [];
  const byFloor: MapNode[][] = [];
  for (let f = 0; f < floors; f++) {
    const n = f === 0 ? 2 : rng.int(2, 3);
    const row: MapNode[] = [];
    for (let lane = 0; lane < n; lane++) {
      let kind: NodeKind = 'battle';
      if (f === floors - 1) kind = 'rest'; // ボスの直前は休息
      else if (f >= 2) {
        const r = rng.next();
        kind = r < 0.5 ? 'battle' : r < 0.68 ? 'elite' : r < 0.84 ? 'rest' : 'treasure';
      } else if (f === 1 && rng.next() < 0.3) kind = 'treasure';
      const node: MapNode = { id: nodes.length, floor: f, lane, kind, next: [] };
      nodes.push(node);
      row.push(node);
    }
    byFloor.push(row);
  }
  const boss: MapNode = { id: nodes.length, floor: floors, lane: 0, kind: 'boss', next: [] };
  nodes.push(boss);
  byFloor.push([boss]);
  // 道：各マスから次の階の近いマスへ1〜2本。次の階のどのマスにも、どこかから道が来るようにする
  for (let f = 0; f < floors; f++) {
    const cur = byFloor[f];
    const nxt = byFloor[f + 1];
    const pos = (n: MapNode, len: number) => (len === 1 ? 0.5 : n.lane / (len - 1));
    for (const a of cur) {
      const sorted = [...nxt].sort((p, q) => Math.abs(pos(p, nxt.length) - pos(a, cur.length)) - Math.abs(pos(q, nxt.length) - pos(a, cur.length)));
      a.next.push(sorted[0].id);
      if (sorted[1] && rng.next() < 0.45) a.next.push(sorted[1].id);
    }
    for (const b of nxt) {
      if (cur.some((a) => a.next.includes(b.id))) continue;
      const nearest = [...cur].sort((p, q) => Math.abs(pos(p, cur.length) - pos(b, nxt.length)) - Math.abs(pos(q, cur.length) - pos(b, nxt.length)))[0];
      nearest.next.push(b.id);
    }
    for (const a of cur) a.next.sort((x, y) => x - y);
  }
  return nodes;
}

export function newRun(seed: number, team: { tankId: TankId; pilotId: PilotId | null }[], depth = 1): RunState {
  return {
    seed,
    depth,
    nodes: generateMap(seed),
    current: null,
    visited: [],
    party: team.map((m) => ({ tankId: m.tankId, pilotId: m.pilotId, hp: 1 })),
    gold: 0,
    blessings: [],
    pending: null,
    log: '遠征に出発した。道を選んで進もう。',
    over: null,
  };
}

/** いま進めるマス */
export function reachable(run: RunState): number[] {
  if (run.over || run.pending) return [];
  if (run.current === null) return run.nodes.filter((n) => n.floor === 0).map((n) => n.id);
  return run.nodes[run.current].next;
}

/** 生きている仲間（パーティ内の番号） */
export const aliveMembers = (run: RunState) => run.party.map((m, i) => (m.hp > 0 ? i : -1)).filter((i) => i >= 0);

/** そのマスの戦闘の内容 */
export function battleFor(run: RunState, nodeId: number): { difficulty: Difficulty; formation: '3' | '4' | 'boss'; enemyCount: number; stageId: string; seed: number } {
  const n = run.nodes[nodeId];
  const seed = (run.seed * 31 + nodeId * 977 + 13) >>> 0;
  const early = n.floor < 3 && run.depth <= 1;
  const difficulty: Difficulty = run.depth >= 3 ? 'hard' : early ? 'easy' : 'normal';
  const formation = n.kind === 'boss' ? 'boss' : n.kind === 'elite' ? '4' : '3';
  return { difficulty, formation, enemyCount: formation === '4' ? 4 : 3, stageId: STAGES[seed % STAGES.length].id, seed };
}

function choicesFor(run: RunState, nodeId: number): BlessingId[] {
  const rng = new Rng((run.seed ^ (nodeId * 7919) ^ 0xb1e55) >>> 0);
  const pool = BLESSING_LIST.map((b) => b.id);
  const out: BlessingId[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out;
}

function enter(run: RunState, nodeId: number): RunState {
  if (!reachable(run).includes(nodeId)) throw new Error(`node ${nodeId} is not reachable`);
  return { ...run, current: nodeId, visited: [...run.visited, nodeId] };
}

/** 戦闘の結果を反映する。hp は出撃した仲間（パーティ内の番号）ごとの残りHPの割合 */
export function applyBattle(run: RunState, nodeId: number, win: boolean, hp: { member: number; ratio: number }[]): RunState {
  let r = enter(run, nodeId);
  const party = r.party.map((m) => ({ ...m }));
  for (const h of hp) party[h.member].hp = Math.max(0, Math.min(1, h.ratio));
  r = { ...r, party };
  if (!win || aliveMembers(r).length === 0) return { ...r, over: 'defeat', log: 'パーティは力尽きた…' };
  const n = r.nodes[nodeId];
  const g = EXPEDITION.gold;
  const gold = (n.kind === 'boss' ? g.boss : n.kind === 'elite' ? g.elite : g.battle) + n.floor * g.perFloor;
  r = { ...r, gold: r.gold + Math.round(gold * (1 + (r.depth - 1) * 0.25)) };
  if (n.kind === 'boss') return { ...r, over: 'victory', log: `ボスを倒した！ 金貨 +${gold}` };
  return { ...r, pending: { choices: choicesFor(r, nodeId) }, log: `勝利！ 金貨 +${gold}。祝福を1つ選ぼう。` };
}

/** 休息：生きている仲間を回復、倒れた仲間は少しのHPで復活 */
export function applyRest(run: RunState, nodeId: number): RunState {
  const r = enter(run, nodeId);
  const { heal, revive } = EXPEDITION.rest;
  const party = r.party.map((m) => ({ ...m, hp: m.hp > 0 ? Math.min(1, m.hp + heal) : revive }));
  return { ...r, party, log: `焚き火で休んだ。全員のHPが回復し、倒れた仲間も立ち上がった。` };
}

/** 宝箱：金貨と祝福の3択 */
export function applyTreasure(run: RunState, nodeId: number): RunState {
  const r = enter(run, nodeId);
  const gold = EXPEDITION.gold.treasure + r.nodes[nodeId].floor * EXPEDITION.gold.perFloor;
  return { ...r, gold: r.gold + gold, pending: { choices: choicesFor(r, nodeId) }, log: `宝箱を開けた！ 金貨 +${gold}。祝福を1つ選ぼう。` };
}

export function chooseBlessing(run: RunState, id: BlessingId | null): RunState {
  if (!run.pending) return run;
  if (id && !run.pending.choices.includes(id)) throw new Error('not a choice');
  return { ...run, pending: null, blessings: id ? [...run.blessings, id] : run.blessings };
}

/** 遠征を終える：持ち帰る金貨 */
export function bankedGold(run: RunState): number {
  return Math.round(run.gold * (run.over === 'victory' ? EXPEDITION.bankRate.victory : EXPEDITION.bankRate.defeat));
}

/** 保存データから読み戻すときの検査（壊れていたら null） */
export function sanitizeRun(raw: unknown): RunState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as RunState;
  if (!Array.isArray(r.nodes) || r.nodes.length === 0 || !Array.isArray(r.party) || r.party.length === 0 || typeof r.seed !== 'number') return null;
  return {
    ...r,
    depth: typeof r.depth === 'number' ? r.depth : 1,
    visited: Array.isArray(r.visited) ? r.visited : [],
    blessings: Array.isArray(r.blessings) ? r.blessings : [],
    gold: typeof r.gold === 'number' ? r.gold : 0,
    pending: r.pending && Array.isArray(r.pending.choices) ? r.pending : null,
    current: typeof r.current === 'number' ? r.current : null,
    log: typeof r.log === 'string' ? r.log : '',
    over: r.over === 'victory' || r.over === 'defeat' ? r.over : null,
  };
}
