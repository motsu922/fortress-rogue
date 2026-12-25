export const MAX_SKILL_LEVEL = 5;

/** 復活の祈りはLv2〜4で3ポイントずつ、Lv5で合計20ポイント上乗せ。 */
export function revivalRate(base: number, level: number): number {
  return Math.min(1, base + (level >= MAX_SKILL_LEVEL ? .2 : (level - 1) * .03));
}

/** 隠れ身・影分身の回復率（最大HP比）。 */
export function coverHeal(level: number): number {
  return level >= MAX_SKILL_LEVEL ? .05 : (level - 1) * .01;
}

export const SKILL_STEP = 0.10;
/**
 * 赤星の段階ボーナス：赤★2・赤★4・赤★6（星 8・10・12）に届くと、全てのわざの性能（威力・回復・効果）が大きく上がる。
 * mult は到達した段階の倍率（重ねがけではなく置き換え）。スキルレベルの倍率に掛け合わせる。
 */
export const RED_STAR_SKILL: { red: number; mult: number }[] = [
  { red: 2, mult: 1.2 },
  { red: 4, mult: 1.45 },
  { red: 6, mult: 1.8 },
];
/** 星の数（1〜12）→ 赤星ボーナスの倍率（届いていなければ 1） */
export function redStarSkillMult(stars: number): number {
  const red = stars - 6;
  let m = 1;
  for (const s of RED_STAR_SKILL) if (red >= s.red) m = s.mult;
  return m;
}
