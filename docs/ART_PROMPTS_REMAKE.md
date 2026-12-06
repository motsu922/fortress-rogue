# 絵の作り直しプロンプト（そのまま貼り付け用）

ヴェスパー・ピコ・ヴァルゼス・ジーク・エルドの5人のドット絵のシートと一枚絵（立ち絵）を作り直すためのプロンプトです。
各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

## 今の絵の気になる所と、プロンプトで直すこと

| キャラ | 今の絵 | 直すこと |
| --- | --- | --- |
| 宵闇の魔導士 ヴェスパー（SR）`dusk_mage` | 帽子とマントのまわりに白いふちが残っている。紫一色で輪郭がぼやけ、杖の玉以外に目立つ色が無い。 | ふちの無いきれいな輪郭。差し色の金と橙をはっきり入れる。顔をしっかり見せる。 |
| 軽業師 ピコ（SR）`acrobat` | ほかのキャラより背が低く、道化の服の柄が細かくて小さい画面でつぶれる。武器（フック）が見えにくい。 | ほかのキャラと同じ頭身・身長。柄を大きな菱形にする。フックとロープをはっきり持たせる。 |
| 蒼雷の竜騎士 ジーク（SSR）`storm_dragoon` | 槍が短く、剣か短刀に見える。青い鎧の模様が細かく、雷の竜騎士らしさ（雷・竜）が伝わりにくい。 | 背丈より長い槍をはっきり持たせる。黄色い雷の差し色と竜の兜で、ひと目で竜騎士と分かるように。 |
| 黄昏の司祭 エルド（SR）`twilight_priest` | 頭とひげが大きく、体が茶色の衣に埋もれて重く見える。 | 頭身をほかのキャラとそろえ、衣は橙と深い紫の黄昏色に。鈴の杖を大きく見せる。 |
| 深淵の黒騎士 ヴァルゼス（SSR）`abyss_knight` | 全身が黒で暗い背景に溶ける。顔が見えず、剣も鎧に埋もれる。SSR らしい華が無い。 | 黒の鎧に紫の光る筋と金の縁取りを入れる。紫の目の光と、紫に光る魔剣を大きく見せる。マントの裏を濃い赤紫に。 |

デザイン（髪・服・武器）は今のまま、見やすさだけを上げています。デザインごと変えたいときは、「Character:」の行を書き換えてください。

| # | 絵 | 枚数 | 差し替わる所 |
| --- | --- | --- | --- |
| 1 | ドット絵のシート（6行） | 1人1枚 | 戦闘・編成・召喚などのキャラ |
| 2 | 一枚絵（立ち絵） | 1人1枚 | ガチャの演出・キャラ詳細 |

おすすめの順番は 1 → 2 です。一枚絵を作るときに、1でできたドット絵を参照に付けると、服や色がそろいます。

---

## 1. ドット絵のシート

### 毎回添付する参照画像（2枚）

- `art/source/marionetta_v2.png`（マリオネッタ）
- `art/source/clock_tinker_v2.png`（ネジ）

どちらも、いちばん新しいシートです。絵柄・線・塗り・6行の並びの基準になります。

### シートの並び（全員共通・プロンプトに書いてあります）

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸） | 3 |
| 2 | 歩き | 6 |
| 3 | 構え（ため） | 4 |
| 4 | 攻撃 | 7 |
| 5 | 被弾 | 4 |
| 6 | 倒れる | 6 |

### 魔法使い SR　宵闇の魔導士 ヴェスパー　→ `dusk_mage`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible under the hat brim, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a sarcastic young sorcerer with sleek dark purple hair and a confident smirk, a wide pointed witch hat in deep violet with a gold band and small orange star patterns, a dark violet coat with a high collar, bright gold trim and an orange inner lining, black gloves, a long black wooden staff topped with a glowing orange-and-violet orb held in a gold claw.
Clear silhouette with strong contrast between the violet clothes, the gold trim and the orange accents.
Facing right. Fully transparent background, clean edges with no white fringe or halo around the character. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, the coat hem swaying, staff held upright)
2) 6 frames walk cycle (relaxed, confident stride)
3) 4 frames ready pose: raising the staff diagonally forward, the free hand open beside the orb
4) 7 frames attack: thrusting the staff forward to cast a spell, the coat flaring back, then back to ready pose
5) 4 frames hurt (flinching backward, hat tilting)
6) 6 frames defeat (staggering, kneeling, falling, lying on the ground with the hat and staff beside him)
```

### 盗賊 SR　軽業師 ピコ　→ `acrobat`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall (the same height as the reference characters, not smaller), big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a playful circus acrobat boy with messy light-green hair and a mischievous grin, a two-pointed jester cap in red and yellow with golden bells, a harlequin bodysuit with large bold red and yellow diamond patterns, a white ruffled collar, a short dark cape, soft pointed shoes, a big silver grappling hook on a coiled rope held in the left hand and a short dagger in the right hand.
Simple bold shapes that stay readable when small: large diamond pattern, clearly visible hook and rope.
Facing right. Fully transparent background, clean edges with no white fringe. No text, no glow, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (bouncing lightly on his toes, bells swaying)
2) 6 frames walk cycle (springy, playful steps)
3) 4 frames ready pose: crouching low, swinging the grappling hook in a circle above his head
4) 7 frames attack: a quick forward flip and a dagger stab, then landing back in the ready pose
5) 4 frames hurt (flinching backward, cap bells flying)
6) 6 frames defeat (tumbling, sitting down dizzy, falling, lying on the ground with the hook and rope beside him)
```

