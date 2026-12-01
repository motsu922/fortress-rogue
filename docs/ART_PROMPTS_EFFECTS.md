# 固有スキル・状態のエフェクト画像の生成プロンプト（そのまま貼り付け用）

固有スキルの着弾・状態異常・復活などの演出用の画像です。今は光の玉や汎用の爆発で代用しています。
**今のエフェクト（`art/source/fx_magic.png` など）と同じ形式**で作ります。

## 決まり（全部共通・プロンプトに書いてあります）

| 項目 | 決まり |
| --- | --- |
| 並び | **横一列に8コマ**。小さく始まり → 4〜5コマ目がいちばん大きい → 薄れて消える |
| 背景 | **完全に透明**（黒や白の背景はなるべく避ける） |
| 絵柄 | 光る塗りのファンタジー（今のエフェクトと同じ。ドット絵でなくてよい） |
| 置き方 | 「中心型」＝着弾点を中心に広がる／「地面型」＝地面から立ち上がる（コマの下端をそろえる） |
| 参照画像 | 毎回 `art/source/fx_magic.png` を添付（並び・光り方の基準） |
| 1枚の大きさ | 横長（目安 2000×300 前後）。1枚に1種類 |

1種類ずつ、下の枠を丸ごとコピーして貼ってください。

---
## 1. 雷の連鎖　→ `fx_lightning.png`（中心型）

使う所：雷撃・雷槍（ジーク）・月雷（セレネ）の当たり

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a bright blue-white lightning strike burst with jagged branching bolts and electric sparks.
```

## 2. 月の雷　→ `fx_moon.png`（中心型）

使う所：月雷（セレネ）・月堕とし

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a violet lightning burst with a glowing silver crescent moon shape appearing in the middle and violet sparks.
```

## 3. 氷結　→ `fx_frost.png`（中心型）

使う所：氷結の魔弾（フリージア）の当たり・凍結

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: an explosion of sharp light-blue ice shards and frost mist spreading outward.
```

## 4. 黄金錬成　→ `fx_gold.png`（地面型）

使う所：黄金錬成（アウレリア）の当たり

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: shining golden crystals growing up from the ground and encasing a spot, with gold sparkles.
```

## 5. 隕石の大爆発　→ `fx_meteor.png`（中心型）

使う所：隕石・流星群の着弾

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a huge fiery explosion with flying burning rocks, orange and red flames and a dark smoke ring.
```

## 6. 爆薬樽の大爆発　→ `fx_keg.png`（中心型）

使う所：爆薬樽（ボルカ）の起爆

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a massive orange gunpowder explosion with flying wooden barrel splinters and thick grey smoke.
```

## 7. 砲弾の爆発　→ `fx_cannon.png`（中心型）

使う所：大砲（カノン）の着弾

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a heavy cannonball explosion with a bright yellow flash, a round shockwave ring and dark smoke.
```

## 8. 跳弾の火花　→ `fx_spark.png`（中心型）

使う所：跳弾（ザミエル）が跳ね返る瞬間・銃弾の着弾

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a small burst of bright yellow-white sparks shooting outward from a bullet ricochet.
```

## 9. 大地割り　→ `fx_crack.png`（地面型）

使う所：竜爪の大地割り（ガルド）・深淵割り（ヴァルゼス）

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: the ground cracking open with chunks of brown rock and dust bursting upward and a red glow inside the fissure.
```

## 10. 影縫い　→ `fx_shadow_bind.png`（地面型）

使う所：影縫いの矢（ノクト）・移動封じ

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: dark purple shadow tendrils and black chains rising from the ground and wrapping around a spot.
```

## 11. 眠りの花粉　→ `fx_sleep.png`（中心型）

使う所：眠りの花粉（フローラ）の当たり・眠り

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a soft cloud of glowing pink and lavender pollen with small drifting sparkles, dreamy and slow.
```

## 12. 桜吹雪　→ `fx_sakura.png`（地面型）

使う所：桜吹雪の祝福（サクヤ）の回復・浄化

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: a swirl of pink cherry blossom petals rising from the ground with soft green healing sparkles.
```

## 13. 時の砂　→ `fx_time.png`（中心型）

