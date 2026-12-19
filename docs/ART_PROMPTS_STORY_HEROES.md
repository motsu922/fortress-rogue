# ストーリーの専用キャラ（仲間版）の戦闘のドット絵プロンプト（DECISIONS 479）

バルドとオルガは立ち絵（`public/portraits/story_baldo.webp`・`story_olga.webp`）しか無いので、仲間にするには戦闘のドット絵（6行のシート）が要ります。
各キャラの枠の中の文を丸ごとコピーして貼るだけで使えます。ザカール・ドラクスは敵の絵をそのまま使うので要りません。

## 毎回添付する参照画像（3枚）

1. そのキャラの立ち絵：バルドは `art/source/portraits/story/baldo.png`、オルガは `art/source/portraits/story/olga.png` …顔・服・持ち物の基準
2. `art/source/drax_v1.png`（竜狩り ドラクス）…いちばん新しいシート。6行の並び・コマの間隔・絵柄の基準
3. 女性のオルガは `art/source/flower_fairy_v2.png`、男性のバルドは `art/source/storm_dragoon_v6.png` …線・塗りの基準

## 絵柄の指定（今までのキャラに合わせる。2026-12-19 に1回目の2枚がテイスト違いだったので足した）

リポジトリのドット絵（public/sprites/drax.png・abyss_summoner.png、原画 art/source/drax_v1.png）を見て書き出した特徴：

- 頭身は約3頭身（2.5より少し高い）。頭は大きめだが、体・手足もしっかり描く。真横ではなく、右向きの斜め前（4分の3）。
- 顔はアニメ調でくっきり：細めのつり目、まゆ、鼻すじ、口元のしわまで点で描く。大きなまん丸の目のデフォルメではない。
- 線はまっ黒ではなく、こげ茶〜黒紫の1ドットの輪郭。服の内側の線も濃い同系色。
- 塗りは2〜3段ではなく、なめらかな多段の陰影（ドット絵だが細かい）。光は左上から。髪は房ごとに明暗とハイライト。
- 色は彩度を抑えたくすんだ色（茶・灰・くすんだ紫・くすんだ赤）。原色や明るいパステルは使わない。
- 服の情報量が多い：ベルト・金具・布のしわ・裂けた外套のすそ・小物まで描く。
- 原画は黒い背景の上に描かれ、各コマに余白がある（あとで clean_alpha.py で抜く）。シートは約1350×1160、6行。
- 武器は体に対して長め（槍・杖は体より高い）。

プロンプトに入れる英語の絵柄の指定（下の各キャラの枠に入れてある）：

```
Highly detailed modern pixel art in the style of contemporary anime-styled JRPG sprites (HD pixel art, not retro 8-bit and not cute chibi). About 3 heads tall, slightly large head but a properly drawn body. Three-quarter view facing right. Sharp anime face with narrow eyes, defined eyebrows, nose and mouth lines drawn in pixels. Dark brown / dark purple 1-pixel outlines, never pure black. Smooth multi-step pixel shading with many tones, light from the upper left, highlights on each lock of hair. Muted, desaturated earthy palette (browns, greys, dusty purple, dull red); no bright primary colors, no pastel. Rich costume detail: buckles, belts, cloth folds, torn cape edges. Plain solid black background, generous empty space around every frame.
```

## シートの並び（全員共通・プロンプトに書いてあります）

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸） | 3 |
| 2 | 歩き | 6 |
| 3 | 構え（ため） | 4 |
| 4 | 攻撃 | 7 |
| 5 | 被弾 | 4 |
| 6 | 倒れる | 6 |

---

## 騎士 SR　門番の騎士 バルド　→ `baldo`

```
Pixel art sprite sheet for a 2D side-view fantasy tactics game, exactly the same art style as the attached sprite sheet reference.
Highly detailed modern pixel art in the style of contemporary anime-styled JRPG sprites (HD pixel art, not retro 8-bit and not cute chibi). About 3 heads tall, slightly large head but a properly drawn body. Three-quarter view facing right. Sharp anime face with narrow eyes, defined eyebrows, nose and mouth lines drawn in pixels. Dark brown / dark purple 1-pixel outlines, never pure black. Smooth multi-step pixel shading with many tones, light from the upper left, highlights on each lock of hair. Muted, desaturated earthy palette; no bright primary colors, no pastel. Rich costume detail: buckles, belts, cloth folds, torn cape edges.
Character: the same man as the attached portrait. A weathered middle-aged knight with short brown hair, a short beard and a kind tired smile, no helmet, worn silver plate armor with torn edges, a dark red cape in tatters, a large navy blue kite shield with a gold cross, a long straight sword.
Plain solid black background, generous empty space around every frame. No text, no glow, no aura, no shadow mist, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, shield held in front, sword lowered)
2) 6 frames walk cycle (heavy steady steps, shield forward)
3) 4 frames ready pose: raising the sword back over the shoulder, shield braced
4) 7 frames attack: throwing the sword forward like a spear in a strong overhand motion, then drawing a spare sword and returning to ready pose
5) 4 frames hurt (flinching backward behind the shield)
6) 6 frames defeat (staggering, kneeling on one knee leaning on the shield, falling, lying on the ground)
```

## 魔法使い SSR　門の研究者 オルガ　→ `olga`

```
Pixel art sprite sheet for a 2D side-view fantasy tactics game, exactly the same art style as the attached sprite sheet reference.
Highly detailed modern pixel art in the style of contemporary anime-styled JRPG sprites (HD pixel art, not retro 8-bit and not cute chibi). About 3 heads tall, slightly large head but a properly drawn body. Three-quarter view facing right. Gentle anime face with calm narrow eyes, defined eyebrows, nose and mouth drawn in pixels. Dark brown / dark purple 1-pixel outlines, never pure black. Smooth multi-step pixel shading with many tones, light from the upper left, highlights on each lock of hair. Muted, desaturated palette (dusty green, cream, dull gold, violet crystal); no bright primary colors, no pastel. Rich costume detail: embroidery, belt pouches, cloth folds.
Character: the same woman as the attached portrait. A calm elegant sorceress with long wavy silver hair, a deep green and cream robe with gold trim, a small leather book pouch at the belt, a tall wooden staff topped with a violet crystal.
Plain solid black background, generous empty space around every frame. No text, no glow, no aura, no magic circles, no spell effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, staff held upright)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the staff and holding the other palm open forward
4) 7 frames attack: thrusting the staff forward to cast a spell, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, kneeling, falling, lying on the ground)
```
