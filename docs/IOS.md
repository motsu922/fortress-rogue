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

> 公開の手順・チェックの一覧は **docs/RELEASE.md**（`npm run release:check`）にまとめた（DECISIONS 299）。

| 項目 | 状態 / やること |
| --- | --- |
| **全キャラ解放のお試し設定** | `src/data/gacha.ts` の `unlockAllHeroes: true` を **false** にする（今は調整用に全員使える） |
| アプリ名 | 「ウィンクルクロニクル」。商標の重複がないか確認 |
| 本番のアイコン | 仮の画像を差し替える（1024×1024、角丸・透明なし）。`resources/icon.png` を差し替えて `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` へコピー |
| 課金・広告 | 組み込み済み（下の「5. 広告と課金」）。アカウントを用意して `src/data/monetizeConfig.ts` の `enabled` を true にすると本物になる |
| プライバシー | 広告を本物にしない間は外部送信なし。**AdMob を有効にしたら**「App のプライバシー」で広告用のデータ（端末ID・おおまかな位置・利用状況など。Google の案内に合わせる）を申告する |
| 年齢区分 | ファンタジーの戦闘表現。ガチャ（ランダムな入手）があることを申告 |
| スクリーンショット | 6.9 インチ（iPhone 16 Pro Max など）の横画面。`e2e/screenshots/` の画面を参考に実機で撮る |
| 輸出規制 | 暗号化を使っていない設定済み（`ITSAppUsesNonExemptEncryption = false`） |

---

## 4. 仕組みのメモ（開発者向け）

- `src/main.ts`：端末の保存を戻してから（`platform/native.ts`）、ゲーム本体（`game.ts`）を読み込む。
- `src/platform/`：アプリ専用の処理。ブラウザでは何もしない（振動は Android の Chrome のみ）。
- 戦闘ロジック（`src/core` など）はアプリ化で変わらない。


---

## 5. 広告と課金（AdMob・App 内課金）を本物にする手順

ゲーム側は組み込み済み（DECISIONS 186）。ブラウザ版と、設定を有効にしていないアプリは、ずっと「テスト用の仮の画面」（3秒の仮の広告・確認だけの購入）。

### 5-1. 広告（AdMob の報酬つき動画）
1. https://admob.google.com でアカウントを作り、アプリ（iOS）を登録する → **アプリ ID**（`ca-app-pub-…~…`）
2. 広告ユニットを「リワード（報酬つき）」で1つ作る → **広告ユニット ID**（`ca-app-pub-…/…`）
3. `ios/App/App/Info.plist` の `GADApplicationIdentifier` を自分のアプリ ID に変える（今は Google のテスト用）
4. `src/data/monetizeConfig.ts` の `admob.rewardedIos` を自分の広告ユニット ID に変える
5. 実機で確かめる間は `admob.testing: true` のまま（テスト広告が出る）。**公開の前に false**
6. 広告の会社のリスト（SKAdNetwork）は Google の分だけ入れてある。仲介（メディエーション）を使うなら Info.plist に足す

### 5-2. App 内課金（ダイヤの購入）
1. App Store Connect で「有料 App 契約」（銀行口座・税）を済ませる
2. アプリの「App 内課金」で **消耗型** の商品を4つ作る。商品 ID は `productPrefix` ＋ゲームの ID：

   | ゲームの ID | 例：商品 ID | 値段 | 中身 |
   | --- | --- | --- | --- |
   | gems_120 | `<バンドルID>.gems_120` | ¥120 | ダイヤ1000 |
   | gems_650 | `<バンドルID>.gems_650` | ¥800 | ダイヤ6700＋300 |
   | gems_1400 | `<バンドルID>.gems_1400` | ¥1,600 | ダイヤ13300＋1700 |
   | gems_3800 | `<バンドルID>.gems_3800` | ¥4,000 | ダイヤ33300＋6700 |
   | starter_pack | `<バンドルID>.starter_pack` | ¥100 | ダイヤ3000・SSR確定召喚券1ほか |

   （はじめての購入の2倍はゲームの中で足すので、ストアの商品は1つずつでよい）
3. `src/data/monetizeConfig.ts` の `productPrefix` を `'<バンドルID>.'` に変える
4. Xcode の「Signing & Capabilities」で **In-App Purchase** を足す
5. Sandbox のテスト用アカウント（App Store Connect の「ユーザとアクセス」→ Sandbox）で、実機から買って確かめる

### 5-3. 有効にする
- `src/data/monetizeConfig.ts` の `enabled: true` → `npm run ios:sync` → Xcode で Run。
- 仕組み：`src/platform/nativeMonetize.ts` が起動時にプラグイン（`@capacitor-community/admob`・`@capgo/native-purchases`）を読み、`setMonetizeProvider` で差し込む。ショップの画面はそのまま。
- まだ無いもの：購入の「復元」（消耗型なので不要）、サーバーでのレシート確認（不正対策。必要になったら足す）。
