# 新キャラ9体の画像生成プロンプト（そのまま貼り付け用）

`docs/CHARACTER_PLAN.md` の新キャラ9体ぶんです。1体につき1枚（6行のシート）。
各キャラの枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

## 毎回添付する参照画像（2枚）

1. `art/source/flower_fairy_v2.png`（花舞の妖精姫）…絵柄・線・塗りの基準
2. `art/source/hood_sword_v6.png`（紅頭巾の剣士 ルージュ）…いちばん新しいシート。6行の並び・コマの間隔の基準

男性キャラ（ボルカ・ザミエル）は 2 の代わりに `art/source/storm_dragoon_v6.png`（蒼雷の竜騎士 ジーク）を添付すると安定しやすいです。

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

## 弓使い SSR　月光の狩姫 ルナリア　→ `moon_huntress`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a proud huntress princess with long silver hair in a high ponytail, a small silver tiara with a crescent moon, deep navy and silver hunting dress with a short cape, white gloves, an ornate silver longbow shaped like a crescent moon, a quiver of white-fletched arrows on the back.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no arrows in flight, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, bow held low)
2) 6 frames walk cycle
3) 4 frames ready pose: nocking three arrows at once on the bow
4) 7 frames attack: drawing the bow fully with three arrows and releasing them, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, kneeling, falling, lying on the ground)
```

## 錬金術師 SR　火薬師 ボルカ　→ `powder_alchemist`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a cheerful bomb-maker man with wild spiky orange hair, soot smudges on the cheeks, big grin, round welding goggles on the forehead, sleeveless orange and brown work vest, thick leather gloves, a belt of small black bombs, holding a small wooden powder keg with a fuse.
Facing right. Fully transparent background. No text, no glow, no fire, no explosions, no smoke, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (bouncing slightly, tossing the keg in one hand)
2) 6 frames walk cycle
3) 4 frames ready pose: lifting the powder keg overhead with both hands
4) 7 frames attack: throwing the powder keg forward in an overhand arc, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground with dizzy eyes)
```

## 錬金術師 SSR　時の錬金術師 クロノア　→ `time_alchemist`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a calm young alchemist girl with short teal hair and a long side braid, a monocle over one eye, a deep teal coat with gold clockwork patterns and gear buttons, a small brass pocket watch on a chain, holding a glass hourglass-shaped flask filled with golden sand.
Facing right. Fully transparent background. No text, no glow, no magic effects, no floating sand, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, glancing at the pocket watch)
2) 6 frames walk cycle
3) 4 frames ready pose: holding the hourglass flask up and turning it over
4) 7 frames attack: winding up and throwing the hourglass flask forward, then back to ready pose
5) 4 frames hurt (flinching backward, monocle slipping)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 錬金術師 SSR　黄金の錬成師 アウレリア　→ `gold_alchemist`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: an elegant haughty noblewoman alchemist with long wavy golden hair, a small white and gold hat with a feather, a white and gold ruffled dress with a short alchemist coat over it, gold earrings, holding a slender golden wand topped with a small golden philosopher's stone.
Facing right. Fully transparent background. No text, no glow, no sparkles, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (hand on hip, subtle breathing)
2) 6 frames walk cycle (graceful steps)
3) 4 frames ready pose: raising the golden wand elegantly
4) 7 frames attack: flicking the golden wand forward like throwing a stone, then back to ready pose
5) 4 frames hurt (flinching backward, holding the hat)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 銃士 SR　早撃ちの少女 リリィ　→ `quick_gunner`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: an energetic gunslinger girl with short pink-red hair and a cowlick, a small brown cowboy-style hat, a white shirt with a red neckerchief, a brown leather vest and short skirt, boots, a flintlock pistol in each hand, holsters on the hips.
Facing right. Fully transparent background. No text, no glow, no muzzle flash, no smoke, no bullets, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (spinning one pistol on a finger)
2) 6 frames walk cycle
3) 4 frames ready pose: quick-drawing both pistols and aiming forward
4) 7 frames attack: firing three quick shots forward with small recoil, alternating hands, then back to ready pose
5) 4 frames hurt (flinching backward, hat tilting)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 銃士 SSR　魔弾の射手 ザミエル　→ `magic_marksman`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 155 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a mysterious marksman man with long black hair tied back, sharp red eyes, a black tricorn hat with a red feather, a long black coat with dark red lining and silver buttons, a long ornate black musket with silver engravings.
Facing right. Fully transparent background. No text, no glow, no muzzle flash, no smoke, no bullets, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (musket resting on the shoulder, coat swaying slightly)
2) 6 frames walk cycle
3) 4 frames ready pose: kneeling slightly and shouldering the musket, aiming carefully
4) 7 frames attack: firing the musket with strong recoil, then calmly returning to ready pose
5) 4 frames hurt (flinching backward, hat tilting)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 銃士 SSR　砲術姫 カノン　→ `cannon_princess`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 140 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a small determined princess with short orange hair in two buns, a tiny golden crown, a red and gold military-style dress with epaulettes, sturdy boots, carrying a big brass hand cannon on her shoulder that is almost as large as she is.
Facing right. Fully transparent background. No text, no glow, no muzzle flash, no smoke, no cannonballs, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (cannon on the shoulder, puffing out her chest)
2) 6 frames walk cycle (heavy steps under the weight of the cannon)
3) 4 frames ready pose: bracing her legs and aiming the cannon forward
4) 7 frames attack: firing the cannon, the strong recoil pushes her backward and she stumbles, then she recovers to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground with the cannon beside her)
```

## 盗賊 SR　軽業師 ピコ　→ `acrobat`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 140 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a playful circus acrobat kid with messy light-green hair, a red and yellow diamond-patterned harlequin outfit, a small jester collar with bells, light shoes, a grappling hook with a coiled rope on the hip, a short dagger in the right hand.
Facing right. Fully transparent background. No text, no glow, no motion trails, no rope in flight. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (bouncing on the toes)
2) 6 frames walk cycle (light, skipping steps)
3) 4 frames ready pose: crouching low, ready to spring
4) 7 frames attack: a forward somersault ending in a quick dagger stab, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (tumbling, falling, lying on the ground)
```

