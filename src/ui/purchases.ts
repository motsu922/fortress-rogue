/**
 * ダイヤの購入の受け取り（DECISIONS 299）。ストアの支払いが済んだら、取引を終える前にここで受け取って保存する。
 * 同じ取引 ID は二度受け取らない（起動時の受け取り直しと重なっても安全）。
 */
import { STORE_PRODUCT_IDS } from '../data/shop';
import { flushNativeStorage } from '../platform/native';
import { grantGemProduct, todayKey } from '../meta/shop';
import { persist, save } from '../meta/store';

type Listener = (productId: string, gems: number) => void;
const listeners = new Set<Listener>();

/** 受け取ったときに知らせてほしい画面（ショップの演出など） */
export function onGemsGranted(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function grantPurchase(productId: string, txId: string): Promise<boolean> {
  if (!txId || txId.length >= 200 || !STORE_PRODUCT_IDS.includes(productId)) return false;
  const n = grantGemProduct(save, todayKey(), productId, txId);
  // 再取得で加算済みでも、前の書き込みが失敗していることがある。必ず保存をやり直す。
  if (!save.shop?.tx?.includes(txId)) return false;
  const stored = persist();
  const mirrored = await flushNativeStorage();
  if (!stored || !mirrored) return false;
  if (n > 0) for (const fn of listeners) fn(productId, n);
  return true;
}
