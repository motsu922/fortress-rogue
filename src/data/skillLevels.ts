export const MAX_SKILL_LEVEL = 5;

/** 復活の祈りはLv2〜4で3ポイントずつ、Lv5で合計20ポイント上乗せ。 */
export function revivalRate(base: number, level: number): number {
  return Math.min(1, base + (level >= MAX_SKILL_LEVEL ? .2 : (level - 1) * .03));
}

/** 隠れ身・影分身の回復率（最大HP比）。 */
export function coverHeal(level: number): number {
  return level >= MAX_SKILL_LEVEL ? .05 : (level - 1) * .01;
}
