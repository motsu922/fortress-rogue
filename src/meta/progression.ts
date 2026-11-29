/**
 * 英雄の成長：所持キャラ（個体）ごとに、レベル（戦闘の経験値）と覚醒（星）でスキルポイントを得て、
 * わざ（基本・2つ目・固有スキル）のスキルレベルを好きに上げる。スキルレベルは威力・効果を高める（戦闘側は Battle.skillPower）。
 * 覚醒：今の星の数だけ同じキャラを融合すると星が1つ増える（最大5）。覚醒1回ごとにスキルポイント +1。
 */
import { TANKS } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import { STAR_MAX, inTeam, syncOwned } from './collection';
import type { HeroUnit, SaveData } from './collection';

export const PROGRESSION = {
  maxLevel: 20,
  /** レベル L に必要な累計経験値 = xpBase × (L-1)^2 */
  xpBase: 30,
  skillMax: 5,
  /** 覚醒（星）1つごとのスキルポイント */
  pointsPerAwakening: 1,
  xp: { win: 50, lose: 20, perKill: 12 },
};

export function levelFromXp(xp: number): number {
  const l = Math.floor(Math.sqrt(Math.max(0, xp) / PROGRESSION.xpBase)) + 1;
  return Math.min(PROGRESSION.maxLevel, l);
}
export function xpForLevel(level: number): number {
  return PROGRESSION.xpBase * (level - 1) ** 2;
}
export function unitLevel(u: HeroUnit): number {
  return levelFromXp(u.xp);
}
/** 覚醒の回数（星-1。能力の補正は以前の限界突破と同じ段数で効く） */
export function awakening(u: HeroUnit): number {
  return Math.max(0, u.stars - 1);
}
export function skillPointsTotal(u: HeroUnit): number {
  return unitLevel(u) - 1 + awakening(u) * PROGRESSION.pointsPerAwakening;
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
export function giveXp(u: HeroUnit, amount: number): { from: number; to: number } | null {
  const from = levelFromXp(u.xp);
  u.xp = Math.min(xpForLevel(PROGRESSION.maxLevel), u.xp + Math.max(0, amount));
  const to = levelFromXp(u.xp);
  return to > from ? { from, to } : null;
}

// ---------- 覚醒（融合） ----------

/** 覚醒に必要な素材の数（今の星の数） */
export function fusionCost(u: HeroUnit): number {
  return u.stars;
}
/** 素材にできる同じキャラ（自分と編成中の個体は除く）。星・経験値の低い順 */
export function fusionMaterials(save: SaveData, u: HeroUnit): HeroUnit[] {
  return save.units
    .filter((x) => x.tank === u.tank && x.uid !== u.uid && inTeam(save, x.uid) < 0)
    .sort((a, b) => a.stars - b.stars || a.xp - b.xp || skillPointsSpent(a) - skillPointsSpent(b));
}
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
