# Mac なしで iPhone アプリをビルドして TestFlight に上げる（GitHub Actions）

Mac が無いので、GitHub のクラウドの Mac（`macos-26`。Xcode 26 入り）でビルドする。
ワークフローは `.github/workflows/ios-testflight.yml`。

- 署名の設定がまだ無いとき：署名なしでビルドが通るかだけを確かめる。
- 設定を入れたあと：証明書とプロファイルを自動で作り（Codemagic CLI tools）、署名して App Store Connect（TestFlight）に上げる。
- 動くきっかけ：ブランチ `claude/ios-testflight` への push、または Actions の画面の「Run workflow」（main に入れたあと）。
- リポジトリが公開なので、GitHub の Mac は無料枠で使える。
- 2026年4月28日から、App Store へ上げるアプリは Xcode 26・iOS 26 SDK でビルドしたものに限られる（Apple の要件）。

---

## あなたの作業（すべてブラウザでできる。Mac は要らない）

### 1. バンドルIDを登録する
1. https://developer.apple.com/account →「Certificates, IDs & Profiles」→「Identifiers」→「＋」
2. 「App IDs」→「App」→ Description に「Arch Chronicle」、Bundle ID は「Explicit」で **`jp.motsu.archchronicle`** を入れる
3. Capabilities（機能）は**何もチェックを足さずに**「Continue」→「Register」
   - 必要なのは「In-App Purchase」（ダイヤの課金）だけで、これは最初から有効になっている
   - Push Notifications・Game Center・Sign in with Apple・iCloud などは使っていないので入れない（アプリに entitlements が無く、プラグインも課金・広告・保存・振動・起動画面だけ）
   - 広告（AdMob）に要る機能は無い（トラッキングの許可は Info.plist の説明文で足りる）

### 2. App Store Connect でアプリを作る
1. https://appstoreconnect.apple.com →「アプリ」→「＋」→「新規 App」
2. プラットフォーム：iOS、名前：ウィンクルクロニクル、主言語：日本語、バンドルID：`jp.motsu.archchronicle`（1 で登録したもの）、SKU：好きな英数字（例 archchronicle）
3. 名前がすでに使われていると作れない。そのときは別の名前を考える

### 3. App Store Connect API キーを作る
1. App Store Connect →「ユーザとアクセス」→「統合」→「App Store Connect API」→「チームキー」
2. 「＋」で名前（例 GitHub Actions）、アクセスは「App Manager」→「生成」
   - 証明書を作れないと言われたら、アクセスを「Admin」にしたキーで作り直す
3. 出てきた **Issuer ID** と **キー ID** を控える
4. 「API キーをダウンロード」で `AuthKey_XXXX.p8` を保存（**1回しかダウンロードできない**。なくさない・人に渡さない）

### 4. 証明書の秘密鍵を作る
署名の証明書に使う鍵。パソコンのターミナル（Windows なら PowerShell）で：

```
ssh-keygen -t rsa -b 2048 -m PEM -f cert_key
```

パスフレーズを2回聞かれるので、2回とも何も入れずに Enter を押す（鍵にパスフレーズを付けない）。
できた `cert_key` というファイルの中身を、次の 5 で使う。`cert_key.pub` は使わない。
この鍵とキーファイルは、チャットに貼らないこと。

#### パソコンが無いとき（スマホだけで）
鍵はクラウドで作り、GitHub の Secrets に直接入れる（ワークフロー `.github/workflows/make-signing-key.yml`）。鍵の中身はどこにも表示されない。
1. github.com →右上のアイコン →「Settings」→「Developer settings」→「Personal access tokens」→「Fine-grained tokens」→「Generate new token」
2. Token name：signing-key、Expiration：7 days、Repository access：「Only select repositories」で fortress-rogue、Permissions の「Repository permissions」で **Secrets を Read and write** →「Generate token」→ 出た文字列をコピー
3. fortress-rogue の「Settings」→「Secrets and variables」→「Actions」→「Secrets」→「New repository secret」：名前 `SECRET_WRITER_TOKEN`、値に 2 の文字列
4. ワークフロー「署名の鍵を作る（1回だけ）」を動かす（知らせてもらえればこちらで動かす）。`CERTIFICATE_PRIVATE_KEY` が入る
5. 済んだら、2 のトークン（Fine-grained tokens の一覧から Delete）と `SECRET_WRITER_TOKEN` を消す

### 5. GitHub に登録する
https://github.com/motsu922/fortress-rogue →「Settings」→「Secrets and variables」→「Actions」

「Variables」タブ（見えてもよい値）：
| 名前 | 値 |
| --- | --- |
| `APP_STORE_CONNECT_ISSUER_ID` | 3 の Issuer ID |
| `APP_STORE_CONNECT_KEY_IDENTIFIER` | 3 のキー ID |

「Secrets」タブ（見えない値）：
| 名前 | 値 |
| --- | --- |
| `APP_STORE_CONNECT_PRIVATE_KEY` | `AuthKey_XXXX.p8` の中身をすべて（`-----BEGIN PRIVATE KEY-----` から `-----END PRIVATE KEY-----` まで） |
| `CERTIFICATE_PRIVATE_KEY` | `cert_key` の中身をすべて（`-----BEGIN RSA PRIVATE KEY-----` から最後まで） |

### 6. 動かす
- 登録が済んだら知らせてください。こちらでビルドを動かし、結果を確かめる。
- 最初の署名つきの実行で、配布用の証明書（Apple Distribution）と App Store 用のプロファイルが自動で作られる。2回目からは同じものを使う。

### 7. iPhone で試す（TestFlight）
1. 上がったビルドは、App Store Connect の「TestFlight」に出る（処理に十数分かかる）
2. 「内部テスト」のグループを作り、自分を入れる
3. iPhone に「TestFlight」アプリを入れ、届いた招待から入れる
4. 初回は「輸出コンプライアンス」を聞かれることがある：暗号化は使っていない（Info.plist に設定済み）

---

## 仕組みのメモ
- ビルド番号（CURRENT_PROJECT_VERSION）は GitHub の実行番号を使う（毎回1つずつ増える）。バージョン（1.0.0）は `src/data/version.ts` と Xcode の MARKETING_VERSION。
- バンドルIDは **`jp.motsu.archchronicle`**（2026-12-11 決定。後から変えられない）。ワークフローは `capacitor.config.ts` の `appId` を読む。Xcode の PRODUCT_BUNDLE_IDENTIFIER と `src/data/monetizeConfig.ts` の `productPrefix` もそろえる（`npm run release:check`）。
- 共有スキーム `ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme` を足した（クラウドでは Xcode の画面を開かないため）。
