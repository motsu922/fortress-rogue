/**
 * 遠征（ローグライト）の進行。純粋関数とシード付き乱数だけで作る（同じシードなら同じ地図・同じ報酬）。
 * 地図は左から右へ進む階層（floor）。各階に2〜3マス、隣の階のマスと道でつながる。最後の階はボス。
 * パーティのHPは戦闘をまたいで持ち越す（倒れた仲間は休息で復活）。
 */
import { Rng } from '../core/rng';
import type { Difficulty } from '../core/types';
import { BLESSINGS, BLESSING_LIST, VALLEY_DULL } from '../data/blessings';
import { GEMS } from '../data/gacha';
import { HERO_LIST, TANKS } from '../data/tanks';
import type { Rarity } from '../data/tanks';
import { initialStars } from './collection';
import type { BlessingId } from '../data/blessings';
import { RELIC, RELICS, RELIC_LIST, isRelicId, relicFits } from '../data/relics';
import type { RelicId } from '../data/relics';
import { EASY_STAGES, NORMAL_STAGES } from '../data/stages';
import type { PilotId, PilotMods } from '../data/pilots';
import { GEAR_MAIN } from '../data/gear';
import { bonusesToMods } from './gear';
import type { TankId } from '../data/tanks';

export type NodeKind = 'battle' | 'elite' | 'rest' | 'treasure' | 'shop' | 'event' | 'boss';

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
  /** 所持キャラの個体ID（経験値を渡す先） */
  unitUid?: string;
  /** 出発時の装備の効果（遠征中は変わらない） */
  gearMods?: PilotMods;
  /** 残りHP（最大HPに対する割合 0〜1。0は戦闘不能） */
  hp: number;
  /** 持っている秘宝（DECISIONS 463） */
  relics?: RelicId[];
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
  /** 選択待ちの秘宝（3択、または商人で買って持たせる仲間を選ぶところ。DECISIONS 463） */
  relicPick?: { choices: RelicId[]; bought?: boolean } | null;
  /** 直前の出来事の知らせ */
  log: string;
  /** 開いている商人（無ければ null） */
  shop?: { nodeId: number; items: ShopItem[] } | null;
  /** 選択待ちの出来事（無ければ null） */
  event?: { nodeId: number; id: EventId } | null;
  over: 'victory' | 'defeat' | null;
  /** 出発前の画面（目玉の報酬）を見て出発した（DECISIONS 473。無い古い遠征は、まだ1歩も進んでいなければ出す） */
  briefed?: boolean;
}

export const EXPEDITION = {
  floors: 8, // ボスの前までの階数
  gold: { battle: 45, elite: 100, treasure: 70, boss: 220, perFloor: 5 },
  rest: { heal: 0.35, revive: 0.3 },
  /** 遠征を終えて持ち帰る金貨の割合 */
  bankRate: { victory: 1, defeat: 0.5 },
  /** 強敵のマス：魔物に混じって、ライバルの冒険者（英雄）が出る（DECISIONS 172） */
  rivals: {
    count: 2,
    /** 深度1は R・SR だけ。深度2から SSR も */
    rarities: { 1: ['R', 'SR'], 2: ['R', 'SR', 'SSR'] } as Record<number, Rarity[]>,
    /** レベル：基本 + 階×perFloor + (深度-1)×perDepth（最大41） */
    level: { base: 4, perFloor: 2, perDepth: 8 },
  },
};

