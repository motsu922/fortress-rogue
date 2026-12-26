# AGENTS.md — ウィンクルクロニクル（VINCULUM CHRONICLE、略称ウィンクロ。旧名アーチクロニクル）開発の手引き

AI の開発エージェント（Codex など）が最初に読むファイル。2026-12-20 に Claude から Codex へ開発を引き継いだときに書き直した（DECISIONS 517）。

## 1. このゲーム

- **ウィンクルクロニクル**：iPhone 向けの、見下ろしの戦場でオートで戦う仲間に、作戦と技を指示するファンタジーRPG。3人パーティ、ガチャで英雄を集めて育てる。横画面。
- **戦闘の前提は見下ろし**（DECISIONS 739）。基本オートで、作戦と技を指示する（`src/scroll/`・`src/core/scrollBattle.ts`・`src/core/valley*.ts`）。横視点は廃止と決まり、どのモードからも入れない（DECISIONS 750・751）。対戦はオート専用で、技も作戦も指示できない。強さは `data/duel.ts` と `data/pvp.ts`、測定は `tools/balance/duel.sh`。新しい技・説明・調整は見下ろしだけを考える。技の説明は `src/data/skillText.ts`。横視点のコードは片付け中。
- モード：ストーリー（2部＋第四部）、遠征（ローグライク）、ランク戦（AIライバル＋オンラインの守り）、4組の混戦・陣取り、デイリー・週替わりイベント、レア敵の大発生など。
- リポジトリ名・内部の型名（`Tank`・`Pilot` など）は旧タイトル FORTRESS ROGUE（戦車ゲーム）の名残。互換のため据え置き。
- 開発者は有輝さん（日本語）。Mac も PC も無く、**スマホだけ**で確認している。確認は TestFlight の実機。UI の文言・説明は日本語、やさしい言葉で。

## 2. 技術と置き場所

- TypeScript（strict）＋ Vite ＋ Phaser 4（描画）＋ Three.js（3D 背景）、テストは Vitest、画面の確認は Playwright。
- iPhone アプリは Capacitor 8（`ios/`）。プラグイン：AdMob、課金（`@capgo/native-purchases`）、Preferences（セーブ）、Haptics、SplashScreen、App。
- オンライン対戦は Firebase（プロジェクト `arch-chronicle`、匿名ログイン＋Firestore。ルールは `firebase/firestore.rules`）。

| 場所 | 中身 |
| --- | --- |
| `src/core` `src/physics` `src/terrain` `src/combat` `src/turn` `src/ai` `src/meta` `src/data` | ロジック（Phaser・DOM に依存しない） |
| `src/data/` | 英雄・魔物・武器・ステージ・ガチャ・報酬などの数値（`heads.ts` 頭の範囲、`json/hit.json` 命中倍率、`gacha.ts`、`monetizeConfig.ts`、`spendLimit.ts` など） |
| `src/ui/` | Phaser のシーン（`BattleScene` `HudScene` `SelectScene` `ShopScene` …）と UI 部品。狙いの操作は `aimFine.ts`・`HudScene`、敵・オートの狙いは `aiController.ts` |
| `src/rendering` `src/effects` `src/background` `src/audio` | 描画・演出・背景・音（Web Audio） |
| `src/net` | オンライン対戦（Firebase） |
| `src/platform` | iPhone アプリ側との橋渡し（広告・課金・保存など） |
| `public/` | 画像・音（加工済み） |
| `tools/` | 絵の切り出し・変換（`tools/sprites` `tools/art` `tools/portraits` …、Python）、リリースの確認（`tools/release`）、App Store Connect の状態（`tools/ci`） |
| `tests/` | Vitest。`*.sim.test.ts` は AI どうしの対戦でバランスを測るもの |
| `e2e/` | Playwright（ビルドしたものを開いて操作・スクショ） |
| `docs/` | 設計判断・手順書・絵の注文書（`ART_PROMPTS_*.md`） |

