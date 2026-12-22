import { restoreNativeStorage } from './platform/native';
import { installNativeMonetize } from './platform/nativeMonetize';

/**
 * 起動。iPhone アプリでは端末に写した保存を先に戻してから、ゲーム本体（保存を読む）を読み込む。
 */
/**
 * iPhone の横向きで左右に余白が出ないよう、画面いっぱい（ノッチの下まで）に描く（DECISIONS 268）。
 * 埋め込み先（Artifact など）の HTML に viewport-fit=cover が無いときも、ここで足す。
 */
function fillScreen(): void {
  try {
    let m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!m) {
      m = document.createElement('meta');
      m.name = 'viewport';
      m.content = 'width=device-width, initial-scale=1';
      document.head.appendChild(m);
    }
    if (!/viewport-fit\s*=\s*cover/.test(m.content)) m.content = `${m.content}, viewport-fit=cover`;
  } catch {
    /* 無くても動く */
  }
}

async function boot() {
  fillScreen();
  try {
    await restoreNativeStorage();
  } catch {
    /* 戻せなくても起動は続ける */
  }
  // 本物の広告・課金（設定で有効にしたアプリのときだけ。失敗してもテスト用の仮の画面で続ける）
  // 受け取りは保存を戻した後で読む（購入の受け取り直しが、戻す前の保存に書かないように）
  void import('./ui/purchases').then(({ grantPurchase }) => installNativeMonetize(grantPurchase)).catch(() => undefined);
  const [{ startGame }] = await Promise.all([import('./game'), import('./net/ops').then(m => m.syncOps())]);
  await startGame();
}

void boot();
