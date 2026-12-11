# 連鎖（味方を通り抜ける弾）の画像の生成プロンプト（そのまま貼り付け用）

連鎖（DECISIONS 139）の演出用の画像です。**3つとも届いて差し替え済み**（発動エフェクト・印・効果アイコン12個）。

| # | 画像 | 使う所 | ファイル名 | 必須度 |
| --- | --- | --- | --- | --- |
| 1 | 連鎖の発動エフェクト（8コマ） | 弾が味方を通り抜けた瞬間、味方の体の中心に出る | `art/source/fx_link.png` | ◎ いちばん効果が大きい |
| 2 | 連鎖の印（1枚） | 狙いの線が味方を通り抜けるとき、その味方の頭の上に出る／キャラ詳細の「連鎖」の見出し | `art/source/link_mark.png` | ○ |
| 3 | 連鎖の効果アイコン（12個） | キャラ詳細の連鎖の説明の横・連鎖したときの表示 | `art/source/icons/link_icons_sheet.png` | △ あると分かりやすい |

色は全部 **エメラルドグリーン（#7affc8 前後）** を基調にしてください（ゲーム内の連鎖の色）。

---

## 1. 連鎖の発動エフェクト　→ `fx_link.png`（中心型）

今のエフェクトと同じ形式です。**`art/source/fx_magic.png` を添付**してください。

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: an emerald green magical resonance burst: two interlocking glowing chain links of light snap together in the center, then a bright green shockwave ring expands outward with small sparkles and thin rune lines, mint and emerald colors with a white-hot core.
```

## 2. 連鎖の印　→ `link_mark.png`（1枚）

味方の頭の上に小さく出す印です。**小さく（画面で 24px 前後）しても形がわかる**ことが大事です。

```
A single game UI emblem, centered, on a fully transparent background.
Two interlocking chain links made of glowing emerald green light, slightly tilted, with a soft mint glow around them and a thin dark outline so it reads clearly on any background.
Simple bold shapes, readable at 24 pixels, high contrast, no tiny details.
No text, no letters, no frame or border, no other objects. About 512x512 pixels.
```

## 3. 連鎖の効果アイコン（12個・4列×3段）→ `link_icons_sheet.png`

今のわざアイコンと同じ見た目（金の八角形の枠）ですが、**内側の背景はすべてエメラルドグリーン系**にして「連鎖」だとわかるようにします。**`art/source/icons/icons_sheet1.png` を添付**してください。

```
Game UI icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, rich painterly fantasy rendering with bold shapes and strong highlights.
Every icon has the same glowing emerald green background inside the frame, with a faint pair of interlocking chain links watermark behind the subject, so they read as one set.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 12 separate icons in a grid of 4 columns and 3 rows, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a glowing bullet with a golden upward arrow beside it (power up)
2) a big round explosion blast spreading wide
3) a dripping green poison drop on a bullet
4) a feathered arrow fletching wrapped in a binding vine (slowing)
5) a cracked shield with a glowing red target mark (weak point)
6) a strong gust blowing a small silhouette away (knockback)
7) a red life wisp flowing back into a hand (life drain)
8) a small pool of flames on the ground (fire)
9) a swirl of snowflakes and icy wind (frost)
10) a blue lightning bolt jumping between two points (chain lightning)
11) a pink glowing healing cross with sparkles (heal)
12) a dark purple vortex pulling sparks inward (pull)
```

| 番号 | 効果（`LinkKind`） | ファイル名 |
| --- | --- | --- |
| 1 | 威力（power） | `icon_link_power.png` |
| 2 | 爆発（blast） | `icon_link_blast.png` |
| 3 | 毒（poison） | `icon_link_poison.png` |
| 4 | 足止め（snare） | `icon_link_snare.png` |
| 5 | 脆弱（vuln） | `icon_link_vuln.png` |
| 6 | 吹き飛ばし（knockback） | `icon_link_knockback.png` |
| 7 | 吸命（drain） | `icon_link_drain.png` |
| 8 | 火の海（fire） | `icon_link_fire.png` |
| 9 | 吹雪（frost） | `icon_link_frost.png` |
| 10 | 雷（chain） | `icon_link_chain.png` |
| 11 | 回復（heal） | `icon_link_heal.png` |
| 12 | 引き寄せ（pull） | `icon_link_pull.png` |

---

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no black or white fill.` |
| コマの大きさ・位置がばらつく | `Every frame is the same size and the effect is centered on the same point in every frame.` |
| 枠の形がそろわない（3） | `All frames must be identical in shape, size and gold color, only the inside differs.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |
| 数が違う・並びが崩れる（3） | `Exactly 12 icons in a 4 by 3 grid, evenly spaced.` |

---

## 4. 追加の連鎖の効果アイコン（4個・4列×1段）→ `link_icons_sheet2.png`

弾そのものを変える連鎖（DECISIONS 141）のアイコンです。3と同じ見た目にそろえます。
**2026-12-11 に届いて差し替え済み（`art/source/icons/link_icons_sheet2.png`。DECISIONS 392）。****3で作った `link_icons_sheet.png` を添付**してください。

```
Game UI icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, the same glowing emerald green background inside the frame with a faint pair of interlocking chain links watermark behind the subject, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 4 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a giant glowing cannonball-sized bullet next to a tiny one (projectile grows bigger)
2) a glowing bullet curving along a bright arc toward a red target mark (homing)
3) one bullet splitting into three bullets fanning out (scatter shot)
4) a sharp glowing bullet piercing straight through two silhouettes in a row (piercing)
```

| 番号 | 効果（`LinkKind`） | ファイル名 |
| --- | --- | --- |
| 1 | 大きくなる（size） | `icon_link_size.png` |
| 2 | 追尾（homing） | `icon_link_homing.png` |
| 3 | 散弾（scatter） | `icon_link_scatter.png` |
| 4 | 貫通（pierce） | `icon_link_pierce.png` |

