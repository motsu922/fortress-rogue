import { passiveOf } from '../data/passives';
/**
 * 英雄の成長：所持キャラ（個体）ごとに、レベル（戦闘の経験値）と覚醒（星）でスキルポイントを得て、
 * わざ（基本・2つ目・固有スキル）のスキルレベルを好きに上げる。スキルレベルは威力・効果を高める（戦闘側は Battle.skillPower）。
 * 覚醒＝星が1つ増えること：その英雄の魂を使う。覚醒1回ごとにスキルポイント +1・HP と攻撃力が上がる（DECISIONS 248）。
 */
import { MAX_SKILL_LEVEL } from '../data/skillLevels';
import { TANKS } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import { STAR_MAX, initialStars, soulCount } from './collection';
import type { HeroUnit, SaveData } from './collection';

export const PROGRESSION = {
  /** ★5までの最大レベル。★6で35、その上は星1つごとに +1（赤★6で41） */
  maxLevelBase: 30,
  maxLevelStar6: 35,
  /** Lv5までは旧カーブ。その後は伸びを緩やかにする（DECISIONS 585、仮） */
  xpBase: 20,
  xpExp: 1.6,
  xpKnee: 5,
  xpExtra: 8,
  /** このレベルごとにスキルポイント +1 */
  levelsPerPoint: 5,
  skillMax: MAX_SKILL_LEVEL,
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
function baseXp(level: number): number {
  return Math.round(PROGRESSION.xpBase * Math.max(0, level - 1) ** PROGRESSION.xpExp);
}

export function xpForLevel(level: number): number {
  return baseXp(level) + PROGRESSION.xpExtra * Math.max(0, level - PROGRESSION.xpKnee) ** 2;
}

/** 旧セーブを一度だけ変換。レベルと次のレベルまでの進み具合を保つ。 */
export function migrateLegacyXp(xp: number): number {
  const cap = maxLevelFor(STAR_MAX);
  let level = 1;
  while (level < cap && xp >= baseXp(level + 1)) level++;
  if (level === cap) return xpForLevel(cap);
  const progress = (xp - baseXp(level)) / (baseXp(level + 1) - baseXp(level));
  const start = xpForLevel(level);
  return start + Math.round(progress * (xpForLevel(level + 1) - start));
}
export function levelFromXp(xp: number, cap: number = maxLevelFor(STAR_MAX)): number {
  let l = 1;
  while (l < cap && xp >= xpForLevel(l + 1)) l++;
  return l;
}
export function unitLevel(u: HeroUnit): number {
  return levelFromXp(u.xp, maxLevel(u));
}
/** 所持する仲間3人がすでに到達したレベル。戦闘の報酬を配る前に一度だけ決める。 */
export function catchUpLevel(save: Pick<SaveData,'units'>):number {
  return save.units.map(unitLevel).sort((a,b)=>b-a)[2] ?? 1;
}

/** ストーリー勝利時、遅れている分だけ経験値をもう1回分まで加算する（仮）。 */
export function catchUpXp(u: HeroUnit, base: number, level: number):number {
  const goal=xpForLevel(Math.min(level,maxLevel(u)));
  return Math.max(0, Math.min(base,goal-u.xp-base));
}
/** 覚醒の回数（入手したときの星から増えた数）。1回ごとにスキルポイント +1・HP +4%・攻撃力 +3%（loadout の AWAKEN_HP・AWAKEN_ATK） */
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
export function skillLevelOf(u: HeroUnit, w: WeaponId | 'passive'): number {
  return u.skills[w] ?? 1;
}

export function canRaise(u: HeroUnit, w: WeaponId | 'passive'): boolean {
  return (w === 'passive' ? !!passiveOf(TANKS[u.tank]) : TANKS[u.tank].weapons.includes(w)) && skillLevelOf(u, w) < PROGRESSION.skillMax && skillPointsLeft(u) > 0;
}
export function raiseSkill(u: HeroUnit, w: WeaponId | 'passive'): boolean {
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

// ---------- 覚醒（DECISIONS 534） ----------
/** 従来、同名の素材を初期星から作るのに必要だった人数を、魂の必要数に換算する。 */
export function fusionCost(u: Pick<HeroUnit, 'stars' | 'tank'>): number {
  return 2 ** Math.max(0, Math.min(5, u.stars) - initialStars(u.tank));
}

/** 旧データの重複英雄は本人の分と、それまでに使った覚醒素材の分を合わせる。 */
export function soulValue(u: HeroUnit): number {
  let value = 1;
  for (let stars = initialStars(u.tank); stars < u.stars; stars++) value += fusionCost({ tank: u.tank, stars });
  return value;
}

export function canFuse(save: SaveData, u: HeroUnit): boolean {
  return u.stars < STAR_MAX && soulCount(save, u.tank) >= fusionCost(u);
}

/** 本人の経験値やスキルはそのまま、同じ英雄の魂だけを消費する。 */
export function fuse(save: SaveData, uid: string): boolean {
  const u = save.units.find(x => x.uid === uid);
  if (!u || !save.souls || !canFuse(save, u)) return false;
  const left = soulCount(save, u.tank) - fusionCost(u);
  if (left > 0) save.souls[u.tank] = left;
  else delete save.souls[u.tank];
  u.stars++;
  return true;
}

/** 作り直して id が変わった技（リーフェ。DECISIONS 740）。育てたレベルを引き継ぐ */
const RENAMED: Partial<Record<string, WeaponId>> = { vine_wall: 'vine_bind', vine_bridge: 'leaf_arrow' };
/** 保存データの読み戻し：壊れたスキルレベルを捨てる */
export function sanitizeSkills(raw: unknown): Partial<Record<WeaponId | 'passive', number>> {
  const skills: Partial<Record<WeaponId | 'passive', number>> = {};
  if (!raw || typeof raw !== 'object') return skills;
  for (const [w, l] of Object.entries(raw as Record<string, unknown>)) if (typeof l === 'number' && l >= 1) skills[(RENAMED[w] ?? w) as WeaponId] = Math.min(PROGRESSION.skillMax, Math.floor(l));
  return skills;
}
