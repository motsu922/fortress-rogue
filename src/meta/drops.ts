/**
 * 装備品のドロップ：敵を倒すと確率で装備を落とす（ガチャの「装備の宝箱」の代わり）。
 * 乱数は戦闘の種と倒した敵の番号から作るので、同じ戦闘なら同じ物が落ちる（決定論的）。
 */
import { Rng } from '../core/rng';
import type { Difficulty } from '../core/types';
import { GEAR_SLOTS, LEGEND_LIST, gearKindsOf } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import type { Rarity } from '../data/tanks';
import { addGear } from './collection';
import type { SaveData } from './collection';
import type { GearItem } from './gear';
import { GEAR_MAX_LV } from '../data/gear';
import { chapterOf } from '../data/story';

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
  /** 伝説の装備（DECISIONS 316）：強い所のボスが落とす装備のうち、伝説の装備になる割合 */
  legend: 0.12,
};

/**
 * 伝説の装備が落ちる所か（DECISIONS 316）：ボスだけ。遠征の深度7以上・イベントの上級・ストーリー第2部。
 * 返り値は伝説の装備になる割合（落ちない所は 0）
 */
export function legendChance(c: DropContext, boss: boolean): number {
  if (!boss) return 0;
  const part = c.story ? (chapterOf(c.story.stageId)?.part ?? 1) : 0;
  const strong = (c.expeditionDepth ?? 0) >= 7 || (c.event?.tier ?? 0) >= 2 || part >= 2;
  return strong ? GEAR_DROP.legend : 0;
}

/**
 * 落ちる装備のレベル（DECISIONS 308）：遊ぶ所で決まる。ボスは +1（最大 5）。
 * ストーリー第1部 Lv1・第2部 Lv2／遠征 深度1〜3 Lv2・4〜6 Lv3・7〜 Lv4／イベント 初級 Lv2・中級 Lv3・上級 Lv4／
 * それ以外（対戦・自由な戦闘）は難しさ：やさしい Lv1・ふつう Lv2・難しい Lv3
 */
export const DROP_LV = {
  difficulty: { easy: 1, normal: 2, hard: 3 } as Record<Difficulty, number>,
  storyPart: [1, 2] as number[],
  expedition: [{ depth: 7, lv: 4 }, { depth: 4, lv: 3 }, { depth: 1, lv: 2 }],
  eventTier: [2, 3, 4] as number[],
  bossAdd: 1,
};
export interface DropContext {
  difficulty: Difficulty;
  story?: { stageId: string };
  expeditionDepth?: number;
  event?: { tier: number };
}
export function dropLevel(c: DropContext, boss = false): number {
  let lv = DROP_LV.difficulty[c.difficulty] ?? 1;
  if (c.story) {
    const part = chapterOf(c.story.stageId)?.part ?? 1;
    lv = DROP_LV.storyPart[Math.min(DROP_LV.storyPart.length, Math.max(1, part)) - 1];
  } else if (c.expeditionDepth !== undefined) {
    lv = DROP_LV.expedition.find((e) => c.expeditionDepth! >= e.depth)?.lv ?? 2;
  } else if (c.event) {
    lv = DROP_LV.eventTier[Math.max(0, Math.min(DROP_LV.eventTier.length - 1, c.event.tier))];
  }
  return Math.min(GEAR_MAX_LV, lv + (boss ? DROP_LV.bossAdd : 0));
}

export interface GearDrop {
  id: PilotId;
  rarity: Rarity;
  /** 装備レベル（1〜5） */
  lv: number;
  /** 伝説の装備（光の柱の色を変える） */
  legend?: boolean;
  /** 落とした敵（戦闘の中の番号）と、落ちた場所 */
  unitId: number;
  x: number;
  y: number;
}

