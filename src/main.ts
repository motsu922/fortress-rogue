import { restoreNativeStorage } from './platform/native';
import { installNativeMonetize } from './platform/nativeMonetize';

/**
 * 起動。iPhone アプリでは端末に写した保存を先に戻してから、ゲーム本体（保存を読む）を読み込む。
 */
async function boot() {
  try {
    await restoreNativeStorage();
  } catch {
    /* 戻せなくても起動は続ける */
  }
  // 本物の広告・課金（設定で有効にしたアプリのときだけ。失敗してもテスト用の仮の画面で続ける）
  void installNativeMonetize().catch(() => undefined);
  const { startGame } = await import('./game');
  await startGame();
}

void boot();
