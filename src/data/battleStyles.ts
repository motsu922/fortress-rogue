/**
 * 見下ろし戦闘の作戦（DECISIONS 721、数値はすべて仮）。英雄はオートで動き、プレイヤーは作戦と技だけを指示する。
 * deal＝与えるダメージ、take＝受けるダメージ、rank＝隊列の前後（小さいほど前）、aggro＝敵から見た近さの補正（負なら狙われやすい）。
 */
export type BattleStyle = 'balance' | 'attack' | 'guard' | 'range';
export interface StyleDef { name: string; info: string; color: string; deal: number; take: number; rank: number; aggro: number }

export const STYLES: Record<BattleStyle, StyleDef> = {
  balance: { name: 'バランス', info: '状況を見てふつうに戦う', color: '#d9c48c', deal: 1, take: 1, rank: 0, aggro: 0 },
  attack: { name: '攻める', info: '前に出て弱った敵から倒す。受けるダメージも増える', color: '#ff7a55', deal: 1.2, take: 1.25, rank: -4, aggro: -30 },
  guard: { name: '守る', info: '先頭で敵を引きつけ、受けるダメージを減らす', color: '#6db6ff', deal: .75, take: .65, rank: -10, aggro: -170 },
  range: { name: '遠くから', info: '敵から離れて戦い、危ない攻撃は回避する', color: '#8fe3e6', deal: .9, take: 1, rank: 10, aggro: 90 },
};
export const STYLE_IDS = Object.keys(STYLES) as BattleStyle[];
export const isStyle = (v: unknown): v is BattleStyle => typeof v === 'string' && Object.hasOwn(STYLES, v);

export const STYLE_FX = {
  /** 遠くから：この距離より近い敵から離れる。回避はこの秒数に1回 */
  range: { ranged: 230, melee: 175, dodge: 3 },
} as const;