## 3. コマンド

```bash
npm ci           # package-lock.json どおりに入れる（Node 20 以上、22 推奨）
npm run dev      # 開発サーバー（ブラウザで横画面）
npm test         # Vitest
npx tsc --noEmit # 型チェックだけ
npm run build    # 型チェック + 本番ビルド（dist/）
npm run e2e      # Playwright（ビルド後のプレビューで操作＋スクショ）
npm run ios:sync # build して ios/ に反映（Mac が要る作業はクラウドで行う。下の4）
npm run release:check  # 公開前のチェック一覧（✗ が 0 件で OK）
```

- 変更のたびに `npm test` と `npm run build` を通してから送る。
- `tests/zz_ffa_len.sim.test.ts` は `/dev/stdout` に書くので、環境によっては変更と関係なく失敗する（既知）。

### 難しさの測り方（DECISIONS 745）

- `bash tools/balance/valleyStory.sh storm,guardian,medic`（1組 約1分）。引数は英雄ID3人、複数の組は空白で区切る。章ごとに auto＝おまかせ、call＝技を指示した時の勝率が出る。
- 実際に育つ量（レベル・技・装備・覚醒）が前提。全員Lv1や一律の倍率で測らない。
- 種が固定なので、Claude でも Codex でも同じコードなら同じ結果になる。数値を変えたら、前後を同じ組で比べて DECISIONS に残す。
- 基準：回復か守備はほぼ必須。両方いればおまかせで90%以上、守りだけなら指示で安定、火力だけは2章から崩れる。

## 4. ブランチと TestFlight

- **開発版（作業の土台）：`claude/aim-crater-stages`**。ここに直接コミットして push してきた。`main` は古いので使わない。
- **TestFlight：`claude/ios-testflight` に push するとビルドが走る**（`.github/workflows/ios-testflight.yml`、GitHub のクラウドの Mac `macos-26`）。いつも開発版と同じコミットを早送りで push する（例：`git push origin claude/aim-crater-stages:claude/ios-testflight`）。docs だけの変更は走らない（paths-ignore）。
  - ビルド番号は Actions の実行番号。バージョンは `src/data/version.ts` と Xcode の MARKETING_VERSION（1.0.0）。
  - 署名に使う設定（値は書かない）：Variables `APP_STORE_CONNECT_ISSUER_ID` `APP_STORE_CONNECT_KEY_IDENTIFIER`、Secrets `APP_STORE_CONNECT_PRIVATE_KEY` `CERTIFICATE_PRIVATE_KEY`。手順は `docs/IOS_CI.md`。
  - ほかのワークフロー：`asc-status.yml`（App Store Connect の状態を読むだけ）、`make-signing-key.yml`（署名の鍵を作る。1回きり、済み）。
- **送る・ビルドするのは有輝さんの OK をもらってから**（「送ってビルド」など）。いくつかの直しを「まとめてビルド」することが多い。
- バンドルID：`jp.motsu.archchronicle`（変えられない）。
- `claude/ui-shots` `claude/store-shots` などはスクショ撮影用の使い捨て。

## 5. 設計判断の記録（docs/DECISIONS.md）

- 変更ごとに `## 番号. 見出し（日付）` の節を末尾に足す（最新は 517）。番号はコミットの文にも入れる（例：「…（DECISIONS 516）」）。
- 書くこと：有輝さんの言葉（「」で引用）、原因、直し方（触ったファイル・定数名）、**仮の数値はそう書く**、テスト、代わりに起きうること。
- 進捗は `docs/PROGRESS.md`。

## 6. アーキテクチャの鉄則（変えない）

