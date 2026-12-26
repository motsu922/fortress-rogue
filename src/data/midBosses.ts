/**
 * フィールドごとの中ボス（DECISIONS 730、数値はすべて仮）。
 * 予告の形を見て、よける・崩す・受けるを選ばせる。技ごとに答えが違う。
 */
export type MidMove = 'leap' | 'spores' | 'blades' | 'dashes';
export const MID_MOVE: Record<MidMove, {
  name: string; hint: string; color: string;
  /** 構え、続けて出すときの構え、回数、当たる直前に狙いが決まる秒数 */
  windup: number; again: number; steps: number; lock: number;
  /** 敵の攻撃力に掛ける倍率と、使う動き */
  power: number; anim: 'attack' | 'cast';
}> = {
  leap: { name: '大跳び', hint: '円から離れよう', color: '#ff8a3c', windup: 1.3, again: .8, steps: 1, lock: .5, power: 2.4, anim: 'attack' },
  spores: { name: '毒胞子', hint: '紫の床から出よう', color: '#c06bff', windup: 1.25, again: .8, steps: 1, lock: .7, power: 1.3, anim: 'cast' },
  blades: { name: '鎌風', hint: '刃のすき間へよけよう', color: '#7dffb8', windup: 1.15, again: .7, steps: 2, lock: .75, power: 1.8, anim: 'cast' },
  dashes: { name: '三連斬り', hint: '線から横へよけよう', color: '#ff5f52', windup: .95, again: .55, steps: 3, lock: .4, power: 1.7, anim: 'attack' },
};
export const MID_BOSS = {
  mid_morgu: { name: '胞子の大傘 モルグ', intro: '跳んでくる円と、残る毒の床に注意', moves: ['leap', 'spores'], hp: 3000, power: 36, speed: 62, reach: 92, radius: 46 },
  mid_hayate: { name: '鎌風のハヤテ', intro: '刃のすき間を見つけ、突進は横へよける', moves: ['blades', 'dashes'], hp: 2700, power: 34, speed: 118, reach: 96, radius: 42 },
} as const satisfies Record<string, { name: string; intro: string; moves: readonly MidMove[]; hp: number; power: number; speed: number; reach: number; radius: number }>;
export type MidId = keyof typeof MID_BOSS;
/** その場所に出る2種類。絵が出来た場所から足す */
export const FIELD_MIDS: Partial<Record<string, readonly [MidId, MidId]>> = {
  meadow: ['mid_morgu', 'mid_hayate'],
};
export const MID_RULE = {
  /** 出会ってから最初の技まで、技と技の間、HPが半分を切ってからの間 */
  first: 1.6, gap: 3.2, angry: 2,
  /** 構えを崩すのに要る技のダメージ（最大HPの割合）と、足止めの技1回で崩せる割合 */
  need: .14, bind: .5, stun: 2.4, reward: 3,
  leap: { radius: 122, time: .42, height: 150 },
  spores: { radius: 80, stay: 5.5, tick: .8, power: .35 },
  blades: { length: 470, radius: 34, spread: .44 },
  dashes: { over: 90, radius: 46, time: .2 },
  /** 最初の面（1-1）だけの強さの割合 */
  debut: .7,
  /** 中ボス1体につき★の目標時間に足す秒数 */
  goal: 25,
} as const;
