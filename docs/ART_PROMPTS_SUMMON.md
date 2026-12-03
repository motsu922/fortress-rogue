# 召喚（ガチャ）の演出の画像の生成プロンプト（そのまま貼り付け用）

召喚の演出（DECISIONS 154）用の画像です。**2026-12-03 に8種類とも届いて組み込み済み**（DECISIONS 155）。各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

| # | 画像 | 使う所 | ファイル名 | 必須度 |
| --- | --- | --- | --- | --- |
| 1 | 宝箱（ふつう）4コマ | 戦場の右に置く箱。投げた玉が当たって開く | `art/source/summon/chest_normal.png` | ◎ |
| 2 | 宝箱（SSR の豪華な箱）4コマ | SSR が出るときだけ、1の代わりに置く | `art/source/summon/chest_ssr.png` | ◎ |
| 3 | 結晶 3種（R・SR・SSR） | 宝箱から飛び出して光の柱の根元に浮かぶ | `art/source/summon/crystals.png` | ◎ |
| 4 | 結果カードの背景 3種（R・SR・SSR） | 1体ずつ見るカードの後ろ（今は回る光の筋） | `art/source/summon/bg_r.png` ほか | ○ |
| 5 | 「SSR」の文字のロゴ | SSR のカードの前に落ちてくる大きな文字 | `art/source/summon/logo_ssr.png` | ○ |
| 6 | 「NEW!」のバッジ | 初めて手に入れたキャラのカード | `art/source/summon/badge_new.png` | △ |
| 7 | 隕石のエフェクト（8コマ） | SSR の特別演出「星が降る」 | `art/source/summon/fx_meteor_fall.png` | △ |
| 8 | 桜の花びら・金貨（小物シート） | SSR の特別演出「桜吹雪」「黄金の雨」 | `art/source/summon/particles.png` | △ |

光の柱・虹・雷・竜はゲーム内の絵とコードで描けているので不要です。

---

## 共通：ドット絵の参照画像（1〜3と7・8）

戦場はドット絵なので、**キャラのシートを1枚添付**してください（絵柄・線・塗りの基準）。
- `art/source/saint_v7.png`（エルシア）か `art/source/moon_huntress_v7.png`（ルナリア）

カードの背景・ロゴ・バッジ（4〜6）はイラスト調なので、参照は**一枚絵のシートを1枚**（`art/source/portraits/knights_v2.png` など、送ってくれたもの）を添付してください。

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| コマ数がずれる | `Exactly 4 frames in one horizontal row.`（数は画像に合わせて変える） |
| 箱の大きさがコマごとに違う | `The chest is exactly the same size and position in every frame.` |
| 文字が入ってしまう（1〜4・6〜8） | `Absolutely no text, letters or numbers anywhere.` |
| ドット絵にならない（1〜3・7・8） | `Strict pixel art with a limited palette and crisp 1-pixel outlines, no smooth gradients.` |

---

## 1. 宝箱（ふつう）→ `chest_normal.png`（4コマ・横1列）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same pixel art style, outline and shading as the attached reference sprite sheet.
A sturdy wooden treasure chest with dark iron bands and a brass lock, seen from the front and slightly above, about 150 pixels wide.
4 frames in one horizontal row, evenly spaced with empty space between them, the chest exactly the same size and position in every frame:
1) closed
2) the lid lifted slightly, warm golden light leaking from the gap
3) the lid wide open and tilted back, bright light shining up from inside
4) fully open, soft glow still inside
Dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Fully transparent background. No text, no characters, no coins spilling out.
```

## 2. 宝箱（SSR の豪華な箱）→ `chest_ssr.png`（4コマ・横1列）

1と同じ並びで、ひと目で「特別」とわかる箱です。

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same pixel art style, outline and shading as the attached reference sprite sheet.
A luxurious royal treasure chest made of polished gold with red velvet panels, large ruby and sapphire gems, ornate filigree corners and a big jeweled lock, seen from the front and slightly above, about 180 pixels wide.
4 frames in one horizontal row, evenly spaced with empty space between them, the chest exactly the same size and position in every frame:
1) closed, faint golden sparkles on the gold surface
2) the lid lifted slightly, brilliant rainbow-gold light bursting from the gap
3) the lid wide open and tilted back, a strong beam of golden light shining up from inside
4) fully open, warm golden glow still inside
Dark brown 1-pixel outline, light from the upper left, rich highlights on the gold.
Fully transparent background. No text, no characters, no coins spilling out.
```

