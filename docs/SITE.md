# 開発者サイト「YSGAMING」

App Store Connect に入れる「サポートURL」と「プライバシーポリシーURL」の置き場所。

- 作り方：`npm run site` → `site/` ができる（法律のページは `src/data/legal.ts` から作るので、ゲーム内の表示と同じ文になる）
- 中身：トップ（`index.html`）、ウィンクルクロニクルの紹介（`arch-chronicle/index.html`）、サポート、プライバシーポリシー、利用規約、特定商取引法に基づく表記、資金決済法に基づく表示
- 置き場所の案：GitHub Pages のユーザーサイト（公開リポジトリ `motsu922.github.io` に `site/` の中身を置く）
  - トップ：https://motsu922.github.io/
  - サポートURL：https://motsu922.github.io/arch-chronicle/support.html
  - プライバシーポリシーURL：https://motsu922.github.io/arch-chronicle/privacy.html
  - `OPERATOR.siteUrl` は `https://motsu922.github.io/arch-chronicle/`（資金決済法の表示が siteUrl + `terms.html` を指す）
- 公開の前に：`src/data/legal.ts` の `OPERATOR`（氏名・メール・siteUrl）を埋めて `npm run site` で作り直す。【 】が残っていると表示に出る