1. **ロジックと描画の分離**：`src/core` `src/physics` `src/terrain` `src/combat` `src/turn` `src/ai` `src/meta` `src/data` は Phaser / Three.js / DOM に依存しない（Node の Vitest で動く）。
2. **決定論**：戦闘ロジックの乱数は `core/rng.ts` のシード付き RNG。`Math.random()`・`Date.now()` は演出専用コードだけ。
3. **固定タイムステップ**：物理は `data/balance.ts` の `FIXED_DT` 単位。
4. **連続衝突判定**：弾は1ステップを `COLLISION_SUBSTEP`（0.75px）以下に分けて判定（すり抜け禁止）。
5. **AI に特別な物理を与えない**：AI は戦闘と同じ `combat/shot.ts` の `advanceProjectiles` / `simulateShot` で弾道を予測する。
6. **データ駆動**：英雄・武器・ディレイ・命中倍率・ステージは `src/data/` の定義で調整できること。新武器は `WeaponDef` の追加と（必要なら）`combat/weaponBehaviors.ts` への登録だけ。
7. **記録可能性**：`BattleCommand`・シード・`BattleEvent` は `Battle` が記録し、リプレイで同じ結果になることをテストで担保。
8. **メタ要素**（ガチャ・所持・通貨・課金上限）は `src/meta/` に純粋関数で、乱数は注入。実効性能は `combat/loadout.ts` の `effectiveTankDef` を通し、戦闘側は `battle.defOf(t)` を使う。
9. 地形は `Terrain.serialize()` / `deserialize()` できるように保つ。

コーディング：TypeScript strict、`any` は原則なし。UI テキストは日本語。ドット絵はアンチエイリアス無し・整数倍拡大。

## 7. 公開（App Store）までに戻す・直すこと

詳しくは `docs/RELEASE.md`（`npm run release:check` で一覧になる）。

- `src/data/monetizeConfig.ts`：`enabled: false`（課金はまだテスト）→ App 内課金の準備ができたら `true`。`admob.testing: true`（テスト広告）→ **公開直前に `false`**。`ads: true`（広告は AdMob の本物の ID）。
- `src/data/gacha.ts`：`unlockAllHeroes: true`（テスト用に全員解放）→ `false`。`freePulls` は今 `false`（`true` に戻っていないか確かめる）。
- App Store Connect のアプリ名が「あアーチクロニクル」と打ち間違えている → 新しい名前「ウィンクロ - ウィンクルクロニクル」に直す（有輝さんがブラウザで行う）。
- App 内課金の商品ID：`jp.motsu.archchronicle.` ＋ `gems_120` `gems_650` `gems_1400` `gems_3800` `starter_pack`（消耗型。`src/data/shop.ts`）。
- 年齢ごとの月の課金上限（DECISIONS 478）：15歳以下 ¥5,000、16〜17歳 ¥10,000、18歳以上なし（仮。ガイドラインに合わせて確定する）。
- App のプライバシー（栄養成分ラベル）：AdMob の分に加えて、**オンライン対戦（Firebase）の分**（匿名のユーザーID・対戦のデータ、目的は「アプリの機能」）を申告する。プライバシーポリシーは `src/data/legal.ts`。
- 法律のページ：`npm run release:legal` で `public/legal/*.html`。

## 8. 端末での確認待ち（仮の数値・未確認）

有輝さんが実機で試して OK を出すまでは仮。変えるときは DECISIONS に書く。

