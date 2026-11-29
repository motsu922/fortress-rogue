/**
 * 英雄の成長：レベル（戦闘の経験値）と覚醒（重複＝限界突破）でスキルポイントを得て、
 * わざ（基本・2つ目・固有スキル）のスキルレベルを好きに上げる。スキルレベルは威力・効果を高める（戦闘側は Battle.skillPower）。
 */
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import { limitBreakOf } from './collection';
import type { SaveData } from './collection';

export interface HeroProgress {
  xp: number;
  /** わざID → スキルレベル（1〜SKILL_MAX。書いていないものは1） */
  skills: Partial<Record<WeaponId, number>>;
}

export const PROGRESSION = {
  maxLevel: 20,
  /** レベル L に必要な累計経験値 = xpBase × (L-1)^2 */
  xpBase: 30,
  skillMax: 5,
  /** 覚醒（限界突破）1段ごとのスキルポイント */
  pointsPerAwakening: 2,
  xp: { win: 50, lose: 20, perKill: 12 },
};

export function heroOf(save: SaveData, id: TankId): HeroProgress {
  const h = save.heroes?.[id];
  return h ?? { xp: 0, skills: {} };
}

export function levelFromXp(xp: number): number {
  const l = Math.floor(Math.sqrt(Math.max(0, xp) / PROGRESSION.xpBase)) + 1;
  return Math.min(PROGRESSION.maxLevel, l);
}
export function xpForLevel(level: number): number {
  return PROGRESSION.xpBase * (level - 1) ** 2;
}
export function heroLevel(save: SaveData, id: TankId): number {
  return levelFromXp(heroOf(save, id).xp);
}
/** 覚醒の段数（＝限界突破の段数） */
export function awakening(save: SaveData, id: TankId): number {
  return limitBreakOf(save.tanks[id]);
}
export function skillPointsTotal(save: SaveData, id: TankId): number {
  return heroLevel(save, id) - 1 + awakening(save, id) * PROGRESSION.pointsPerAwakening;
}
export function skillPointsSpent(save: SaveData, id: TankId): number {
  return Object.values(heroOf(save, id).skills).reduce((a, v) => a + Math.max(0, (v ?? 1) - 1), 0);
}
export function skillPointsLeft(save: SaveData, id: TankId): number {
  return skillPointsTotal(save, id) - skillPointsSpent(save, id);
}
export function skillLevelOf(save: SaveData, id: TankId, w: WeaponId): number {
  return heroOf(save, id).skills[w] ?? 1;
}

export function canRaise(save: SaveData, id: TankId, w: WeaponId): boolean {
  return TANKS[id].weapons.includes(w) && skillLevelOf(save, id, w) < PROGRESSION.skillMax && skillPointsLeft(save, id) > 0;
}
export function raiseSkill(save: SaveData, id: TankId, w: WeaponId): boolean {
  if (!canRaise(save, id, w)) return false;
  const h = heroOf(save, id);
  save.heroes = { ...save.heroes, [id]: { ...h, skills: { ...h.skills, [w]: skillLevelOf(save, id, w) + 1 } } };
  return true;
}
/** スキルを振り直す（ポイントは全部戻る） */
export function resetSkills(save: SaveData, id: TankId): void {
  const h = heroOf(save, id);
  save.heroes = { ...save.heroes, [id]: { ...h, skills: {} } };
}

/** 戦闘で得る経験値 */
export function battleXp(win: boolean, kills: number): number {
  return (win ? PROGRESSION.xp.win : PROGRESSION.xp.lose) + kills * PROGRESSION.xp.perKill;
}
/** 経験値を与える。戻り値：上がったレベル（上がらなければ空） */
export function giveXp(save: SaveData, id: TankId, amount: number): { from: number; to: number } | null {
  const h = heroOf(save, id);
  const from = levelFromXp(h.xp);
  const xp = Math.min(xpForLevel(PROGRESSION.maxLevel), h.xp + Math.max(0, amount));
  save.heroes = { ...save.heroes, [id]: { ...h, xp } };
  const to = levelFromXp(xp);
  return to > from ? { from, to } : null;
}

/** 保存データの読み戻し：壊れた値を捨てる */
export function sanitizeHeroes(raw: unknown): Partial<Record<TankId, HeroProgress>> {
  const out: Partial<Record<TankId, HeroProgress>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(k in TANKS) || !v || typeof v !== 'object') continue;
    const h = v as Partial<HeroProgress>;
    const skills: Partial<Record<WeaponId, number>> = {};
    for (const [w, l] of Object.entries(h.skills ?? {})) if (typeof l === 'number' && l >= 1) skills[w as WeaponId] = Math.min(PROGRESSION.skillMax, Math.floor(l));
    out[k as TankId] = { xp: typeof h.xp === 'number' && h.xp >= 0 ? Math.floor(h.xp) : 0, skills };
  }
  return out;
}
