/**
 * 遠征の踏破の報酬（DECISIONS 473）：目玉の伝説の装備・踏破の宝箱（等級つき）・連続踏破・今日の初踏破。
 * 値を変えるだけで調整できる（データ駆動）。**仮の数値**（伝説の装備 15% は有輝さんの指定、ほかは案のまま OK）。
 * どれも遊んで手に入る物だけ。お金やダイヤで引き直す仕組みは付けない（有料のくじにしない）。
 */
import type { MaterialId } from './materials';
import type { Rarity } from './tanks';

export type ChestTier = 'bronze' | 'silver' | 'gold' | 'rainbow';
export const CHEST_TIERS: ChestTier[] = ['bronze', 'silver', 'gold', 'rainbow'];

export interface ChestContents {
  coins: number;
  gems?: number;
  materials: Partial<Record<MaterialId, number>>;
  /** 装備：レアリティと数。lvAdd は遠征の深度で決まる装備レベルに足す分 */
  gear: { rarity: Rarity; count: number; lvAdd?: number };
}

export const EXPEDITION_REWARDS = {
  /** 目玉の伝説の装備：遠征ごとに伝説の装備から1つ決まる（地図の種で決まる） */
  legend: {
    /** 踏破で手に入る確率 */
    chance: 0.15,
    /** この回数続けて外れたら、次の踏破は必ず手に入る（天井） */
    pity: 12,
  },
  chest: {
    /** 深度1・連続踏破0の確率（銅は残り） */
    base: { silver: 0.3, gold: 0.12, rainbow: 0.03 },
    /** 深度が1上がるごとに足す分（銅から移す） */
    perDepth: { gold: 0.01, rainbow: 0.005 },
    /** 深度で足す分の上限（基本の確率を含む） */
    depthCap: { gold: 0.2, rainbow: 0.08 },
    /** 連続踏破1回ごとに足す分（深度の上限とは別に足す） */
    perStreak: { gold: 0.02, rainbow: 0.01 },
    /** 連続踏破のボーナスが伸びる回数 */
    streakMax: 5,
    contents: {
      bronze: { coins: 2000, materials: { stone: 8, book_m: 3 }, gear: { rarity: 'SR', count: 1 } },
      silver: { coins: 4000, materials: { stone: 15, gem: 3, book_m: 5 }, gear: { rarity: 'SR', count: 1 } },
      gold: { coins: 7000, materials: { stone: 25, gem: 6, book_l: 2 }, gear: { rarity: 'SSR', count: 1 } },
      rainbow: { coins: 12000, gems: 500, materials: { gem: 15, book_l: 5 }, gear: { rarity: 'SSR', count: 2, lvAdd: 1 } },
    } as Record<ChestTier, ChestContents>,
  },
  /** その日はじめての踏破：ダイヤを足し、宝箱はこの等級以上 */
  firstClearToday: { gems: 500, minTier: 'silver' as ChestTier },
};

export const CHEST_NAME: Record<ChestTier, string> = { bronze: '銅の宝箱', silver: '銀の宝箱', gold: '金の宝箱', rainbow: '虹の宝箱' };
export const CHEST_COLOR: Record<ChestTier, number> = { bronze: 0xc8844a, silver: 0xd8e0ea, gold: 0xffd24a, rainbow: 0xff7ae0 };