/** 強敵のライバル（英雄）。地図の種とマスで決まる（同じ遠征なら同じ顔ぶれ）。パーティにいる英雄とは別のキャラ */
export interface Rival {
  tankId: TankId;
  level: number;
  stars: number;
}
export function rivalsFor(run: Pick<RunState, 'seed' | 'depth' | 'nodes' | 'party'>, nodeId: number): Rival[] {
  const n = run.nodes[nodeId];
  if (!n || n.kind !== 'elite') return [];
  const R = EXPEDITION.rivals;
  const allowed = R.rarities[Math.min(2, run.depth)] ?? R.rarities[2];
  const mine = new Set(run.party.map((m) => m.tankId));
  const pool = HERO_LIST.filter((t) => !t.monster && allowed.includes(t.rarity) && !mine.has(t.id));
  const rng = new Rng((run.seed ^ Math.imul(nodeId + 1, 0x2c1b3c6d) ^ 0x71fa1) >>> 0);
  const out: Rival[] = [];
  const level = Math.min(41, R.level.base + n.floor * R.level.perFloor + (run.depth - 1) * R.level.perDepth);
  while (out.length < R.count && pool.length) {
    const t = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    out.push({ tankId: t.id, level, stars: Math.min(12, initialStars(t.id) + Math.max(0, run.depth - 1)) });
  }
  return out;
}

