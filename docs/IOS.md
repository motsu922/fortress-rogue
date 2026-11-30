# iPhone アプリ化の手順と残りの作業

ゲームは Web（Phaser）のまま、**Capacitor** で iPhone アプリの殻に入れます。
`ios/` に Xcode のプロジェクトを用意済みです（Swift Package Manager 方式なので CocoaPods は不要）。

---

## 1. 済んでいること（このリポジトリ内）

| 項目 | 内容 |
| --- | --- |
| Xcode プロジェクト | `ios/App/App.xcodeproj`。Capacitor 8、iOS 15 以上、iPhone 専用 |
| 画面の向き | 横向きのみ（左右どちらでも）。ステータスバーは非表示、全画面 |
| ノッチ・ホームバー | ゲーム画面を安全な範囲に収める（背景だけ全面に広げる） |
| 保存 | 所持データと設定を、WebView の保存に加えて端末の Preferences（UserDefaults）にも写す。iOS が WebView の保存を消しても起動時に戻る |
| 裏に回った時 | 保存をすぐ書き、音を止める。戻ると音を再開（電話の着信などで音が止まった後も） |
| 振動 | ボタン・自分の攻撃・命中・ヘッドショット・撃破・勝敗で Taptic Engine を鳴らす。設定画面で ON/OFF |
| アイコン・起動画面 | 仮の画像（弓使いのドット絵）。`resources/icon.png`（1024×1024）・`resources/splash.png` |
| ガチャの提供割合 | ガチャ画面の「提供割合・天井」で表示済み（App Store の審査で必須） |
| ホーム画面に追加（PWA） | Safari の「ホーム画面に追加」で、アプリと同じ全画面・横向きで遊べる（アイコン付き）。Mac が無くても実機で試せる |

---

## 2. Mac でやること（初回）

1. Xcode（最新版）をインストール。Apple Developer Program（年額）に登録。
2. このリポジトリを Mac に取得して：
   ```bash
   npm install
   npm run ios:sync   # ビルドして ios/ へコピー
   npm run ios:open   # Xcode で開く
   ```
3. Xcode で `App` ターゲット →「Signing & Capabilities」：
   - Team に自分の開発者アカウントを選ぶ
   - Bundle Identifier を自分のもの（例：`jp.あなたの名前.arklegend`）に変える。
     `capacitor.config.ts` の `appId` も同じ値に変える
4. iPhone をケーブルでつなぎ、▶（Run）で実機に入れて確認。

ゲームを直したら、毎回 `npm run ios:sync` → Xcode で Run。

---

## 3. 公開（TestFlight → App Store）までに決めること・残りの作業

| 項目 | 状態 / やること |
| --- | --- |
| **全キャラ解放のお試し設定** | `src/data/gacha.ts` の `unlockAllHeroes: true` を **false** にする（今は調整用に全員使える） |
| アプリ名 | 今は「アーク・レジェンド」。商標の重複がないか確認 |
| 本番のアイコン | 仮の画像を差し替える（1024×1024、角丸・透明なし）。`resources/icon.png` を差し替えて `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` へコピー |
| 課金 | 今のガチャはゲーム内の金貨だけ（現金の課金なし）。現金で買えるようにするなら StoreKit（App 内課金）の組み込みが必要 |
| プライバシー | 外部送信なし・追跡なし。App Store Connect の「App のプライバシー」は「データの収集なし」で申告できる |
| 年齢区分 | ファンタジーの戦闘表現。ガチャ（ランダムな入手）があることを申告 |
| スクリーンショット | 6.9 インチ（iPhone 16 Pro Max など）の横画面。`e2e/screenshots/` の画面を参考に実機で撮る |
| 輸出規制 | 暗号化を使っていない設定済み（`ITSAppUsesNonExemptEncryption = false`） |

---

## 4. 仕組みのメモ（開発者向け）

- `src/main.ts`：端末の保存を戻してから（`platform/native.ts`）、ゲーム本体（`game.ts`）を読み込む。
- `src/platform/`：アプリ専用の処理。ブラウザでは何もしない（振動は Android の Chrome のみ）。
- 戦闘ロジック（`src/core` など）はアプリ化で変わらない。
