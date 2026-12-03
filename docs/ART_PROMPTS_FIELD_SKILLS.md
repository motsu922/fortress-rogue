# 押すだけの固有スキル（月夜・雷雲・聖域）の画像の生成プロンプト（そのまま貼り付け用）

SSR の新しい固有スキル（DECISIONS 161）の画像です。今は似たアイコンと、コードで描いた雲・ドームで代わりにしています。届いたものから差し替えます。

| # | 画像 | 使う所 | 必須度 |
| --- | --- | --- | --- |
| 1 | わざのアイコン3つ（月夜・雷雲・聖域） | 戦闘中のわざのボタン・キャラ詳細 | ◎ |
| 2 | 雷雲（横に長い1枚） | 雷雲が続いている間、戦場の上空に浮かぶ | ○ |
| 3 | 聖域のドーム（1枚） | 聖域が続いている間、セラフィナのまわりに出る | ○ |

---

## 1. わざのアイコン3つ（横1列）

**`art/source/icons/icons_sheet1.png`（今のわざのアイコン）を添付**してください。同じ金の八角形の枠にそろえます。

```
Game UI icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, rich painterly fantasy rendering with bold shapes and strong highlights.
3 icons in one horizontal row, evenly spaced, each readable at 60 pixels with one clear central subject:
1) a huge glowing full moon over a dark starry night sky with a few small stars, deep navy and lavender colors
2) a dark thundercloud with bright blue lightning bolts striking down, stormy blue and white colors
3) a radiant golden holy dome of light with white angel feathers around it, gold and white colors
Pure black background outside the frames. No text, no letters, no numbers.
```

## 2. 雷雲（横長・背景は透過）

```
A long horizontal band of dark storm clouds for a 2D fantasy game, painterly glowing style, seen from the side, about 2048 x 400 pixels.
Heavy dark blue-gray thunderclouds with lighter edges, a few faint blue flashes of lightning glowing inside the clouds, the bottom edge soft and ragged.
The left and right ends fade out so it can be tiled side by side.
Fully transparent background. No ground, no characters, no text.
```

## 3. 聖域のドーム（背景は透過）

```
A magical holy sanctuary dome effect for a 2D fantasy game, painterly glowing style, centered, about 1024 x 1024 pixels.
A translucent golden hemisphere of light resting on the ground, with a glowing circle of holy runes on the ground at its base, soft white light rays rising inside, and a few floating white feathers and sparkles.
The dome must be see-through so characters inside can still be seen.
Fully transparent background. No characters, no text.
```

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| ドームが不透明 | `The dome is mostly transparent, only its edges glow.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |
