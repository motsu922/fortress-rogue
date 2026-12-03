# 新しい敵6種：画像生成プロンプト（そのまま貼り付け用）

敵を6種類ふやしました（DECISIONS 163）。**2026-12-03 に6体とも届いて組み込み済み**（DECISIONS 164）。1体につき1枚（6行のシート）。各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。届いた順に差し替えます。

| # | 敵 | ID | 大きさ（仲間＝150） | 特徴 | 今の仮の絵 |
| --- | --- | --- | --- | --- | --- |
| 1 | 骸骨戦士 | `skeleton_warrior` | 140 | 1回だけ倒れても起き上がる | オーク戦士の色違い |
| 2 | ハーピー | `harpy` | 120 | 空を飛ぶ・羽根を降らせる | ゴブリン弓兵の色違い |
| 3 | 闇エルフの狙撃手（SR） | `dark_elf_sniper` | 150 | まっすぐな魔弾で遠くから狙う | ネクロマンサーの色違い |
| 4 | トロル | `troll` | 190 | 打たれ強く、毎ターン回復 | オーク族長の色違い |
| 5 | ゴブリン盾兵 | `goblin_shield` | 115 | そばの仲間をかばう | ゴブリン爆弾兵の色違い |
| 6 | 鬼火の精（SR） | `wisp` | 100 | 飛ぶ・呪いの火・仲間を励ます | ゴブリン呪術師の色違い |

## 毎回添付する参照画像（2枚）

`art/source/goblin_archer_v4.png`（ゴブリン弓兵）と `art/source/orc_warrior_v4.png`（オーク戦士）。今の敵と同じ絵柄・線・塗り・6行の並びの基準です。

## シートの並び（全員共通・プロンプトに書いてあります）

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸） | 4 |
| 2 | 移動（歩き・飛ぶものは羽ばたき） | 6 |
| 3 | 攻撃 | 7 |
| 4 | 特殊（大技・支援） | 7 |
| 5 | 被弾 | 3 |
| 6 | 倒れる | 5 |

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 行のコマ数がずれる | `Exactly 4, 6, 7, 7, 3, 5 frames in rows 1 to 6.` |
| キャラの大きさがばらつく | `The character is exactly the same size in every frame.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |

---

## 1. 骸骨戦士 → `skeleton_warrior`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images (enemy monsters).
Enemy monster, about 140 pixels tall, slightly more realistic than the chibi heroes, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: an undead skeleton warrior with yellowed old bones, glowing pale blue eyes in the skull, a dented iron helmet, a torn red cloth sash, a cracked round wooden shield on the back, holding a rusty notched sword.
Facing LEFT. Fully transparent background. No text, no glow effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 4 frames idle (bones rattling slightly, jaw moving)
2) 6 frames walk cycle (stiff jerky steps)
3) 7 frames attack: winding up and throwing the rusty sword forward, then pulling out another one
4) 7 frames special: collapsing into a pile of bones and reassembling back into standing pose
5) 3 frames hurt (bones knocked loose, skull tilting)
6) 5 frames defeat (falling apart into a pile of bones with the helmet on top)
```