const KIND_LABEL: Record<NodeKind, string> = { battle: '戦闘', elite: '強敵', rest: '休息', treasure: '宝箱', shop: '商人', event: '出来事', boss: 'ボス' };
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
        kind = r < 0.4 ? 'battle' : r < 0.55 ? 'elite' : r < 0.67 ? 'rest' : r < 0.75 ? 'treasure' : r < 0.85 ? 'shop' : 'event';
      } else if (f === 1) {
        const r = rng.next();
        if (r < 0.2) kind = 'treasure';
        else if (r < 0.4) kind = 'event';
      }
      const node: MapNode = { id: nodes.length, floor: f, lane, kind, next: [] };
      nodes.push(node);
      row.push(node);
    }
    byFloor.push(row);
  }
  // 商人は必ず1つ以上（中盤の階に）
  if (!nodes.some((n) => n.kind === 'shop') && floors > 5) {
    const mid = byFloor[Math.floor(floors / 2)];
    mid[rng.int(0, mid.length - 1)].kind = 'shop';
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

export function newRun(seed: number, team: { tankId: TankId; pilotId: PilotId | null; unitUid?: string; gearMods?: PilotMods }[], depth = 1): RunState {
  return {
    seed,
    depth,
    nodes: generateMap(seed),
    current: null,
    visited: [],
    party: team.map((m) => ({ tankId: m.tankId, pilotId: m.pilotId, unitUid: m.unitUid, gearMods: m.gearMods, hp: 1 })),
    gold: 0,
    blessings: [],
    pending: null,
    log: '遠征に出発した。道を選んで進もう。',
    over: null,
  };
}

/** いま進めるマス */
export function reachable(run: RunState): number[] {
  if (run.over || run.pending || run.relicPick || run.shop || run.event) return [];
  if (run.current === null) return run.nodes.filter((n) => n.floor === 0).map((n) => n.id);
  return run.nodes[run.current].next;
}

/** 生きている仲間（パーティ内の番号） */
export const aliveMembers = (run: RunState) => run.party.map((m, i) => (m.hp > 0 ? i : -1)).filter((i) => i >= 0);

/** そのマスの戦闘の内容 */
export function battleFor(run: RunState, nodeId: number): { difficulty: Difficulty; formation: '3' | '4' | 'boss'; enemyCount: number; stageId: string; seed: number; rivals: Rival[] } {
  const n = run.nodes[nodeId];
  const seed = (run.seed * 31 + nodeId * 977 + 13) >>> 0;
  const early = n.floor < 3 && run.depth <= 1;
  const difficulty: Difficulty = run.depth >= 3 ? 'hard' : early ? 'easy' : 'normal';
  const formation = n.kind === 'boss' ? 'boss' : n.kind === 'elite' ? '4' : '3';
  return { difficulty, formation, enemyCount: formation === '4' ? 4 : 3, stageId: stageFor(run, n.floor, seed), seed, rivals: rivalsFor(run, nodeId) };
}

/**
 * 遠征のステージ：はじめての遠征（深さ1）の最初の2階は高低差の少ない単純なステージ、
 * 3階目は単純なものと通常のものが半々、それより先（と深い遠征）は通常のステージ。
 */
export function stageFor(run: Pick<RunState, 'depth'>, floor: number, seed: number): string {
  const pool = run.depth <= 1 && (floor < 2 || (floor === 2 && (seed >>> 3) % 2 === 0)) ? EASY_STAGES : NORMAL_STAGES;
  return pool[seed % pool.length].id;
}

function choicesFor(run: RunState, nodeId: number): BlessingId[] {
  const rng = new Rng((run.seed ^ (nodeId * 7919) ^ 0xb1e55) >>> 0);
  // パーティの誰にも効かない祝福（パーティの誰の値も変えないもの）は出さない
  const pool = BLESSING_LIST.filter((b) => !VALLEY_DULL.includes(b.id) && run.party.some((m) => TANKS[m.tankId] && b.apply(TANKS[m.tankId]) !== TANKS[m.tankId])).map((b) => b.id);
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
  if (n.kind === 'elite') {
    const relics = relicChoicesFor(r, nodeId);
    if (relics.length) return { ...r, relicPick: { choices: relics }, log: `強敵に勝った！ 金貨 +${gold}。秘宝を1つ選ぼう。` };
  }
  return { ...r, pending: { choices: choicesFor(r, nodeId) }, log: `勝利！ 金貨 +${gold}。祝福を1つ選ぼう。` };
}

/**
 * 戦闘から地図へ戻ったときの結果を反映する。この遠征で今進めるマスの結果だけを使い、
 * 済んだマス・別の遠征のマス（前の遠征の結果が残っていた等）は何もしない（DECISIONS 467）
 */
export function applyBattleResult(run: RunState, res: { nodeId: number; win: boolean; hp: { member: number; ratio: number }[] }): RunState {
  if (run.visited.includes(res.nodeId) || !reachable(run).includes(res.nodeId)) return run;
  const k = run.nodes[res.nodeId]?.kind;
  if (k !== 'battle' && k !== 'elite' && k !== 'boss') return run;
  return applyBattle(run, res.nodeId, res.win, res.hp);
}

/** 休息：生きている仲間を回復、倒れた仲間は少しのHPで復活 */
export function applyRest(run: RunState, nodeId: number): RunState {
  const r = enter(run, nodeId);
  const { heal, revive } = EXPEDITION.rest;
  const party = r.party.map((m) => ({ ...m, hp: m.hp > 0 ? Math.min(1, m.hp + heal) : revive }));
  return { ...r, party, log: `焚き火で休んだ。全員のHPが回復し、倒れた仲間も立ち上がった。` };
}

/** 宝箱：金貨と秘宝の3択（秘宝が出せないときは祝福の3択） */
export function applyTreasure(run: RunState, nodeId: number): RunState {
  const r = enter(run, nodeId);
  const gold = EXPEDITION.gold.treasure + r.nodes[nodeId].floor * EXPEDITION.gold.perFloor;
  const relics = relicChoicesFor(r, nodeId);
  if (relics.length) return { ...r, gold: r.gold + gold, relicPick: { choices: relics }, log: `宝箱を開けた！ 金貨 +${gold}。秘宝を1つ選ぼう。` };
  return { ...r, gold: r.gold + gold, pending: { choices: choicesFor(r, nodeId) }, log: `宝箱を開けた！ 金貨 +${gold}。祝福を1つ選ぼう。` };
}

export function chooseBlessing(run: RunState, id: BlessingId | null): RunState {
  if (!run.pending) return run;
  if (id && !run.pending.choices.includes(id)) throw new Error('not a choice');
  return { ...run, pending: null, blessings: id ? [...run.blessings, id] : run.blessings };
}

// ---------- 秘宝（DECISIONS 463） ----------
/** この仲間に、この秘宝を今持たせられるか（持てる数・同じ物・もうある仕組み） */
export function canHoldRelic(run: RunState, member: number, id: RelicId): boolean {
  const m = run.party[member];
  const def = m && TANKS[m.tankId];
  if (!def) return false;
  const held = m.relics ?? [];
  return held.length < RELIC.perMember && relicFits(def, id, held);
}
/** 誰かが持てる秘宝（遠征でまだ誰も持っていない物） */
function relicPool(run: RunState): RelicId[] {
  const owned = new Set(run.party.flatMap((m) => m.relics ?? []));
  return RELIC_LIST.map((x) => x.id).filter((id) => !owned.has(id) && run.party.some((_, i) => canHoldRelic(run, i, id)));
}
function relicChoicesFor(run: RunState, nodeId: number): RelicId[] {
  const rng = new Rng((run.seed ^ (nodeId * 15485863) ^ 0x7e1c) >>> 0);
  const pool = relicPool(run);
  const out: RelicId[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out;
}
/** 秘宝を選んで仲間に持たせる（id が null なら受け取らない。商人で買った物は受け取らないを選べない） */
export function chooseRelic(run: RunState, id: RelicId | null, member = -1): RunState {
  const pick = run.relicPick;
  if (!pick) return run;
  if (id === null) {
    if (pick.bought) return run;
    return { ...run, relicPick: null };
  }
  if (!pick.choices.includes(id)) throw new Error('not a choice');
  if (!canHoldRelic(run, member, id)) throw new Error('cannot hold');
  const party = run.party.map((m, i) => (i === member ? { ...m, relics: [...(m.relics ?? []), id] } : m));
  return { ...run, party, relicPick: null, log: `${TANKS[run.party[member].tankId].name}に${RELICS[id].name}を持たせた。` };
}

/** 踏破の報酬（ダイヤ。深度で増える。遠征1周でおよそ10連1回ぶん。DECISIONS 171・175） */
export function clearBonus(depth: number): number {
  return GEMS.expeditionClear.base + GEMS.expeditionClear.perDepth * Math.max(0, depth - 1);
}
/** 遠征を終える：持ち帰る金貨（踏破なら遠征の金貨すべて、途中で倒れたら半分） */
export function bankedGold(run: RunState): number {
  return Math.round(run.gold * (run.over === 'victory' ? EXPEDITION.bankRate.victory : EXPEDITION.bankRate.defeat));
}
/** 遠征を終える：もらえるダイヤ（踏破なら踏破の報酬。倒れたら、進んだ階の割合 × 踏破の報酬の3割） */
export function bankedGems(run: RunState): number {
  if (run.over === 'victory') return clearBonus(run.depth);
  const reached = run.current === null ? 0 : (run.nodes.find((n) => n.id === run.current)?.floor ?? -1) + 1;
  const progress = Math.min(1, reached / (EXPEDITION.floors + 1));
  return Math.round(clearBonus(run.depth) * GEMS.expeditionDefeatShare * progress);
}

// ---------- 商人 ----------
export type ShopItemKind = 'potion' | 'revive' | 'blessing' | 'relic';
export interface ShopItem {
  kind: ShopItemKind;
  price: number;
  blessing?: BlessingId;
  relic?: RelicId;
  sold: boolean;
}
export const SHOP = { potion: { price: 40, heal: 0.25 }, revive: { price: 60, hp: 0.5 }, blessing: 85 };

export function shopItemLabel(it: ShopItem): { name: string; text: string } {
  if (it.kind === 'potion') return { name: '回復薬', text: `全員のHP +${SHOP.potion.heal * 100}%` };
  if (it.kind === 'revive') return { name: '蘇生の羽根', text: `倒れた仲間を1人、HP${SHOP.revive.hp * 100}%で復活` };
  if (it.kind === 'relic') return { name: `秘宝：${RELICS[it.relic!].name}`, text: RELICS[it.relic!].text };
  return { name: BLESSINGS[it.blessing!].name, text: BLESSINGS[it.blessing!].text };
}

export function openShop(run: RunState, nodeId: number): RunState {
  const r = enter(run, nodeId);
  const rng = new Rng((run.seed ^ (nodeId * 104729) ^ 0x5409) >>> 0);
  // パーティの誰にも効かない祝福（パーティの誰の値も変えないもの）は出さない
  const pool = BLESSING_LIST.filter((b) => !VALLEY_DULL.includes(b.id) && run.party.some((m) => TANKS[m.tankId] && b.apply(TANKS[m.tankId]) !== TANKS[m.tankId])).map((b) => b.id);
  const bl: BlessingId[] = [];
  while (bl.length < 3) bl.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  const items: ShopItem[] = [
    { kind: 'potion', price: SHOP.potion.price, sold: false },
    { kind: 'revive', price: SHOP.revive.price, sold: false },
    ...bl.map((b) => ({ kind: 'blessing' as const, blessing: b, price: SHOP.blessing + rng.int(-10, 10), sold: false })),
  ];
  // 秘宝を1つ（誰も持てなければ出さない）
  const rp = relicPool(run);
  if (rp.length) items.push({ kind: 'relic', relic: rp[rng.int(0, rp.length - 1)], price: RELIC.shopPrice + rng.int(-10, 10), sold: false });
  return { ...r, shop: { nodeId, items }, log: '旅の商人に出会った。金貨で品を買える。' };
}

/** 買えるか（売り切れ・金貨不足・効果が無い） */
export function canBuy(run: RunState, i: number): boolean {
  const it = run.shop?.items[i];
  if (!it || it.sold || run.gold < it.price) return false;
  if (it.kind === 'revive') return run.party.some((m) => m.hp <= 0);
  if (it.kind === 'potion') return run.party.some((m) => m.hp > 0 && m.hp < 1);
  if (it.kind === 'relic') return run.party.some((_, k) => canHoldRelic(run, k, it.relic!));
  return true;
}

export function buy(run: RunState, i: number): RunState {
  if (!canBuy(run, i)) return run;
  const it = run.shop!.items[i];
  let party = run.party.map((m) => ({ ...m }));
  let blessings = run.blessings;
  if (it.kind === 'potion') party = party.map((m) => (m.hp > 0 ? { ...m, hp: Math.min(1, m.hp + SHOP.potion.heal) } : m));
  else if (it.kind === 'revive') {
    const k = party.findIndex((m) => m.hp <= 0);
    party[k].hp = SHOP.revive.hp;
  } else if (it.kind === 'blessing') blessings = [...blessings, it.blessing!];
  const items = run.shop!.items.map((x, j) => (j === i ? { ...x, sold: true } : x));
  // 秘宝：買ったら持たせる仲間を選ぶ（商人の画面の上に出す）
  const relicPick = it.kind === 'relic' ? { choices: [it.relic!], bought: true } : run.relicPick ?? null;
  return { ...run, party, blessings, relicPick, gold: run.gold - it.price, shop: { ...run.shop!, items }, log: `${shopItemLabel(it).name}を買った。` };
}

export function leaveShop(run: RunState): RunState {
  return { ...run, shop: null, log: '商人と別れて先へ進む。' };
}

// ---------- 出来事 ----------
export type EventId = 'shrine' | 'peddler' | 'spring' | 'trapped_chest' | 'fallen_adventurer' | 'gamble';
export interface EventDef {
  id: EventId;
  title: string;
  text: string;
  choices: { label: string; text: string }[];
}
export const EVENTS: Record<EventId, EventDef> = {
  shrine: {
    id: 'shrine',
    title: '古い祠',
    text: '苔むした祠がある。祈ると力を授かるが、代わりに生命を少し捧げることになるという。',
    choices: [
      { label: '祈る', text: '全員のHP -15%・祝福を1つ得る' },
      { label: '立ち去る', text: '何もしない' },
    ],
  },
  peddler: {
    id: 'peddler',
    title: '迷子の行商人',
    text: '道に迷った行商人が、案内のお礼に品を譲ると言っている。',
    choices: [
      { label: '道を教える', text: '金貨 -40・祝福の3択' },
      { label: '断る', text: '何もしない' },
    ],
  },
  spring: {
    id: 'spring',
    title: '癒しの泉',
    text: '澄んだ泉が湧いている。水を飲むと疲れが取れそうだ。',
    choices: [
      { label: '水を飲む', text: '全員のHP +30%' },
      { label: '金貨を投げ入れる', text: '金貨 -30・倒れた仲間を全員HP25%で復活' },
    ],
  },
  trapped_chest: {
    id: 'trapped_chest',
    title: '怪しい宝箱',
    text: '道の真ん中に宝箱がぽつんと置かれている。罠かもしれない。',
    choices: [
      { label: '開ける', text: '金貨 +90。ただし半々の確率で全員のHP -20%' },
      { label: '放っておく', text: '何もしない' },
    ],
  },
  fallen_adventurer: {
    id: 'fallen_adventurer',
    title: '倒れた冒険者',
    text: '傷ついた冒険者が倒れている。手当てをすれば何かくれるかもしれない。',
    choices: [
      { label: '手当てをする', text: '金貨 -20・祝福を1つ得る' },
      { label: '持ち物を探る', text: '金貨 +60' },
    ],
  },
  gamble: {
    id: 'gamble',
    title: 'ゴブリンの賭場',
    text: 'ゴブリンたちがサイコロ賭博をしている。「金貨を倍にしてやるぜ」',
    choices: [
      { label: '50賭ける', text: '半々で金貨 +50 か -50' },
      { label: '立ち去る', text: '何もしない' },
    ],
  },
};
const EVENT_IDS = Object.keys(EVENTS) as EventId[];

export function openEvent(run: RunState, nodeId: number): RunState {
  const r = enter(run, nodeId);
  const rng = new Rng((run.seed ^ (nodeId * 15485863) ^ 0xe7e7) >>> 0);
  const id = EVENT_IDS[rng.int(0, EVENT_IDS.length - 1)];
  return { ...r, event: { nodeId, id }, log: EVENTS[id].title };
}

/** 選べるか（金貨が足りない選択肢は選べない） */
export function canChoose(run: RunState, choice: number): boolean {
  const e = run.event;
  if (!e) return false;
  const cost = e.id === 'peddler' && choice === 0 ? 40 : e.id === 'spring' && choice === 1 ? 30 : e.id === 'fallen_adventurer' && choice === 0 ? 20 : e.id === 'gamble' && choice === 0 ? 50 : 0;
  if (e.id === 'spring' && choice === 1 && !run.party.some((m) => m.hp <= 0)) return false;
  return run.gold >= cost;
}

export function resolveEvent(run: RunState, choice: number): RunState {
  const e = run.event;
  if (!e || !canChoose(run, choice)) return run;
  const rng = new Rng((run.seed ^ (e.nodeId * 7368787) ^ 0xd1ce) >>> 0);
  const base: RunState = { ...run, event: null };
  const hurt = (r: RunState, k: number) => ({ ...r, party: r.party.map((m) => (m.hp > 0 ? { ...m, hp: Math.max(0.05, m.hp - k) } : m)) });
  const randomBlessing = (r: RunState) => {
    const live = BLESSING_LIST.filter((b) => !VALLEY_DULL.includes(b.id));
    const id = live[rng.int(0, live.length - 1)].id;
    return { r: { ...r, blessings: [...r.blessings, id] }, name: BLESSINGS[id].name };
  };
  switch (e.id) {
    case 'shrine': {
      if (choice !== 0) return { ...base, log: '祠をあとにした。' };
      const { r, name } = randomBlessing(hurt(base, 0.15));
      return { ...r, log: `祈りを捧げた。${name}を授かった。` };
    }
    case 'peddler':
      if (choice !== 0) return { ...base, log: '行商人と別れた。' };
      return { ...base, gold: base.gold - 40, pending: { choices: choicesFor(base, e.nodeId) }, log: '行商人が品を並べた。1つ選ぼう。' };
    case 'spring':
      if (choice === 0) return { ...base, party: base.party.map((m) => (m.hp > 0 ? { ...m, hp: Math.min(1, m.hp + 0.3) } : m)), log: '泉の水で元気を取り戻した。' };
      return { ...base, gold: base.gold - 30, party: base.party.map((m) => (m.hp <= 0 ? { ...m, hp: 0.25 } : m)), log: '泉が輝き、倒れた仲間が目を覚ました。' };
    case 'trapped_chest': {
      if (choice !== 0) return { ...base, log: '宝箱を放っておいた。' };
      const trap = rng.next() < 0.5;
      const r = { ...(trap ? hurt(base, 0.2) : base), gold: base.gold + 90 };
      return { ...r, log: trap ? '金貨 +90…しかし毒針の罠だった！' : '金貨 +90。罠は無かった。' };
    }
    case 'fallen_adventurer': {
      if (choice !== 0) return { ...base, gold: base.gold + 60, log: '持ち物から金貨 +60 を見つけた。' };
      const { r, name } = randomBlessing({ ...base, gold: base.gold - 20 });
      return { ...r, log: `手当てのお礼に${name}を教わった。` };
    }
    case 'gamble': {
      if (choice !== 0) return { ...base, log: '賭場を素通りした。' };
      const win = rng.next() < 0.5;
      return { ...base, gold: base.gold + (win ? 50 : -50), log: win ? 'サイコロが当たった！ 金貨 +50' : 'イカサマだった… 金貨 -50' };
    }
  }
}

/** 旧遠征には装備の個体ではなく出発時の合計補正しか残っていない。旧効果の合計を新しい幅に換算する。 */
function restoreRunGear(saved: PilotMods): PilotMods {
  const { guideMult, windScale, craterMult, hookCostMult, hookRangeMult, fx, ...rest } = saved as PilotMods & {
    guideMult?: number; windScale?: number; craterMult?: number; hookCostMult?: number; hookRangeMult?: number;
  };
  const { uDuration, uCleanse, uHeadStreak, ...effects } = (fx ?? {}) as NonNullable<PilotMods['fx']> & {
    uDuration?: number; uCleanse?: number; uHeadStreak?: number;
  };
  if (!(guideMult || windScale || craterMult || hookCostMult || hookRangeMult || uDuration || uCleanse || uHeadStreak)) return saved;
  const converted = bonusesToMods({
    critRate: ((guideMult ?? 1) - 1) / 8,
    healthy: (1 - (windScale ?? 1)) / 2,
    critDmg: ((craterMult ?? 1) - 1) / 2,
    basicDmg: (1 - (hookCostMult ?? 1)) / 4,
    skillDmg: ((hookRangeMult ?? 1) - 1) / 4,
    ...(uDuration && { u_speed: GEAR_MAIN.l_monocle.max, spd: 1 / (saved.delayMult ?? 1) - 1 }),
    ...(uCleanse && { u_resist: GEAR_MAIN.l_holy.max }),
    ...(uHeadStreak && { u_crit: GEAR_MAIN.l_mask.max }),
  });
  return { ...rest, ...converted, fx: { ...effects, ...converted.fx } };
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
    relicPick: r.relicPick && Array.isArray(r.relicPick.choices) && r.relicPick.choices.every(isRelicId) && r.relicPick.choices.length ? r.relicPick : null,
    party: r.party.map((m) => ({
      ...m, ...(m.gearMods && { gearMods: restoreRunGear(m.gearMods) }),
      relics: Array.isArray(m.relics) ? m.relics.filter(isRelicId) : [],
    })),
    current: typeof r.current === 'number' ? r.current : null,
    log: typeof r.log === 'string' ? r.log : '',
    over: r.over === 'victory' || r.over === 'defeat' ? r.over : null,
    shop: r.shop && Array.isArray(r.shop.items) ? r.shop : null,
    event: r.event && r.event.id in EVENTS ? r.event : null,
  };
}
