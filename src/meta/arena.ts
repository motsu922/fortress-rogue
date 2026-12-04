/**
 * 対戦（ランク戦）：ライバルの冒険者パーティ（英雄3人。AIが操作）と戦い、勝つとランクポイントとダイヤ。
 * 相手は種（arena.seed）から決まり、戦うたびに入れ替わる（決定論的）。相手の強さは自分の編成の育ち具合に合わせる。DECISIONS 177。
 */
import { Rng } from '../core/rng';
import type { Difficulty } from '../core/types';
import { TANK_LIST } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { STAR_MAX, initialStars, unitById } from './collection';
import type { SaveData } from './collection';
import { awakening, unitLevel } from './progression';

export interface ArenaState {
  points: number;
  best: number;
  wins: number;
  losses: number;
  /** 相手の顔ぶれの種（戦うたび・入れ替えるたびに +1） */
  seed: number;
}
export interface ArenaHero {
  tankId: TankId;
  level: number;
  stars: number;
}
export interface ArenaOpponent {
  name: string;
  /** 0：挑戦しやすい・1：互角・2：格上 */
  tier: number;
  heroes: ArenaHero[];
  power: number;
}

export const ARENA = {
  ranks: [
    { name: 'ブロンズ', min: 0, color: 0xc08050 },
    { name: 'シルバー', min: 100, color: 0xc8d0e0 },
    { name: 'ゴールド', min: 250, color: 0xffc838 },
    { name: 'プラチナ', min: 450, color: 0x7fe8e0 },
    { name: 'ダイヤモンド', min: 700, color: 0x7fe8ff },
    { name: 'レジェンド', min: 1000, color: 0xff7fd0 },
  ],
  /** 相手の3つの強さ：レベル・覚醒の差、勝ち負けのポイント、AIの強さ */
  tiers: [
    { label: '挑戦しやすい', levelOff: -3, awakeOff: -1, win: 12, lose: -8, difficulty: 'normal' as Difficulty },
    { label: '互角', levelOff: 0, awakeOff: 0, win: 20, lose: -10, difficulty: 'normal' as Difficulty },
    { label: '格上', levelOff: 4, awakeOff: 1, win: 32, lose: -12, difficulty: 'hard' as Difficulty },
  ],
  /** 勝ったときのダイヤ：base + ランクの段 × perRank */
  gems: { base: 30, perRank: 10 },
  /** 相手のレア度：SSR は ssrBase + ランクの段 × ssrPerRank、SR は sr、残りは R */
  rarity: { ssrBase: 0.1, ssrPerRank: 0.08, sr: 0.45 },
  names: ['風の旅団', '銀の矢', '紅月の剣', '星屑の魔女団', '鉄血の傭兵', '黄金の杯', '夜明けの盾', '黒猫亭の常連', '森の守り手', '流星騎士団', '灰色の狼', '月下の楽団'],
};

export function sanitizeArena(raw: unknown): ArenaState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ArenaState>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const points = n(r.points);
  return { points, best: Math.max(points, n(r.best)), wins: n(r.wins), losses: n(r.losses), seed: n(r.seed) };
}
export function arenaOf(save: SaveData): ArenaState {
  save.arena ??= sanitizeArena(null);
  return save.arena;
}

/** ランクの段（0〜） */
export function rankIndex(points: number): number {
  let i = 0;
  ARENA.ranks.forEach((r, k) => {
    if (points >= r.min) i = k;
  });
  return i;
}
export function rankOf(points: number) {
  return ARENA.ranks[rankIndex(points)];
}
/** 次のランクまでのポイント（最上位なら null） */
export function nextRank(points: number): { name: string; need: number } | null {
  const n = ARENA.ranks[rankIndex(points) + 1];
  return n ? { name: n.name, need: n.min - points } : null;
}

/** 戦力（目安）：レベル＋覚醒×5 を3人分 */
export function heroPower(h: ArenaHero): number {
  return h.level + (h.stars - initialStars(h.tankId)) * 5 + ({ R: 0, SR: 6, SSR: 12 } as Record<Rarity, number>)[TANK_LIST.find((t) => t.id === h.tankId)?.rarity ?? 'R'];
}
/** 自分の編成の育ち具合（平均レベル・平均覚醒）と戦力 */
export function teamStrength(save: SaveData): { level: number; awake: number; power: number } {
  const us = save.team.map((s) => unitById(save, s.unit)).filter((u): u is NonNullable<typeof u> => !!u);
  if (!us.length) return { level: 1, awake: 0, power: 0 };
  const level = us.reduce((a, u) => a + unitLevel(u), 0) / us.length;
  const awake = us.reduce((a, u) => a + awakening(u), 0) / us.length;
  const power = us.reduce((a, u) => a + heroPower({ tankId: u.tank, level: unitLevel(u), stars: u.stars }), 0);
  return { level, awake, power };
}

/** 今の相手3組（挑戦しやすい・互角・格上） */
export function arenaOpponents(save: SaveData): ArenaOpponent[] {
  const st = arenaOf(save);
  const me = teamStrength(save);
  const rank = rankIndex(st.points);
  const rng = new Rng((0x41e4a ^ Math.imul(st.seed + 1, 0x9e3779b1)) >>> 0);
  const names = [...ARENA.names];
  return ARENA.tiers.map((t, tier) => {
    const used = new Set<TankId>();
    const heroes: ArenaHero[] = [];
    for (let i = 0; i < 3; i++) {
      const r = rng.next();
      const ssr = ARENA.rarity.ssrBase + rank * ARENA.rarity.ssrPerRank + (tier === 2 ? 0.1 : 0);
      const rarity: Rarity = r < ssr ? 'SSR' : r < ssr + ARENA.rarity.sr ? 'SR' : 'R';
      const pool = TANK_LIST.filter((d) => d.rarity === rarity && !used.has(d.id));
      const def = rng.pick(pool.length ? pool : TANK_LIST.filter((d) => !used.has(d.id)));
      used.add(def.id);
      const level = Math.max(1, Math.min(41, Math.round(me.level + t.levelOff + rank + rng.int(-1, 1))));
      const stars = Math.max(initialStars(def.id), Math.min(STAR_MAX, initialStars(def.id) + Math.max(0, Math.round(me.awake + t.awakeOff))));
      heroes.push({ tankId: def.id, level, stars });
    }
    const name = names.splice(rng.int(0, names.length - 1), 1)[0];
    return { name, tier, heroes, power: heroes.reduce((a, h) => a + heroPower(h), 0) };
  });
}

/** 相手を入れ替える */
export function rerollArena(save: SaveData): void {
  arenaOf(save).seed++;
}

/** 結果を記録：ポイントの増減とダイヤ。相手は入れ替わる */
export function recordArena(save: SaveData, tier: number, win: boolean): { delta: number; gems: number; points: number; rankUp: boolean } {
  const st = arenaOf(save);
  const t = ARENA.tiers[Math.max(0, Math.min(ARENA.tiers.length - 1, tier))];
  const before = rankIndex(st.points);
  const delta = win ? t.win : Math.max(-st.points, t.lose);
  st.points += delta;
  st.best = Math.max(st.best, st.points);
  if (win) st.wins++;
  else st.losses++;
  st.seed++;
  const gems = win ? ARENA.gems.base + before * ARENA.gems.perRank : 0;
  save.gems += gems;
  return { delta, gems, points: st.points, rankUp: rankIndex(st.points) > before };
}