## 2. ハーピー → `harpy`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images (enemy monsters).
Enemy monster, about 120 pixels tall, slightly more realistic than the chibi heroes, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: a harpy, a wild woman-bird creature with messy grey-violet hair, sharp yellow eyes, large brown and grey feathered wings instead of arms, bird legs with sharp talons, feathered body.
She is always flying in the air (feet never touch the ground). Facing LEFT. Fully transparent background. No text, no glow effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, the body center at the same height in every frame.
6 rows:
1) 4 frames idle hovering (wings flapping slowly)
2) 6 frames flying forward (strong wing beats)
3) 7 frames attack: pulling the wings back and flinging sharp feathers forward with a big wing sweep
4) 7 frames special: rising up and spreading both wings wide with a loud screech
5) 3 frames hurt (tumbling in the air, loose feathers)
6) 5 frames defeat (spinning and falling down, lying on the ground with wings spread)
```

## 3. 闇エルフの狙撃手（SR） → `dark_elf_sniper`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images (enemy monsters).
Enemy monster, about 150 pixels tall, slightly more realistic than the chibi heroes, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: a cold dark elf sniper with dusky grey-blue skin, long white hair, long pointed ears, glowing red eyes, a black and dark violet hooded leather outfit with silver trim, a mask covering the mouth, holding a long ornate black crossbow-rifle with violet crystal parts.
Facing LEFT. Fully transparent background. No text, no glow effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 4 frames idle (calm breathing, weapon held across the body)
2) 6 frames walk cycle (quiet sneaking steps)
3) 7 frames attack: kneeling, aiming the long weapon carefully and firing with a small recoil
4) 7 frames special: standing, loading a glowing cursed bolt, then raising the weapon to aim
5) 3 frames hurt (flinching backward)
6) 5 frames defeat (falling to the knees, then lying on the ground)
```

## 4. トロル → `troll`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images (enemy monsters).
Enemy monster, about 190 pixels tall and wide and heavy, slightly more realistic than the chibi heroes, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: a huge hunched cave troll with thick grey-green stony skin covered in moss patches, a big nose, small eyes, long arms reaching to the knees, a ragged fur loincloth, a big boulder held in one hand.
Facing LEFT. Fully transparent background. No text, no glow effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 4 frames idle (heavy breathing, shoulders moving)
2) 6 frames walk cycle (slow heavy stomping)
3) 7 frames attack: lifting the boulder over the head and hurling it forward
4) 7 frames special: raising both fists and slamming them down onto the ground
5) 3 frames hurt (grunting, leaning back)
6) 5 frames defeat (swaying, then crashing face down onto the ground)
```

## 5. ゴブリン盾兵 → `goblin_shield`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images (enemy monsters).
Enemy monster, about 115 pixels tall, 2.5 heads tall like the goblins in the reference, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: a small sturdy green goblin with big pointed ears, a cooking pot used as a helmet, patched leather armor, holding a huge round wooden shield with iron rim and a painted red skull, a small pouch of stones on the belt.
Facing LEFT. Fully transparent background. No text, no glow effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 4 frames idle (peeking over the shield)
2) 6 frames walk cycle (shuffling forward behind the shield)
3) 7 frames attack: leaning out from behind the shield and throwing a stone overhand
4) 7 frames special: planting the big shield firmly on the ground and bracing behind it
5) 3 frames hurt (knocked back, shield shaking)
6) 5 frames defeat (dropping the shield and falling flat on the back)
```

## 6. 鬼火の精（SR） → `wisp`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference images (enemy monsters).
Enemy monster, about 100 pixels tall, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: a will-o'-the-wisp spirit, a floating ghostly flame creature with a pale blue-white flame body, a small cute but eerie face with black hollow eyes and a grin, two small flame-like arms, a wispy flame tail instead of legs, a tiny old lantern hanging from one hand.
It always floats in the air (never touches the ground). Facing LEFT. Fully transparent background. No text, no projectiles, no motion trails. Frames evenly spaced with empty space between them, the body center at the same height in every frame.
6 rows:
1) 4 frames idle floating (flame body flickering)
2) 6 frames floating forward (bobbing up and down)
3) 7 frames attack: pulling back and throwing a ball of cursed blue fire forward
4) 7 frames special: raising the lantern high, the flame body growing bigger and brighter to cheer on allies
5) 3 frames hurt (the flame shrinking and flickering)
6) 5 frames defeat (the flame shrinking smaller and smaller until only the lantern drops to the ground)
```

---

### 届いたら

`tools/sprites/convert_sprites.py` に登録して `public/sprites/manifest.json` の仮の項目（`"_temp"` がついたもの）と置き換えます。1体ずつ送ってもらって大丈夫です。
