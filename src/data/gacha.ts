import type { Rarity, TankId } from './tanks';

export type BannerId = 'pilot' | 'tank';

/** ガチャ設定（データ駆動。値を変えるだけで調整可能） */
export const GACHA = {
  costSingle: 100,
  costTen: 900,
  rates: { SSR: 0.05, SR: 0.2, R: 0.75 } as Record<Rarity, number>,
  /** 10連の最後の1枠は SR 以上確定 */
  tenGuaranteeSR: true,
  /** この回数 SSR が出なければ次は SSR 確定（天井） */
  pity: 60,
  /** 限界突破の上限を超えた重複のコア変換量 */
  duplicateRefund: { R: 20, SR: 60, SSR: 200 } as Record<Rarity, number>,
  /** 初期所持：ダイヤ（召喚に使う）と金貨（強化に使う）。DECISIONS 175 */
  startGems: 3000,
  startCoins: 500,
  /** お試し：すべてのキャラクター（ガチャ限定も）を初めから使える（調整中の確認用。false でガチャで集める遊び方に戻る） */
  unlockAllHeroes: false,
  /** テスト用：召喚をダイヤなしで何回でも引ける（ダイヤは減らない。公開前に false。npm run release:check で分かる）。DECISIONS 304 */
  freePulls: false,
  /** 目玉（ピックアップ）：SSR が出たとき、この割合で目玉の3体のどれかになる（DECISIONS 168） */
  featuredShare: 0.5,
  /** 自分で選んだピックアップ：そのキャラと同じレアリティが出たとき、この割合でそのキャラになる（DECISIONS 329） */
  pickupShare: 0.5,
};

/** 今の召喚の目玉キャラ（召喚画面に立ち絵と性能を大きく出す） */
// 練り直し中のキャラは外した（DECISIONS 359）
export const FEATURED: TankId[] = ['storm_dragoon', 'marionetta', 'harmonia'];

/**
 * ダイヤ（召喚の通貨）の入手。主な入り口は遠征の踏破（1周でおよそ10連1回）。自由戦闘は勝ったときに少し。DECISIONS 175。
 */
export const GEMS = {
  /** 自由戦闘の勝利（難易度の倍率は REWARDS.difficultyMult） */
  battleWin: 30,
  /** 遠征の踏破：深度1で900（10連1回）、深いほど +150 */
  expeditionClear: { base: 900, perDepth: 150 },
  /** 遠征で倒れたとき：踏破の報酬 × この割合 × 進んだ階の割合 */
  expeditionDefeatShare: 0.3,
};

/** 戦闘報酬（金貨。自由戦闘のみ。練習モードと遠征は別。遠征1周（≒10連1回）のおよそ 1/3 が1勝の目安。DECISIONS 171） */
export const REWARDS = {
  victory: 90,
  defeat: 25,
  difficultyMult: { easy: 1, normal: 1.5, hard: 2.2 },
  perEnemyExtra: 0.5, // 敵が2体なら +50%
  perPerfect: 8,
  perKill: 15,
};

export const BANNERS: Record<BannerId, { name: string; nameEn: string; description: string }> = {
  pilot: { name: '装備の宝箱', nameEn: 'TREASURE CHEST', description: 'キャラクターに装備させ、基礎ステータスと性能を引き上げる装備品を手に入れる。' },
  tank: { name: '英雄召喚', nameEn: 'HERO SUMMON', description: '新たな英雄を仲間に呼ぶ。上位職は見た目も技も異なる。' },
};
