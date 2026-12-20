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
  /** 物語の書だけ部ごとに調整。第4部以降は通常どおり。石の数は難易度どおり（仮） */
  storyBooks: [
    { win: { book_s: 1 }, boss: { book_m: 1 }, perKillM: 0 },
    { win: { book_s: 2 }, boss: { book_m: 2 }, perKillM: 0.04 },
    { win: { book_s: 1, book_m: 1 }, boss: { book_l: 1 }, perKillM: 0.08 },
  ] satisfies { win: Partial<Record<MaterialId, number>>; boss: Partial<Record<MaterialId, number>>; perKillM: number }[],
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
 * 装備品の強化：+1 ごとに決まった量を足す（絶対値。DECISIONS 331）。
 * 足す量は「Lv1 の幅の最高値 × 比率」をきりのいい数に丸めたもの（% は 0.5% 刻み、整数はそのまま、倍率は 0.01 刻み）。
 * 主効果 mainStep・基礎性能 baseStep。オプションは主効果の量 × subStep（半分）。装備レベルや個体差によらず同じ量。
 * +p → +p+1 の費用：強化石 stoneBase + p、輝石（+6から）p - 4、金貨 coinPerPlus ×(p+1)。
 */
export const GEAR_ENHANCE = {
  max: 10,
  /** 主効果：+1 ごとに Lv1 最高値の 20%（例：攻撃力 +2%・移動 +5%） */
  mainStep: 0.2,
  /** オプション：主効果の強化の量の何倍か（半分。例：攻撃力 +1%。DECISIONS 332） */
  subStep: 0.5,
  /** 基礎性能（武器の攻撃力・防具の防御力）：+1 ごとに Lv1 の値の 1/3（+1%） */
  baseStep: 1 / 3,
  stoneBase: 1,
  gemFrom: 5,
  coinPerPlus: 40,
  /** 売ったときに戻る強化石の割合 */
  refund: 0.5,
};
