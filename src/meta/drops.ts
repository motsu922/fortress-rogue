/**
 * 装備品のドロップ：敵を倒すと確率で装備を落とす（ガチャの「装備の宝箱」の代わり）。
 * 乱数は戦闘の種と倒した敵の番号から作るので、同じ戦闘なら同じ物が落ちる（決定論的）。
 */
import { Rng } from '../core/rng';
import type { Difficulty } from '../core/types';
import { GEAR_SLOTS, gearKindsOf } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import type { Rarity } from '../data/tanks';
import { addGear } from './collection';
import type { SaveData } from './collection';
import type { GearItem } from './gear';

/** 落とす確率とレアリティの割合（データ駆動。値を変えるだけで調整できる） */
export const GEAR_DROP = {
  /** 1体倒すごとに装備を落とす確率 */
  chance: { easy: 0.3, normal: 0.35, hard: 0.45 } as Record<Difficulty, number>,
  /** 落ちた装備のレアリティ（残りは R） */
  rates: {
    easy: { SSR: 0.03, SR: 0.17 },
    normal: { SSR: 0.05, SR: 0.22 },
    hard: { SSR: 0.08, SR: 0.3 },
  } as Record<Difficulty, { SSR: number; SR: number }>,
  /** ボスは必ず落とし、SR 以上。SSR の割合 */
  boss: { ssr: 0.35 },
};

export interface GearDrop {
  id: PilotId;
  rarity: Rarity;
  /** 落とした敵（戦闘の中の番号）と、落ちた場所 */
  unitId: number;
  x: number;
  y: number;
}

/** 倒した敵が装備を落とすか（落とさなければ null） */
export function rollDrop(battleSeed: number, unitId: number, difficulty: Difficulty, boss: boolean, x: number, y: number): GearDrop | null {
  const rng = new Rng(((battleSeed >>> 0) ^ Math.imul(unitId + 1, 0x9e3779b1) ^ 0xd209) >>> 0);
  if (!boss && rng.next() >= GEAR_DROP.chance[difficulty]) return null;
  const r = rng.next();
  let rarity: Rarity;
  if (boss) rarity = r < GEAR_DROP.boss.ssr ? 'SSR' : 'SR';
  else {
    const rt = GEAR_DROP.rates[difficulty];
    rarity = r < rt.SSR ? 'SSR' : r < rt.SSR + rt.SR ? 'SR' : 'R';
  }
  // 部位（武器・防具・装飾品）を同じ割合で選んでから、その部位の種類を選ぶ（DECISIONS 306）
  const kinds = gearKindsOf(GEAR_SLOTS[rng.int(0, GEAR_SLOTS.length - 1)]);
  const id = kinds[rng.int(0, kinds.length - 1)].id;
  return { id, rarity, unitId, x, y };
}

/** 拾った装備を所持品に加える（数値・追加効果はレアリティの幅で決まる） */
export function claimDrops(save: SaveData, battleSeed: number, drops: readonly GearDrop[]): GearItem[] {
  return drops.map((d) => addGear(save, d.id, new Rng(((battleSeed >>> 0) ^ Math.imul(d.unitId + 7, 0x85ebca6b)) >>> 0), d.rarity));
}

/** ドロップの光の柱の色（ディアブロ風：R 青・SR 紫・SSR 金） */
export const DROP_COLOR: Record<Rarity, number> = { R: 0x4aa8ff, SR: 0xc070ff, SSR: 0xffb020 };
