# 装備品アイコンの生成指示（そのまま貼り付け用）

3回に分けて生成します。毎回、**これまでのスキルアイコンのシートを1枚添付**してください（枠の形と絵柄をそろえるため）。
例：`art/source/icons/icons_sheet1.png`

---

## 1枚目：R（5個）

```
Game UI item icon, polished hand-painted pixel-art style with crisp dark outlines, same style as the attached reference icon sheet.
Each icon inside an octagonal ornate frame with small diamond studs at top and bottom, the item centered and large, bold readable silhouette that still reads at 60 pixels.
Pure black background outside the frames. No text, no letters, no numbers.
Rarity R (common): plain bronze frame without gems, a calm dark blue-gray background inside the frame with a soft simple gradient, no glow, no particles. The item looks simple and well-worn.
All frames must be identical in shape and size.
A sheet of 5 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) worn brown leather travel boots with brass buckles
2) a silver ring with a small cyan protective gem
3) a heavy iron bracer with a red gem
4) a long pure white feather with a pale blue tip, a hair ornament
5) a light green feather with small swirling wind lines around it, a hair ornament
```

---

## 2枚目：SR（3個）

```
Game UI item icon, polished hand-painted pixel-art style with crisp dark outlines, same style as the attached reference icon sheet.
Each icon inside an octagonal ornate frame with small diamond studs at top and bottom, the item centered and large, bold readable silhouette that still reads at 60 pixels.
Pure black background outside the frames. No text, no letters, no numbers.
Rarity SR (rare): silver frame with small violet gems at the corners, a deep purple background inside with a soft violet glow behind the item, a few small violet sparkles around it. The item looks finely crafted.
All frames must be identical in shape and size.
A sheet of 3 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) an ornate golden circlet with a red hawk-eye gem in the center and small wing motifs
2) a fiery orange orb held in a dark iron claw setting, with yellow flame patterns inside
3) a pair of green acrobat gloves with a small coiled rope and a silver hook charm
```

---

## 3枚目：SSR（3個）

```
Game UI item icon, polished hand-painted pixel-art style with crisp dark outlines, same style as the attached reference icon sheet.
Each icon inside an octagonal ornate frame with small diamond studs at top and bottom, the item centered and large, bold readable silhouette that still reads at 60 pixels.
Pure black background outside the frames. No text, no letters, no numbers.
Rarity SSR (legendary): radiant gold frame with large red and blue jewels at the corners, a bright golden radial light burst behind the item, many shining star sparkles and floating light particles, a subtle rainbow shimmer on the frame edge. The item looks magnificent and legendary.
All frames must be identical in shape and size.
A sheet of 3 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) an elegant gold necklace with a crescent moon pendant and a pale blue moonstone
2) a black hooded cloak with crimson lining and gold clasps, folded
3) an ornate purple talisman with gold filigree and a glowing green rune gem
```

---

## うまくいかないとき（最後に1行足す）

レアリティの差が小さい：
```
Make the rarity difference very obvious: R is plain and dull, SSR is extremely bright and sparkling.
```

枠の外に色やもやが出る：
```
Absolutely nothing outside the frames, pure black background.
```

---

## 並びと装備の対応（切り分け用）

| シート | 番号 | ID | 装備 |
| --- | --- | --- | --- |
| R | 1 | hal | 旅人のブーツ |
| R | 2 | mina | 守りの指輪 |
| R | 3 | gou | 力の腕輪 |
| R | 4 | sora | 遠見の羽根 |
| R | 5 | kaze | 風読みの羽根 |
| SR | 1 | rei | 鷹眼のサークレット |
| SR | 2 | kagura | 爆炎の宝珠 |
| SR | 3 | jin | 軽業の手袋 |
| SSR | 1 | artemis | 月女神の首飾り |
| SSR | 2 | crow | 影渡りの外套 |
| SSR | 3 | elena | 賢者の護符 |

並び順が違ったときは、送るときに順番を書き添えてください。
