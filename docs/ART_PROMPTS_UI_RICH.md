# 戦闘画面 UI をリッチにするための画像生成プロンプト

戦闘画面の枠・ボタン・ゲージ類を、ゲームが線で描いている今の見た目から、絵の部品に置き換えるための指示文です。
できた画像を `art/source/ui/` に置いてもらえれば、こちらで切り分け・圧縮して `public/ui/` に入れ、ゲームに組み込みます（絵が無い部品は今の描き方のまま動きます）。

---

## 1. 統一のルール

| 項目 | 決まり |
| --- | --- |
| 参照画像 | キャラと同じ `art/source/flower_fairy_v2.png` を毎回添付（色味・輪郭をそろえる） |
| 絵柄 | 16-bit ピクセルアート、ダークファンタジー（ゴシック）。**くすんだ紫の地＋古い金の縁取り**、ところどころに宝石 |
| 色 | 地：濃い紫 `#211a2e`〜`#2e2442`／縁：古い金 `#d8b060`（影 `#5e4a6e`）／強調：明るい金 `#ffd870`・赤 `#e85a4a` |
| 光 | 左上から。影は2〜3段。縁に1ドットのハイライト |
| 背景 | **完全に透明**（部品の外側） |
| 文字 | **描かない**（文字はゲームが重ねる。日本語の大きさを変えられるように） |
| 大きさ | 下の表の大きさで。ドットはつぶさず、拡大しても角が立つように |

### 伸ばして使う枠（9スライス）

「9スライス」と書いた部品は、四隅の飾りはそのまま・辺と中は引き伸ばして色々な大きさに使います。
**四隅の飾りは角から 32 ドット以内**に収め、辺の模様は単純な繰り返しに、中はほぼ無地にしてください。

---

## 2. 共通プロンプト（`{部品}` と `{大きさ}` を差し替え）

```
16-bit pixel art game UI element, dark gothic fantasy style matching the attached reference image.
Muted deep purple base (#211a2e to #2e2442) with an ornate antique gold trim (#d8b060), small jewel accents,
light from the upper left, 2-3 shading tones, crisp 1-pixel highlights on the trim, no anti-aliasing blur.
Element: {部品}
Size: {大きさ}. Fully transparent background outside the element.
No text, no letters, no numbers, no icons inside unless described.
```

うまくいかないときの追加：
- 文字が入る → `Absolutely no text or letters anywhere.`
- 背景が付く → `Transparent background, nothing outside the element.`
- 9スライスの中に模様が出る → `Plain flat center, decoration only on the corners and border.`

---

## 3. 部品の一覧

### A. 丸い発射ボタン（右下・いちばん大事）　→ `fire_button.png`

1枚に横3つ並べて（各 256×256、間 32 ドット）：通常・押している・パワーが動いている。

```
Element: a large round action button seen from the front, like a heavy magic seal or shield boss.
Thick antique gold outer ring with engraved runes and four small red gems at 12, 3, 6 and 9 o'clock,
a dark crimson-to-purple glass dome in the center with a soft inner glow, empty center (the game draws an arrow and a label there).
Three states side by side, each 256x256 with 32 pixels of space between:
1) idle: calm dark crimson dome, gold ring.
2) pressed: dome slightly darker and smaller, ring shadow deeper, looks pushed in.
3) charging: dome glowing hot orange-gold from inside, ring runes glowing yellow.
```

### B. パワーバー（下の操作盤）　→ `power_bar_frame.png`・`power_bar_fill.png`

- 枠：700×64。中の溝は 660×44（枠の内側は透明に抜く）。
```
Element: a long horizontal gauge frame for a power meter, ornate antique gold frame with small skull-and-wing ornaments at both ends,
the inside is an empty dark recessed groove (transparent center 660x44) with 9 thin vertical tick marks evenly spaced on the groove edges.
Size: 700x64.
```
- 中身：660×44 の横長1本（左が緑→黄→右が赤のグラデーション、上に光の筋）。
```
Element: the fill of a power meter, a glowing magical liquid bar, smooth gradient from green on the left through yellow to red on the right,
a bright highlight streak along the top, tiny sparkles. Size: 660x44, fills the whole image edge to edge.
```

