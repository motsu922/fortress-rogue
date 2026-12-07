# 武器・防具のアイコンの画像生成プロンプト（そのまま貼り付け用）

装備が「武器・防具・装飾品」の3部位になった（DECISIONS 306）。装飾品（ブーツ・指輪など11種）は描いた絵がある。
新しく足した **武器5種・防具4種** は、今はコードで描いたドット絵。描いた絵が届いたら差し替える。

## 共通のお願い（今までの装備品の絵と同じ）

- 参照画像：今の装備品の絵（`public/sprites/gear/gear_hal.png` など）か、キャラの絵 `art/source/flower_fairy_v2.png` を毎回添付（絵柄をそろえるため）。
- 1つ **128×128ドット**。絵はその中の 112×112 に収める。
- **背景は完全に透明**。円・枠・台座・文字は描かない（レアリティの枠はゲームが描く）。
- 小さく（約44ドット）表示しても何か分かる、はっきりしたシルエット。

## 共通プロンプト

```
16-bit pixel art game UI icon, same art style, outline and shading as the attached reference image.
128x128 pixels, the subject fills the central 112x112 area, centered, bold readable silhouette that still reads at 44 pixels.
Dark purple-black 2-pixel outline, light from the upper left, 2-3 shading tones, medium saturation with small gold accents.
A sprite sheet of separate icons in a grid, each icon 128x128 with 32 pixels of empty space between them:
{一覧}
Fully transparent background. No frame, no circle, no badge, no text, no letters, no glow halo around the icon.
```

### 1枚目：武器（5個・横に1列）

```
1) a straight steel longsword with a blue gem in the gold crossguard, pointing up-right diagonally
2) a slim curved dagger with a pale mint-green blade and small swirling wind lines, pointing up-right diagonally
3) a heavy dwarven battle axe with a single wide steel blade and orange rune glow on the edge, wooden handle
4) a large hunting longbow of dark wood with gold tips, the string drawn with an arrow nocked
5) a tall wizard staff of dark purple wood topped with a glowing pale-blue star crystal
```

### 2枚目：防具（4個・横に1列）

```
1) a brown leather traveler's vest armor with stitched seams and a buckled belt, front view
2) a polished steel knight's breastplate with shoulder pauldrons and a red gem in the center, front view
3) a flowing blue mage robe with white wind-pattern embroidery, front view on an invisible mannequin
4) an emerald green dragon-scale armor with overlapping scales, gold trim and a yellow gem, front view
```

| 番号 | ID | 装備 | 部位・主効果 |
| --- | --- | --- | --- |
| 武器-1 | w_sword | 鋼の剣 | 武器・攻撃力 |
| 武器-2 | w_dagger | 疾風の短剣 | 武器・素早さ |
| 武器-3 | w_axe | 破砕の斧 | 武器・地形を壊す力 |
| 武器-4 | w_bow | 鷹撃ちの弓 | 武器・弱点の倍率 |
| 武器-5 | w_staff | 星詠みの杖 | 武器・回復と強化の量 |
| 防具-1 | a_leather | 旅人の革鎧 | 防具・移動エネルギー |
| 防具-2 | a_plate | 鋼の鎧 | 防具・防御力 |
| 防具-3 | a_robe | 風織りの法衣 | 防具・受ける風の影響 |
| 防具-4 | a_dragon | 竜鱗の鎧 | 防具・最大HP |

並び順はこの番号どおりにしてください。こちらで切り分けて `public/sprites/gear/gear_w_sword.png` などに置き、`src/ui/gearIcon.ts` の `GEAR_ART` に足します（届いていない物は今のドット絵のまま）。

うまくいかないときの追加：
- 背景に円や枠が付く → `Absolutely no background shapes, no circles, no frames.`
- 小さくすると潰れる → `Simplify details, thick shapes, high contrast.`
