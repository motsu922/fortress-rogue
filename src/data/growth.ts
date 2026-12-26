import type { TankDef } from './tanks';
/**
 * 成長のインフレ（DECISIONS 746、数値は仮）。見下ろし戦闘では、レベル1つごとに HP・攻撃・防御・回復や盾の固定値が rate ずつ複利で伸びる。
 * 敵は、その面に着くころのレベル（foeLevel）で同じ割合だけ強くなる。だから進行中の手応えは変わらず、数字と、前の面に戻ったときの差が大きくなる。
 */
export const GROW = {
  rate: .05,
  /** [面の順番（0 = 1-1）, その面に着くころのレベル]。間は直線。tools/balance/valleyStory.ts で測った値 */
  curve: [[0, 1], [1, 4], [2, 5], [5, 8], [11, 12], [17, 15], [23, 18], [24, 20], [30, 22], [36, 25], [42, 29], [45, 30]],
} as const;
export const swellOf = (level: number) => (1 + GROW.rate) ** (level - 1);
export function foeLevel(rank: number) {
  const c = GROW.curve, i = c.findIndex(([r]) => r >= rank);
  if (i < 0) return c[c.length - 1][1];
  if (!i) return c[0][1];
  const [r0, l0] = c[i - 1], [r1, l1] = c[i];
  return l0 + (l1 - l0) * (rank - r0) / (r1 - r0);
}
export function swellDef(d: TankDef, level: number): TankDef {
  const s = swellOf(level);
  return { ...d, maxHp: Math.round(d.maxHp * s), firepower: d.firepower * s, ...(d.defense ? { defense: Math.round(d.defense * s) } : {}) };
}

/** レベル1つごとの最大HP・攻撃力の上がり幅（DECISIONS 247）。`swellDef` はこの後に掛ける */
export const LEVEL_HP = 0.015;
export const LEVEL_ATK = 0.01;
/** 英雄のレベルを性能に足す（Lv1 はそのまま）。編成の画面の性能の表示にも使う */
export function applyLevel<T extends { maxHp: number; firepower: number }>(def: T, level: number | undefined): T {
  const k = Math.max(0, (level ?? 1) - 1);
  if (!k) return def;
  return { ...def, maxHp: Math.round(def.maxHp * (1 + LEVEL_HP * k)), firepower: def.firepower * (1 + LEVEL_ATK * k) };
}
