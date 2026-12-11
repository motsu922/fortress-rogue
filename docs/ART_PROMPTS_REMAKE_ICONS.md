# 作り直したキャラのわざアイコン（そのまま貼り付け用）

作り直しで増えたわざは、今は近い絵のアイコンを借りています。これまでと同じ見た目（金の八角形の枠・色つきの光る背景）にそろえます。

- 1枚に5個（5列×1段）。**これまでのアイコンのシートを1枚添付**してください：`art/source/icons/icons_sheet1.png`
- 並び順は番号どおりにしてください（こちらで切り分けて `icon_{ID}.png` にします）。

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 5 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a large glowing flower bursting open with a ring of light petals spreading outward, spring green background
2) a white paper talisman charm glowing pink, sending a curved arrow of cherry petals back the way it came, pink background
3) a patch of cracked blue ice on the ground with frost spikes, a small foot frozen in place, icy blue background
4) a drifting sickly green poison cloud with a faint skull shape inside it and wind lines pushing it sideways, dark green background
5) a spiraling steel drill bullet boring through a cross-section of brown rock, leaving a round tunnel behind it, with an orange blast glowing at the tip, dark orange background
```

| 番号 | ID | わざ（キャラ） | 差し替え前のアイコン |
| --- | --- | --- | --- |
| 1 | bloom | 開花（フローラ） | sakura_bless |
| 2 | purge_return | 祓い返し（サクヤ） | sakura_bless |
| 3 | frozen_ground | 凍る大地（フリージア） | blizzard |
| 4 | miasma_cloud | 瘴気の雲（ミアズマ） | poison |
| 5 | drill_shot | 掘削弾（グレイヴ） | piercer |

## 2枚目（ヴァルゼス・構えの廃止の分。DECISIONS 377・378）

- 1枚に6個（3列×2段）。1枚目と同じく、**これまでのアイコンのシートを1枚添付**してください：`art/source/icons/icons_sheet1.png`
- 保存先：`art/source/icons/icons_sheet12.png`（左上から右へ、番号どおりに切り分けます）

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical ornate gold octagonal frame with small diamond studs, a glowing colored background inside the frame, rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one clear central subject, high contrast, no tiny details.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 6 separate icons in 3 columns and 2 rows, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a black knight's cursed sword raised high, with two dark purple ghostly soldier silhouettes rising from the ground beside it and bursting with violet light, deep purple background
2) a steel armored shoulder and gauntlet slamming forward, sending a small goblin flying backward off a cliff edge with white impact lines, steel blue background
3) a roaring red dragon head made of glowing scales erupting outward as a circular red-orange shockwave ring, dark crimson background
4) glowing purple spectral chains bursting outward in a circle and wrapping around several small shadowy figures, each marked with a purple diamond rune, dark violet background
5) a pair of large white angel wings diving downward toward a small wounded figure, with a golden ring of light pushing outward where they land, pale gold background
6) a flaming red sword slash sweeping horizontally across the icon, leaving a trail of burning fire on the ground beneath it, fiery orange-red background
```

| 番号 | ID | わざ（キャラ） | 差し替え前のアイコン |
| --- | --- | --- | --- |
| 1 | abyss_call | 深淵の号令（ヴァルゼス） | dark_vortex |
| 2 | knock_strike | 突き飛ばし（アルト） | guard |
| 3 | wrath_burst | 逆鱗解放（ガルド） | guard |
| 4 | soul_chain | 魂の鎖（ヴァルゼス） | guard |
| 5 | wing_rescue | 天翼の救援（セラフィナ） | guard |
| 6 | crimson_slash | 紅蓮の剣閃（カイエン） | guard |

## 3枚目（リーフェの蔓の矢。DECISIONS 391・393）

- 1枚に2個（2列×1段）。**これまでのアイコンのシートを1枚添付**してください：`art/source/icons/icons_sheet9.png`（疾風の矢が入っている枠）
- 保存先：`art/source/icons/icons_sheet14.png`（左から番号どおりに切り分けます）
- 生成で作った仮の絵（DECISIONS 393）は、風景が細かく枠が細いため、ほかのアイコンから浮いていた。背景は風景にせず、ほかと同じ「光る単色の背景に、大きな題材が1つ」にする。

```
Game UI skill icon sheet, exactly the same style as the attached reference icon sheet: each icon inside an identical thick ornate gold octagonal frame with small diamond studs, exactly the same frame thickness, size and gold color as the reference, a simple glowing colored background inside the frame (a smooth radial glow, no scenery, no landscape, no trees, no sky), rich painterly fantasy rendering with bold shapes and strong highlights.
Each icon is readable at 60 pixels: one large clear central subject filling most of the frame, high contrast, no tiny details, no small leaves scattered around.
Pure black background outside the frames. No text, no letters, no numbers.
A sheet of 2 separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
1) a wooden arrow stuck diagonally in a small mound of earth at the bottom, with one thick bright green vine bursting upward from it into a tall solid vine pillar, like a wall, emerald green background
2) a wooden arrow flying to the right along a curved arc, the arc behind it made of one thick braided green vine that forms a sturdy bridge shape, lime green background
```

| 番号 | ID | わざ（キャラ） |
| --- | --- | --- |
| 1 | vine_wall | 蔓の壁（リーフェ） |
| 2 | vine_bridge | 蔓の橋（リーフェ） |
