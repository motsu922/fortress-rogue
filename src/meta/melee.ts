/**
 * 混戦（4陣営のバトルロイヤル。DECISIONS 495）：自分＋相手3組（他のプレイヤーの守り、居なければライバルのAI）。
 * 順位（1〜4位）でポイントが増減する。対戦（3対3）とは別のポイント・ランク・シーズン報酬。
 * ランクの段と名前は対戦と同じ（ブロンズ〜レジェンド）。シーズンは月ごと、変わるとポイントは半分。
 */
import type { ShopBag } from '../data/shop';
import { ARENA, arenaOf, arenaOpponents, rankIndex, seasonKey, teamStrength } from './arena';
import type { SaveData } from './collection';
import { pickOpponents } from './pvp';
import type { PvpOpponent, RemoteDefense } from './pvp';
import { giveBag } from './shop';

export interface MeleeState {
  points: number;
  best: number;
  played: number;
  /** 1位になった回数 */
  firsts: number;
  /** 相手の顔ぶれの種（戦うたび +1） */
  seed: number;
  season?: string;
  seasonBest?: number;
  last?: { season: string; rank: number; reward: ShopBag } | null;
}

export const MELEE = {
  /** 順位（1〜4位）ごとのポイント */
  points: [30, 10, -8, -15],
  /** 順位ごとのダイヤ：base[順位] + ランクの段 × perRank（1・2位だけ） */
  gems: { base: [40, 20, 0, 0], perRank: 8 },
  /** シーズン終了の報酬（そのシーズンの最高ランク）。対戦より少なめ */
  seasonRewards: [
    { gems: 150, coins: 2000 },
    { gems: 300, stone: 5 },
    { gems: 500, stone: 10, book_m: 3 },
    { gems: 750, gem: 3, book_l: 1 },
    { gems: 1200, gem: 5, book_l: 2 },
    { gems: 1800, gem: 10, book_l: 3 },
  ] as ShopBag[],
  seasonCarry: 0.5,
  /** 混戦の戦場の広さ（ふつうの戦場の何倍か）。1.5倍だと端に残った2組が遠すぎて動かず決着しない（シミュレーション）ので、ふつうの広さ */
  stageScale: 1,
  /** 手番の上限（12体で1人あたり約10回）。超えたら残りHPの割合で順位 */
  turns: 120,
  /** 陣営の色（自分・相手1〜3）。名前の札・HPの色に使う */
  colors: [0x7fe8ff, 0xff6a5a, 0x7fe87f, 0xffc838],
};

export function sanitizeMelee(raw: unknown): MeleeState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<MeleeState>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const points = n(r.points);
  const out: MeleeState = { points, best: Math.max(points, n(r.best)), played: n(r.played), firsts: n(r.firsts), seed: n(r.seed) };
  if (typeof r.season === 'string' && /^\d{4}-\d{2}$/.test(r.season)) {
    out.season = r.season;
    out.seasonBest = Math.max(points, n(r.seasonBest));
  }
  const l = r.last;
  if (l && typeof l === 'object' && typeof l.season === 'string' && l.reward && typeof l.reward === 'object') {
    const reward: ShopBag = {};
    for (const [k, v] of Object.entries(l.reward)) if (typeof v === 'number' && v > 0) (reward as Record<string, number>)[k] = Math.floor(v);
    out.last = { season: l.season, rank: Math.min(ARENA.ranks.length - 1, n(l.rank)), reward };
  }
  return out;
}

export function meleeOf(save: SaveData): MeleeState {
  save.melee ??= sanitizeMelee(null);
  return save.melee;
}

/** シーズンの切り替え（対戦と同じ考え方）。渡した報酬を返す（無ければ null） */
export function ensureMeleeSeason(save: SaveData, key: string = seasonKey()): { season: string; rank: number; reward: ShopBag } | null {
  const st = meleeOf(save);
  if (st.season === key) return null;
  if (!st.season) {
    st.season = key;
    st.seasonBest = st.points;
    return null;
  }
  const rank = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
  const reward = { ...MELEE.seasonRewards[rank] };
  giveBag(save, reward);
  const done = { season: st.season, rank, reward };
  st.last = done;
  st.points = Math.floor(st.points * MELEE.seasonCarry);
  st.season = key;
  st.seasonBest = st.points;
  return done;
}

/** 結果を記録：順位（1〜4）でポイントとダイヤ。相手は入れ替わる */
export function recordMelee(save: SaveData, place: number, key: string = seasonKey()): { delta: number; gems: number; points: number; rankUp: boolean } {
  ensureMeleeSeason(save, key);
  const st = meleeOf(save);
  const i = Math.max(0, Math.min(MELEE.points.length - 1, Math.floor(place) - 1));
  const before = rankIndex(st.points);
  const p0 = st.points;
  st.points = Math.max(0, st.points + MELEE.points[i]);
  const delta = st.points - p0;
  st.best = Math.max(st.best, st.points);
  st.played++;
  if (i === 0) st.firsts++;
  st.seed++;
  const gems = MELEE.gems.base[i] > 0 ? MELEE.gems.base[i] + before * MELEE.gems.perRank : 0;
  save.gems += gems;
  st.seasonBest = Math.max(st.seasonBest ?? 0, st.points);
  return { delta, gems, points: st.points, rankUp: rankIndex(st.points) > before };
}

/**
 * 混戦の相手3組：届いたプレイヤーの守りから強さの段ごとに1組（対戦と同じ選び方）。足りない分はライバルのAI。
 * 顔ぶれは混戦の種で決まり、対戦（3対3）の相手とは別。AIの装備・レベルは混戦のランクに合わせる。
 */
export function meleeOpponents(save: SaveData, remote: { list: readonly RemoteDefense[]; uid: string | null } | null): PvpOpponent[] {
  const st = meleeOf(save);
  const seed = (0x3e1e + Math.imul(st.seed + 1, 7919)) >>> 0;
  const fallback = arenaOpponents({ ...save, arena: { ...arenaOf(save), seed, points: st.points } });
  return remote ? pickOpponents(remote.list, remote.uid, teamStrength(save).power, seed, fallback) : fallback;
}
