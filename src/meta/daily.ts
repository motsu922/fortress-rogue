/**
 * ログインボーナスと毎日のミッション（Phaser なし・純粋な関数）。日付は 'YYYY-MM-DD'。DECISIONS 184。
 * 数える所（戦闘の勝ち・召喚・強化・広告）は、それぞれの処理から noteDaily を呼ぶ。
 */
import { LOGIN_REWARDS, MISSIONS, MISSION_ALL_BONUS } from '../data/daily';
import type { MissionDef, MissionKind } from '../data/daily';
import type { ShopBag } from '../data/shop';
import type { SaveData } from './collection';
import { giveBag, todayKey } from './shop';

export interface DailyState {
  /** この日の記録 */
  day: string;
  /** 今日の回数 */
  counts: Partial<Record<MissionKind, number>>;
  /** 今日受け取ったミッション（'all' は全部達成のごほうび） */
  claimed: string[];
  /** ログインボーナスを受け取った日数（通算） */
  loginDays: number;
  /** 最後にログインボーナスを受け取った日 */
  loginLast: string;
}

const KINDS: MissionKind[] = ['login', 'win', 'pull', 'enhance', 'ad'];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeDaily(raw: unknown): DailyState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, hi = 1e6) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0);
  const counts: Partial<Record<MissionKind, number>> = {};
  if (r.counts && typeof r.counts === 'object') for (const k of KINDS) { const n = int((r.counts as Record<string, unknown>)[k], 999); if (n) counts[k] = n; }
  const ids = new Set([...MISSIONS.map((m) => m.id), 'all']);
  return {
    day: typeof r.day === 'string' && DAY_RE.test(r.day) ? r.day : '',
    counts,
    claimed: Array.isArray(r.claimed) ? [...new Set(r.claimed.filter((s): s is string => typeof s === 'string' && ids.has(s)))] : [],
    loginDays: int(r.loginDays),
    loginLast: typeof r.loginLast === 'string' && DAY_RE.test(r.loginLast) ? r.loginLast : '',
  };
}

/** 今日の記録（日が変わっていれば回数と受け取りを戻す。ログインボーナスの日数は残す）。ログインは自動で1 */
export function dailyOf(save: SaveData, day: string = todayKey()): DailyState {
  const d = save.daily;
  if (!d || d.day !== day) save.daily = { day, counts: { login: 1 }, claimed: [], loginDays: d?.loginDays ?? 0, loginLast: d?.loginLast ?? '' };
  return save.daily!;
}

/** 回数を足す（戦闘の勝ち・召喚・強化・広告から呼ぶ） */
export function noteDaily(save: SaveData, kind: MissionKind, n = 1, day: string = todayKey()): void {
  const d = dailyOf(save, day);
  d.counts[kind] = (d.counts[kind] ?? 0) + n;
}

export function missionProgress(save: SaveData, m: MissionDef, day: string = todayKey()): number {
  return Math.min(m.need, dailyOf(save, day).counts[m.kind] ?? 0);
}

export type MissionStatus = 'doing' | 'ready' | 'claimed';
export function missionStatus(save: SaveData, m: MissionDef, day: string = todayKey()): MissionStatus {
  const d = dailyOf(save, day);
  if (d.claimed.includes(m.id)) return 'claimed';
  return missionProgress(save, m, day) >= m.need ? 'ready' : 'doing';
}

export function claimMission(save: SaveData, id: string, day: string = todayKey()): ShopBag | null {
  const m = MISSIONS.find((q) => q.id === id);
  if (!m || missionStatus(save, m, day) !== 'ready') return null;
  dailyOf(save, day).claimed.push(id);
  giveBag(save, m.reward);
  return m.reward;
}

/** 全部のミッションを受け取ったあとのごほうび */
export function allBonusStatus(save: SaveData, day: string = todayKey()): MissionStatus {
  const d = dailyOf(save, day);
  if (d.claimed.includes('all')) return 'claimed';
  return MISSIONS.every((m) => d.claimed.includes(m.id)) ? 'ready' : 'doing';
}
export function claimAllBonus(save: SaveData, day: string = todayKey()): ShopBag | null {
  if (allBonusStatus(save, day) !== 'ready') return null;
  dailyOf(save, day).claimed.push('all');
  giveBag(save, MISSION_ALL_BONUS);
  return MISSION_ALL_BONUS;
}

/** ログインボーナス：今日のぶん（何日目か 0〜6）と、受け取れるか */
export function loginToday(save: SaveData, day: string = todayKey()): { index: number; ready: boolean } {
  const d = dailyOf(save, day);
  const ready = d.loginLast !== day;
  const index = (ready ? d.loginDays : Math.max(0, d.loginDays - 1)) % LOGIN_REWARDS.length;
  return { index, ready };
}
export function claimLogin(save: SaveData, day: string = todayKey()): { index: number; reward: ShopBag } | null {
  const t = loginToday(save, day);
  if (!t.ready) return null;
  const d = dailyOf(save, day);
  d.loginDays++;
  d.loginLast = day;
  const reward = LOGIN_REWARDS[t.index];
  giveBag(save, reward);
  return { index: t.index, reward };
}

/** タイトルの印：受け取れるものの数 */
export function dailyReadyCount(save: SaveData, day: string = todayKey()): number {
  return (loginToday(save, day).ready ? 1 : 0) + MISSIONS.filter((m) => missionStatus(save, m, day) === 'ready').length + (allBonusStatus(save, day) === 'ready' ? 1 : 0);
}
