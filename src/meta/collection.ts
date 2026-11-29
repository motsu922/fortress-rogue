import { sanitizeHeroes } from './progression';
import type { HeroProgress } from './progression';
import { sanitizeRun } from './expedition';
import type { RunState } from './expedition';
import { GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { RETIRED_TO, TANK_LIST, TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { LIMIT_BREAK_MAX } from '../combat/loadout';

export const TEAM_SIZE = 3;

/** 編成の1枠（機体は同型を複数枠で使える。パイロットは1人1枠、空きも可） */
export interface TeamSlot {
  tank: TankId;
  pilot: PilotId | null;
}

/** プレイヤーの所持状況（シリアライズ可能なプレーンオブジェクト） */
export interface SaveData {
  /** 3台チームの編成 */
  team: TeamSlot[];
  version: 1;
  coins: number;
  tanks: Partial<Record<TankId, number>>; // 所持数（1 = 入手, 2以上 = 限界突破）
  pilots: Partial<Record<PilotId, number>>;
  pity: Record<BannerId, number>;
  selectedTank: TankId;
  selectedPilot: PilotId;
  totalPulls: number;
  battlesWon: number;
  /** 進行中の遠征（無ければ null） */
  run?: RunState | null;
  /** 遠征の踏破数（深度の解放） */
  expeditionsCleared?: number;
  /** 英雄ごとの経験値とスキルレベル */
  heroes?: Partial<Record<TankId, HeroProgress>>;
}

export function newSave(): SaveData {
  return {
    version: 1,
    team: [
      { tank: 'storm', pilot: 'hal' },
      { tank: 'storm', pilot: null },
      { tank: 'storm', pilot: null },
    ],
    coins: GACHA.startCoins,
    tanks: { storm: 1 },
    pilots: { hal: 1 },
    pity: { pilot: 0, tank: 0 },
    selectedTank: 'storm',
    selectedPilot: 'hal',
    totalPulls: 0,
    battlesWon: 0,
  };
}

/** 壊れた/古いデータでも安全に読み込む */
export function sanitizeSave(raw: unknown): SaveData {
  const base = newSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  const tanks: SaveData['tanks'] = {};
  // 旧職業は引き継ぎ先の職業として所持（すでに持っていれば多い方）。モンスターは所持できない
  const mapId = (k: string): TankId | null => {
    // 廃止した職業：忍者 → 盗賊、剣士 → 騎士（騎士に統合）
    if (k === 'ninja') k = 'phantom';
    if (k === 'swordsman') k = 'guardian';
    if (!(k in TANKS)) return null;
    const id = RETIRED_TO[k as TankId] ?? (k as TankId);
    return TANKS[id].monster || TANKS[id].retired ? null : id;
  };
  for (const [k, v] of Object.entries(r.tanks ?? {})) {
    const id = mapId(k);
    if (id && num(v, 0) > 0) tanks[id] = Math.max(tanks[id] ?? 0, num(v, 0));
  }
  const pilots: SaveData['pilots'] = {};
  for (const [k, v] of Object.entries(r.pilots ?? {})) if (k in PILOTS && num(v, 0) > 0) pilots[k as PilotId] = num(v, 0);
  if (!tanks.storm) tanks.storm = 1;
  if (!pilots.hal) pilots.hal = 1;
  const selRaw = r.selectedTank ? mapId(r.selectedTank) : null;
  const selectedTank = selRaw && tanks[selRaw] ? selRaw : 'storm';
  const selectedPilot = r.selectedPilot && pilots[r.selectedPilot] ? r.selectedPilot : 'hal';
  // 編成：旧データ（1台のみ）からは1枠目に引き継ぐ。未所持の機体・重複パイロットは外す
  const rawTeam = Array.isArray(r.team) ? r.team : [{ tank: selectedTank, pilot: selectedPilot }];
  const team: TeamSlot[] = [];
  const usedPilots = new Set<string>();
  for (let i = 0; i < TEAM_SIZE; i++) {
    const s = (rawTeam[i] ?? {}) as Partial<TeamSlot>;
    const mapped = s.tank ? mapId(s.tank) : null;
    const tank = mapped && tanks[mapped] ? mapped : 'storm';
    let pilot: PilotId | null = s.pilot && pilots[s.pilot] ? s.pilot : null;
    if (pilot && usedPilots.has(pilot)) pilot = null;
    if (pilot) usedPilots.add(pilot);
    team.push({ tank, pilot });
  }
  return {
    version: 1,
    team,
    coins: num(r.coins, base.coins),
    tanks,
    pilots,
    pity: { pilot: num(r.pity?.pilot, 0), tank: num(r.pity?.tank, 0) },
    selectedTank,
    selectedPilot,
    totalPulls: num(r.totalPulls, 0),
    run: sanitizeRun(r.run),
    expeditionsCleared: num(r.expeditionsCleared, 0),
    heroes: sanitizeHeroes(r.heroes),
    battlesWon: num(r.battlesWon, 0),
  };
}

export function limitBreakOf(count: number | undefined): number {
  return Math.max(0, Math.min(LIMIT_BREAK_MAX, (count ?? 0) - 1));
}

/** すべてのキャラクターを所持状態にする（持っていないものだけ1にする。限界突破の数は変えない） */
export function unlockAllHeroes(save: SaveData): number {
  let added = 0;
  for (const t of TANK_LIST) {
    if (!save.tanks[t.id]) {
      save.tanks[t.id] = 1;
      added++;
    }
  }
  return added;
}