## 聖職者 SSR　聖女 エルシア　→ `saint`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: a serene saint with very long white hair, gentle eyes, a white veil with a golden circlet, a flowing white and pale gold robe with blue accents, holding a tall golden staff topped with a ring and a small bell, a white prayer book on the belt.
Facing right. Fully transparent background. No text, no glow, no halo light, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (eyes half closed, subtle breathing)
2) 6 frames walk cycle (calm steps)
3) 4 frames ready pose: holding the staff with both hands in prayer
4) 7 frames attack: raising the staff high in prayer, then pointing it forward, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (kneeling, falling, lying on the ground)
```

---

## うまくいかないとき（プロンプトの最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 絵柄が参照画像とずれる | `Match the reference images exactly: same head size, same eye style, same outline color.` |
| 光・煙・弾が描かれる | `Absolutely no glowing effects, particles, smoke or projectiles.` |
| コマがくっつく | `Leave at least 40 pixels of empty space between frames.` |
| 行のコマ数が違う | `Each row must have exactly the number of frames listed.` |
| 背景が白や市松模様になる | `The background must be fully transparent, not white and not a checkerboard.` |

## 送ってもらうとき

- 1キャラ1枚。どのキャラか分かるように送ってください（ファイル名か一言）。
- 背景が黒や灰色のもやでも大丈夫です。こちらで背景を抜き、コマ分け・大きさ合わせをして入れます。
- 行のコマ数が多少違っても、コマ番号で指定し直せます。

---

# ガチャのハズレ枠（R）4体

参照画像と並び（6行）は上の9体と同じです。**見た目は少し素朴・地味め**に（レアキャラより装飾を少なく）。

## 見習い兵 トト　→ `rookie_guard`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 140 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation, simple and plain design.
Character: a nervous but brave rookie village guard boy with messy brown hair, a dented oversized iron pot helmet, a patched brown tunic, a small round wooden shield, a short rusty sword, a bandage on the cheek.
Facing right. Fully transparent background. No text, no glow, no explosions, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (trembling slightly but standing firm)
2) 6 frames walk cycle
3) 4 frames ready pose: crouching behind the small shield, about to charge
4) 7 frames attack: a desperate forward charge with the sword held out, then back to ready pose
5) 4 frames hurt (flinching backward, helmet slipping)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 賭博師 ラッキ　→ `gambler`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 145 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation, simple and plain design.
Character: a cheeky gambler young man with slicked-back dark green hair, a crooked grin, a worn green vest over a white shirt with rolled sleeves, a loose red tie, a small flintlock pistol, two white dice hanging from the belt.
Facing right. Fully transparent background. No text, no glow, no muzzle flash, no bullets, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (tossing a die and catching it)
2) 6 frames walk cycle (a cocky swagger)
3) 4 frames ready pose: kissing the dice for luck, then aiming the pistol
4) 7 frames attack: firing the pistol with small recoil, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling, lying on the ground with dice scattered)
```

## 見習い魔法使い ポム　→ `apprentice_mage`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 135 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation, simple and plain design.
Character: a clumsy apprentice mage girl with fluffy light-brown hair, round glasses, an oversized floppy brown witch hat that covers her eyebrows, a plain brown robe that is too long, a short crooked wooden wand.
Facing right. Fully transparent background. No text, no glow, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (adjusting her glasses)
2) 6 frames walk cycle (tripping a little on the long robe)
3) 4 frames ready pose: holding the wand with both hands, concentrating hard with closed eyes
4) 7 frames attack: thrusting the wand forward with all her might, then back to ready pose
5) 4 frames hurt (flinching backward, hat falling over her eyes)
6) 6 frames defeat (staggering, falling, lying on the ground)
```

## 荷物持ち ゴンザ　→ `porter`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images.
Chibi character, 2.5 heads tall, about 155 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation, simple and plain design.
Character: a big gentle porter man with a shaved head and a short beard, a kind smile, a sleeveless beige work shirt, thick arms, a huge overloaded backpack piled with bags, pots and a rolled blanket.
Facing right. Fully transparent background. No text, no glow, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (shifting the heavy backpack)
2) 6 frames walk cycle (slow heavy steps)
3) 4 frames ready pose: crouching and spreading both arms as if to lift something
4) 7 frames attack: lifting with both arms and throwing something heavy forward in a big overhand arc, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, falling forward, lying on the ground under the backpack)
```
