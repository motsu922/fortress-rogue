import type { MailDef } from '../data/inbox';
import type { SaveData } from './collection';
import { isClaimed, isRead, mailList } from './inbox';

export interface Delivery {
  id: string;
  at: number;
  expiry: number;
  subject: string;
  letter: string;
  gems: number;
  coins: number;
  stone: number;
}
export type MailItem = MailDef & { deliveryId?: string; time?: string };
const pad = (n: number) => String(n).padStart(2, '0');
function date(ms: number) {
  const d = new Date(ms);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function time(ms: number) {
  const d = new Date(ms);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}
export function mailItems(save: SaveData, deliveries: Delivery[], today: string): MailItem[] {
  const items: MailItem[] = deliveries.map((d) => ({
    id: 'ops:' + d.id,
    deliveryId: d.id,
    title: d.subject,
    body: d.letter,
    from: '運営',
    date: date(d.at),
    time: time(d.at),
    until: date(d.expiry) + ' ' + time(d.expiry),
    gift: { gems: d.gems, coins: d.coins, stone: d.stone },
  }));
  return items
    .concat(mailList(save, today))
    .sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));
}
export const hasGift = (m: MailItem) => Object.values(m.gift).some((n) => n > 0);
export function mailDone(save: SaveData, m: MailItem) {
  if (!m.deliveryId) return isClaimed(save, m.id);
  return hasGift(m) ? !!save.mailReceipts?.includes(m.deliveryId) : isRead(save, m.id);
}
