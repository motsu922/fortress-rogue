# アネモネの使い魔（からくり人形）の画像生成プロンプト（そのまま貼り付け用）

アネモネの固有スキル「からくりの使い魔」の絵です（DECISIONS 263）。今は戦闘画面で、コードで描いた小さな木の砲台を出しています。届いた絵から差し替えます。

各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

| # | 絵 | 枚数 | 差し替わる所 |
| --- | --- | --- | --- |
| 1 | 使い魔のドット絵シート（6行） | 1枚 | 戦場に置いた使い魔（出る・待つ・構える・撃つ・やられ・壊れる） |
| 2 | 使い魔の弾 | 1枚（4コマ） | 使い魔が撃つ山なりの弾 |
| 3 | 一枚絵（アネモネと使い魔） | 1枚 | キャラ詳細・召喚の演出（任意） |

おすすめの順番：1 → 2 → 3。

### 毎回添付する参照画像

- `art/source/anemone_*.png`（アネモネのいちばん新しいシート。無ければ `art/source/moon_huntress_v7.png`）
- 1でできた使い魔のシート（2と3のとき）

### 使い魔の決まり（どのプロンプトにも書いてあります）

- 木と真鍮でできた、膝くらいの大きさのからくり人形。丸い頭・ボタンの目・ほっぺの桃色。
- 片腕が真鍮の小さな大砲。背中にぜんまいの鍵。胸に桃色の花の飾り（アネモネの花）。
- 頭の上から、桃色に光る細い糸が上へ伸びている（アネモネの指輪につながる糸）。
- 色：木 `#a8743c`・濃い木 `#6a4424`・真鍮 `#d8b050`・桃色 `#ff9ac8`・線 `#1a0e08`。
- ゲームの中では高さ約 34px（2倍ズームで約 68px）に縮めて使います。

---

## 1. 使い魔のドット絵シート

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 出る（地面に落ちて、ばねで立ち上がる） | 4 |
| 2 | 待機（ぜんまいが回り、体が少し揺れる） | 3 |
| 3 | 構える（大砲の腕を上げて狙う・筒先が光り始める） | 4 |
| 4 | 撃つ（反動で後ろに傾く・筒先の火花・煙） | 5 |
| 5 | やられ（揺れて、木くずが飛ぶ） | 3 |
| 6 | 壊れる（ばらばらになり、糸が切れて消える） | 5 |

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference image.
Subject: a small wooden marionette familiar (a clockwork puppet doll), knee-high, cute and slightly eerie. Round wooden head with two black button eyes and pink cheek dots, jointed wooden limbs with visible ball joints, a brass wind-up key on its back, a pink anemone flower ornament on its chest. Its right arm is a short brass cannon barrel with a flared muzzle. Thin glowing pink threads rise straight up from its head and shoulders and fade out at the top of each frame (it is controlled by an unseen puppeteer).
Colors: wood #a8743c, dark wood #6a4424, brass #d8b050, pink #ff9ac8, outline #1a0e08. Dark brown 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Facing right in every frame. Feet on the same baseline in every frame. Each frame about 96x96 pixels, the doll about 70 pixels tall.
Layout: 6 rows, frames left to right, evenly spaced on a grid, nothing overlapping between frames.
Row 1 (4 frames): appear — drops onto the ground folded up, bounces, springs up to standing, threads tighten.
Row 2 (3 frames): idle — wind-up key turns, body sways slightly, threads sway.
Row 3 (4 frames): aim — raises the cannon arm toward the upper right, muzzle starts to glow warm yellow.
Row 4 (5 frames): shoot — muzzle flash and sparks, recoil leaning back, small puff of smoke, returns to aim pose.
Row 5 (3 frames): hit — shakes, wood chips fly off, eyes become X for one frame.
Row 6 (5 frames): break — falls apart into wooden pieces and brass parts, threads snap and fade into pink sparkles.
Plain flat magenta #ff00ff background, no text, no labels, no grid lines, no shadows on the background.
```

## 2. 使い魔の弾

```
16-bit pixel art projectile sprite strip for a 2D fantasy game, same style as the attached familiar sprite sheet.
A small round brass-and-wood cannonball with a glowing warm yellow core and a short pink sparkle trail, spinning.
4 frames in one horizontal row (spin animation), each frame 32x32 pixels, the ball about 12 pixels wide.
Colors: brass #d8b050, glow #fff0c0, wood #a8743c, pink sparkles #ff9ac8, outline #1a0e08.
Plain flat magenta #ff00ff background, no text, no grid lines.
```

## 3. 一枚絵（アネモネと使い魔・任意）

```
Anime-style fantasy illustration, high quality, same character design as the attached reference sprite sheets.
A cheerful puppeteer girl (Anemone, pink and brown dress, thread rings on her fingers) kneeling on a grassy hill at sunset, playfully pulling glowing pink threads from her ring fingers. The threads connect to two small wooden marionette familiars beside her: knee-high clockwork dolls with round wooden heads, black button eyes, pink anemone flower ornaments, and brass cannon arms aiming at the distance, one firing with a small muzzle flash.
Warm golden light, soft painterly shading, crisp line art, full body, 3:4 portrait, no text, no logo.
```
