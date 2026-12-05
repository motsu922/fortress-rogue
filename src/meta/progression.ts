/**
 * 英雄の成長：所持キャラ（個体）ごとに、レベル（戦闘の経験値）と覚醒（星）でスキルポイントを得て、
 * わざ（基本・2つ目・固有スキル）のスキルレベルを好きに上げる。スキルレベルは威力・効果を高める（戦闘側は Battle.skillPower）。
 * 覚醒＝星が1つ増えること：同じキャラ（同名）を1体素材にする。覚醒1回ごとにスキルポイント +1・HP と攻撃力が上がる（DECISIONS 248）。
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

// ---------- 覚醒（星が増えること。DECISIONS 248） ----------
//  ★3（R）・★4（SR）・★5（SSR）で入手。素材はいつも同じキャラ（同名）を1体。
//  ★3→★4：★3以上の同名1体。★4→★5：★4以上の同名1体。★5→★6 から先（赤★6 まで）：★5以上の同名1体。

/** 次の段階に必要な素材の数（いつも1体） */
export function fusionCost(u: HeroUnit): number {
  void u;
  return 1;
}
/** 素材に必要な星（★5までは今の星と同じ、★5からは ★5） */
export function fusionMaterialStars(u: HeroUnit): number {
  return Math.min(5, u.stars);
}
/** 素材は同じキャラでなければならないか（いつも同名） */
export function fusionNeedsSameName(u: HeroUnit): boolean {
  void u;
  return true;
}
/** 素材にできる個体：自分と編成中を除く、同じキャラで必要な星以上（星・経験値の低い順） */
export function fusionMaterials(save: SaveData, u: HeroUnit): HeroUnit[] {
  const min = fusionMaterialStars(u);
  return save.units
    .filter((x) => x.uid !== u.uid && inTeam(save, x.uid) < 0 && x.tank === u.tank && x.stars >= min)
    .sort((a, b) => a.stars - b.stars || a.xp - b.xp || skillPointsSpent(a) - skillPointsSpent(b));
}
/**
 * 覚醒の段取り：使う個体と、その中で先に自動で作る素材の段階（DECISIONS 253）。
 * 必要な星の同名がいなければ、1つ下の星の同名2体（それも無ければさらに下から）を自動で覚醒させて素材を作る。
 * 例：★4→★5 で★4の同名がいなくても、★3の同名が2体あれば ★3＋★3→★4 を作ってそれを素材にする。
 *     ★5の素材は★4の素材2つ分（★3からなら4体）。今ある高い星の個体を先に使い、足りない分だけ作る。
 */
export interface FusionPlan {
  /** 消える個体（直接の素材と、素材を作るのに使った個体のすべて） */
  consumed: HeroUnit[];
  /** 自動で作る素材の覚醒（土台の個体と、なる星）。作る順 */
  crafted: { base: HeroUnit; to: number }[];
}
export function fusionPlan(save: SaveData, u: HeroUnit): FusionPlan | null {
  if (u.stars >= STAR_MAX) return null;
  const pool = save.units
    .filter((x) => x.uid !== u.uid && inTeam(save, x.uid) < 0 && x.tank === u.tank)
    .sort((a, b) => a.stars - b.stars || a.xp - b.xp || skillPointsSpent(a) - skillPointsSpent(b));
  const used = new Set<string>();
  const crafted: FusionPlan['crafted'] = [];
  const floor = Math.min(...pool.map((x) => x.stars), 99);
  // 星 m 以上の同名を1体そろえる。そろえた個体（土台）と、使った個体を返す
  const obtain = (m: number): { top: HeroUnit; used: HeroUnit[] } | null => {
    const d = pool.find((x) => !used.has(x.uid) && x.stars >= m);
    if (d) {
      used.add(d.uid);
      return { top: d, used: [d] };
    }
    if (m - 1 < floor) return null;
    const mark = crafted.length;
    const a = obtain(m - 1);
    if (!a) return null;
    const b = obtain(Math.min(5, m - 1));
    if (!b) {
      a.used.forEach((x) => used.delete(x.uid));
      crafted.length = mark;
      return null;
    }
    crafted.push({ base: a.top, to: m });
    return { top: a.top, used: [...a.used, ...b.used] };
  };
  const got = obtain(fusionMaterialStars(u));
  return got ? { consumed: got.used, crafted } : null;
}
export function canFuse(save: SaveData, u: HeroUnit): boolean {
  return !!fusionPlan(save, u);
}
/** 覚醒する。素材（足りなければ自動で作った素材と、その材料）の個体は消える。戻り値：消えた個体 */
export function fuse(save: SaveData, uid: string): HeroUnit[] | null {
  const u = save.units.find((x) => x.uid === uid);
  if (!u) return null;
  const plan = fusionPlan(save, u);
  if (!plan) return null;
  const gone = new Set(plan.consumed.map((m) => m.uid));
  save.units = save.units.filter((x) => !gone.has(x.uid));
  u.stars++;
  syncOwned(save);
  return plan.consumed;
}

/** 保存データの読み戻し：壊れたスキルレベルを捨てる */
export function sanitizeSkills(raw: unknown): Partial<Record<WeaponId, number>> {
  const skills: Partial<Record<WeaponId, number>> = {};
  if (!raw || typeof raw !== 'object') return skills;
  for (const [w, l] of Object.entries(raw as Record<string, unknown>)) if (typeof l === 'number' && l >= 1) skills[w as WeaponId] = Math.min(PROGRESSION.skillMax, Math.floor(l));
  return skills;
}