- **TestFlight にまだ入っていない**：DECISIONS 514〜516（精密ボタンは狙っている時だけ、パワーメーター 1.3→1.8 秒、「離したら発射」と出ている間は離せば必ず撃つ）。開発版 `92d308b` まで。最後の TestFlight は `d1d3a39`（513 まで）。
- 狙いの操作（502・503・507・511〜516）：微調整の効き方、真っ直ぐな弾の届く距離と強さの関係、精密狙いの入り方と取り消し、`AIM_BTN_LINGER_MS`（2.5 秒）、`BattleScene.POWER_FILL_SEC`（1.8 秒）。
- 頭のクリティカル：倍率 1.5（`json/hit.json` の `weakPoint`）、頭の範囲（`src/data/heads.ts`、474）、弾の進む向きで頭を判定（508）。雷の連鎖・使い魔の攻撃はクリティカルにしない（509）。
- 録画の音の途切れ（「ブー」）の直し その2（513、受け渡しをいつも 25 ミリ秒）：端末でまだ確かめていない。
- 遠征の報酬（473：伝説装備 15%・天井 12 など）、ストーリーの重要な敵のわざ（476）、新キャラ（イグニス・マグナ・ヒバナ・レオナ・ザカール・ドラクス・バルド・オルガ、480・497・506）、レア敵と大発生（478・499）、ヴァルゼス「深淵の軍勢」・セラフィナ「不死の聖域」（488）の数値はどれも仮。

## 9. 残っている課題

- 録画の音：513 でも直らなければ、BGM と効果音を Web Audio から iPhone の AVAudioEngine に移す（Capacitor のプラグインを足して鳴らし方を移す大きな変更。513 の節に方針）。
- ノエルの強さ：頭のクリティカルを直した後、ティア測定（`tests/balance_tier.sim.test.ts`）で S に入った。ノエルの特性（仲間が頭への一撃必殺を受けない）が効きすぎていないか確かめる。
- 敵の AI（やさしい）が、ときどきおかしな方向に撃つ：やさしい AI の狙いのぶれが大きすぎるため。直すかは有輝さんに確かめる。

## 10. 絵と音

- キャラ・魔物・アイコン・背景の絵は、有輝さんのアカウントの ElevenLabs で生成し、有輝さんが元の画像を保存して渡してくれたものを `tools/` のスクリプトで切り出して `public/` に入れている。生成にはクレジット（お金）がかかるので、**作る前に必ず有輝さんの OK をもらう**（枚数と見込みのクレジットを伝える）。
- **キャラの絵を頼むときは頭身を必ず指定する（ドット絵のキャラは約 2.5 頭身）**。既存の絵をお手本につけて頼むと絵柄がそろう。
- 受け取るのは**元の画像（スクリーンショットではなく）**。
- 注文書（プロンプト）は `docs/ART_PROMPTS_*.md`、絵の状況は `docs/ASSET_STATUS.md`、ドット絵の決まりは `docs/SPRITE_SPEC.md`。
- `public/` のファイル数が増えている（500 をこえている）。画像のメモリは 493 で約 204MB に減らした。絵は使うときに作る・読む作りを保つ。
- 効果音・ダメージの数字などはコードで描くものも多い（`src/ui/popDigits.ts` など）。

## 11. 新SSRの追加時（必須・DECISIONS 586）

- SSRは、複数の敵・味方に作用する技か、単体に突出した火力を出す技を最低1つ持たせる。対象や条件を技の説明に明記し、`tests/ssrRoles.test.ts` に実際の戦闘定義で確認する検査を加える。

- 新しいSSR英雄を追加するときは**通常攻撃を含む全技の専用アイコンと、大技に合わせた専用の強演出を必ず生成**し、ゲームに組み込む。アイコンは `src/data/icons.ts` の `HERO_ICON` と `ICON_IDS` に登録する。共通・仮アイコンで完了にしない。費用や生成枠の確認は10節の通り。
- SSRの大技は本人の立ち絵のカットインと、技の内容・形・動きが分かる個別のBlenderアニメーションにする（`tools/art/skill_cinematics.py`）。通常版と軽量版を出力し、使用する英雄がいる戦闘だけ読み込む。R・SRの代表技にはキャラごとに異なる図案と動きを用意する（`src/ui/heroMarks.ts`）。レアリティ共通映像は背景光に使う。
- 発動、キャラの動き、着弾・効果付与、ダメージ数字、音のタイミングを合わせる。暗転と演出は敵味方の後ろに置く。実際の戦闘で等速と倍速を確認し、終了後にカメラ・操作が戻ることをPlaywrightで検査する。
