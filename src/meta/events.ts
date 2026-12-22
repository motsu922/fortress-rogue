/**
 * 週替わりイベントの進み具合（純粋な関数）。週は月曜はじまり・端末の暦。DECISIONS 193。
 */
import { EVENTS, EVENT_ALL_BONUS, EVENT_TIERS } from '../data/events';
import type { EventDef } from '../data/events';
import type { ShopBag } from '../data/shop';
import type { SaveData } from './collection';
import { giveBag } from './shop';

export interface EventState {
  /** 週の番号（weekIndex） */
  week: number;
  /** その週に勝った段（0 初級・1 中級・2 上級） */
  cleared: number[];
  /** 3段クリアのボーナスを受け取った */
  bonus: boolean;
}

/** 週の番号：1970-01-05（月）からの週。端末の暦の日付で数える */
export function weekIndex(d: Date = new Date()): number {
  const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return Math.floor((days + 3) / 7);
}
/** その週のイベント */
export function eventOf(week: number = weekIndex()): EventDef {
  return EVENTS[((week % EVENTS.length) + EVENTS.length) % EVENTS.length];
}
/** 入れ替わりまでの日数（月曜の 0 時まで。今日を含む） */
export function eventDaysLeft(d: Date = new Date()): number {
  return 7 - ((d.getDay() + 6) % 7);
}

export function sanitizeEvent(raw: unknown): EventState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<EventState>;
  if (typeof r.week !== 'number' || !Number.isFinite(r.week)) return undefined;
  const cleared = Array.isArray(r.cleared) ? [...new Set(r.cleared.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < EVENT_TIERS.length))].sort() : [];
  return { week: Math.floor(r.week), cleared, bonus: r.bonus === true };
}
/** 今週の記録（週が変わっていれば新しくする） */
export function eventState(save: SaveData, week: number = weekIndex(), limited?: string): EventState {
  if (limited) return (save.limited ??= {})[limited] ??= { week, cleared: [], bonus: false };
  if (!save.event || save.event.week !== week) save.event = { week, cleared: [], bonus: false };
  return save.event;
}

/** まだ報酬をもらっていない段の数（タイトルの知らせ用） */
export function eventLeft(save: SaveData, week: number = weekIndex()): number {
  const st = save.event?.week === week ? save.event : null;
  return EVENT_TIERS.length - (st?.cleared.length ?? 0);
}

/**
 * 結果を記録：その週の初めての勝利なら段の報酬、3段そろえばボーナスも。
 * 戦っている間に週が変わった（week が今週でない）ときは何も渡さない。
 */
export function recordEvent(save: SaveData, week: number, tier: number, win: boolean, now: number = weekIndex(), limited?: string): { reward: ShopBag | null; bonus: ShopBag | null } {
  if (!win || (!limited && week !== now) || !EVENT_TIERS[tier]) return { reward: null, bonus: null };
  const st = eventState(save, now, limited);
  if (st.cleared.includes(tier)) return { reward: null, bonus: null };
  st.cleared = [...st.cleared, tier].sort();
  const reward = { ...EVENT_TIERS[tier].reward };
  giveBag(save, reward);
  let bonus: ShopBag | null = null;
  if (!st.bonus && st.cleared.length === EVENT_TIERS.length) {
    st.bonus = true;
    bonus = { ...EVENT_ALL_BONUS };
    giveBag(save, bonus);
  }
  return { reward, bonus };
}
