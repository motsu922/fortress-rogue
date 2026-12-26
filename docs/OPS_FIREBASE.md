# ウィンクルクロニクル 運営の手順（DECISIONS 637）

## 構成と初回公開

運営画面は ops/ から単独ビルドする。docs/ops-console.html と docs/ops-mail.html は引き続き配信しない試作。運営画面は https://arch-chronicle.firebaseapp.com/ops/ 。スマホではSafariかChromeの通常タブで開き、同じタブでGoogleログインを完了する。従来の https://arch-chronicle-ops.web.app は未ログインのスマホを新URLに転送し、PCではポップアップを維持する。2026-12-22 に本番の専用サイトと Firestore ルールを公開し、空の公開予定を確認。同日にGoogle認証を有効化。設定用の一時権限を解除した後に、登録した運営管理者1人のログインと配信履歴の取得を確認済み。

1. Firebase CLI で `firebase login --interactive`。ブラウザでプロジェクト arch-chronicle を管理できる Google アカウントを選ぶ。パスワード・ログインコード・サービスアカウントの鍵をリポジトリに入れない。
2. `firebase projects:list` と `firebase hosting:sites:list --project arch-chronicle` で対象を確認。専用サイトが未作成なら `firebase hosting:sites:create arch-chronicle-ops --project arch-chronicle`。別用途で使われているサイトは上書きしない。名前が取れないときは未使用の専用名を選び firebase.json の hosting.site も変更する。
3. Authentication で既存の匿名認証を維持し Google を有効にする。運営サイトのドメインが承認済みか確認する。Firestore の現行ルールを控え、firebase/firestore.rules の対戦部分と差分があれば統合してから公開する。
4. `npm ci`、`npm test`、`npm run build`、`npm run ops:build`。`node tools/ops/login.cjs` でスマホの遷移を検査。作業ツリーの .env.production が対象を指すことを確認。Hosting はサイト全体を置き換えるので、既定サイトに /ops/ 以外のコンテンツが追加された場合は必ず統合する。まず `firebase deploy --config firebase.ops.json --only hosting --project arch-chronicle` で .ops-login を既定サイトに反映し、上記URLで画面を確認。次に `firebase deploy --only hosting --project arch-chronicle` で .ops-build を従来サイトに反映。ルール初回公開・更新時のみ `firebase deploy --only firestore:rules --project arch-chronicle`。アプリの配布は別途許可後に行う。
5. 運営画面の Google ログイン後、表示された UID と Firebase Authentication の自分のメール・UID が一致することを確認。Firestore コンソールで opsAdmins コレクションに自分の UID をドキュメントIDとする文書を1件作る。例として role フィールドに admin を入れる。権限は文書の存在で決まる。アプリや運営画面から自分に権限を付与することはできない。権限を取り消すときは文書を削除する。ログインし直して表示を確認。
6. 端末の「設定」→「プレイヤーID」で取得したテスト用IDに限り、許可を得た上で個別配信を検証する。本番の全員配信やボーナス変更は実ユーザーに反映される。試験目的ではエミュレーターを使う。

## 日常の操作

- 企画・告知で開始・終了を日本時間で入力する。倍率は1が通常。倍率だけ、告知だけ、限定イベントと倍率の併用が可能。同じ効果と限定イベントはそれぞれ期間重複を拒否。開始を含み終了を含まない。開催前の公開予定はクライアントから読めるため未発表の秘密は書かない。
- 運営メールはチュートリアル開始時から自動登録。通信に失敗したらホームやメールで再試行する。従来のメールと同じ一覧に表示し、配信停止の操作は設けない。ゲーム外へのメールやプッシュ通知は送らない。全員向けの添付プレゼントは配布開始後の新規登録・データリセットも期限内であれば対象（IDごとに1回）。本文のみは送信日時までに登録した人、個別は送信時に登録された宛先IDのみ。データリセット後は旧ID宛ての個別メールを引き継がない。対戦IDと混同しない。日時指定・即時、本文のみ・無償分の添付に対応。報酬は1人あたりで入力する。確認画面の合計は現在の人数による見込みで、予約中・配布中に人数が変わる場合がある。新しいアプリの配布前に firebase/firestore.rules を反映する。
- 予定・履歴で複製、予約取消、開催中の企画停止が可能。送信済みメールは変更・取消できない。下書きは同じブラウザ内だけに保存する。共有端末に宛先や本文を残さない。
- 公開企画は起動・復帰・プレイ中に取得。成功後の再取得は最短5分間隔。既知の開始・終了は端末時計で判定。通信失敗時は前回取得分を期限内で使う。新しい企画や途中停止は再取得まで届かない。メールの受け取りは通信必須で、期限はFirestore側でも検証する。
- 訓練は既知の期間の重なりだけを清算。週替わりと限定枠は別々に報酬を管理。装備は開戦時に確率を固定。通常ドロップだけ変更し、ボス確定枠やレア度割合、召喚は変えない。

## データと限界

opsPublic/live は公開企画一覧。opsPrivate/schedule は直近の企画・メール履歴、opsAudit は運営の操作記録。opsDispatch/{宛先}/letters は配信内容。opsRecipients/{uid} に登録日時、receipts に受取記録を保存する。運営者による登録と公開データは同一トランザクションで更新する。管理一覧は終了後90日分を次回更新時に残す。管理文書のサイズは運用中に監視し、配信量が大きくなる前に履歴の分割を行う。配信原本と監査記録は自動削除しない。運営の個別宛先は監査記録にも残る。Firestore の使用量を確認する。

受信箱の匿名アカウントとセーブは端末ごと。受領確定後に保存が途切れた場合は同じ端末でメールを開くと保留分の保存を再試行する。端末内データの消失に対するアカウント復元、複数端末の残高同期、サーバーでのゲーム全体の所持数管理は含まない。設定上の無償ダイヤ以外の有償通貨は送れない。App Store のプライバシー申告にメール用匿名ID・登録・受領記録の追加を確認する。

## ローカル検証

使い捨ての demo-arch 専用。Firestore エミュレーターを 127.0.0.1:8197、Auth エミュレーターを 127.0.0.1:9297 で起動する。ルールは `node tools/ops/rules.mjs` で適用・検査する。この検査は demo-arch のエミュレーターのデータを消すため、本番資格情報は付けない。

VITE_FIREBASE_PROJECT_ID=demo-arch と VITE_FIREBASE_API_KEY=demo-key を開発プロセスにのみ設定。運営画面を `npx vite --config ops/vite.config.mjs --host 127.0.0.1 --port 6317`、ゲームを `npx vite --host 127.0.0.1 --port 6318` で起動し、`node tools/ops/flow.cjs` で通し確認。必要なら PW_CHROMIUM にブラウザ実行ファイルを指定する。公開ビルドにエミュレーター切り替えを含めない。
