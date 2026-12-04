# 背景とステージの地面の画像生成プロンプト（そのまま貼り付け用）

今の背景と地面は、すべてプログラムで描いています（空のグラデーション・山・雲・岩、土や石の模様）。これを生成した絵に置き換えます。

- 届いた分から順に差し替えます。届いていない背景や地面は、今の絵のまま動きます。
- **組み込み済み：A・B・D（DECISIONS 198）。残りは C（浮遊島の遺跡）と E（魔物の巣）。**
- 各枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

## 背景（5種）と使うステージ

| # | 背景 | ID | 使うステージ |
| --- | --- | --- | --- |
| A | 昼の草原 | `dayMeadow` | はじまりの草原・ゆるやかな丘・せせらぎの土手 |
| B | 夕焼けの渓谷 | `sunsetCanyon` | 夕焼けの渓谷・つり橋の峡谷・断崖の要塞 |
| C | 浮遊島の遺跡 | `skyRuins` | 浮遊島の遺跡 |
| D | 黄昏の高原 | `twilightHighland` | 黄昏の高原・段々の砦跡（メニュー画面の背景にも使っている） |
| E | 魔物の巣 | `monsterLair` | 魔物の巣（新しい背景） |

今は、はじまりの草原・ゆるやかな丘は D（夜）、せせらぎの土手・魔物の巣は B を借りています。A と E が届いたら、表のとおりに付け替えます。

## 1つの背景につき3枚

| 絵 | 大きさ | 背景 | 役目 |
| --- | --- | --- | --- |
| 1 遠景 | 横長 1536×1024 | 塗りつぶし（空まで全部描く） | 空・遠くの山。ほとんど動かない |
| 2 中景 | 横長 1536×1024 | **透明** | 中くらいの距離の建物や木や岩。カメラと一緒に少し動く |
| 3 地面 | 正方形 1024×1024 | **透明** | 地形の模様（土・岩・木の板・草） |

いちばん手前の黒い影（近景）は、今までどおりプログラムで描きます。

おすすめの順番：A → D → B → C → E。A は最初のステージなので、遊ぶ人が最初に見る画面です。

### 毎回添付する参照画像

- 遠景と中景には、**今のゲームの戦闘画面のスクリーンショット**を1枚添付してください。ドットの細かさと、キャラとの釣り合いを合わせるためです。
- 地面には `art/source/saint_v7.png`（エルシアのドット絵）を添付してください。ドットの大きさの基準になります。

### 3枚に共通する注意（プロンプトにも書いてあります）

- 左右の端がつながる絵にします（横に何枚も並べて、ずっと続く背景にするため）。つながっていなくても、こちらで継ぎ目をぼかします。
- キャラ・文字・枠は入れません。
- キャラが目立つように、背景は少し暗く、色を少しおさえます。

---

## A. 昼の草原　→ `dayMeadow`

### A-1 遠景

```
16-bit pixel art background for a 2D side-scrolling fantasy artillery game, side view, wide landscape panorama, matching the pixel density of the attached game screenshot.
A bright peaceful morning over rolling green meadows: a soft blue sky with big fluffy white clouds, far away blue-green hills and a distant snowy mountain range, a tiny castle silhouette on a far hill, light morning haze near the horizon.
Only distant scenery: no ground in the foreground, the bottom 20% is distant hills fading into soft haze.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art, no blur, no gradients banding noise.
No characters, no animals, no text, no frame, no UI.
```

### A-2 中景

```
16-bit pixel art background layer for a 2D side-scrolling fantasy game, side view, matching the pixel density of the attached game screenshot.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: a row of gentle grassy hills with round leafy trees, a wooden windmill, a small stone bridge and wildflower patches, all standing on one continuous hill line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors slightly bluish and lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no animals, no text, no frame.
```

### A-3 地面

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling game, matching the pixel size of the attached sprite.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: rich brown soil with small pebbles and roots, seamless tileable in all directions
2) top-right: grey cobblestones and boulders packed together with dark cracks between them, seamless tileable in all directions
3) bottom-left: horizontal wooden planks of a bridge with nails, seamless tileable in all directions
4) bottom-right: a side view of a thick strip of green grass turf: tall grass blades sticking up at the top against the transparent background, a dense grass layer in the middle, brown soil with roots at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, light from the upper left.
No text, no frame, no characters.
```

---

## B. 夕焼けの渓谷　→ `sunsetCanyon`

### B-1 遠景

```
16-bit pixel art background for a 2D side-scrolling fantasy artillery game, side view, wide landscape panorama, matching the pixel density of the attached game screenshot.
A dramatic sunset over a red rock canyon: an orange and purple gradient sky with a large setting sun near the horizon, long glowing clouds, far away red sandstone mesas and cliffs, a distant waterfall, a far castle on a cliff top, warm haze.
Only distant scenery: no ground in the foreground, the bottom 20% is distant canyon walls fading into warm haze.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art.
No characters, no text, no frame, no UI.
```

### B-2 中景

```
16-bit pixel art background layer for a 2D side-scrolling fantasy game, side view, matching the pixel density of the attached game screenshot.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: red sandstone rock arches and pillars, a broken rope bridge between two cliffs, dry bushes and a few dead trees, all standing on one continuous rocky ridge line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors slightly hazy orange, lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no text, no frame.
```

### B-3 地面

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling game, matching the pixel size of the attached sprite.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: reddish-brown canyon clay soil with small stones and cracks, seamless tileable in all directions
2) top-right: layered red sandstone blocks with horizontal strata and dark cracks, seamless tileable in all directions
3) bottom-left: weathered horizontal wooden planks with rope and nails, seamless tileable in all directions
4) bottom-right: a side view of a strip of dry golden-green grass turf: grass blades sticking up at the top against the transparent background, a grass layer in the middle, reddish soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, warm light from the upper left.
No text, no frame, no characters.
```

