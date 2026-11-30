# 装備品アイコンの生成指示（そのまま貼り付け用）

**レアリティは装備の種類ではなく、1つずつの個体の強さで決まります**（同じ旅人のブーツでも R も SSR もある）。
そのため、アイコンの絵には**レアリティを描き込みません**。枠の色・光・きらめきはゲーム側で個体のレアリティに合わせて重ねます。

- 1種類につき1つの絵（全11個）。2回に分けて生成します。
- 毎回、**これまでのスキルアイコンのシートを1枚添付**してください（絵柄をそろえるため）。例：`art/source/icons/icons_sheet1.png`

---

## 1枚目（6個）

```
Game UI item icon art, polished hand-painted pixel-art style with crisp dark outlines, same rendering style as the attached reference icon sheet.
Only the item itself, no frame, no border, no background panel, no glow, no sparkles, no light rays: the game adds the frame and rarity effects.
Each item centered and large, bold readable silhouette that still reads at 60 pixels, light from the upper left.
Pure black background. No text, no letters, no numbers.
A sheet of 6 separate items in one row, each in its own 400x400 pixel area, with 40 pixels of empty black space between them:
1) worn brown leather travel boots with brass buckles
2) a silver ring with a small cyan protective gem
3) a heavy iron bracer with a red gem
4) a long pure white feather with a pale blue tip, a hair ornament
5) a light green feather with small swirling wind lines around it, a hair ornament
6) an ornate golden circlet with a red hawk-eye gem in the center and small wing motifs
```

---

## 2枚目（5個）

```
Game UI item icon art, polished hand-painted pixel-art style with crisp dark outlines, same rendering style as the attached reference icon sheet.
Only the item itself, no frame, no border, no background panel, no glow, no sparkles, no light rays: the game adds the frame and rarity effects.
Each item centered and large, bold readable silhouette that still reads at 60 pixels, light from the upper left.
Pure black background. No text, no letters, no numbers.
A sheet of 5 separate items in one row, each in its own 400x400 pixel area, with 40 pixels of empty black space between them:
1) a fiery orange orb held in a dark iron claw setting, with yellow flame patterns inside
2) a pair of green acrobat gloves with a small coiled rope and a silver hook charm
3) an elegant gold necklace with a crescent moon pendant and a pale blue moonstone
4) a black hooded cloak with crimson lining and gold clasps, folded
5) an ornate purple talisman with gold filigree and a glowing green rune gem
```

---

## うまくいかないとき（最後に1行足す）

枠や背景の板が描かれる：
```
Absolutely no frame and no background shape, only the item on pure black.
```

光やきらめきが付く：
```
No glow, no aura, no particles around the item.
```

---

## 並びと装備の対応（切り分け用）

| シート | 番号 | ID | 装備 |
| --- | --- | --- | --- |
| 1 | 1 | hal | 旅人のブーツ |
| 1 | 2 | mina | 守りの指輪 |
| 1 | 3 | gou | 力の腕輪 |
| 1 | 4 | sora | 遠見の羽根 |
| 1 | 5 | kaze | 風読みの羽根 |
| 1 | 6 | rei | 鷹眼のサークレット |
| 2 | 1 | kagura | 爆炎の宝珠 |
| 2 | 2 | jin | 軽業の手袋 |
| 2 | 3 | artemis | 月女神の首飾り |
| 2 | 4 | crow | 影渡りの外套 |
| 2 | 5 | elena | 賢者の護符 |

ゲーム側の見た目（個体のレアリティごと）：R＝青い縁、SR＝紫の縁と光、SSR＝金の縁・光・星のきらめき。
