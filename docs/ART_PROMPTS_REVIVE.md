# 抹消したキャラの描き直し：画像生成プロンプト（そのまま貼り付け用）

イラストが古いタッチだったため抹消したキャラ（DECISIONS 145）を、今の絵柄で描き直して復活させるためのものです。1体につき1枚（6行のシート）。各キャラの枠の中の文を**丸ごとコピーして貼るだけ**で使えます。届いた順に差し替えて復活させます。

**届いて復活済み**：カイエン・ミャオ・フリージア・シェイド・エルド・冥府の召喚士（2026-12-02）。

## 毎回添付する参照画像（2枚）

- 女性キャラ：`art/source/moon_huntress_v7.png`（ルナリア）と `art/source/saint_v7.png`（エルシア）
- 男性キャラ：`art/source/powder_alchemist_v7.png`（ボルカ）と `art/source/magic_marksman_v7.png`（ザミエル）

（どちらも、いちばん新しいシート。絵柄・線・塗り・6行の並びの基準）

## シートの並び（全員共通・プロンプトに書いてあります）

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸） | 3 |
| 2 | 歩き | 6 |
| 3 | 構え（ため） | 4 |
| 4 | 攻撃 | 7 |
| 5 | 被弾 | 4 |
| 6 | 倒れる | 6 |

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 行のコマ数がずれる | `Exactly 3, 6, 4, 7, 4, 6 frames in rows 1 to 6.` |
| キャラの大きさがばらつく | `The character is exactly the same size in every frame.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |

---

## 騎士 SR　紅蓮の剣士 カイエン　→ `crimson_sword`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a hot-blooded young swordsman captain with spiky crimson hair and a headband, determined grin, red and gold light armor with a flowing red scarf, gauntlets, wielding a broad longsword with a flame-shaped crimson blade.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, sword resting on the shoulder)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the sword with both hands, crouching low to charge
4) 7 frames attack: a big horizontal sweeping slash with the sword, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 盗賊 SR　猫耳の双剣士 ミャオ　→ `cat_blades`（参照：女性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 140 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a playful cat-eared girl with short white hair and cat ears, a long white cat tail, golden cat eyes, a short black and red ninja-style outfit with a red scarf, holding two short curved daggers, one in each hand.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (swaying the tail, twirling a dagger)
2) 6 frames walk cycle
3) 4 frames ready pose: crouching like a cat ready to pounce, both daggers forward
4) 7 frames attack: two quick crossing slashes with both daggers, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 魔法使い SR　氷雪の魔女 フリージア　→ `frost_witch`（参照：女性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a shy witch girl with long icy blue hair, a big blue pointed witch hat with snowflake ornaments, a pale blue and white fur-trimmed robe, white scarf, holding a crystal staff topped with an ice crystal.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, hugging the staff shyly)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the crystal staff forward with both hands
4) 7 frames attack: thrusting the staff forward to cast, robe fluttering, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 弓使い SR　森の射手 リーフェ　→ `elf_archer`（参照：女性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a laid-back elf girl with long blonde hair and pointed ears, a green leaf hair clip, a green and brown forest hunter outfit with a short cape, leather boots, holding a wooden longbow wrapped with vines and leaves.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, bow held low, sleepy smile)
2) 6 frames walk cycle
3) 4 frames ready pose: nocking an arrow and drawing the bow halfway
4) 7 frames attack: drawing the bow fully and releasing an arrow, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 聖職者 SR　桜花の巫女 サクヤ　→ `sakura_miko`（参照：女性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a gentle shrine maiden girl with long pink hair tied with red and white ribbons, cherry blossom hair ornaments, a white and red miko outfit with pink sakura patterns on the sleeves, holding a gohei purification wand with paper streamers.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, hands folded, wand held upright)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the purification wand above the head
4) 7 frames attack: swinging the purification wand forward in a graceful arc, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 騎士 SR　竜血の戦士 ガルド　→ `dragonblood`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 160 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a huge silent warrior with a stern face, short dark red hair, a few small dragon scales on the cheeks, heavy dark red armor with dragon motifs, a tattered cape, carrying a large dragon-scale tower shield and a heavy greatsword.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, shield planted in front)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the greatsword overhead, ready to leap
4) 7 frames attack: slamming the greatsword down to the ground with a heavy overhead strike, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 騎士 SR　影盾の騎士　→ `shadow_guard`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 155 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a quiet knight in dark steel and violet armor with a closed visor helmet, a tall dark purple tower shield with a silver crest, a short spear in the other hand, a short dark cape.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, shield held in front)
2) 6 frames walk cycle
3) 4 frames ready pose: bracing behind the tower shield, spear raised for a throw
4) 7 frames attack: throwing the short spear forward from behind the shield, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 弓使い SR　影弓の狩人 ノクト　→ `shadow_hunter`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a quiet night hunter young man with messy dark navy hair covering one eye, a dark green hooded cloak, dark leather armor, a black recurve bow, a quiver of black arrows on the back.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, hood up, bow held low)
2) 6 frames walk cycle
3) 4 frames ready pose: nocking a black arrow and drawing the bow halfway
4) 7 frames attack: drawing the bow fully and releasing an arrow, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 魔法使い SR　宵闇の魔導士 ヴェスパー　→ `dusk_mage`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a sarcastic young sorcerer with sleek dark purple hair and a smirk, a deep purple and black high-collared coat with gold trim, a dark purple pointed hat, holding a black staff topped with a violet orb.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, one hand on the hip)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the staff forward with one hand, smirking
4) 7 frames attack: thrusting the staff forward to cast, coat fluttering, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 錬金術師 SR　毒煙の錬金術師 ミアズマ　→ `smoke_alchemist`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: an eccentric alchemist man wearing a plague-doctor style beak mask with round green lenses, a long brown leather coat with many pockets of green vials, a wide-brimmed hat, holding a glass flask of bubbling green liquid.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, shaking a flask curiously)
2) 6 frames walk cycle
3) 4 frames ready pose: raising a green flask overhead
4) 7 frames attack: throwing the green flask forward in an overhand arc, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 銃士 SR　黒鉄の銃士 グレイヴ　→ `iron_gunner`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 155 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a stoic mercenary man with short gray hair and a scar, black heavy iron armor plates over a dark coat, a wide-brimmed dark hat, holding a long heavy black rifle with iron fittings.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, rifle resting on the shoulder)
2) 6 frames walk cycle
3) 4 frames ready pose: shouldering the rifle and aiming forward
4) 7 frames attack: firing the rifle with a strong recoil kick, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 聖職者 SR　黄昏の司祭 エルド　→ `twilight_priest`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a kind old priest with a long white beard and gentle eyes, an orange and deep purple twilight-colored robe with gold embroidery, a hood down on the shoulders, holding a tall golden staff topped with a small bell.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, leaning slightly on the staff)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the golden staff with both hands in prayer
4) 7 frames attack: swinging the staff forward to release a blessing, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 盗賊 SSR　影走りの暗殺者 シェイド　→ `shadow_assassin`（参照：男性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a mysterious masked assassin with the lower face covered by a dark scarf, sharp crimson eyes, a dark hooded purple-black outfit with a long torn scarf, slim build, holding a reverse-grip black dagger.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, low stance, scarf swaying)
2) 6 frames walk cycle
3) 4 frames ready pose: crouching low, dagger drawn back, ready to dash
4) 7 frames attack: a quick lunging stab with the dagger, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 魔法使い SSR　冥府の召喚士（召喚士の職業は廃止。復活させるなら魔法使いとして）　→ `abyss_summoner`（参照：女性キャラの2枚）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: an eerie summoner woman with long dark violet hair, small black horns, a dark purple and black robe with skull and dragon motifs, a cape with a high collar, holding a staff topped with a small dragon skull.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, staff held upright)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the dragon-skull staff high to summon
4) 7 frames attack: sweeping the staff forward to command, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground)
```
