# 固有スキルのアイコン生成プロンプト（そのまま貼り付け用）

キャラ固有のわざ（ボタンに出るアクティブ）のアイコンです。今は近い絵のアイコンで代用しています。
**これまでのアイコンと同じ見た目**（金の八角形の枠・色つきの光る背景・塗りの濃い絵）にそろえます。

- 1枚に8個（4列×2段）。3枚に分けて頼みます（最後は4個）。
- 毎回、**これまでのアイコンのシートを1枚添付**してください：`art/source/icons/icons_sheet1.png`
- 並び順は番号どおりにしてください（こちらで切り分けて `icon_{ID}.png` にします）。

---

## 1枚目（8個・4列×2段）

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 8 separate icons in a grid of 4 columns and 2 rows, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a huge red dragon claw slamming down and cracking the ground, orange background
2) a pair of white angel wings around a small golden shield, pale gold background
3) a dark purple arrow pinning a shadow to the ground with a chain, deep purple background
4) a blue lance crackling with lightning, blue background
5) a glowing ice crystal orb covered in frost, cyan background
6) a silver crescent moon with a violet lightning bolt striking down from it, violet background
7) a dark hooded silhouette with a translucent purple afterimage copy beside it, purple background
8) a red sword with three crimson slash streaks, red background
```

## 2枚目（8個・4列×2段）

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 8 separate icons in a grid of 4 columns and 2 rows, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) swirling pink cherry blossom petals around a green healing sparkle, pink background
2) a pink flower releasing a soft cloud of glowing pollen with a sleeping crescent-shaped closed eye, lavender background
3) three silver arrows fanned out in front of a large crescent moon, navy background
4) a small wooden powder keg with a lit sparking fuse, orange background
5) a golden hourglass flask with glowing sand and small clock gears around it, teal background
6) a golden philosopher's stone turning a grey rock into shining gold, gold background
7) three brass bullets flying in a row with speed lines, dark red background
8) a bullet bouncing off a stone wall in a zigzag path, crimson background
```

## 3枚目（4個・4列×1段）

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 4 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a brass hand cannon firing a black cannonball with a big blast, orange background
2) a golden bell with a white feather rising upward in rays of light, white and gold background
3) two white dice tumbling with a small pistol behind them, green background
4) a big strong arm throwing a small person silhouette in a high arc, brown background
```

---

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 枠の形がそろわない | `All frames must be identical in shape, size and gold color, only the inside differs.` |
| 小さくすると潰れる | `Simplify details, thick shapes, high contrast, one subject per icon.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |
| 数が違う・並びが崩れる | `Exactly 8 icons in a 4 by 2 grid, evenly spaced.` |

---

## 並びとわざの対応（切り分け用）

| シート | 番号 | ID | わざ（キャラ） |
| --- | --- | --- | --- |
| 1 | 1 | dragon_leap | 竜爪の大地割り（ガルド） |
| 1 | 2 | seraph_leap | 天翔の加護（セラフィナ） |
| 1 | 3 | root_arrow | 影縫いの矢（ノクト） |
| 1 | 4 | thunder_spear | 雷槍（ジーク） |
| 1 | 5 | frost_bolt | 氷結の魔弾（フリージア） |
| 1 | 6 | moon_thunder | 月雷（セレネ） |
| 1 | 7 | decoy | 影分身（シェイド） |
| 1 | 8 | crimson_dash | 紅の連斬（ルージュ） |
| 2 | 1 | sakura_bless | 桜吹雪の祝福（サクヤ） |
| 2 | 2 | sleep_pollen | 眠りの花粉（フローラ） |
| 2 | 3 | moon_triple | 月光の三連矢（ルナリア） |
| 2 | 4 | powder_keg | 爆薬樽（ボルカ） |
| 2 | 5 | time_sand | 時の砂薬（クロノア） |
| 2 | 6 | gold_flask | 黄金錬成（アウレリア） |
| 2 | 7 | triple_shot | 連射（リリィ） |
| 2 | 8 | ricochet | 跳弾（ザミエル） |
| 3 | 1 | cannon | 大砲（カノン） |
| 3 | 2 | revive | 復活の祈り（エルシア） |
| 3 | 3 | dice_shot | 運命のサイコロ（ラッキ・ハズレ枠） |
| 3 | 4 | ally_throw | 仲間投げ（ゴンザ・ハズレ枠） |

パッシブ（特性）はボタンに出ないのでアイコンは不要です。キャラ詳細でパッシブにもアイコンを付けたくなったら、同じ形で追加の指示文を作ります。

---

## 4枚目（3個・追加：わざ構成の見直しで増えたわざ。DECISIONS 133）

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 3 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a small round iron grenade bouncing off rocky ground with a curved motion trail, orange background
2) a flash bomb bursting into blinding white light rays and stars, pale yellow background
3) a purple cursed bullet wrapped in dark violet smoke and a glowing rune, deep purple background
```

| シート | 番号 | ID | わざ（キャラ） |
| --- | --- | --- | --- |
| 4 | 1 | bouncer | 跳ね矢（弓使い）・手榴弾（グレイヴ）・気まぐれ弾（ラッキ） |
| 4 | 2 | flash_bomb | 閃光弾（銃士）・目くらまし（リリィ） |
| 4 | 3 | hex_bullet | 呪いの魔弾（ザミエル） |

---

## 5枚目（8個・4列×2段：新しい仕組みのわざ。DECISIONS 134）

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 8 separate icons in a grid of 4 columns and 2 rows, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a green arrow wrapped in swirling wind gusts blasting a small silhouette away, mint green background
2) a red sword swinging a crescent wave of fire, red-orange background
3) a dark purple vortex sucking small sparks inward in a spiral, deep violet background
4) two small dagger silhouettes crossing with curved swap arrows between them, cream background
5) a shadowy arrow with a hooded silhouette stepping out of a dark portal where it landed, dark indigo background
6) a round shield with a glowing red counter-attack spark bouncing off it, crimson background
7) a golden translucent dome shield with sparkles, gold background
8) a puddle of burning oil with tall flames on the ground, orange background
```

## 6枚目（3個・1段）

```
（1枚目と同じ書き出し文に続けて）
A sheet of 3 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a circle of pink cherry blossom petals forming a glowing protective ring on the ground, pink background
2) a swirling blizzard of snowflakes and icy wind, pale cyan background
3) a dark purple hand drawing a red life wisp out of a heart, purple background
```

| シート | 番号 | ID | わざ（キャラ） |
| --- | --- | --- | --- |
| 5 | 1 | wind_arrow | 疾風の矢（リーフェ） |
| 5 | 2 | flame_wave | 紅蓮の薙ぎ払い（カイエン） |
| 5 | 3 | dark_vortex | 宵闇の渦（ヴェスパー） |
| 5 | 4 | swap_blade | 猫だまし（ミャオ） |
| 5 | 5 | shadow_step | 影渡りの矢（ノクト） |
| 5 | 6 | counter_stance | 紅蓮の構え（カイエン） |
| 5 | 7 | gold_shield | 黄金の盾（アウレリア） |
| 5 | 8 | fire_field | 火の海（ボルカ） |
| 6 | 1 | sakura_field | 桜の結界（サクヤ） |
| 6 | 2 | blizzard | 吹雪（フリージア） |
| 6 | 3 | life_drain | 黄昏の吸命（エルド） |