使う所：時の砂薬（クロノア）・手番が早まる

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a ring of swirling golden sand with a faint glowing clock face and small gears spinning in it.
```

## 14. 復活の光　→ `fx_revive.png`（地面型）

使う所：復活の祈り（エルシア）

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: a tall pillar of white and gold holy light rising from the ground with white feathers floating up.
```

## 15. 守りの羽　→ `fx_ward.png`（中心型）

使う所：天翔の加護（セラフィナ）の守りの羽・守護

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: golden glowing feathers circling around a faint translucent shield of light.
```

## 16. 影分身　→ `fx_decoy.png`（中心型）

使う所：影分身（シェイド）が出る・身代わりで消える

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a puff of dark purple smoke with a fading purple silhouette afterimage dissolving into it.
```

## 17. 炎上　→ `fx_burn.png`（地面型）

使う所：烈火の突撃（カイエン）の炎上・炎上のダメージ

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: small flickering orange flames and embers burning on the ground.
```

## 18. 花の再生　→ `fx_regen.png`（地面型）

使う所：花の加護（フローラ）の再生・回復

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect rises from the ground: the bottom edge of the effect is on the same baseline in every frame.
Fully transparent background. No text, no characters, no frames or borders.
Effect: gentle green leaves and small white flowers rising from the ground with soft green healing sparkles.
```

## 19. 紅の斬撃　→ `fx_slash.png`（中心型）

使う所：紅の連斬（ルージュ）・刺突の当たり

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: a sharp crimson crescent sword slash arc with red sparks.
```

## 20. サイコロ　→ `fx_dice.png`（中心型）

使う所：運命のサイコロ（ラッキ・ハズレ枠）の当たり

```
Game visual effect sprite sheet, exactly the same format and glowing painterly style as the attached reference: 8 frames in a single horizontal row, evenly spaced with empty space between frames, the effect starts small, grows to its largest at frames 4-5, then fades out and disappears by frame 8.
The effect is centered on the same point in every frame (it expands outward from the center).
Fully transparent background. No text, no characters, no frames or borders.
Effect: two glowing white dice tumbling out of a burst of green and gold lucky sparkles.
```

---

## 弾の絵（1枚に8個）

固有スキルの「飛んでいく物」の絵です。今は光の玉や矢で代用しています。**右向き**に飛んでいる向きで描きます。

```
Game projectile sprites, polished hand-painted pixel art with crisp dark outlines, same art style as the attached reference character sheet (art/source/hood_sword_v6.png).
Each object is pointing or flying to the right, centered in its own area, bold readable silhouette that still reads at 24 pixels.
Fully transparent background. No text, no glow halo, no motion trails, no frames.
A sheet of 8 separate objects in one row, each in its own 256x256 area, with 40 pixels of empty space between them:
1) a blue steel throwing lance with a dragon-head tip
2) a small wooden powder keg with a short lit fuse
3) a black iron cannonball
4) a small glass hourglass-shaped flask with golden sand
5) a small round golden flask with a gold stopper
6) a silver arrow with a crescent-moon arrowhead
7) a dark purple arrow with a chain wrapped around the shaft
8) a white die
```

並びとわざ：1 雷槍（ジーク）／2 爆薬樽（ボルカ）／3 大砲（カノン）／4 時の砂薬（クロノア）／5 黄金錬成（アウレリア）／6 月光の三連矢（ルナリア）／7 影縫いの矢（ノクト）／8 運命のサイコロ（ラッキ）

---

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| コマ数が違う | `Exactly 8 frames in one horizontal row.` |
| 背景が黒・白になる | `The background must be fully transparent.` |
| 大きさの変化がない | `Frame 1 is tiny, frames 4-5 are the largest, frame 8 is almost invisible.` |
| 地面型の下端がそろわない | `The bottom edge of the effect must be on the same horizontal line in every frame.` |
| キャラや文字が入る | `Only the effect itself. No characters, no text.` |

## 届いたら（ゲーム側）

- 地面型・中心型の別に `tools/sprites/convert_sprites.py` の `EFFECTS` に登録して、`public/sprites/fx_{ID}.png` に変換します（今の6種類と同じ手順）。
- 固有スキルの着弾・状態の吹き出しが出る所で、この絵を再生するようにつなぎます。届いていない物は今の代用の演出のままです。
- 背景が黒で届いた場合も、光の明るさから透明にして使えます（少し手間が増えるだけ）。
