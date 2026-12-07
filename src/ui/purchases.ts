/**
 * ダイヤの購入の受け取り（DECISIONS 299）。ストアの支払いが済んだら、取引を終える前にここで受け取って保存する。
 * 同じ取引 ID は二度受け取らない（起動時の受け取り直しと重なっても安全）。
 */
import { grantGemProduct, todayKey } from '../meta/shop';
import { persist, save } from '../meta/store';

type Listener = (productId: string, gems: number) => void;
const listeners = new Set<Listener>();

/** 受け取ったときに知らせてほしい画面（ショップの演出など） */
export function onGemsGranted(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function grantPurchase(productId: string, txId: string): void {
  const n = grantGemProduct(save, todayKey(), productId, txId);
  if (n <= 0) return;
  persist();
  for (const fn of listeners) fn(productId, n);
}
