import type { Rng } from '../core/rng';
import { settlePaidGems } from './shop';
import { FEATURED, GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import { PILOT_LIST } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { HERO_LIST } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { addGear, addUnit, soulCount } from './collection';
import { noteDaily } from './daily';
import { addShards, overflowShards } from './orb';
import type { GearItem } from './gear';
import type { SaveData } from './collection';

export interface PullResult {
  banner: BannerId;
  id: TankId | PilotId;
  rarity: Rarity;
  isNew: boolean;
  /** 重複時：限界突破後の段階（0〜4）。上限超過なら null */
  limitBreak: number | null;
  refund: number;
  pity: boolean; // 天井で確定した
  /** 引いた後の同じ物の所持数 */
  owned?: number;
  /** 同じ英雄の魂を1個受け取った時点の所持数。10連内でも順に記録する。 */
  soulTotal?: number;
  /** 装備品：引いた個体 */
  gear?: GearItem;
  /** 育て切ったキャラが出て、手持ちに増やさずにオーブの欠片に変えた数（DECISIONS 419） */
  orbShards?: number;
}

export function poolOf(banner: BannerId): { id: TankId | PilotId; rarity: Rarity }[] {
  return banner === 'pilot' ? PILOT_LIST.map((p) => ({ id: p.id, rarity: p.rarity })) : HERO_LIST.map((t) => ({ id: t.id, rarity: t.rarity }));
}

function rollRarity(rng: Rng, minSR: boolean): Rarity {
  const r = rng.next();
  if (r < GACHA.rates.SSR) return 'SSR';
  if (minSR) return 'SR';
  if (r < GACHA.rates.SSR + GACHA.rates.SR) return 'SR';
  return 'R';
}

/**
 * ガチャを引く（所持データを更新する）。乱数は注入するため決定論的にテスト可能。
 * @returns 結果。ダイヤ不足なら null
 */
/** 召喚1回・10連のダイヤ（テスト用の無料召喚なら 0。DECISIONS 304） */
export function pullCost(count: 1 | 10): number {
  if (GACHA.freePulls) return 0;
  return count === 10 ? GACHA.costTen : GACHA.costSingle * count;
}

export function pull(save: SaveData, banner: BannerId, count: 1 | 10, rng: Rng): PullResult[] | null {
  const cost = pullCost(count);
  if (save.gems < cost) return null;
  save.gems -= cost;
  settlePaidGems(save);
  noteDaily(save, 'pull', count);
  const results: PullResult[] = [];
  for (let i = 0; i < count; i++) {
    const pityHit = save.pity[banner] + 1 >= GACHA.pity;
    const guaranteeSR = count === 10 && GACHA.tenGuaranteeSR && i === count - 1 && !results.some((r) => r.rarity !== 'R');
    const rarity: Rarity = pityHit ? 'SSR' : rollRarity(rng, guaranteeSR);
    results.push(rollOne(save, banner, rarity, pityHit, rng));
  }
  return results;
}

/** 1回分を引く（レアリティは決めてから渡す。DECISIONS 421 で券からも使うため分けた） */
function rollOne(save: SaveData, banner: BannerId, rarityIn: Rarity, pityHit: boolean, rng: Rng, countPity = true): PullResult {
  let rarity = rarityIn;
  const pool = poolOf(banner);
  // 装備：種類はどれでも同じ確率。レアリティはその個体の強さ（追加効果の数と数値）で表す
  const candidates = banner === 'pilot' ? pool : pool.filter((p) => p.rarity === rarity);
  if (candidates.length === 0) rarity = 'R';
  // 目玉：SSR のときは半分の確率で目玉の3体から
  // 自分で選んだピックアップ：同じレアリティなら半分の確率でそのキャラ（DECISIONS 329）。外れたら今までどおり（SSR は目玉の抽選へ）
  const pick = banner === 'tank' ? candidates.find((p) => p.id === save.pickup) : undefined;
  const featured = banner === 'tank' && rarity === 'SSR' ? candidates.filter((p) => FEATURED.includes(p.id as TankId)) : [];
  const item = pick && rng.next() < GACHA.pickupShare ? pick : featured.length && rng.next() < GACHA.featuredShare ? rng.pick(featured) : rng.pick(candidates.length ? candidates : pool.filter((p) => p.rarity === 'R'));
  if (countPity) save.pity[banner] = rarity === 'SSR' ? 0 : save.pity[banner] + 1;
  save.totalPulls++;
  // 英雄は1人。2回目からはその英雄の魂。赤★6の自動変換は設定に従う
  if (banner === 'tank') {
    const prev = save.tanks[item.id as TankId] ?? 0;
    // 赤★6まで育て切ったキャラは、手持ちに増やさずにオーブの欠片へ（DECISIONS 419）
    const shards = overflowShards(save, item.id as TankId);
    if (shards > 0) {
      addShards(save, shards);
      return { banner, id: item.id, rarity: item.rarity, isNew: false, limitBreak: null, refund: 0, pity: pityHit, owned: prev, orbShards: shards };
    }
    const hero = addUnit(save, item.id as TankId);
    return { banner, id: item.id, rarity: item.rarity, isNew: prev === 0, limitBreak: null, refund: 0, pity: pityHit,
      owned: 1, ...(prev ? { soulTotal: soulCount(save, hero.tank) } : {}) };
  }
  // 装備品：1つずつ数値と追加効果が違う個体として増える（同じ物でも厳選できる）
  const prev = save.pilots[item.id as PilotId] ?? 0;
  const gear = addGear(save, item.id as PilotId, rng, rarity);
  return { banner, id: item.id, rarity, isNew: prev === 0, limitBreak: null, refund: 0, pity: pityHit, owned: prev + 1, gear };
}

/** SSR確定召喚券で1回引く（英雄。ダイヤも天井の数も使わない。ピックアップ・目玉は効く）。券が無ければ null */
export function pullWithTicket(save: SaveData, rng: Rng): PullResult | null {
  if ((save.ssrTickets ?? 0) <= 0) return null;
  save.ssrTickets = (save.ssrTickets ?? 0) - 1;
  if (save.ssrTickets <= 0) delete save.ssrTickets;
  noteDaily(save, 'pull');
  return rollOne(save, 'tank', 'SSR', false, rng, false);
}

/** ピックアップを選ぶ（null で外す）。手に入る英雄だけ（DECISIONS 329） */
export function setPickup(save: SaveData, id: TankId | null): boolean {
  if (id === null) {
    save.pickup = undefined;
    return true;
  }
  if (!HERO_LIST.some((t) => t.id === id)) return false;
  save.pickup = id;
  return true;
}
