import type { CapacitorConfig } from '@capacitor/cli';

/**
 * iPhone アプリ（Capacitor）の設定。
 * appId は App Store Connect に登録するバンドルIDに合わせて変更すること（docs/IOS.md）。
 */
const config: CapacitorConfig = {
  appId: 'com.example.arklegend',
  appName: 'アーク・レジェンド',
  webDir: 'dist',
  backgroundColor: '#141020',
  ios: {
    contentInset: 'never',
    backgroundColor: '#141020',
    // ゲームなのでスクロールの跳ね返りやリンクのプレビューは無効
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#141020',
      showSpinner: false,
    },
  },
};

export default config;
