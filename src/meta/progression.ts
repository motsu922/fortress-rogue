/**
 * 英雄の成長：所持キャラ（個体）ごとに、レベル（戦闘の経験値）と覚醒（星）でスキルポイントを得て、
 * わざ（基本・2つ目・固有スキル）のスキルレベルを好きに上げる。スキルレベルは威力・効果を高める（戦闘側は Battle.skillPower）。
 * 覚醒：今の星の数だけ同じキャラを融合すると星が1つ増える（最大5）。覚醒1回ごとにスキルポイント +1。
 */
import { TANKS } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import { STAR_MAX, inTeam, initialStars, syncOwned } from './collection';
import type { HeroUnit, SaveData } from './collection';

export const PROGRESSION = {
  /** ★5までの最大レベル。★6で35、その上は星1つごとに +1（赤★6で41） */
  maxLevelBase: 30,
  maxLevelStar6: 35,
  /** レベル L に必要な累計経験値 = xpBase × (L-1)^xpExp */
  xpBase: 20,
  xpExp: 1.6,
  /** このレベルごとにスキルポイント +1 */
  levelsPerPoint: 5,
  skillMax: 5,
  /** 覚醒（星）1つごとのスキルポイント */
  pointsPerAwakening: 1,
  xp: { win: 50, lose: 20, perKill: 12 },
};

/** 星で決まる最大レベル：★5まで30、★6で35、それより上は星1つごとに +1 */
export function maxLevelFor(stars: number): number {
  if (stars < 6) return PROGRESSION.maxLevelBase;
  return PROGRESSION.maxLevelStar6 + (stars - 6);
}
export function maxLevel(u: HeroUnit): number {
  return maxLevelFor(u.stars);
}
export function xpForLevel(level: number): number {
  return Math.round(PROGRESSION.xpBase * Math.max(0, level - 1) ** PROGRESSION.xpExp);
}
export function levelFromXp(xp: number, cap: number = maxLevelFor(STAR_MAX)): number {
  let l = 1;
  while (l < cap && xp >= xpForLevel(l + 1)) l++;
  return l;
}
export function unitLevel(u: HeroUnit): number {
  return levelFromXp(u.xp, maxLevel(u));
}
/** 覚醒の回数（入手したときの星から増えた数）。スキルポイント +1 ずつ。能力の補正は最大4段（loadout の LIMIT_BREAK_MAX） */
export function awakening(u: HeroUnit): number {
  return Math.max(0, u.stars - initialStars(u.tank));
}
/** スキルポイント：レベル5ごとに1 ＋ 覚醒（星が増える）ごとに1 */
export function skillPointsTotal(u: HeroUnit): number {
  return Math.floor(unitLevel(u) / PROGRESSION.levelsPerPoint) + awakening(u) * PROGRESSION.pointsPerAwakening;
}
export function skillPointsSpent(u: HeroUnit): number {
  return Object.values(u.skills).reduce((a, v) => a + Math.max(0, (v ?? 1) - 1), 0);
}
export function skillPointsLeft(u: HeroUnit): number {
  return skillPointsTotal(u) - skillPointsSpent(u);
}
export function skillLevelOf(u: HeroUnit, w: WeaponId): number {
  return u.skills[w] ?? 1;
}

export function canRaise(u: HeroUnit, w: WeaponId): boolean {
  return TANKS[u.tank].weapons.includes(w) && skillLevelOf(u, w) < PROGRESSION.skillMax && skillPointsLeft(u) > 0;
}
export function raiseSkill(u: HeroUnit, w: WeaponId): boolean {
  if (!canRaise(u, w)) return false;
  u.skills = { ...u.skills, [w]: skillLevelOf(u, w) + 1 };
  return true;
}
/** スキルを振り直す（ポイントは全部戻る） */
export function resetSkills(u: HeroUnit): void {
  u.skills = {};
}

