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

/** 起動時：Preferences にある保存を localStorage へ戻す（ゲームの読み込みより前に呼ぶ） */
export async function restoreNativeStorage(): Promise<void> {
  if (!isNativeApp()) return;
  const { Preferences } = await import('@capacitor/preferences');
  for (const key of STORAGE_KEYS) {
    try {
      const { value } = await Preferences.get({ key });
      const local = localStorage.getItem(key);
      if (value) {
        // 端末側が正（WebView 側が消えていても、古くても戻す）
        if (value !== local) localStorage.setItem(key, value);
      } else if (local) {
        await Preferences.set({ key, value: local });
      }
    } catch {
      /* 片方が使えなくても起動は続ける */
    }
  }
  // 以後の保存は Preferences にも写す（短い間の連続保存はまとめる）
  const pending = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    for (const [key, value] of pending) void Preferences.set({ key, value });
    pending.clear();
  };
  setStorageHook((key, value) => {
    pending.set(key, value);
    if (!timer) timer = setTimeout(flush, 300);
  });
  flushNativeStorage = flush;
}

/** アプリが裏に回る時：待っている保存をすぐ書く */
export let flushNativeStorage: () => void = () => {};
