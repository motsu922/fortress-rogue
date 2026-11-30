import { restoreNativeStorage } from './platform/native';

/**
 * 起動。iPhone アプリでは端末に写した保存を先に戻してから、ゲーム本体（保存を読む）を読み込む。
 */
async function boot() {
  try {
    await restoreNativeStorage();
  } catch {
    /* 戻せなくても起動は続ける */
  }
  const { startGame } = await import('./game');
  await startGame();
}

void boot();
