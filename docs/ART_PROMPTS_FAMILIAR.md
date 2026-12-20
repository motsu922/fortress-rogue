# アネモネの使い魔（からくり人形）の画像生成プロンプト（そのまま貼り付け用）

アネモネの固有スキル「からくりの使い魔」の絵です（DECISIONS 263）。今は戦闘画面で、コードで描いた小さな木の砲台を出しています。届いた絵から差し替えます。

各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

| # | 絵 | 枚数 | 差し替わる所 |
| --- | --- | --- | --- |
| 1 | 使い魔のドット絵シート（6行） | 1枚 | 戦場に置いた使い魔（出る・待つ・構える・撃つ・やられ・壊れる） |
| 2 | 使い魔の弾 | 1枚（4コマ） | 使い魔が撃つ山なりの弾 |
| 3 | 一枚絵（アネモネと使い魔） | 1枚 | キャラ詳細・召喚の演出（任意） |
| 8 | 一枚絵（ネジ） | 1枚 | キャラ詳細・召喚の演出 |
| 9 | 一枚絵（マリオネッタ） | 1枚 | キャラ詳細・召喚の演出 |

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

---

# からくり系の新キャラ（DECISIONS 264）

R **ネジ**（見習いからくり技師・`clock_tinker`）と SSR **マリオネッタ**（人形劇の女王・`marionetta`）、それぞれの使い魔です。今はゴンザ・アネモネの絵を色違いで借りています。

## 4. ネジのドット絵シート → `clock_tinker`

参照画像：`art/source/moon_huntress_v7.png` と `art/source/saint_v7.png`（上のアネモネと同じ）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 140 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a cheerful young apprentice clockwork engineer boy with messy copper-orange hair, brass goggles pushed up on his forehead, a soot smudge on his cheek, rolled-up sleeves, a navy-blue work apron full of pockets with screwdrivers and gears, fingerless gloves, a big wooden toolbox on his back with a large brass wind-up key sticking out of it, holding a long brass wrench.
Facing right. Fully transparent background. No text, no glow, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (spinning the wrench in his hand, toolbox key slowly turning)
2) 6 frames walk cycle (toolbox bouncing on his back)
3) 4 frames ready pose: crouching and winding the big key on his toolbox with the wrench
4) 7 frames attack: tossing a small brass bolt forward with an underhand throw, then back to ready pose
5) 4 frames hurt (flinching backward, goggles slipping down)
6) 6 frames defeat (stumbling, sitting down, falling back, lying on the ground with gears spilled from the toolbox)
```

## 5. マリオネッタのドット絵シート → `marionetta`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: an elegant puppet-theater queen with long silver-lilac hair in a high ponytail, a small tilted top hat with a violet ribbon and a tiny crown, a theatrical ringmaster-style tailcoat in deep violet and gold over a short black ruffled dress, white gloves, a dark red velvet stage-curtain cape lined with gold tassels, a cross-shaped wooden puppet control bar (marionette crossbar) in one hand with many fine silver threads hanging from it.
Facing right. Fully transparent background. No text, no glow, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (confident smile, swaying the crossbar slightly, cape moving)
2) 6 frames walk cycle (graceful theatrical steps)
3) 4 frames ready pose: raising the crossbar high above her head with both hands, threads tightening
4) 7 frames attack: sweeping the crossbar forward like a conductor, cape flaring, then back to ready pose
5) 4 frames hurt (flinching, top hat tipping)
6) 6 frames defeat (spinning, kneeling, falling, lying on the ground with the crossbar dropped and threads loose)
```

## 5b. マリオネッタのドット絵シート（作り直し・2026-12-20）→ `art/source/marionetta_v3.png`

添付：1〜3 にレン・ミャオ・ルージュのシート（絵柄のお手本）、4 にマリオネッタの立ち絵（デザインのお手本）。

```
Style-transfer pixel sprite sheet. Use images 1, 2 and 3 as the EXACT art direction of the game (fine ornate JRPG pixel sprites, soft clustered shading with subtle highlights, delicate 1-pixel dark outlines, large expressive anime eyes, warm light, no thick outlines, no blur). Use image 4 ONLY as the character design reference and match its outfit and colors closely.
Single original character MARIONETTA, the puppet-theater queen. Chibi about 2.5 heads tall with a big cute head like image 1, the same height as the characters in images 1-3. Confident sly smile, glowing magenta eyes, face clearly visible.
Silver-lavender wavy hair in a high side ponytail that is kept COMPACT (it must not be wider than her body). Small tilted black top hat with a gold crown and a bright purple rose.
Outfit in violet, gold and crimson: deep VIOLET ringmaster tailcoat with gold trim and gold epaulettes, white frilly cravat, short black ruffled skirt, white gloves, black knee-high boots, crimson velvet stage-curtain cape lined with gold and small gold tassels.
Prop: a cross-shaped marionette control bar in dark wood with GOLD end caps, held in her right hand; several fine glowing LILAC-WHITE puppet threads hang from it.
All frames same scale, side view facing RIGHT, feet on the same baseline, transparent margin around every sprite. No text, scenery, borders, floor, shadows or extra effects. True transparent alpha background.
EXACTLY 7 rows: Row 1 (4) idle; Row 2 (6) walk; Row 3 (4) ready, lifting the control bar, threads taut; Row 4 (7) attack, sweeping the bar forward like a conductor, then back to ready; Row 5 (2) hurt; Row 6 (5) defeat, lying face down with the bar dropped; Row 7 (4) grand command, raising the bar high, cape spread wide.
```

## 6. ぜんまい兵（ネジの使い魔）のシート