### 弓使い SSR　蒼雷の竜騎士 ジーク　→ `storm_dragoon`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a spirited young dragon knight with spiky silver-white hair and a determined look, a blue and silver helmet shaped like a dragon head with two swept-back gold horns (the face is fully visible below it), blue and silver light armor with simple bold plates, a short blue cape with a yellow lightning-bolt pattern, a very long silver lance with a blue dragon-wing guard and a yellow lightning-shaped tip, longer than his height, held clearly beside him.
Bold readable shapes: the long lance, the horned helmet and the yellow lightning accents must stand out at small size.
Facing right. Fully transparent background, clean edges with no white fringe. No text, no glow, no electricity effects, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (breathing, lance held upright, cape moving slightly)
2) 6 frames walk cycle (energetic stride, lance on the shoulder)
3) 4 frames ready pose: pulling the lance back over his shoulder to throw it
4) 7 frames attack: a powerful javelin throw forward (the lance leaves his hand), then a new lance appears in his hand and he returns to the ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, kneeling, falling, lying on the ground with the lance beside him)
```

### 聖職者 SR　黄昏の司祭 エルド　→ `twilight_priest`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall (the head is not bigger than the reference characters' heads), gentle eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a kind old priest with long white hair, a neat medium-length white beard, a warm smile, a flowing twilight-colored robe in warm orange and deep violet with gold embroidery and a white stole, a tall golden staff topped with a ring and a large golden bell, clearly visible.
Slim readable silhouette: the robe is not bulky, the bell staff stands out.
Facing right. Fully transparent background, clean edges with no white fringe. No text, no glow, no light rays, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (calm breathing, both hands on the staff)
2) 6 frames walk cycle (slow, steady steps, leaning slightly on the staff)
3) 4 frames ready pose: raising the bell staff in front of him, the other hand in prayer
4) 7 frames attack: swinging the bell staff forward to ring it, then back to the ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (kneeling, leaning on the staff, falling, lying on the ground with the staff beside him)
```

### 騎士 SSR　深淵の黒騎士 ヴァルゼス　→ `abyss_knight`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a fallen black knight in jagged full plate armor. The armor is dark gunmetal black with clear lighter grey highlights, thin glowing violet lines along the plates and gold edges on the shoulders and chest. A horned helmet with two bright glowing violet eye slits clearly visible. A long torn cape, black outside and deep crimson-purple inside. A large cursed greatsword with a black blade and a bright violet glowing edge, held in both hands and clearly visible beside the body.
The character must stand out clearly against a dark background: strong highlights on the armor edges, bright violet accents, a readable silhouette of helmet, horns, shoulders and sword.
Facing right. Fully transparent background, clean edges with no white fringe. No text, no aura, no particles, no magic effects other than the thin glowing lines and eyes, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (heavy breathing, the cape moving slightly, sword resting point-down in front)
2) 6 frames walk cycle (slow, heavy armored steps)
3) 4 frames ready pose: raising the greatsword over his shoulder with both hands
4) 7 frames attack: a heavy two-handed overhead slash down to the ground, then back to the ready pose
5) 4 frames hurt (staggering backward, armor sparks without glow)
6) 6 frames defeat (dropping to one knee, leaning on the sword, falling forward, lying on the ground with the sword beside him)
```

### うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 白いふちが残る（ヴェスパー） | `No white or light outline around the character; the outline is dark purple-black only.` |
| 行のコマ数がずれる | `Exactly 3, 6, 4, 7, 4, 6 frames in rows 1 to 6.` |
| キャラの大きさがばらつく | `The character is exactly the same size in every frame.` |
| ピコが小さい | `He is as tall as the reference characters, 2.5 heads tall, not a small child.` |
| ジークの槍が短い | `The lance is longer than his whole body.` |
| エルドの頭が大きい | `Same head size and body proportions as the reference characters.` |
| ヴァルゼスが暗すぎる | `Make the armor highlights brighter and the violet lines more visible.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |

