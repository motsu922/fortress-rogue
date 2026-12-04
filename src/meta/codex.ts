/**
 * 図鑑の記録（純粋な関数）：一度でも手に入れた英雄・装備、倒した魔物の数、受け取った節目。DECISIONS 194。
 * 装備は売ったり英雄を融合したりして手元から消えても「見たことがある」まま。
 */
import { CODEX_MILESTONES } from '../data/codex';
import type { CodexKind, CodexMilestone } from '../data/codex';
import { PILOT_LIST } from '../data/pilots';
import type { ShopBag } from '../data/shop';
import { MONSTER_LIST, TANK_LIST } from '../data/tanks';
import type { TankId } from '../data/tanks';
import type { SaveData } from './collection';
import { giveBag } from './shop';

export interface CodexState {
  /** 手に入れたことのある英雄・装備の id */
  heroes: string[];
  gear: string[];
  /** 魔物を倒した数（種類ごと） */
  kills: Partial<Record<TankId, number>>;
  /** 受け取った節目（'hero:5' の形） */
  claimed: string[];
}

const str = (v: unknown, ok: Set<string>) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ok.has(x)))] : []);
const HERO_IDS = new Set(TANK_LIST.map((t) => t.id as string));
const GEAR_IDS = new Set(PILOT_LIST.map((p) => p.id as string));
const MONSTER_IDS = new Set(MONSTER_LIST.map((t) => t.id as string));

export function sanitizeCodex(raw: unknown): CodexState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<CodexState>;
  const kills: Partial<Record<TankId, number>> = {};
  if (r.kills && typeof r.kills === 'object') for (const [k, v] of Object.entries(r.kills)) if (MONSTER_IDS.has(k) && typeof v === 'number' && v > 0) kills[k as TankId] = Math.floor(v);
  const claimed = Array.isArray(r.claimed) ? [...new Set(r.claimed.filter((x): x is string => typeof x === 'string' && /^(hero|gear|monster):(\d+|all)$/.test(x)))] : [];
  return { heroes: str(r.heroes, HERO_IDS), gear: str(r.gear, GEAR_IDS), kills, claimed };
}

/** 図鑑の記録（今の所持を「見たことがある」に足してから返す） */
export function codexOf(save: SaveData): CodexState {
  save.codex ??= { heroes: [], gear: [], kills: {}, claimed: [] };
  const c = save.codex;
  const h = new Set(c.heroes);
  for (const u of save.units) if (HERO_IDS.has(u.tank)) h.add(u.tank);
  const g = new Set(c.gear);
  for (const it of save.gear) if (GEAR_IDS.has(it.id)) g.add(it.id);
  c.heroes = [...h];
  c.gear = [...g];
  return c;
}

/** 倒した魔物を記録する（戦闘の結果で呼ぶ） */
export function noteKills(save: SaveData, ids: readonly TankId[]): void {
  const c = codexOf(save);
  for (const id of ids) if (MONSTER_IDS.has(id)) c.kills[id] = (c.kills[id] ?? 0) + 1;
}

/** 種類ごとの全部の数と、集めた数 */
export function codexTotal(kind: CodexKind): number {
  return kind === 'hero' ? HERO_IDS.size : kind === 'gear' ? GEAR_IDS.size : MONSTER_IDS.size;
}
export function codexCount(save: SaveData, kind: CodexKind): number {
  const c = codexOf(save);
  return kind === 'hero' ? c.heroes.length : kind === 'gear' ? c.gear.length : Object.keys(c.kills).length;
}
export const milestoneNeed = (kind: CodexKind, m: CodexMilestone) => (m.need === 'all' ? codexTotal(kind) : m.need);
export const milestoneKey = (kind: CodexKind, m: CodexMilestone) => `${kind}:${m.need}`;

export type CodexStatus = 'doing' | 'ready' | 'claimed';
export function milestoneStatus(save: SaveData, kind: CodexKind, m: CodexMilestone): CodexStatus {
  if (codexOf(save).claimed.includes(milestoneKey(kind, m))) return 'claimed';
  return codexCount(save, kind) >= milestoneNeed(kind, m) ? 'ready' : 'doing';
}
/** 節目の報酬を受け取る（まだ届いていない・受け取り済みなら null） */
export function claimMilestone(save: SaveData, kind: CodexKind, index: number): ShopBag | null {
  const m = CODEX_MILESTONES[kind][index];
  if (!m || milestoneStatus(save, kind, m) !== 'ready') return null;
  codexOf(save).claimed.push(milestoneKey(kind, m));
  const bag = { ...m.reward };
  giveBag(save, bag);
  return bag;
}
/** 受け取れる節目の数（タイトルの知らせ用） */
export function codexReadyCount(save: SaveData): number {
  return (Object.keys(CODEX_MILESTONES) as CodexKind[]).reduce((a, k) => a + CODEX_MILESTONES[k].filter((m) => milestoneStatus(save, k, m) === 'ready').length, 0);
}
