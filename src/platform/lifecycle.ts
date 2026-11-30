import { audio } from '../audio/audio';
import { persist } from '../meta/store';
import { flushNativeStorage, isNativeApp } from './native';

/**
 * アプリが裏に回った／戻った時の処理（ブラウザのタブ切り替えでも同じ）。
 * - 裏に回る：保存をすぐ書き、音を止める
 * - 戻る：音を再開する（ゲームの進行は Phaser が自動で止めて再開する）
 */
export function installLifecycle(): void {
  const hide = () => {
    persist();
    flushNativeStorage();
    audio.suspend();
  };
  const show = () => audio.wake();
  document.addEventListener('visibilitychange', () => (document.hidden ? hide() : show()));
  window.addEventListener('pagehide', hide);
  if (isNativeApp()) {
    void import('@capacitor/app').then(({ App }) => {
      void App.addListener('appStateChange', ({ isActive }) => (isActive ? show() : hide()));
    });
  }
}
