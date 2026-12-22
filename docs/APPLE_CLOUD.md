# Apple連携と機種変更（DECISIONS 642）

## 遊ぶ人の手順

- ホームの「データ引き継ぎ」または設定の「クラウドセーブ」を開く。連携しなくても遊べる。
- 旧端末で「Appleでサインイン」→「この進行を保存」。機種変更の直前に「今すぐ保存」を押し、保存日時と内容を確認。新端末で復元を確認するまで旧端末を消さない。
- 新端末で同じApple Accountを選び、日時・クリア面数・英雄数・ダイヤ数を照合。「このiPhoneに引き継ぐ」→「置き換えて再起動」。保存が表示されない場合は新規保存せずアカウントを確認する。
- 別々に遊んだ進行は合算しない。旧端末には進行が残るが、引き継ぎ後は旧端末で購入やプレイを続けない。新端末に別の決済記録があると上書きを止める。
- 端末設定、生年月、対戦・運営メールの匿名ID、未受取の個別メールは移らない。旧端末で先に受け取る。取得した報酬、受領済みの記録、ゲーム内のランクは進行に含まれる。
- サインアウトまたは端末のリセットで自動更新を止める。クラウドを消すには「アカウント削除」からAppleで再認証。連携専用のFirebaseアカウントと保存を削除する。端末や他サービスのデータは別途管理する。

## 初回の本番設定（未適用）

1. Apple DeveloperのIdentifiersで既存の jp.motsu.archchronicle に Sign in with Apple を設定する。App/App.entitlements と一致する配布用プロファイルを再生成し、CIの署名で選択されることを確認。旧プロファイルのままビルドしない。
2. Firebase arch-chronicle で同じバンドルIDのiOSアプリを登録（2026-12-22の照会時は未登録）。Authentication のAppleプロバイダを有効化し、アカウント削除時の認可取り消しにも必要なServices ID、Team ID、Key ID、Sign in with Apple用の秘密鍵を設定する。Services IDは同じApp IDに関連付け、戻り先はFirebaseが示すURLを登録。秘密鍵をリポジトリ、チャットやゲームに置かない。既存の匿名・Google認証は維持する。
3. 本番の既存ルールに差分がないか照合し、firebase/firestore.rules の cloudSaves 追加分を含めて firebase deploy --project arch-chronicle --only firestore:rules で反映する。運営画面の配信は不要。
4. 実機のテスト用アカウントで初回、キャンセル、再起動、圏外からの復帰、別端末での復元、旧端末の更新拒否、Apple再認証・削除・再登録を確認。購入はテスト環境で確認する。プライバシー申告と公開サイトの案内も更新する。

[Firebase公式のApple連携と解除手順](https://firebase.google.com/docs/auth/ios/apple)

## 動作と検証

- 1人につき最新1件。Firebase Auth の arch-cloud と Firestore cloudSaves/{uid} を使用。運営メールの arch-ops とは独立。更新時と引き継ぎ時には直前の世代をトランザクションで照合し、新しい世代と保存日時を発行する。古い端末からの保存や削除済みデータの自動再作成を拒否する。
- 端末上のセーブが正本。通信断や強制終了時に最後の操作がクラウドに届かない場合がある。端末のゲームデータを保存する仕組みで、取引のサーバー検証・複数端末の同時プレイ・改ざん防止・世代別ロールバックは対象外。
- ローカル検証は docs/OPS_FIREBASE.md の demo-arch の手順を使用。node tools/ops/rules.mjs はローカルのFirestoreを初期化する。次に node tools/ops/cloud.cjs で、Appleのネイティブ応答を模した2つの独立ブラウザから実際のゲームとAuth / Firestoreのエミュレーターを確認。実機のAppleや認可取り消しには接続しない。
