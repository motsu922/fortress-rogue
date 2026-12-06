/**
 * お知らせの既読とメールの受け取り（DECISIONS 267）。Phaser に依存しない。
 */
import { MAIL, NEWS } from '../data/inbox';
import type { MailDef, NewsDef } from '../data/inbox';
import type { ShopBag } from '../data/shop';
import type { SaveData } from './collection';
import { giveBag, todayKey } from './shop';

export interface InboxState {
  /** 読んだお知らせ */
  read: string[];
  /** 受け取ったメール */
  claimed: string[];
}

export function sanitizeInbox(raw: unknown): InboxState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<InboxState>;
  const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);
  return { read: ids(r.read), claimed: ids(r.claimed) };
}

export function inboxOf(save: SaveData): InboxState {
  save.inbox ??= { read: [], claimed: [] };
  return save.inbox;
}

/** 出すお知らせ（新しい順。今日より先の日付は出さない） */
export function newsList(day: string = todayKey(), news: NewsDef[] = NEWS): NewsDef[] {
  return news.filter((n) => n.date <= day).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** 出すメール（新しい順。まだ届いていない・期限切れで受け取っていないものは出さない） */
export function mailList(save: SaveData, day: string = todayKey(), mail: MailDef[] = MAIL): MailDef[] {
  const got = new Set(inboxOf(save).claimed);
  return mail
    .filter((m) => m.date <= day && (got.has(m.id) || !m.until || m.until >= day))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export const isRead = (save: SaveData, id: string) => inboxOf(save).read.includes(id);
export const isClaimed = (save: SaveData, id: string) => inboxOf(save).claimed.includes(id);

export function markRead(save: SaveData, id: string): void {
  const s = inboxOf(save);
  if (!s.read.includes(id)) s.read.push(id);
}

/** メールを受け取る（期限切れ・受け取り済みなら null） */
export function claimMail(save: SaveData, id: string, day: string = todayKey(), mail: MailDef[] = MAIL): ShopBag | null {
  const m = mailList(save, day, mail).find((x) => x.id === id);
  if (!m || isClaimed(save, id)) return null;
  inboxOf(save).claimed.push(id);
  giveBag(save, m.gift);
  return m.gift;
}

/** まとめて受け取る：受け取った物の合計 */
export function claimAllMail(save: SaveData, day: string = todayKey(), mail: MailDef[] = MAIL): ShopBag {
  const sum: Record<string, number> = {};
  for (const m of mailList(save, day, mail)) {
    const g = claimMail(save, m.id, day, mail);
    if (g) for (const [k, n] of Object.entries(g)) if (n) sum[k] = (sum[k] ?? 0) + n;
  }
  return sum as ShopBag;
}

export const unreadNewsCount = (save: SaveData, day: string = todayKey()) => newsList(day).filter((n) => !isRead(save, n.id)).length;
export const unclaimedMailCount = (save: SaveData, day: string = todayKey()) => mailList(save, day).filter((m) => !isClaimed(save, m.id)).length;
