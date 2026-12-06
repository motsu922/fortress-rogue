# メニューのアイコン生成プロンプト（そのまま貼り付け用）

戦闘以外のどの画面でも、画面の端に出すメニューのアイコンです（召喚・設定・ショップ・ミッション・お知らせ・メール）。
**これまでのアイコンと同じ見た目**（金の八角形の枠・色つきの光る背景・塗りの濃い絵）にそろえます。

- 1枚に6個（3列×2段）。
- **これまでのアイコンのシートを1枚添付**してください：`art/source/icons/icons_sheet1.png`
- 並び順は番号どおりにしてください（こちらで切り分けて `icon_menu_{ID}.png` にします）。
- 小さく（画面で 50〜60 ドット）出すので、形ははっきり・細かい模様は少なめにします。

| 番号 | ID | 名前 |
|---|---|---|
| 1 | summon | 召喚 |
| 2 | settings | 設定 |
| 3 | shop | ショップ |
| 4 | mission | ミッション |
| 5 | news | お知らせ |
| 6 | mail | メール |

```
Game UI menu icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 50 pixels: one clear central subject, big simple silhouette, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 6 separate icons in a grid of 3 columns and 2 rows, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a glowing magic summoning circle with a bright crystal rising from its center, violet and gold background
2) a large silver cogwheel with a smaller golden cogwheel overlapping it, steel blue background
3) a plump brown leather coin pouch tied with a gold string, with a few gold coins spilling out, warm orange background
4) an unrolled parchment scroll with three red check marks and a gold wax seal, green background
5) a golden hand bell ringing with sound wave arcs, red background
6) a sealed cream-colored envelope with a red wax seal shaped like a star, sky blue background
```
