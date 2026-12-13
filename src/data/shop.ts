/**
 * ショップ（DECISIONS 182）：データ駆動。値段・数・1日の回数はここだけで変える。
 * - ダイヤ：広告を見てもらう（1日の回数あり）・購入（課金。今はテスト購入で、本物のお金は動かない）
 * - 強化パック：ダイヤで素材と金貨のまとめ買い（1日の回数あり）
 * - 日替わりアイテムショップ：毎日変わる6品（金貨・一部ダイヤ）。広告を見ると品ぞろえのランクが上がる
 */
import type { MaterialId } from './materials';
import type { Rarity } from './tanks';

export type ShopCurrency = 'gems' | 'coins';
export type ShopBag = Partial<Record<MaterialId, number>> & { coins?: number; gems?: number };

/** 広告でダイヤ */
export const AD_GEMS = { amount: 500, perDay: 2 } as const;

/** 勝ったあとに広告を見ると、その戦闘の金貨と素材をもう一度もらえる（報酬2倍）。1日の回数。DECISIONS 416 */
export const AD_DOUBLE = { perDay: 5 } as const;

/** ダイヤの購入（課金の商品。productId はストアの商品 ID にそのまま使う） */
export interface GemProduct {
  id: string;
  name: string;
  gems: number;
  /** おまけのダイヤ */
  bonus: number;
  /** 表示する値段（円） */
  yen: number;
}
export const GEM_PRODUCTS: readonly GemProduct[] = [
  { id: 'gems_120', name: 'ダイヤの粒', gems: 1000, bonus: 0, yen: 120 },
  { id: 'gems_650', name: 'ダイヤの小袋', gems: 6700, bonus: 300, yen: 800 },
  { id: 'gems_1400', name: 'ダイヤの宝箱', gems: 13300, bonus: 1700, yen: 1600 },
  { id: 'gems_3800', name: 'ダイヤの山', gems: 33300, bonus: 6700, yen: 4000 },
];
/**
 * スターターパック（DECISIONS 421）：¥100・1つのセーブで1回だけ（買ったらショップから消える）。
 * ストアでは消耗型。買ったかどうかはゲーム側（ShopState.starter）で覚える。ダイヤはすべて有償として数える
 */
export const STARTER_PACK = {
  id: 'starter_pack',
  name: 'スターターパック',
  yen: 100,
  gems: 3000,
  /** SSR確定召喚券 */
  ssrTickets: 1,
  items: { book_l: 3, book_m: 6, stone: 20, coins: 5000 } as ShopBag,
} as const;
/** ストアで売る商品の ID（ダイヤ4つとスターターパック） */
export const STORE_PRODUCT_IDS: readonly string[] = [...GEM_PRODUCTS.map((p) => p.id), STARTER_PACK.id];
/** 表示用の名前と値段（円） */
export function storeItem(id: string): { name: string; yen: number } | null {
  if (id === STARTER_PACK.id) return { name: STARTER_PACK.name, yen: STARTER_PACK.yen };
  const p = GEM_PRODUCTS.find((q) => q.id === id);
  return p ? { name: p.name, yen: p.yen } : null;
}

/** それぞれの商品をはじめて買うと、ダイヤが2倍 */
export const FIRST_BUY_MULT = 2;

/** 強化パック（ダイヤで買う） */
export interface PackDef {
  id: string;
  name: string;
  desc: string;
  price: number;
  perDay: number;
  items: ShopBag;
}
export const PACKS: readonly PackDef[] = [
  { id: 'pack_books', name: '経験の書パック', desc: 'レベル上げに', price: 150, perDay: 3, items: { book_s: 10, book_m: 5 } },
  { id: 'pack_hero', name: '英雄の書パック', desc: '一気にレベル上げ', price: 400, perDay: 2, items: { book_l: 3, book_m: 6 } },
  { id: 'pack_stone', name: '強化石パック', desc: '装備の強化に', price: 200, perDay: 3, items: { stone: 20, coins: 1000 } },
  { id: 'pack_gem', name: '輝石パック', desc: '+6 からの強化に', price: 350, perDay: 2, items: { gem: 8, stone: 10 } },
  { id: 'pack_coins', name: '金貨の袋', desc: '強化の費用に', price: 120, perDay: 3, items: { coins: 3000 } },
];

/** 日替わりアイテムショップ */
export const DAILY = {
  slots: 6,
  /** 広告で品ぞろえのランクを上げられる回数（1日。ランクは 0〜maxGrade） */
  maxGrade: 2,
  gradeName: ['ふつう', '上等', '極上'] as const,
  /** 装備品のレアリティの出やすさ（ランクごと） */
  gearWeights: [
    { R: 70, SR: 27, SSR: 3 },
    { R: 25, SR: 55, SSR: 20 },
    { R: 0, SR: 55, SSR: 45 },
  ] as Record<Rarity, number>[],
  gearPrice: { R: 300, SR: 900, SSR: 2400 } as Record<Rarity, number>,
  /** ショップの装備の装備レベル（DECISIONS 308） */
  gearLv: 2,
  /** 素材のまとめ売り：ランクごとの数と、1つの値段（金貨） */
  materials: [
    { id: 'book_s', n: [6, 10, 15], unit: 30 },
    { id: 'book_m', n: [2, 4, 6], unit: 110 },
    { id: 'book_l', n: [1, 2, 3], unit: 420 },
    { id: 'stone', n: [6, 10, 16], unit: 50 },
    { id: 'gem', n: [2, 3, 5], unit: 180 },
  ] as { id: MaterialId; n: number[]; unit: number }[],
  /** ランクが上がるほど安く（1割ずつ） */
  discount: 0.1,
  /** 最後の1枠はダイヤで買う特売（英雄の書）：ランクごとの数と値段 */
  special: { id: 'book_l' as MaterialId, n: [3, 5, 8], gems: [100, 140, 180] },
} as const;
