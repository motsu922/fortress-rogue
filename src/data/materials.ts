/**
 * 強化の素材（戦闘で手に入り、使うとなくなる）。DECISIONS 174。
 *  - 書：英雄に経験値を与える（今の最大レベルで止まる）
 *  - 強化石・輝石：装備品の強化値（+1〜+10）を上げる（+6からは輝石も要る）
 * 値を変えるだけで調整できる（データ駆動）。
 */
import type { Difficulty } from '../core/types';

export type MaterialId = 'book_s' | 'book_m' | 'book_l' | 'stone' | 'gem';

export interface MaterialDef {
  id: MaterialId;
  name: string;
  desc: string;
  /** 書：与える経験値 */
  xp?: number;
  /** 表示の色（アイコン） */
  color: number;
  kind: 'book' | 'stone';
}

export const MATERIALS: Record<MaterialId, MaterialDef> = {
  book_s: { id: 'book_s', name: '見習いの書', desc: '英雄の経験値 +80', xp: 80, color: 0x5fb0ff, kind: 'book' },
  book_m: { id: 'book_m', name: '冒険の書', desc: '英雄の経験値 +300', xp: 300, color: 0xb070ff, kind: 'book' },
  book_l: { id: 'book_l', name: '英雄の書', desc: '英雄の経験値 +1200', xp: 1200, color: 0xffb020, kind: 'book' },
  stone: { id: 'stone', name: '強化石', desc: '装備品の強化に使う', color: 0x9fd0e0, kind: 'stone' },
  gem: { id: 'gem', name: '輝石', desc: '装備品の +6 以上の強化に使う', color: 0xff6fb0, kind: 'stone' },
};
export const MATERIAL_LIST: MaterialDef[] = Object.values(MATERIALS);
export const BOOKS: MaterialId[] = ['book_s', 'book_m', 'book_l'];

/** 戦闘で手に入る素材（ResultScene で受け取る。乱数は戦闘の種から） */
export const MATERIAL_DROP = {
  /** 勝ったときに必ずもらえる分 */
  win: {
    easy: { book_s: 2, stone: 2 },
    normal: { book_s: 2, book_m: 1, stone: 3 },
    hard: { book_s: 1, book_m: 2, stone: 4, gem: 1 },
  } as Record<Difficulty, Partial<Record<MaterialId, number>>>,
  /** 負けたとき（少しだけ） */
  lose: { book_s: 1, stone: 1 } as Partial<Record<MaterialId, number>>,
  /** 敵を1体倒すごとの確率 */
  perKill: { book_s: 0.35, stone: 0.5, book_m: 0.08, gem: 0.04 } as Partial<Record<MaterialId, number>>,
  /** 強敵（ライバル冒険者入り）に勝ったときの追加 */
  elite: { book_m: 2, stone: 3, gem: 1 } as Partial<Record<MaterialId, number>>,
  /** ボスに勝ったときの追加 */
  boss: { book_l: 1, book_m: 2, stone: 5, gem: 3 } as Partial<Record<MaterialId, number>>,
};

/**
 * 装備品の強化：+N の効果は 主効果 ×(1 + mainPerPlus·N)、追加効果 ×(1 + subPerPlus·N)。
 * +p → +p+1 の費用：強化石 stoneBase + p、輝石（+6から）p - 4、金貨 coinPerPlus ×(p+1)。
 */
export const GEAR_ENHANCE = {
  max: 10,
  mainPerPlus: 0.06,
  /** オプションも主効果と同じだけ伸びる（DECISIONS 325） */
  subPerPlus: 0.06,
  stoneBase: 1,
  gemFrom: 5,
  coinPerPlus: 40,
  /** 売ったときに戻る強化石の割合 */
  refund: 0.5,
};
