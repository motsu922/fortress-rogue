/**
 * 装備品の個体差：主効果の数値の幅と、ランダムで付く追加効果（サブ効果）の表。
 * 同じ装備でも1つずつ数値と追加効果が違う（厳選できる）。数値はすべてデータで調整できる。
 */
import type { PilotId } from './pilots';
import type { Rarity } from './tanks';

/** 効果の種類（ボーナスの量で持つ。PilotMods への変換は meta/gear.ts） */
export type GearKey = 'hp' | 'atk' | 'move' | 'guide' | 'wind' | 'weak' | 'crater' | 'hookCost' | 'aim' | 'hookRange' | 'support';

/** 効果の表示（量の書き方） */
export const GEAR_KEY: Record<GearKey, { label: string; unit: '%' | 'deg' | 'abs'; sign: '+' | '-' }> = {
  hp: { label: '最大HP', unit: '%', sign: '+' },
  atk: { label: '攻撃力', unit: '%', sign: '+' },
  move: { label: '移動エネルギー', unit: '%', sign: '+' },
  guide: { label: '予測の矢印の長さ', unit: '%', sign: '+' },
  wind: { label: '受ける風の影響', unit: '%', sign: '-' },
  weak: { label: '弱点の倍率', unit: 'abs', sign: '+' },
  crater: { label: '地形を壊す力', unit: '%', sign: '+' },
  hookCost: { label: 'フックの消費', unit: '%', sign: '-' },
  aim: { label: '照準の自動補正', unit: 'deg', sign: '+' },
  hookRange: { label: 'フックの距離', unit: '%', sign: '+' },
  support: { label: '回復・強化の量', unit: '%', sign: '+' },
};

/** 装備ごとの主効果と、その幅（最低〜最高） */
export const GEAR_MAIN: Record<PilotId, { key: GearKey; min: number; max: number }> = {
  hal: { key: 'move', min: 0.15, max: 0.35 },
  mina: { key: 'hp', min: 0.06, max: 0.14 },
  gou: { key: 'atk', min: 0.05, max: 0.11 },
  sora: { key: 'guide', min: 0.6, max: 1.4 },
  kaze: { key: 'wind', min: 0.25, max: 0.5 },
  rei: { key: 'weak', min: 0.25, max: 0.55 },
  kagura: { key: 'crater', min: 0.2, max: 0.5 },
  jin: { key: 'hookCost', min: 0.35, max: 0.6 },
  artemis: { key: 'aim', min: 2.5, max: 5.5 },
  crow: { key: 'hookRange', min: 0.4, max: 0.8 },
  elena: { key: 'support', min: 0.2, max: 0.4 },
};

/** 追加効果（サブ効果）の表：主効果より小さめ */
export const GEAR_SUB: Record<Exclude<GearKey, 'aim' | 'hookCost'>, { min: number; max: number }> = {
  hp: { min: 0.02, max: 0.05 },
  atk: { min: 0.02, max: 0.04 },
  move: { min: 0.04, max: 0.1 },
  guide: { min: 0.15, max: 0.4 },
  wind: { min: 0.05, max: 0.15 },
  weak: { min: 0.05, max: 0.15 },
  crater: { min: 0.05, max: 0.15 },
  hookRange: { min: 0.05, max: 0.15 },
  support: { min: 0.05, max: 0.12 },
};

/** レアリティごとの追加効果の数：[最小, 最大] */
export const GEAR_SUB_COUNT: Record<Rarity, [number, number]> = { R: [0, 1], SR: [1, 2], SSR: [2, 2] };

/** 売った時の金貨 */
export const GEAR_SELL: Record<Rarity, number> = { R: 10, SR: 30, SSR: 80 };