---

## C. 浮遊島の遺跡　→ `skyRuins`

### C-1 遠景

```
16-bit pixel art background for a 2D side-scrolling fantasy artillery game, side view, wide landscape panorama, matching the pixel density of the attached game screenshot.
High above the clouds: a deep blue sky turning pale near the horizon, a sea of white clouds below, many small floating islands with waterfalls pouring off their edges in the distance, a huge ancient stone ring floating far away, sunlight from the upper left.
Only distant scenery: no ground in the foreground, the bottom 20% is a soft sea of clouds.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art.
No characters, no birds, no text, no frame, no UI.
```

### C-2 中景

```
16-bit pixel art background layer for a 2D side-scrolling fantasy game, side view, matching the pixel density of the attached game screenshot.
Transparent background. Only middle-distance floating islands in the bottom 50% of the image: several floating rock islands of different sizes with grass and small trees on top, hanging roots and small waterfalls underneath, white marble ruins and broken columns on some of them, a few soft clouds between them.
The top half of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors slightly bluish and lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no text, no frame.
```

### C-3 地面

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling game, matching the pixel size of the attached sprite.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: dark brown floating-island soil with small roots and pebbles, seamless tileable in all directions
2) top-right: pale white-grey ancient marble blocks with carved lines and small cracks, seamless tileable in all directions
3) bottom-left: light horizontal wooden planks of a sky bridge with brass bolts, seamless tileable in all directions
4) bottom-right: a side view of a strip of bright green grass turf with tiny white flowers: grass blades sticking up at the top against the transparent background, a grass layer in the middle, brown soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, light from the upper left.
No text, no frame, no characters.
```

---

## D. 黄昏の高原　→ `twilightHighland`

### D-1 遠景

```
16-bit pixel art background for a 2D side-scrolling dark fantasy artillery game, side view, wide landscape panorama, matching the pixel density of the attached game screenshot.
A gothic twilight sky over a highland: deep indigo sky with stars and a faint milky way, a large pale moon, a purple glow at the horizon, far away dark mountain ranges, the silhouette of a tall gothic tower on a distant peak, thin purple mist.
Only distant scenery: no ground in the foreground, the bottom 20% is distant mountains fading into purple mist.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art.
No characters, no text, no frame, no UI.
```

### D-2 中景

```
16-bit pixel art background layer for a 2D side-scrolling dark fantasy game, side view, matching the pixel density of the attached game screenshot.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: tall dark stone spires with glowing cyan crystals, ruined gothic arches, crooked bare trees, all standing on one continuous dark hill line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors dark indigo and purple, slightly lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no text, no frame.
```

### D-3 地面

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling dark fantasy game, matching the pixel size of the attached sprite.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: dark reddish-brown soil with pebbles and roots, seamless tileable in all directions
2) top-right: dark purple-grey cobblestones with a few tiny glowing cyan crystal flecks and dark cracks, seamless tileable in all directions
3) bottom-left: dark horizontal wooden planks with iron nails, seamless tileable in all directions
4) bottom-right: a side view of a strip of dark green and teal grass turf: grass blades sticking up at the top against the transparent background, a grass layer in the middle, dark soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, cool moonlight from the upper left.
No text, no frame, no characters.
```

---

## E. 魔物の巣　→ `monsterLair`

### E-1 遠景

```
16-bit pixel art background for a 2D side-scrolling dark fantasy artillery game, side view, wide landscape panorama, matching the pixel density of the attached game screenshot.
Deep inside a huge volcanic cavern, the lair of monsters: a dark cave ceiling with hanging stalactites at the top, a red glow of lava far below on the horizon, distant rock walls with glowing magma cracks, giant old bones and a huge skull in the far distance, drifting embers and smoke.
Only distant scenery: no ground in the foreground, the bottom 20% is distant cave rocks fading into red smoky haze.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art.
No characters, no monsters, no text, no frame, no UI.
```

### E-2 中景

```
16-bit pixel art background layer for a 2D side-scrolling dark fantasy game, side view, matching the pixel density of the attached game screenshot.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: jagged dark rock columns, big stalagmites, a giant monster rib cage, broken cages and torn banners of goblins, a few small lava falls, all standing on one continuous rocky ground line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors dark with a red rim light, slightly lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no monsters, no text, no frame.
```

### E-3 地面

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling dark fantasy game, matching the pixel size of the attached sprite.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: dark ashy soil with small bones and pebbles, seamless tileable in all directions
2) top-right: black volcanic rock with thin glowing orange magma cracks, seamless tileable in all directions
3) bottom-left: charred horizontal wooden planks with iron bands, seamless tileable in all directions
4) bottom-right: a side view of a strip of dark red moss and withered grass: blades sticking up at the top against the transparent background, a moss layer in the middle, ashy soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, red light from below.
No text, no frame, no characters.
```

---

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 中景・地面の背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 遠景に地面や手前の物が入る | `Nothing in the foreground: only sky and far away scenery.` |
| 中景が上の方まで埋まる | `Keep everything in the bottom half; the top half must be empty.` |
| ドットが細かすぎる／ぼやける | `Use large chunky pixels like a 16-bit console game, no smooth gradients.` |
| 地面の4枚がくっつく | `Leave clear empty space between the 4 textures.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |

## ファイル名

送るときは、どの絵か分かるように「A-1」「D-3」などと書き添えてください。こちらで `art/source/backgrounds/{ID}_far.png`・`{ID}_mid.png`・`{ID}_ground.png` に保存して変換します。