/** 章ごとの通常装備の内訳と、ボス・ミミック枠のSSR率。後者は伝説の別抽選を除く（仮）。 */
export const STORY_GEAR = [
  { SR: 0.045, SSR: 0.005, bossSSR: 0.03 },
  { SR: 0.08,  SSR: 0.01,  bossSSR: 0.05 },
  { SR: 0.12,  SSR: 0.02,  bossSSR: 0.08 },
  { SR: 0.16,  SSR: 0.03,  bossSSR: 0.11 },
  { SR: 0.19,  SSR: 0.04,  bossSSR: 0.14 },
  { SR: 0.22,  SSR: 0.05,  bossSSR: 0.17 },
  { SR: 0.25,  SSR: 0.06,  bossSSR: 0.20 },
  { SR: 0.28,  SSR: 0.07,  bossSSR: 0.23 },
  { SR: 0.30,  SSR: 0.08,  bossSSR: 0.26 },
  { SR: 0.32,  SSR: 0.10,  bossSSR: 0.30 },
  { SR: 0.34,  SSR: 0.12,  bossSSR: 0.35 },
  { SR: 0.36,  SSR: 0.14,  bossSSR: 0.40 },
] as const;

/** 周回時も遊んだ章で決まる。物語以外は難易度別の従来の抽選を使う。 */
export function storyGearRates(stageId: string) {
  const chapter = chapterOf(stageId);
  return chapter && STORY_GEAR[Math.min(chapter.id, STORY_GEAR.length) - 1];
}

/** 倒した敵が装備を落とすか（落とさなければ null） */
export function rollDrop(battleSeed: number, unitId: number, difficulty: Difficulty, boss: boolean, x: number, y: number, lv: number = DROP_LV.difficulty[difficulty], legend = 0, storyId?: string, multiplier = 1): GearDrop | null {
  const rng = new Rng(((battleSeed >>> 0) ^ Math.imul(unitId + 1, 0x9e3779b1) ^ 0xd209) >>> 0);
  if (!boss && rng.next() >= Math.min(1, GEAR_DROP.chance[difficulty] * multiplier)) return null;
  const r = rng.next();
  const rates = storyId ? storyGearRates(storyId) : undefined;
  let rarity: Rarity;
  if (boss) rarity = r < (rates?.bossSSR ?? GEAR_DROP.boss.ssr) ? 'SSR' : 'SR';
  else {
    const rt = rates ?? GEAR_DROP.rates[difficulty];
    rarity = r < rt.SSR ? 'SSR' : r < rt.SSR + rt.SR ? 'SR' : 'R';
  }
  // 部位（武器・防具・装飾品）を同じ割合で選んでから、その部位の種類を選ぶ（DECISIONS 306）
  const kinds = gearKindsOf(GEAR_SLOTS[rng.int(0, GEAR_SLOTS.length - 1)]);
  const id = kinds[rng.int(0, kinds.length - 1)].id;
  // 伝説の装備（強い所のボスだけ。いつも SSR。DECISIONS 316）。くじは後ろに足すので、今までの落ち方は変わらない
  if (legend > 0 && rng.next() < legend) return { id: LEGEND_LIST[rng.int(0, LEGEND_LIST.length - 1)].id, rarity: 'SSR', lv, unitId, x, y, legend: true };
  return { id, rarity, lv, unitId, x, y };
}

/** 拾った装備を所持品に加える（レアリティに入るまでくじを引き直す。装備レベルは落ちた所の物） */
export function claimDrops(save: SaveData, battleSeed: number, drops: readonly GearDrop[]): GearItem[] {
  return drops.map((d) => addGear(save, d.id, new Rng(((battleSeed >>> 0) ^ Math.imul(d.unitId + 7, 0x85ebca6b)) >>> 0), d.rarity, d.lv ?? 1));
}

/** ドロップの光の柱の色（ディアブロ風：R 青・SR 紫・SSR 金） */
export const DROP_COLOR: Record<Rarity, number> = { R: 0x4aa8ff, SR: 0xc070ff, SSR: 0xffb020 };
/** 伝説の装備の光の柱（赤い金） */
export const LEGEND_COLOR = 0xff5a30;