/** 戦闘で得る経験値 */
export function battleXp(win: boolean, kills: number): number {
  return (win ? PROGRESSION.xp.win : PROGRESSION.xp.lose) + kills * PROGRESSION.xp.perKill;
}
/** 経験値を与える。戻り値：上がったレベル（上がらなければ空） */
/** 経験値を与える（今の最大レベルで止まる）。戻り値：上がったレベル（上がらなければ空） */
export function giveXp(u: HeroUnit, amount: number): { from: number; to: number } | null {
  const from = unitLevel(u);
  u.xp = Math.min(xpForLevel(maxLevel(u)), u.xp + Math.max(0, amount));
  const to = unitLevel(u);
  return to > from ? { from, to } : null;
}

// ---------- 覚醒（融合） ----------
//  ★3（R）・★4（SR）・★5（SSR）で入手。
//  ★5まで：今の星の数だけ、同じ星のキャラ（どのキャラでもよい）を融合すると星+1。
//  ★5→★6、★6→赤★1 …… 赤★4→赤★5：同じキャラの ★5以上 を1体。
//  赤★5→赤★6：同じキャラの ★5以上 を2体。

/** 次の段階に必要な素材の数 */
export function fusionCost(u: HeroUnit): number {
  if (u.stars < 5) return u.stars;
  return u.stars + 1 === STAR_MAX ? 2 : 1;
}
/** 素材に必要な星（★5からは ★5以上） */
export function fusionMaterialStars(u: HeroUnit): number {
  return u.stars >= 5 ? 5 : u.stars;
}
/** 素材は同じキャラでなければならないか（★5から） */
export function fusionNeedsSameName(u: HeroUnit): boolean {
  return u.stars >= 5;
}
/**
 * 素材にできる個体（自分と編成中は除く）。
 * ★5まで：同じ星のキャラなら何でも（同じキャラを優先して残さないよう、ほかのキャラ→経験値の低い順）。
 * ★5から：同じキャラの★5以上（星・経験値の低い順）。
 */
export function fusionMaterials(save: SaveData, u: HeroUnit): HeroUnit[] {
  const same = fusionNeedsSameName(u);
  const min = fusionMaterialStars(u);
  return save.units
    .filter((x) => x.uid !== u.uid && inTeam(save, x.uid) < 0 && (same ? x.tank === u.tank && x.stars >= min : x.stars === u.stars))
    .sort((a, b) => a.stars - b.stars || RARITY_RANK[TANKS[a.tank].rarity] - RARITY_RANK[TANKS[b.tank].rarity] || a.xp - b.xp || skillPointsSpent(a) - skillPointsSpent(b));
}
const RARITY_RANK = { R: 0, SR: 1, SSR: 2 } as const;
export function canFuse(save: SaveData, u: HeroUnit): boolean {
  return u.stars < STAR_MAX && fusionMaterials(save, u).length >= fusionCost(u);
}
/** 融合して覚醒する。素材の個体は消える。戻り値：使った素材 */
export function fuse(save: SaveData, uid: string): HeroUnit[] | null {
  const u = save.units.find((x) => x.uid === uid);
  if (!u || !canFuse(save, u)) return null;
  const mats = fusionMaterials(save, u).slice(0, fusionCost(u));
  const gone = new Set(mats.map((m) => m.uid));
  save.units = save.units.filter((x) => !gone.has(x.uid));
  u.stars++;
  syncOwned(save);
  return mats;
}

/** 保存データの読み戻し：壊れたスキルレベルを捨てる */
export function sanitizeSkills(raw: unknown): Partial<Record<WeaponId, number>> {
  const skills: Partial<Record<WeaponId, number>> = {};
  if (!raw || typeof raw !== 'object') return skills;
  for (const [w, l] of Object.entries(raw as Record<string, unknown>)) if (typeof l === 'number' && l >= 1) skills[w as WeaponId] = Math.min(PROGRESSION.skillMax, Math.floor(l));
  return skills;
}
