/**
 * 遠征の踏破の報酬（DECISIONS 473）：目玉の伝説の装備・踏破の宝箱・連続踏破・今日の初踏破。
 * 純粋関数とシード付き乱数だけで作る（同じ遠征・同じ記録なら同じ結果。結果の画面を開き直しても変わらない）。
 */
import { Rng } from '../core/rng';
import { CHEST_TIERS, EXPEDITION_REWARDS } from '../data/expeditionRewards';
import type { ChestContents, ChestTier } from '../data/expeditionRewards';
import { GEAR_MAX_LV } from '../data/gear';
import { GEAR_SLOTS, LEGEND_LIST, gearKindsOf } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { addGear, addMaterials } from './collection';
import type { SaveData } from './collection';
import { dropLevel } from './drops';
import type { GearItem } from './gear';

/** 遠征の報酬の記録（保存データ） */
export interface ExpeditionRewardState {
  /** 倒れず・撤退せずに続けた踏破の数 */
  streak: number;
  /** 目玉の伝説の装備が続けて外れた踏破の数（天井） */
  legendMiss: number;
  /** 最後に「今日の初踏破」を受け取った日（todayKey） */
  firstClearDay?: string;
}

export const freshRewardState = (): ExpeditionRewardState => ({ streak: 0, legendMiss: 0 });

export function sanitizeRewardState(raw: unknown): ExpeditionRewardState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<ExpeditionRewardState>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  return { streak: n(r.streak), legendMiss: n(r.legendMiss), ...(typeof r.firstClearDay === 'string' ? { firstClearDay: r.firstClearDay } : {}) };
}

/** この遠征の目玉の伝説の装備（地図の種で決まる。出発前に見せる） */
export function featuredLegend(seed: number): PilotId {
  const rng = new Rng(((seed >>> 0) ^ 0x1e6e9d) >>> 0);
  return LEGEND_LIST[rng.int(0, LEGEND_LIST.length - 1)].id;
}

/** 目玉の伝説の装備：踏破で手に入る確率と、天井で確定か */
export function legendOdds(state: ExpeditionRewardState): { chance: number; guaranteed: boolean; untilPity: number } {
  const L = EXPEDITION_REWARDS.legend;
  const guaranteed = state.legendMiss >= L.pity;
  return { chance: guaranteed ? 1 : L.chance, guaranteed, untilPity: Math.max(0, L.pity - state.legendMiss) };
}

/** 踏破の宝箱の確率（深度と連続踏破で金・虹が出やすくなる。銅は残り） */
export function chestOdds(depth: number, streak: number): Record<ChestTier, number> {
  const C = EXPEDITION_REWARDS.chest;
  const d = Math.max(0, depth - 1);
  const s = Math.max(0, Math.min(C.streakMax, streak));
  const gold = Math.min(C.depthCap.gold, C.base.gold + C.perDepth.gold * d) + C.perStreak.gold * s;
  const rainbow = Math.min(C.depthCap.rainbow, C.base.rainbow + C.perDepth.rainbow * d) + C.perStreak.rainbow * s;
  const silver = C.base.silver;
  return { bronze: Math.max(0, 1 - silver - gold - rainbow), silver, gold, rainbow };
}

export interface ClearReward {
  tier: ChestTier;
  contents: ChestContents;
  /** 当たった伝説の装備（外れは null） */
  legend: PilotId | null;
  /** 天井で確定した */
  pity: boolean;
  /** 今日の初踏破のおまけ（ダイヤ。初踏破でなければ 0） */
  firstClearGems: number;
  /** 宝箱の分も含めたダイヤの合計（踏破の報酬は別） */
  gems: number;
}

/** 踏破の報酬を決める。day は todayKey（今日の初踏破の判定） */
export function rollClearReward(seed: number, depth: number, state: ExpeditionRewardState, day: string): ClearReward {
  const R = EXPEDITION_REWARDS;
  const rng = new Rng(((seed >>> 0) ^ Math.imul(depth + 1, 0x27d4eb2d) ^ 0xc1ea7) >>> 0);
  const odds = chestOdds(depth, state.streak);
  const r = rng.next();
  let acc = 0;
  let tier: ChestTier = 'bronze';
  for (const t of [...CHEST_TIERS].reverse()) {
    acc += odds[t];
    if (r < acc) {
      tier = t;
      break;
    }
  }
  const first = state.firstClearDay !== day;
  if (first && CHEST_TIERS.indexOf(tier) < CHEST_TIERS.indexOf(R.firstClearToday.minTier)) tier = R.firstClearToday.minTier;
  const lo = legendOdds(state);
  const hit = lo.guaranteed || rng.next() < lo.chance;
  const contents = R.chest.contents[tier];
  const firstClearGems = first ? R.firstClearToday.gems : 0;
  return { tier, contents, legend: hit ? featuredLegend(seed) : null, pity: lo.guaranteed, firstClearGems, gems: (contents.gems ?? 0) + firstClearGems };
}

/** 遠征を終えたあとの記録（踏破なら連続を伸ばし、伝説の天井を進める。倒れた・撤退は連続が0に戻る） */
export function nextRewardState(state: ExpeditionRewardState, win: boolean, reward: ClearReward | null, day: string): ExpeditionRewardState {
  if (!win || !reward) return { ...state, streak: 0 };
  return {
    streak: state.streak + 1,
    legendMiss: reward.legend ? 0 : state.legendMiss + 1,
    firstClearDay: reward.firstClearGems > 0 ? day : state.firstClearDay,
  };
}

/** 宝箱の装備の装備レベル（遠征の深度で決まる。虹は +1） */
export function chestGearLv(depth: number, lvAdd = 0): number {
  return Math.min(GEAR_MAX_LV, dropLevel({ difficulty: 'normal', expeditionDepth: depth }) + lvAdd);
}

/** 踏破の報酬を保存データへ入れる（金貨・素材・装備・ダイヤ）。入れた装備を返す */
export function grantClearReward(save: SaveData, seed: number, depth: number, reward: ClearReward): { gear: GearItem[]; legend: GearItem | null } {
  const c = reward.contents;
  save.coins += c.coins;
  save.gems += reward.gems;
  addMaterials(save, c.materials);
  const rng = new Rng(((seed >>> 0) ^ 0x6ea4c4e5) >>> 0);
  const gear: GearItem[] = [];
  const lv = chestGearLv(depth, c.gear.lvAdd);
  for (let i = 0; i < c.gear.count; i++) {
    const kinds = gearKindsOf(GEAR_SLOTS[rng.int(0, GEAR_SLOTS.length - 1)]);
    gear.push(addGear(save, kinds[rng.int(0, kinds.length - 1)].id, rng, c.gear.rarity, lv));
  }
  const legend = reward.legend ? addGear(save, reward.legend, rng, 'SSR', Math.min(GEAR_MAX_LV, dropLevel({ difficulty: 'normal', expeditionDepth: depth }, true))) : null;
  return { gear, legend };
}
