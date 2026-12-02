# 残り8体の描き直し：画像生成プロンプト（そのまま貼り付け用）

**2026-12-02 に8体とも届いて復活済み。**以下は記録として残しています。まだ新しいイラストが無かった8体（全員 SR）のプロンプトだけをまとめたものです。1体につき1枚（6行のシート）。各キャラの枠の中の文を**丸ごとコピーして貼るだけ**で使えます。届いた順に復活させます。

| # | 職業 | キャラ | ID | 参照画像 |
| --- | --- | --- | --- | --- |
| 1 | 弓使い | 森の射手 リーフェ | `elf_archer` | 女性 |
| 2 | 聖職者 | 桜花の巫女 サクヤ | `sakura_miko` | 女性 |
| 3 | 騎士 | 竜血の戦士 ガルド | `dragonblood` | 男性 |
| 4 | 騎士 | 影盾の騎士 | `shadow_guard` | 男性 |
| 5 | 弓使い | 影弓の狩人 ノクト | `shadow_hunter` | 男性 |
| 6 | 魔法使い | 宵闇の魔導士 ヴェスパー | `dusk_mage` | 男性 |
| 7 | 錬金術師 | 毒煙の錬金術師 ミアズマ | `smoke_alchemist` | 男性 |
| 8 | 銃士 | 黒鉄の銃士 グレイヴ | `iron_gunner` | 男性 |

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

