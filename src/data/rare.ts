/**
 * レア敵（DECISIONS 478）：宝晶トカゲ・蒼晶トカゲ・晶王竜。まれに戦場に出て、倒すと経験の書がどっさり。
 * 硬い殻で頭以外はほとんど効かず、しばらくすると逃げる（data/swarm.ts の rare）。数値はすべて**仮**（有輝さんの OK 待ち）。
 */
import type { MobKind } from './swarm';
import type { MaterialId } from './materials';

export const RARE = {
  /** 1回の戦闘に出る確率（ストーリー・遠征・自由な戦闘。対戦・週替わり・練習には出ない）。上の段から順に判定 */
  chance: { crystal_king: 0.003, azure_lizard: 0.015, gem_lizard: 0.05 } as Partial<Record<MobKind, number>>,
  /** 倒したときのごほうび（普通の戦闘の書のおよそ 10倍・30倍・100倍） */
  reward: {
    gem_lizard: { book_m: 3, book_s: 4 },
    azure_lizard: { book_m: 6, book_l: 2, stone: 8 },
    crystal_king: { book_l: 10, book_m: 10, gem: 5 },
  } as Partial<Record<MobKind, Partial<Record<MaterialId, number>>>>,
};

/** この戦闘にレア敵が出るか（戦闘の種から決まる。同じ種なら同じ） */
export function rollRare(seed: number): MobKind | null {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  const r = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  let acc = 0;
  for (const [k, p] of Object.entries(RARE.chance) as [MobKind, number][]) {
    acc += p;
    if (r < acc) return k;
  }
  return null;
}

/** 倒したレア敵のごほうびを足し合わせる */
export function rareLoot(killed: readonly MobKind[]): Partial<Record<MaterialId, number>> {
  const out: Partial<Record<MaterialId, number>> = {};
  for (const k of killed) for (const [m, n] of Object.entries(RARE.reward[k] ?? {}) as [MaterialId, number][]) out[m] = (out[m] ?? 0) + n;
  return out;
}