## 3. 結晶 3種 → `crystals.png`（横に3つ）

光の柱の根元に浮かぶ結晶です。**色だけでレアリティがわかる**ことが大事です。

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same pixel art style and outline as the attached reference sprite sheet.
3 magical summoning crystals in one horizontal row, evenly spaced with empty space between them, each a tall faceted gem floating upright, about 60 pixels tall:
1) a clear sky-blue crystal (common)
2) a larger violet-purple crystal with a small silver band around it (rare)
3) the largest radiant gold crystal with a tiny star-shaped sparkle on top and a rainbow sheen (super rare)
Each has a bright white highlight on the upper left facet and a soft inner glow.
Fully transparent background. No text, no stands, no characters.
```

## 4. 結果カードの背景 3種（16:9）→ `bg_r.png` `bg_sr.png` `bg_ssr.png`

1体ずつ見るカードの後ろの全面の背景です。**キャラは描かない**でください（左に一枚絵、右に文字を重ねます）。3枚とも同じ構図で色だけ変えると、そろって見えます。

R（青）：
```
Anime fantasy game background illustration, 16:9 wide, no characters.
A mystical summoning circle of glowing blue runes on a dark stone floor, soft blue light rays rising from the center toward the top, floating small blue light particles, deep navy shadows at the edges so text on the right side stays readable.
Painterly, soft and calm. No text, no logo, no frame.
```
SR（紫）：
```
Anime fantasy game background illustration, 16:9 wide, no characters.
A mystical summoning circle of glowing violet runes on a dark stone floor, bright purple light rays rising from the center toward the top, swirling violet magic ribbons and sparkles, deep purple shadows at the edges so text on the right side stays readable.
Painterly, vivid and magical. No text, no logo, no frame.
```
SSR（金）：
```
Anime fantasy game background illustration, 16:9 wide, no characters.
A grand golden summoning circle blazing with light on an ornate marble floor, a huge burst of golden light rays radiating from the center, rainbow lens flares, floating golden feathers and star sparkles, a faint silhouette of a cathedral of light in the distance, darker warm edges so text on the right side stays readable.
Painterly, spectacular and celebratory. No text, no logo, no frame.
```

## 5. 「SSR」の文字のロゴ → `logo_ssr.png`

```
A game logo of the three letters "SSR" only, centered, on a fully transparent background.
Thick bold letters made of polished gold with a bright white shine, a dark red-brown outline, a small crown above the middle letter, and a few star sparkles around the letters.
Wide horizontal layout, about 1024x512 pixels. Spell exactly "SSR" with no other letters or words.
```

## 6. 「NEW!」のバッジ → `badge_new.png`

```
A small game UI badge with the word "NEW!" only, centered, on a fully transparent background.
Bold bright yellow letters with a thick dark outline on a red ribbon-shaped tag with a golden border, slightly tilted, a tiny star sparkle at one corner.
Simple bold shapes readable at 60 pixels wide, about 512x256 pixels. Spell exactly "NEW!" with no other words.
```

## 7. 隕石のエフェクト → `fx_meteor_fall.png`（8コマ・横1列）

右上から左下へ落ちる隕石です（向きはゲームで回します）。

```
16-bit pixel art effect sprite sheet, exactly the same pixel art style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames.
A small flaming meteor falling diagonally from the upper right to the lower left, a bright white-yellow core with an orange and red fiery tail and a few sparks; the tail flickers between frames. The meteor stays in the center of every frame (the motion is done in the game).
Fully transparent background. No text, no ground, no characters.
```

## 8. 桜の花びら・金貨の小物シート → `particles.png`（横に8つ）

```
16-bit pixel art sprite sheet, exactly the same pixel art style as the attached reference: 8 tiny items in one horizontal row, evenly spaced with empty space between them, each about 16 to 24 pixels:
1-4) single pink cherry blossom petals at four different angles of rotation
5-8) a shiny gold coin at four steps of a spinning animation (front, three-quarter, edge, three-quarter)
Crisp 1-pixel outlines, bright highlights.
Fully transparent background. No text.
```

---

### 届いたら

1〜3は今の仮の絵（コードで描いた箱・結晶）と置き換えます。4は回る光の筋の代わりにカードの後ろに敷き、SSR だけは光の筋も重ねます。5〜8は今の文字・粒の代わりに使います。届いた順に組み込むので、まとめて送らなくても大丈夫です。