---

## 2. 一枚絵（立ち絵）

- 縦長（2:3、1024×1536 程度）で、背景つきです。
- 参照画像として、1でできたドット絵を1コマ添付してください。無ければ添付なしで大丈夫です。

### 魔法使い SR　宵闇の魔導士 ヴェスパー　→ `dusk_mage`（男性）

黄昏時にだけ笑う皮肉屋の魔導士。魔弾は獲物を逃さない（追尾の範囲が広い）。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a sarcastic young sorcerer with sleek dark purple hair and a confident smirk, a wide pointed witch hat in deep violet with a gold band and small orange star patterns, a dark violet high-collared coat with bright gold trim and an orange inner lining, black gloves, a long black staff topped with a glowing orange-and-violet orb in a gold claw.
Pose: pointing the staff casually forward with a smirk, several glowing violet homing orbs curving around him toward the viewer.
Background: a twilight sky in orange and violet over a ruined mage tower.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

### 盗賊 SR　軽業師 ピコ　→ `acrobat`（男性）

サーカス出身の綱渡り名人。フックで宙を舞い、着いた勢いのまま刺す。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a playful circus acrobat boy with messy light-green hair and a mischievous grin, a two-pointed red and yellow jester cap with golden bells, a harlequin bodysuit with large red and yellow diamond patterns, a white ruffled collar, a short dark cape, soft pointed shoes, a silver grappling hook on a rope and a short dagger.
Pose: swinging through the air on the grappling rope in a mid-flip, dagger ready, big grin.
Background: a night circus tent with string lights above a town skyline.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

### 弓使い SSR　蒼雷の竜騎士 ジーク　→ `storm_dragoon`（男性）

雷竜と心を通わせた若き竜騎士。真っ直ぐで負けず嫌い。雷をまとった槍を投げ、高く跳んで着地の衝撃で敵を打つ。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a spirited young dragon knight with spiky silver-white hair and a determined grin, a blue and silver dragon-head helmet with swept-back gold horns, blue and silver light armor, a short blue cape with yellow lightning patterns, a very long silver lance with a blue dragon-wing guard crackling with yellow lightning.
Pose: leaping high into the sky and drawing back the lightning lance to throw it downward, a huge blue thunder dragon roaring behind him.
Background: a stormy sky above mountain peaks with bright lightning.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

### 聖職者 SR　黄昏の司祭 エルド　→ `twilight_priest`（男性）

老いた司祭。傷の深い者ほど手厚く癒やす（HPが半分以下の仲間への回復が1.5倍）。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a kind old priest with long white hair and a neat white beard, gentle eyes and a warm smile, a flowing twilight-colored robe in warm orange and deep violet with gold embroidery and a white stole, a tall golden staff topped with a ring and a large golden bell.
Pose: ringing the bell staff high, warm orange light and floating golden feathers falling on wounded allies around him.
Background: an old stone chapel on a hill at twilight, the sky orange fading to violet.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

### 騎士 SSR　深淵の黒騎士 ヴァルゼス　→ `abyss_knight`（男性）

魔剣に魂を喰われかけた堕ちた騎士。勝利だけを渇望する。大地を割って足場ごと崩し、倒すたびに力を取り戻す。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
If a pixel-art sprite is attached, use it only as the design reference: keep the same armor design, colors and weapon.
Character: a fallen black knight in jagged gunmetal-black full plate armor with glowing violet lines and gold edges, a horned helmet with bright glowing violet eye slits, a long torn cape black outside and deep crimson-purple inside, a huge cursed greatsword with a black blade and a violet glowing edge dripping with shadow.
Pose: raising the cursed greatsword high with both hands, the ground cracking and splitting beneath him, violet light bursting from the cracks.
Background: a ruined abyss under a dark sky with purple lightning.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

## 届いたら

- シートは `tools/sprites/convert_sprites.py` で取り込みます。身長の表も `tools/sprites/measure_heights.py` で測り直します（DECISIONS 277）。
- 一枚絵は `public/portraits/{id}.webp` に差し替えます。
