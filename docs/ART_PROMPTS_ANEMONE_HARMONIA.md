# アネモネ・ハルモニアの画像生成プロンプト（そのまま貼り付け用）

新キャラ2人の絵のプロンプトです（DECISIONS 195）。今は似たキャラの絵を色違いで借りています（アネモネ＝クロノア、ハルモニア＝エルシア）。届いた絵から順に差し替えます。

各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

| # | 絵 | 枚数 | 差し替わる所 |
| --- | --- | --- | --- |
| 1 | ドット絵のシート（6行） | 1人1枚 | 戦闘・編成・召喚などのキャラ |
| 2 | 一枚絵（立ち絵） | 1人1枚 | ガチャの演出・キャラ詳細 |
| 3 | わざのアイコン | 3個で1枚 | わざのボタン |

おすすめの順番：1 → 2 → 3。一枚絵は、1でできたドット絵を参照に付けると服や色がそろいます。

---

## 1. ドット絵のシート

### 毎回添付する参照画像（2枚）

`art/source/moon_huntress_v7.png`（ルナリア）と `art/source/saint_v7.png`（エルシア）

どちらも、いちばん新しいシートです。絵柄・線・塗り・6行の並びの基準になります。

### シートの並び（2人共通・プロンプトに書いてあります）

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸） | 3 |
| 2 | 歩き | 6 |
| 3 | 構え（ため） | 4 |
| 4 | 攻撃 | 7 |
| 5 | 被弾 | 4 |
| 6 | 倒れる | 6 |

### 錬金術師 SR　からくり人形使い アネモネ　→ `anemone`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a quiet puppeteer girl with wavy rose-pink hair in two low twin tails tied with black ribbons, a small black lace headdress, a dark red and cream gothic dress with an apron and many little brass gears sewn on it, striped stockings, silver rings on every finger with fine threads hanging from them, a small wooden marionette doll with a tiny brass cannon on its back hanging from the threads beside her.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, the marionette doll swaying on its threads)
2) 6 frames walk cycle (the doll bobbing along beside her)
3) 4 frames ready pose: raising one hand, pulling the threads so the doll lifts its little cannon
4) 7 frames attack: flicking her fingers forward, the doll jolts and its cannon recoils, then back to ready pose
5) 4 frames hurt (flinching backward, threads tangling)
6) 6 frames defeat (staggering, kneeling, falling, lying on the ground with the doll collapsed beside her)
```

### 聖職者 SSR　星詠みの歌姫 ハルモニア　→ `harmonia`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a graceful songstress with very long lavender hair with gold star hairpins, a small golden tiara, a flowing midnight-blue and white gown covered in tiny gold star patterns, a sheer pale pink shawl, holding a small golden lyre shaped like a crescent moon.
Facing right. Fully transparent background. No text, no glow, no halo light, no music notes, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (eyes half closed, gently swaying, lyre held at her chest)
2) 6 frames walk cycle (light, dance-like steps)
3) 4 frames ready pose: lifting the lyre and placing her fingers on the strings, mouth open as if singing
4) 7 frames attack: strumming the lyre with a sweeping arm and stretching the other hand forward while singing, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (kneeling, falling, lying on the ground, the lyre beside her)
```

### うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 行のコマ数がずれる | `Exactly 3, 6, 4, 7, 4, 6 frames in rows 1 to 6.` |
| キャラの大きさがばらつく | `The character is exactly the same size in every frame.` |
| 人形（アネモネ）が消える | `The small wooden marionette doll with a brass cannon must appear next to her in every frame.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |

---

## 2. 一枚絵（立ち絵）

- 縦長（2:3、1024×1536 程度）。背景つき。
- 参照画像として、1でできたドット絵を1コマ添付してください（無ければ添付なしで大丈夫です）。

### 錬金術師 SR　からくり人形使い アネモネ　→ `anemone`（女性）

糸の指輪で木の人形を操る少女。からくり砲台を戦場に置き、砲台たちと一緒に戦う。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same hairstyle, hair color, outfit, colors and props.
Character: a quiet puppeteer girl with wavy rose-pink hair in two low twin tails tied with black ribbons, a small black lace headdress, a dark red and cream gothic dress with an apron and little brass gears sewn on it, striped stockings, silver rings on every finger with fine glowing threads.
Pose: calmly conducting with both hands raised, the threads controlling a life-sized wooden marionette knight behind her and two small clockwork cannons on tripods at her feet, aiming forward.
Background: a dim clockmaker's workshop with giant brass gears, hanging puppets and warm lamplight.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

### 聖職者 SSR　星詠みの歌姫 ハルモニア　→ `harmonia`（女性）

星の竪琴を奏でる歌姫。歌声で仲間をもう一度舞台に立たせ、子守歌で敵を眠らせる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same hairstyle, hair color, outfit, colors and props.
Character: a graceful songstress with very long flowing lavender hair with gold star hairpins, a small golden tiara, a midnight-blue and white gown covered in tiny gold star patterns, a sheer pale pink shawl, a golden lyre shaped like a crescent moon.
Pose: singing with eyes closed and one hand stretched to the sky while strumming the lyre, glowing golden music notes and stars spiraling around her.
Background: an open-air stage on a floating island under a starry night sky with a huge full moon and falling stars.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

## 3. わざのアイコン（3個・3列×1段）

毎回、今までのアイコンのシートを1枚添付してください：`art/source/icons/icons_sheet1.png`

並び順は番号どおりにしてください（こちらで切り分けて `icon_{ID}.png` にします）。

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 3 separate icons in a grid of 3 columns and 1 row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a small wooden clockwork cannon on a tripod with a brass barrel and a wind-up key, warm orange background
2) two small clockwork cannons firing together with bright muzzle flashes, red-orange background
3) a golden crescent-moon lyre with glowing music notes and a curved arrow looping back, pink background
```

| 番号 | ID | わざ |
| --- | --- | --- |
| 1 | `puppet_turret` | からくり砲台（アネモネ） |
| 2 | `puppet_volley` | 一斉射撃（アネモネ） |
| 3 | `encore` | アンコール（ハルモニア） |
