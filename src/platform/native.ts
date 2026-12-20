import { Capacitor } from '@capacitor/core';
import { setStorageHook } from './storageHook';

/**
 * iPhone アプリ（Capacitor）として動いている時だけの処理。ブラウザでは何もしない。
 * - iOS は端末の空きが少ないと WebView の localStorage を消すことがあるため、
 *   所持データと設定を端末の Preferences（UserDefaults）にも写して、起動時に戻す。
 */
export const STORAGE_KEYS = ['fortress-rogue.save.v1', 'fortress-rogue.settings.v1'] as const;

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** 同じ保存の新旧を比較する。旧版の保存同士は従来どおり端末側を優先。 */
export function saveRevision(value: string | null): number {
  if (!value) return -1;
  try {
    const data = JSON.parse(value);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return -1;
    return Number.isSafeInteger(data.revision) ? Math.max(0, data.revision) : 0;
  } catch {
    return -1;
  }
}

/** 短時間の通常保存はまとめる。書き込み済みの古い値が遅れて上書きしないよう、書き込みは直列にする。 */
export function storageQueue(write: (key: string, value: string) => Promise<void>) {
  const pending = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain = Promise.resolve(true);
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!pending.size) return chain;
    const batch = [...pending];
    pending.clear();
    chain = chain.then(async () => {
      let ok = true;
      for (const [key, value] of batch) {
        try { await write(key, value); }
        catch { ok = false; }
      }
      return ok;
    });
    return chain;
  };
  const queue = (key: string, value: string) => {
    pending.set(key, value);
    timer ??= setTimeout(flush, 300);
  };
  return { queue, flush };
}

/** 起動時：Preferences にある保存を localStorage へ戻す（ゲームの読み込みより前に呼ぶ） */
export async function restoreNativeStorage(): Promise<void> {
  if (!isNativeApp()) return;
  const { Preferences } = await import('@capacitor/preferences');
  for (const key of STORAGE_KEYS) {
    try {
      const { value } = await Preferences.get({ key });
      const local = localStorage.getItem(key);
      if (value === local) continue;
      // 書き込み待ちで終了した場合、WebView にある新しい進行を巻き戻さない。
      if (local && saveRevision(local) > saveRevision(value)) await Preferences.set({ key, value: local });
      else if (value && saveRevision(value) >= 0) localStorage.setItem(key, value);
    } catch {
      /* 片方が使えなくても起動は続ける */
    }
  }
  const mirror = storageQueue((key, value) => Preferences.set({ key, value }));
  setStorageHook(mirror.queue);
  flushNativeStorage = mirror.flush;
}

/** 裏に回る時と購入時は直ちに書き込む。ネイティブで初期化できなければ購入は未完了のまま。 */
export let flushNativeStorage: () => Promise<boolean> = async () => !isNativeApp();