### C. 角度の弧（キャラのまわり）　→ `aim_arc.png`

```
Element: a quarter-circle-plus aiming arc gauge, drawn as a thin ornate gold arc from pointing right-downward (-45 degrees) to straight up (90 degrees),
centered on the bottom-left area of the image, with small engraved tick marks every 15 degrees and a slightly larger mark at 0 and 45 degrees.
Semi-transparent pale blue magic glow along the arc. Size: 256x256, arc center at pixel (64, 160), radius 150.
```
矢印は別に：`aim_arrow.png`（128×32、右向きの金の矢。根元は細く先は鋭い三角）。

### D. わざのボタンの枠（右の列）　→ `skill_frame.png`

今の八角形の枠の代わり。1枚に横2つ（各 192×192）：通常・選んでいる。
```
Element: an octagonal ornate frame for a skill icon, antique gold border with tiny gems on four corners, transparent center (icon goes inside, 140x140 hole),
two states side by side each 192x192 with 32 pixels between: 1) normal, 2) selected with glowing yellow-white edge and light rays.
```

### E. 下の操作盤（9スライス）　→ `panel_bottom.png`

```
Element: a 9-slice panel background for the bottom control bar, dark purple carved wood and stone texture, ornate gold corner pieces with small purple gems,
thin gold border lines along the edges, plain dark center. Size: 256x128, corner decorations within 32 pixels of each corner.
```

### F. 上のバー・小さな枠（9スライス）　→ `panel_small.png`

上の風・時計・≡・視点・×1、行動順、敵味方の HP 欄に使う小さめの枠。
```
Element: a small 9-slice UI frame, dark purple base with thin antique gold border and tiny gold rivets at the corners, plain center.
Size: 96x96, corner decorations within 24 pixels.
```

### G. 行動順のメダル　→ `turn_medal.png`

横3つ（各 96×96）：味方・敵・今の番。
```
Element: a round medallion frame for a character portrait in a turn-order bar, transparent round hole in the center (64 pixels wide),
three variants side by side each 96x96 with 16 pixels between: 1) ally: silver-blue rim, 2) enemy: dark red rim with small spikes,
3) current turn: bright gold rim with a small crown on top.
```

### H. 行動ゲージ（足元）　→ `atb_gauge.png`

```
Element: a tiny horizontal gauge frame to sit under a character's feet, thin gold frame with pointed ends, transparent groove inside (56x4).
Size: 64x12. Also a second image of the same size: the full-gauge state glowing bright gold with a small spark at the right end.
```

### I. 知らせの帯・吹き出し　→ `banner_ribbon.png`・`status_pill.png`

- 帯（「○○の番」「戦闘開始！」）：9スライス、512×96。
```
Element: a horizontal ribbon banner for announcements, dark purple cloth with gold embroidered edges and folded tails on both ends, plain center.
Size: 512x96, ends decorated within 64 pixels of each side.
```
- 吹き出し（「急いで！」など）：9スライス、256×64、角の丸い暗い板に細い金の縁。

### J. 小さなボタン（≡・視点・×1・待機）　→ `button_small.png`

横3つ（各 128×80）：通常・押している・使えない。9スライス。
```
Element: a small rectangular UI button, dark purple stone with antique gold beveled border, three states side by side each 128x80 with 16 pixels between:
1) normal, 2) pressed (darker, inset), 3) disabled (desaturated grey-purple).
```

---

## 4. 優先する順

1. **A 発射ボタン**・**B パワーバー**（いま追加した操作の中心）
2. **D わざの枠**・**E 下の操作盤**
3. **G 行動順のメダル**・**H 行動ゲージ**
4. C 角度の弧・F 小さな枠・I 帯・J 小さなボタン

---

## 5. 渡し方

- 生成した画像を `art/source/ui/` に、上の名前（例 `fire_button.png`）で置くか、チャットに添付してください。
- 透明でない（白や黒の背景が付いた）ものでも、こちらで抜けます。大きさが違っても縮めて合わせます。
- 組み込むと、絵がある部品は絵で、無い部品は今の描き方のまま表示します。
