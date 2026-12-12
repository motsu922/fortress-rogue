/**
 * オーブの欠片・オーブ・覚醒石・錬成石（DECISIONS 419）。Phaser に依存しない。
 */
import type { Rng } from '../core/rng';
import { ORB } from '../data/orb';
import type { OrbState } from '../data/orb';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { STAR_MAX, inTeam, initialStars, syncOwned } from './collection';
import type { HeroUnit, SaveData } from './collection';
import { rerollGearContent } from './gear';
import type { GearItem } from './gear';

export function orbOf(save: SaveData): OrbState {
  save.orb ??= { shards: 0, orbs: 0, awaken: 0, reforge: 0 };
  return save.orb;
}

/** 溢れたキャラを欠片に変えるか（設定。はじめは入） */
export const orbAutoOn = (save: SaveData): boolean => !save.orb?.off;
export function setOrbAuto(save: SaveData, on: boolean): void {
  const s = orbOf(save);
  if (on) delete s.off;
  else s.off = true;
}

/** そのキャラを赤★6（星の上限）まで育て切った個体がいるか */
export function isMaxed(save: SaveData, tank: TankId): boolean {
  return save.units.some((u) => u.tank === tank && u.stars >= STAR_MAX);
}

/** 召喚で出たキャラが溢れていれば、もらえる欠片の数（溢れていない・設定で切っていれば 0） */
export function overflowShards(save: SaveData, tank: TankId): number {
  if (!orbAutoOn(save) || !isMaxed(save, tank)) return 0;
  return ORB.shards[TANKS[tank].rarity] ?? 0;
}

export function addShards(save: SaveData, n: number): void {
  if (n > 0) orbOf(save).shards += n;
}

/** 手を付けていない個体（入手したときの星・経験値0・スキル未振り・編成に入っていない） */
function untouched(save: SaveData, u: HeroUnit): boolean {
  return u.stars === initialStars(u.tank) && u.xp === 0 && Object.keys(u.skills).length === 0 && inTeam(save, u.uid) < 0;
}

/**
 * 前からいた溢れたキャラを一度だけ欠片に変える（起動時）。
 * 育て切ったキャラの、手を付けていない同名だけ。育てた個体・編成中の個体は残す。
 * @returns 変えた体数と欠片（変える物が無ければ null）
 */
export function convertSpares(save: SaveData): { units: number; shards: number } | null {
  const s = orbOf(save);
  if (s.migrated) return null;
  s.migrated = true;
  if (s.off) return null;
  const gone = save.units.filter((u) => isMaxed(save, u.tank) && untouched(save, u));
  if (!gone.length) return null;
  const ids = new Set(gone.map((u) => u.uid));
  const shards = gone.reduce((a, u) => a + (ORB.shards[TANKS[u.tank].rarity] ?? 0), 0);
  save.units = save.units.filter((u) => !ids.has(u.uid));
  if (save.autoUnits) save.autoUnits = save.autoUnits.filter((uid) => !ids.has(uid));
  syncOwned(save);
  s.shards += shards;
  s.notice = { units: gone.length, shards };
  return s.notice;
}

/** 欠片をオーブにする（作れる数だけ。count 省略で全部）。作った数 */
export function makeOrbs(save: SaveData, count?: number): number {
  const s = orbOf(save);
  const n = Math.min(Math.floor(s.shards / ORB.shardsPerOrb), count ?? Infinity);
  if (n <= 0) return 0;
  s.shards -= n * ORB.shardsPerOrb;
  s.orbs += n;
  return n;
}

/** オーブ2つで覚醒石1つ */
export function makeAwaken(save: SaveData): boolean {
  const s = orbOf(save);
  if (s.orbs < ORB.orbsPerAwaken) return false;
  s.orbs -= ORB.orbsPerAwaken;
  s.awaken++;
  return true;
}

/** オーブ1つで錬成石3つ */
export function makeReforge(save: SaveData): boolean {
  const s = orbOf(save);
  if (s.orbs < 1) return false;
  s.orbs--;
  s.reforge += ORB.reforgePerOrb;
  return true;
}

/** 覚醒石で覚醒できるか：SSR で、まだ上限でなく、石がある */
export function canAwakenWithStone(save: SaveData, u: HeroUnit): boolean {
  return TANKS[u.tank].rarity === 'SSR' && u.stars < STAR_MAX && (save.orb?.awaken ?? 0) > 0;
}

/** 覚醒石を同名1体の代わりにして覚醒する */
export function awakenWithStone(save: SaveData, uid: string): boolean {
  const u = save.units.find((x) => x.uid === uid);
  if (!u || !canAwakenWithStone(save, u)) return false;
  orbOf(save).awaken--;
  u.stars++;
  return true;
}

/** 装備の再抽選に要る錬成石 */
export const rerollCost = (mode: 'values' | 'options'): number => ORB.reforgeCost[mode];

/** 錬成石で装備を再抽選する。変えた装備（石が足りない・無ければ null） */
export function rerollGear(save: SaveData, gearUid: string, mode: 'values' | 'options', rng: Rng): GearItem | null {
  const g = save.gear.find((x) => x.uid === gearUid);
  const s = orbOf(save);
  const cost = rerollCost(mode);
  if (!g || s.reforge < cost) return null;
  s.reforge -= cost;
  rerollGearContent(g, rng, mode);
  return g;
}

