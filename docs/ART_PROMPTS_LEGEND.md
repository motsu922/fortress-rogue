# 伝説の装備まわり 画像生成プロンプト（DECISIONS 316）

伝説の装備5種（死神の大鎌・狩人の長銃・清めの聖衣・永劫の片眼鏡・鷹の目の仮面）を引き立てる絵。
**3つとも生成済み・ゲームに入れた**（2026-12-08）。そのまま貼り付けて使える形。届いたらこちらで切り分け・透明化してゲームに入れる。

- 参照画像：毎回 `public/sprites/gear/frame_ssr.png` と `public/sprites/gear/legend_sheet.png` を添付（絵柄・線・影をそろえる）。
- 伝説の色：**赤橙 #ff5a30**（光の柱の色と同じ）＋ 黒に近い紫 ＋ 少しの金。
- 背景は完全に透明。文字は描かない。

---

## 1. 伝説の枠（frame_legend）【おすすめ】

- 1枚、**128×128**。装備アイコンの後ろに重ねる枠（今の frame_r / frame_sr / frame_ssr と同じ使い方）。
- 中央の約 96×96 は**空ける**（ここに装備の絵が乗る）。枠は外周 12〜16 ドットの中に収める。
- 置き場所：`public/sprites/gear/frame_legend.png`

```
16-bit pixel art game UI item frame, same art style, outline and shading as the attached reference frame (frame_ssr.png).
128x128 pixels, a square ornate border for a LEGENDARY item slot, thicker and more dramatic than the reference SSR gold frame.
The border stays within the outer 14 pixels; the central 96x96 area is completely empty and transparent (an item icon will be placed there).
Colors: fiery red-orange (#ff5a30) metal with molten glowing edges, dark purple-black 2-pixel outline, small gold rivets,
a small flame-shaped crest at the top center and tiny ember sparks at the four corners.
Light from the upper left, 3 shading tones, symmetrical left-right.
Fully transparent background. No text, no letters, no item inside the frame.
```

---

## 2. 伝説が落ちたときの演出（drop_legend_fx）【あると良い】

- 横に並べた**アニメーション 6コマ**のシート。1コマ **128×256**（縦長）、間は 32 ドット。
- 地面から立ちのぼる赤橙の光の柱と、舞い上がる火の粉・小さな紋章。今のコードで描いた柱の代わりに使う。
- 置き場所：`public/sprites/fx/drop_legend.png`（届いた物を詰めて 768×256 の1枚にする）

```
16-bit pixel art visual effect sprite sheet, same pixel style as the attached reference images.
6 animation frames in one horizontal row, each frame 128x256 pixels (tall), 32 pixels of empty space between frames.
A pillar of fiery red-orange (#ff5a30) light rising from the ground where a legendary item has dropped:
frame 1 a small burst on the ground, frames 2-3 the beam shoots upward, frames 4-6 the beam is full height and pulses,
with ember sparks and small glowing rune circles drifting upward. Bright white-yellow core, red-orange edges, soft fade at the top.
The bottom of the beam is at the bottom center of every frame (same position in all frames).
Fully transparent background. No text, no item, no characters.
```

---

## 3. 伝説の装備の大きな絵（legend_big）【あると良い】

- 5種を **256×256** で。手に入れた瞬間の大きな表示と、装備の詳細画面で使う。
- 中の 224×224 に収める。間は 32 ドット。並びは **大鎌 → 長銃 → 聖衣 → 片眼鏡 → 仮面**（今の legend_sheet と同じ順）。
- 置き場所：`public/sprites/gear/legend_big_sheet.png`（届いた物を詰めて 1280×256 の1枚にする）

```
16-bit pixel art game item illustrations, same design, art style, outline and shading as the attached reference sheet (legend_sheet.png),
redrawn at a larger size with more detail. A sprite sheet of 5 separate items in one horizontal row,
each 256x256 pixels, the item fills the central 224x224 area, 32 pixels of empty space between them, in this order:
1. Reaper's Scythe: a large black scythe with a curved dark-steel blade, purple runes on the blade, a bone-and-iron haft.
2. Hunter's Long Musket: a long ornate flintlock musket, dark walnut stock, brass fittings, engraved barrel.
3. Purified Holy Vestment: a white holy robe with gold embroidery and a glowing pale-gold sun emblem on the chest.
4. Monocle of Eternity: a gold-rimmed monocle on a fine chain, the lens shows a faint swirling cyan clock face.
5. Hawk-Eye Mask: a half-face mask shaped like a hawk's head, brown and bronze feathers, a red gem between the eyes.
Each item has a faint red-orange (#ff5a30) legendary glint on its edges. Dark purple-black 2-pixel outline,
light from the upper left, 3-4 shading tones, medium saturation with gold accents.
Fully transparent background. No frame, no circle, no badge, no text, no letters.
```

---

## よくある崩れと直し方

- 枠の中に何か描かれる → `The center must be completely empty and transparent.`
- 背景に色が付く → `Absolutely no background color, fully transparent.`
- 大きな絵が今の絵と別物になる → 参照画像の該当するコマだけを切り出して1つずつ添付し、1種ずつ生成する。
