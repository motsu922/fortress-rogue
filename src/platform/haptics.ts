import { settings } from '../ui/settings';
import { isNativeApp } from './native';

/**
 * 振動（触覚フィードバック）。iPhone アプリでは Taptic Engine、
 * ブラウザでは振動に対応した端末だけ navigator.vibrate（iPhone の Safari は非対応なので何も起きない）。
 */
export type HapticKind = 'tap' | 'light' | 'medium' | 'heavy' | 'success' | 'failure';

type HapticsModule = typeof import('@capacitor/haptics');
let mod: Promise<HapticsModule> | null = null;
let last = 0;

export function haptic(kind: HapticKind): void {
  if (settings.haptics === false) return;
  // 連打で震えっぱなしにならないよう、ごく短い間隔は間引く（強い振動は優先）
  const now = performance.now();
  if (now - last < 40 && (kind === 'tap' || kind === 'light')) return;
  last = now;
  if (isNativeApp()) {
    mod ??= import('@capacitor/haptics');
    void mod
      .then(({ Haptics, ImpactStyle, NotificationType }) => {
        if (kind === 'tap') return Haptics.selectionChanged();
        if (kind === 'success') return Haptics.notification({ type: NotificationType.Success });
        if (kind === 'failure') return Haptics.notification({ type: NotificationType.Warning });
        const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
        return Haptics.impact({ style });
      })
      .catch(() => {});
    return;
  }
  const ms = { tap: 0, light: 8, medium: 18, heavy: 35, success: 25, failure: 40 }[kind];
  if (ms > 0 && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      /* noop */
    }
  }
}

/** 単発の衝撃とは別に、指定した長さで一度だけ振動する。終了時に呼ぶ関数を返す。 */
export function vibrateFor(duration: number): (() => void) | undefined {
  if (settings.haptics === false || duration <= 0) return;
  if (isNativeApp()) {
    let cancelled = false;
    mod ??= import('@capacitor/haptics');
    void mod.then(({ Haptics }) => {
      if (!cancelled && settings.haptics !== false) return Haptics.vibrate({ duration });
    }).catch(() => {});
    // iOSでは開始済みの振動を止めるAPIがない。読み込み中のスキップを反映する。
    return () => { cancelled = true; };
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    const until = performance.now() + duration;
    if (!navigator.vibrate(duration)) return;
    return () => {
      if (performance.now() < until) {
        try { navigator.vibrate(0); } catch { /* 非対応端末 */ }
      }
    };
  } catch { /* 非対応端末 */ }
}
