import { EVENTS } from '../data/events';
import { giveBag } from './shop';
import type { SaveData } from './collection';

export interface Campaign {
  id: string;
  start: number;
  end: number;
  title: string;
  body: string;
  send: boolean;
  event: string;
  drop: number;
  xp: number;
  insight: number;
}

export function campaignValid(c: Campaign): boolean {
  return (
    !!c &&
    typeof c.id === 'string' &&
    /^[a-f0-9-]{36}$/.test(c.id) &&
    Number.isSafeInteger(c.start) &&
    Number.isSafeInteger(c.end) &&
    c.start < c.end &&
    typeof c.title === 'string' &&
    !!c.title.trim() &&
    c.title.length <= 42 &&
    typeof c.body === 'string' &&
    c.body.length <= 400 &&
    typeof c.send === 'boolean' &&
    (c.event === '' || EVENTS.some((e) => e.id === c.event)) &&
    [c.drop, c.xp, c.insight].every((n) => Number.isInteger(n * 10) && n >= 0.5) &&
    c.drop >= 1 &&
    c.drop <= 3 &&
    c.xp <= 3 &&
    c.insight <= 5
  );
}

export function conflict(a: Campaign, b: Campaign) {
  return (
    a.start < b.end &&
    b.start < a.end &&
    (!!(a.event && b.event) || (['drop', 'xp', 'insight'] as const).some((k) => a[k] !== 1 && b[k] !== 1))
  );
}

export function activeOps(rows: readonly Campaign[], at: number) {
  const active = rows.filter((c) => c.start <= at && at < c.end);
  return {
    active,
    event: active.find((c) => c.event),
    drop: active.find((c) => c.drop !== 1)?.drop ?? 1,
    xp: active.find((c) => c.xp !== 1)?.xp ?? 1,
    insight: active.find((c) => c.insight !== 1)?.insight ?? 1,
  };
}

export function segments(rows: readonly Campaign[], from: number, to: number) {
  const cuts = [...new Set(rows.flatMap((c) => [c.start, c.end]).filter((t) => from < t && t < to)), to].sort(
    (a, b) => a - b,
  );
  return cuts.map((end, i) => ({ end, ...activeOps(rows, i ? cuts[i - 1] : from) }));
}

export type Gift = { gems: number; coins: number; stone: number };
export function applyGift(save: SaveData, id: string, g: Gift) {
  if (save.mailReceipts?.includes(id)) return false;
  if (
    ![g.gems, g.coins, g.stone].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    g.gems > 10000 ||
    g.coins > 100000 ||
    g.stone > 1000
  )
    throw Error('無効な添付');
  giveBag(save, { gems: g.gems, coins: g.coins, stone: g.stone });
  (save.mailReceipts ??= []).push(id);
  return true;
}
