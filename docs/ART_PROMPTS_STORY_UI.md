# ストーリー画面の飾り絵のプロンプト（任意・DECISIONS 295）

2026-12 に10枚とも届き、組み込み済み（DECISIONS 296）。
全部が無理なら **1・2・3・5・10** の5枚だけでも効果が大きい。

## 共通の指定（すべてのプロンプトの最後に付ける）

```
dark gothic fantasy mobile game UI, deep purple and antique gold palette, ornate filigree, crisp clean edges, front view, no text, no letters, isolated on pure black background, high detail, 2D game asset
```

背景は黒で作る（こちらで透明にして組み込む）。

## 1. ステージ札の枠（stage_frame.png・700×400・中は空）

```
Ornate rectangular stage card frame, thin antique gold border with small amethyst gems at the four corners, delicate filigree along the top edge, the inside is completely empty and transparent window, slightly worn metal
```

## 2. ボス用の枠（stage_frame_boss.png・700×400・中は空）

```
Ornate rectangular stage card frame, menacing style, dark crimson and gold, small horned skull crest at top center, thorny filigree along the edges, ruby gems at the four corners, the inside is completely empty
```

## 3. ステージ番号の紋章（stage_medallion.png・128×128）

```
Round heraldic medallion badge, gold rim with laurel engraving, deep purple enamel center left blank for a number, small star on top
```

## 4. CLEAR の判子（stamp_clear.png・256×96）

```
Rubber-stamp style emblem, green-gold ink, rectangular double border, slightly rotated, worn ink texture, blank center for text
```

## 5. 錠前（padlock.png・128×128）

```
Heavy ornate iron padlock with gold rivets and a purple gem keyhole, gothic style
```

## 6. NEXT の目印（next_marker.png・160×96）

```
Golden arrow banner pointing down, small ribbon with sparkle, glowing, blank center for text
```

## 7. 難しさの札 3色（difficulty_badges.png・480×96、3つを横に並べる）

```
Three small pill-shaped badges side by side: green emerald, amber topaz, red ruby, each with a gold rim, blank centers
```

## 8. 報酬の札（reward_tile.png・280×264）

```
Square reward tile frame, gold border, soft radial glow in the empty center, little diamond ornaments in the corners
```

## 9. 章のタブ（chapter_tab.png・700×112）

```
Long horizontal chapter tab plate, carved dark wood inlaid with gold trim, a small crest at each end, empty center for text
```

## 10. 敵と戦場を見せる額縁（scene_window.png・900×480・中は空）

```
Wide ornate picture frame for a battlefield preview, gold frame with purple velvet inner edge and a stone base where characters stand, empty center
```

## 11. 古びた地図の紙（parchment_map.webp・1952×1152・任意）

ステージの中身の窓の下地。今はプログラムで描いている（DECISIONS 297）。届けば差し替える。真ん中は文字や部品を載せるので、模様は薄く・端に寄せる。

```
Antique fantasy treasure map parchment, aged yellowed paper with burnt and torn edges, faint ink coastlines, tiny mountains and forests drawn near the edges, dotted travel route, small compass rose in the bottom right corner, faded latitude grid, coffee stains, the center area is mostly plain and light so text can be placed on it, flat top-down view, fills the whole image, no text, no letters, 2D game UI background
```
