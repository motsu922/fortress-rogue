import { syncOps } from '../net/ops';
import { syncTraining } from './trainingClock';
import { audio } from '../audio/audio';
import { cloudLink, persist } from '../meta/store';
import { flushNativeStorage, isNativeApp } from './native';

/**
 * アプリが裏に回った／戻った時の処理（ブラウザのタブ切り替えでも同じ）。
 * - 裏に回る：保存をすぐ書き、音を止める
 * - 戻る：音を再開する（ゲームの進行は Phaser が自動で止めて再開する）。断られたら次に触れた時に鳴らし直す
 */
export function installLifecycle(): void {
  if (cloudLink) void import('../net/cloud').then(m => m.installCloud()).catch(() => undefined);
  const hide = () => {
    persist();
    void flushNativeStorage();
    audio.suspend();
  };
  syncTraining();
  window.setInterval(() => { if (!document.hidden) void syncOps().then(syncTraining); }, 60_000);
  const show = () => { void syncOps().then(syncTraining); audio.wake(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? hide() : show()));
  // 戻ったあと音が止まったままなら、次に画面に触れた時に鳴らし直す（iPhone は操作の中でないと再開を断ることがある。DECISIONS 500）
  const unlock = () => audio.unlock();
  for (const ev of ['touchend', 'pointerup', 'click'] as const) document.addEventListener(ev, unlock, { capture: true, passive: true });
  window.addEventListener('pagehide', hide);
  if (isNativeApp()) {
    void import('@capacitor/app').then(({ App }) => {
      void App.addListener('appStateChange', ({ isActive }) => (isActive ? show() : hide()));
    });
  }
}
