/**
 * 装備品の個体差：主効果の数値の幅と、ランダムで付く追加効果（サブ効果）の表。
 * 同じ装備でも1つずつ数値と追加効果が違う（厳選できる）。数値はすべてデータで調整できる。
 */
import type { GearSlot, PilotId } from './pilots';
import type { Rarity } from './tanks';

/** 効果の種類（ボーナスの量で持つ。PilotMods への変換は meta/gear.ts） */
export type GearKey = 'hp' | 'atk' | 'def' | 'spd' | 'move' | 'guide' | 'wind' | 'weak' | 'crater' | 'hookCost' | 'aim' | 'hookRange' | 'support'
  // 職業のシナジー（その職業の仕組みを持つキャラにだけ効く）
  | 'c_guard' | 'c_archer' | 'c_mage' | 'c_alch' | 'c_gun' | 'c_thief' | 'c_cleric';

/** 効果の表示（量の書き方） */
export const GEAR_KEY: Record<GearKey, { label: string; unit: '%' | 'deg' | 'abs' | 'int'; sign: '+' | '-'; cls?: string }> = {
  hp: { label: '最大HP', unit: '%', sign: '+' },
  atk: { label: '攻撃力', unit: '%', sign: '+' },
  def: { label: '防御力', unit: '%', sign: '+' },
  spd: { label: '素早さ', unit: '%', sign: '+' },
  move: { label: '移動エネルギー', unit: '%', sign: '+' },
  guide: { label: '予測の矢印の長さ', unit: '%', sign: '+' },
  wind: { label: '受ける風の影響', unit: '%', sign: '-' },
  weak: { label: '弱点の倍率', unit: 'abs', sign: '+' },
  crater: { label: '地形を壊す力', unit: '%', sign: '+' },
  hookCost: { label: 'フックの消費', unit: '%', sign: '-' },
  aim: { label: '照準の自動補正', unit: 'deg', sign: '+' },
  hookRange: { label: 'フックの距離', unit: '%', sign: '+' },
  support: { label: '回復・強化の量', unit: '%', sign: '+' },
  c_guard: { label: '盾の肩代わり範囲', unit: '%', sign: '+', cls: '騎士' },
  c_archer: { label: '矢の当たり判定', unit: 'int', sign: '+', cls: '弓使い' },
  c_mage: { label: '追尾の範囲', unit: '%', sign: '+', cls: '魔法使い' },
  c_alch: { label: '弱点の印の倍率', unit: '%', sign: '+', cls: '錬金術師' },
  c_gun: { label: '素早さ', unit: '%', sign: '+', cls: '銃士' },
  c_thief: { label: '刺突で戻る移動力', unit: 'int', sign: '+', cls: '盗賊' },
  c_cleric: { label: '回復で仲間の手番を早める', unit: 'int', sign: '+', cls: '聖職者' },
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
  // 武器・防具（DECISIONS 306）
  w_sword: { key: 'atk', min: 0.06, max: 0.12 },
  w_dagger: { key: 'spd', min: 0.05, max: 0.11 },
  w_axe: { key: 'crater', min: 0.25, max: 0.55 },
  w_bow: { key: 'weak', min: 0.3, max: 0.6 },
  w_staff: { key: 'support', min: 0.2, max: 0.4 },
  a_leather: { key: 'move', min: 0.12, max: 0.3 },
  a_plate: { key: 'def', min: 0.05, max: 0.11 },
  a_robe: { key: 'wind', min: 0.25, max: 0.5 },
  a_dragon: { key: 'hp', min: 0.08, max: 0.16 },
};

/** 追加効果（サブ効果）の表：主効果より小さめ */
export const GEAR_SUB: Record<Exclude<GearKey, 'aim' | 'hookCost' | 'def' | 'spd'>, { min: number; max: number }> = {
  hp: { min: 0.02, max: 0.05 },
  atk: { min: 0.02, max: 0.04 },
  move: { min: 0.04, max: 0.1 },
  guide: { min: 0.15, max: 0.4 },
  wind: { min: 0.05, max: 0.15 },
  weak: { min: 0.05, max: 0.15 },
  crater: { min: 0.05, max: 0.15 },
  hookRange: { min: 0.05, max: 0.15 },
  support: { min: 0.05, max: 0.12 },
  // 職業のシナジー：その職業にだけ効く分、汎用の効果より大きめ
  c_guard: { min: 0.2, max: 0.5 },
  c_archer: { min: 1, max: 3 },
  c_mage: { min: 0.15, max: 0.4 },
  c_alch: { min: 0.08, max: 0.2 },
  c_gun: { min: 0.03, max: 0.08 },
  c_thief: { min: 15, max: 40 },
  c_cleric: { min: 15, max: 40 },
};

/** 追加効果のくじの重み：職業のシナジーは汎用の効果の半分の出やすさ（7種あるので合計では汎用より少し少ない） */
export const GEAR_SUB_WEIGHT: Partial<Record<GearKey, number>> = { c_guard: 0.5, c_archer: 0.5, c_mage: 0.5, c_alch: 0.5, c_gun: 0.5, c_thief: 0.5, c_cleric: 0.5 };

/** レアリティごとの追加効果の数：[最小, 最大] */
export const GEAR_SUB_COUNT: Record<Rarity, [number, number]> = { R: [0, 1], SR: [1, 2], SSR: [2, 2] };

/** 売った時の金貨 */
export const GEAR_SELL: Record<Rarity, number> = { R: 10, SR: 30, SSR: 80 };

/**
 * 基礎ステータスの上昇（DECISIONS 258）：どの装備品にも1種類以上つく。レアリティが高いほど種類が多く、量も大きい。
 * hp・atk・def・spd はそれぞれ 最大HP・攻撃力・防御力（受けるダメージを減らす）・素早さ（手番の間を短くする）。
 */
export type GearStatKey = 'hp' | 'atk' | 'def' | 'spd';
export const GEAR_STAT_KEYS: GearStatKey[] = ['hp', 'atk', 'def', 'spd'];
export const GEAR_STAT_LABEL: Record<GearStatKey, string> = { hp: '最大HP', atk: '攻撃力', def: '防御力', spd: '素早さ' };
/** 部位ごとに必ず付く基礎ステータス（1つ目）：武器は攻撃力、防具は防御力。装飾品はくじ（DECISIONS 306） */
export const GEAR_SLOT_STAT: Record<GearSlot, GearStatKey | null> = { weapon: 'atk', armor: 'def', accessory: null };
/** レアリティごとの種類の数 */
export const GEAR_STAT_COUNT: Record<Rarity, number> = { R: 1, SR: 2, SSR: 3 };
/** レアリティごとの量の幅（割合）。幅の中の位置は個体ごと（q） */
export const GEAR_STAT_RANGE: Record<Rarity, Record<GearStatKey, [number, number]>> = {
  R: { hp: [0.03, 0.05], atk: [0.02, 0.04], def: [0.02, 0.04], spd: [0.02, 0.04] },
  SR: { hp: [0.05, 0.08], atk: [0.04, 0.06], def: [0.04, 0.06], spd: [0.04, 0.06] },
  SSR: { hp: [0.08, 0.12], atk: [0.06, 0.09], def: [0.06, 0.09], spd: [0.06, 0.09] },
};
