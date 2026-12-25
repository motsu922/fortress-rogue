/**
 * 見下ろし戦闘の作戦（DECISIONS 721、数値はすべて仮）。英雄はオートで動き、プレイヤーは作戦と技だけを指示する。
 * deal＝与えるダメージ、take＝受けるダメージ、rank＝隊列の前後（小さいほど前）、aggro＝敵から見た近さの補正（負なら狙われやすい）。
 */
export type BattleStyle = 'balance' | 'attack' | 'guard' | 'heal' | 'range' | 'ailment';
export interface StyleDef { name: string; info: string; color: string; deal: number; take: number; rank: number; aggro: number }

export const STYLES: Record<BattleStyle, StyleDef> = {
  balance: { name: 'バランス', info: '状況を見てふつうに戦う', color: '#d9c48c', deal: 1, take: 1, rank: 0, aggro: 0 },
  attack: { name: '攻める', info: '前に出て弱った敵から倒す。受けるダメージも増える', color: '#ff7a55', deal: 1.2, take: 1.25, rank: -4, aggro: -30 },
  guard: { name: '守る', info: '先頭で敵を引きつけ、受けるダメージを減らす', color: '#6db6ff', deal: .75, take: .65, rank: -10, aggro: -170 },
  heal: { name: '回復', info: '通常攻撃が当たると、一番弱った仲間が回復', color: '#79e08e', deal: .6, take: 1, rank: 6, aggro: 30 },
  range: { name: '遠くから', info: '敵から離れて戦い、危ない攻撃は回避する', color: '#8fe3e6', deal: .9, take: 1, rank: 10, aggro: 90 },
  ailment: { name: '状態異常', info: '通常攻撃で毒と鈍足。かかっていない敵を狙う', color: '#c891ff', deal: .95, take: 1, rank: 0, aggro: 0 },
};
export const STYLE_IDS = Object.keys(STYLES) as BattleStyle[];
export const isStyle = (v: unknown): v is BattleStyle => typeof v === 'string' && Object.hasOwn(STYLES, v);

export const STYLE_FX = {
  /** 回復：1回の通常攻撃で戻る割合（相手の最大HP）と、続けて回復できるまでの秒数 */
  heal: { rate: .03, wait: .9 },
  /** 状態異常：鈍足の強さ、毒の1回分（与えたダメージ比）と回数 */
  ailment: { slow: .4, poison: .35, turns: 3 },
  /** 遠くから：この距離より近い敵から離れる。回避はこの秒数に1回 */
  range: { ranged: 230, melee: 175, dodge: 3 },
} as const;