上の「1. 使い魔のドット絵シート」と同じ6行の並びです。

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference image.
Subject: a small wind-up tin toy soldier familiar, knee-high. Cylindrical tin body painted royal blue with gold buttons, a tall red shako hat with a brass plume, a round face with painted rosy cheeks and black dot eyes, stiff jointed legs, a big brass wind-up key on its back, holding a tiny brass musket rifle.
Colors: tin blue #5a7ab0, red #c03030, brass #d8b050, face #e8d0b0, outline #1a0e08. Dark brown 1-pixel outline, light from the upper left, 2-3 shading tones.
Facing right in every frame. Feet on the same baseline in every frame. Each frame about 96x96 pixels, the soldier about 60 pixels tall.
Layout: 6 rows, frames left to right, evenly spaced on a grid, nothing overlapping between frames.
Row 1 (4 frames): appear — pops out of a little box of gears, springs up and salutes.
Row 2 (3 frames): idle — key turns on its back, marching in place.
Row 3 (4 frames): aim — raises the musket to its shoulder, aiming to the right.
Row 4 (5 frames): shoot — small muzzle flash and puff of smoke, stiff recoil, back to aim pose.
Row 5 (3 frames): hit — wobbles, a dent appears, hat tilts.
Row 6 (5 frames): break — falls over, springs and gears pop out, the key stops and it fades away.
Plain flat magenta #ff00ff background, no text, no labels, no grid lines.
```

## 7. からくり騎士（マリオネッタの使い魔）のシート

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference image.
Subject: a large clockwork marionette knight familiar, about waist-high to a person. Silver plate armor with visible brass joints and rivets, a closed helmet with a narrow visor slit glowing faintly lilac, a tall violet plume, a small round violet shield on its left arm, and a long lance on its right arm whose tip is a brass cannon barrel. Thin glowing silver-lilac threads rise straight up from its helmet and shoulders and fade out at the top of each frame (it is controlled by an unseen puppeteer).
Colors: silver #b8bccc, dark steel #6a6a80, violet #8040c0, lilac #e8b8ff, brass #d8b050, outline #1a0e08. Dark brown 1-pixel outline, light from the upper left, 2-3 shading tones.
Facing right in every frame. Feet on the same baseline in every frame. Each frame about 112x112 pixels, the knight about 90 pixels tall.
Layout: 6 rows, frames left to right, evenly spaced on a grid, nothing overlapping between frames.
Row 1 (4 frames): appear — lowered from above on its threads, lands heavily, raises its shield.
Row 2 (3 frames): idle — slight swaying on the threads, plume moving.
Row 3 (4 frames): aim — levels the lance-cannon forward, muzzle starts to glow.
Row 4 (5 frames): shoot — big muzzle flash, heavy recoil step back, smoke, back to aim pose.
Row 5 (3 frames): hit — staggers, sparks from the armor.
Row 6 (5 frames): break — armor pieces fall apart, threads snap and fade into lilac sparkles.
Plain flat magenta #ff00ff background, no text, no labels, no grid lines.
```

---

# からくり系の一枚絵（立ち絵）

- 縦長（3:4 か 2:3）。背景つき。届いたら 480×640 に縮めて `public/portraits/` に入れます。
- 参照画像：届いたドット絵シート（`art/source/clock_tinker_v1_raw.png`・`art/source/marionetta_v1_raw.png`）を添付してください。服・色がそろいます。

## 8. ネジの一枚絵 → `clock_tinker`（R・男の子）

```
High-quality anime fantasy character illustration, full body, vertical 3:4 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite sheet only as the design reference: keep the same hairstyle, hair color, outfit, colors and props.
Character: a cheerful young apprentice clockwork engineer boy with messy spiky copper-orange hair, big amber eyes, brass goggles with teal lenses pushed up on his forehead, a soot smudge on his cheek, a cream shirt with rolled-up sleeves, brown work overalls with a tool belt full of screwdrivers and gears, fingerless gloves, brown boots, a big leather-and-wood toolbox backpack with a large brass wind-up key sticking out of it, holding a long brass wrench.
Pose: grinning and winding the key on the back of a small wind-up tin toy soldier familiar (royal blue tin body, gold buttons, tall red shako hat, tiny brass musket) that stands at attention beside him, two more tin soldiers marching in the background.
Background: a cozy cluttered clockmaker's workshop with brass gears on the walls, springs and blueprints on a workbench, warm afternoon light through a round window.
Spectacular gacha splash art: dynamic composition, warm lighting, sparkles of brass and small floating gears, highly detailed background.
No text, no logo, no watermark, no frame.
```

## 9. マリオネッタの一枚絵 → `marionetta`（SSR・女性）

```
High-quality anime fantasy character illustration, full body, vertical 3:4 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite sheet only as the design reference: keep the same hairstyle, hair color, outfit, colors and props.
Character: an elegant, confident puppet-theater queen with very long wavy silver-white hair in a high side ponytail, magenta eyes, a small black top hat tilted on her head with a gold crown and a purple rose on it, a black and gold ringmaster-style tailcoat over a short black ruffled dress, white gloves, black boots, a dark crimson velvet stage-curtain cape lined with gold, holding a cross-shaped wooden marionette control bar with many fine glowing silver-lilac threads.
Pose: standing at center stage with a sly smile, raising the control bar high like a conductor; the threads control a large clockwork marionette knight in silver armor with a violet plume and a lance-cannon behind her, plus a small wooden cannon doll and a tin toy soldier at her feet, all firing a volley forward together with bright muzzle flashes.
Background: a grand theater stage with heavy crimson curtains, golden footlights and a dark audience hall, spotlight beams and floating confetti.
Spectacular gacha splash art: dramatic composition, intense theatrical lighting, magical lilac particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```
