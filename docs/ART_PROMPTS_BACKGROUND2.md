# 新しい背景4種の画像生成プロンプト（DECISIONS 479）

ElevenLabs の gpt-image-2.5-sunburst・quality medium で作った（2026-12-19、12枚で約520クレジット）。遠景は 3:2・塗りつぶし、中景は 3:2・透明、地面は 1:1・透明。

届いたら `art/source/backgrounds/{ID}_far.png`・`{ID}_mid.png`・`{ID}_ground.png` に置き、`python3 tools/backgrounds/convert_bg.py {ID}` で変換して、`src/data/backgroundArt.ts` の BG_ART を `{ layers: true, ground: { grassTop: 表示された値 }, weather }` に書き換える（from・grade を外す）。

## 雪原 → `snowField`

### far

```
16-bit pixel art background for a 2D side-scrolling fantasy artillery game, side view, wide landscape panorama, chunky SNES-era pixel density.
A cold clear winter day over a wide snowy plain: a pale blue sky with thin high clouds, a low white sun, far away snow-covered mountain ranges with soft blue shadows, a distant frozen lake, a tiny fortress silhouette on a far ridge, light drifting snow haze near the horizon.
Only distant scenery: no ground in the foreground, the bottom 20% is distant snowy hills fading into soft white haze.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art, no blur.
No characters, no animals, no text, no frame, no UI.
```

### mid

```
16-bit pixel art background layer for a 2D side-scrolling fantasy game, side view, chunky SNES-era pixel density.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: snow-laden pine trees, a frozen waterfall on a rocky cliff with icicles, an abandoned wooden watchtower, snow drifts, all standing on one continuous snowy hill line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors slightly bluish and lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no animals, no text, no frame.
```

### ground

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling game, chunky SNES-era pixel size.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: frozen dark brown soil with white frost and small stones, seamless tileable in all directions
2) top-right: pale blue-grey icy boulders and packed ice blocks with dark cracks between them, seamless tileable in all directions
3) bottom-left: horizontal frosted wooden planks with snow in the gaps and iron nails, seamless tileable in all directions
4) bottom-right: a side view of a thick strip of snow-covered turf: a soft white snow cap with a few frosty grass blades sticking up at the top against the transparent background, a packed snow layer in the middle, frozen soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, cool light from the upper left.
No text, no frame, no characters.
```

## 火山 → `volcano`

### far

```
16-bit pixel art background for a 2D side-scrolling fantasy artillery game, side view, wide landscape panorama, chunky SNES-era pixel density.
A dark volcanic land: a smoky red and black sky with glowing ember-orange clouds, a huge erupting volcano in the far distance with a bright lava glow at its top, distant jagged black mountains, drifting ash particles, an orange glow along the horizon.
Only distant scenery: no ground in the foreground, the bottom 20% is distant black hills fading into red smoke haze.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art, no blur.
No characters, no text, no frame, no UI.
```

### mid

```
16-bit pixel art background layer for a 2D side-scrolling fantasy game, side view, chunky SNES-era pixel density.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: tall black basalt rock columns, glowing orange lava falls pouring down dark cliffs, charred dead trees, a ruined obsidian shrine, all standing on one continuous dark rocky ridge line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors dark with orange glow, slightly lighter and hazier than the foreground, as if a little far away. Clean pixel art.
No characters, no text, no frame.
```

### ground

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling game, chunky SNES-era pixel size.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: dark grey volcanic ash soil with small pumice stones and a few glowing ember specks, seamless tileable in all directions
2) top-right: black basalt rock blocks with thin glowing orange lava cracks between them, seamless tileable in all directions
3) bottom-left: horizontal charred dark wooden planks with iron bands, seamless tileable in all directions
4) bottom-right: a side view of a strip of scorched turf: sparse dry dark brown grass blades sticking up at the top against the transparent background, an ashy layer in the middle, dark soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, warm orange light from below and the upper left.
No text, no frame, no characters.
```

## 墓地 → `graveyard`

### far

```
16-bit pixel art background for a 2D side-scrolling dark fantasy artillery game, side view, wide landscape panorama, chunky SNES-era pixel density.
A haunted night: a dark teal and green night sky with a huge pale moon half behind thin clouds, a few faint stars, far away hills with the silhouette of a ruined cathedral and dead trees, ghostly green mist along the horizon.
Only distant scenery: no ground in the foreground, the bottom 20% is distant hills fading into green mist.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art, no blur.
No characters, no text, no frame, no UI.
```

### mid

```
16-bit pixel art background layer for a 2D side-scrolling dark fantasy game, side view, chunky SNES-era pixel density.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: old leaning tombstones and stone crosses, a crumbling stone mausoleum, a rusted iron fence, twisted bare trees, a few small floating green spirit lights, all standing on one continuous dark grassy hill line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors dark teal and grey-green, slightly lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no text, no frame.
```

### ground

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling dark fantasy game, chunky SNES-era pixel size.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: dark grave soil with pebbles and small roots, seamless tileable in all directions
2) top-right: mossy grey cracked flagstones with dark gaps between them, seamless tileable in all directions
3) bottom-left: old dark weathered horizontal wooden planks with rusty nails, seamless tileable in all directions
4) bottom-right: a side view of a strip of withered turf: grey-green dry grass blades sticking up at the top against the transparent background, a grass layer in the middle, dark soil at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, cold moonlight from the upper left.
No text, no frame, no characters.
```

## 砂漠の遺跡 → `desertRuins`

### far

```
16-bit pixel art background for a 2D side-scrolling fantasy artillery game, side view, wide landscape panorama, chunky SNES-era pixel density.
A blazing desert at midday: a pale hot blue sky with a white sun, heat shimmer near the horizon, far away golden sand dunes, distant sandstone step-temple ruins and a tall broken obelisk, sandy haze.
Only distant scenery: no ground in the foreground, the bottom 20% is distant dunes fading into sandy haze.
The left and right edges must continue seamlessly so the image can be tiled horizontally.
Slightly muted colors so that characters in front stand out. Clean pixel art, no blur.
No characters, no animals, no text, no frame, no UI.
```

### mid

```
16-bit pixel art background layer for a 2D side-scrolling fantasy game, side view, chunky SNES-era pixel density.
Transparent background. Only the middle-distance scenery along the bottom 45% of the image: half-buried sandstone temple ruins, broken columns, a giant weathered stone head statue half sunk in the sand, a few palm trees by a small oasis, all standing on one continuous sand dune line that runs across the whole width.
The top 55% of the image is completely empty and transparent.
The left and right edges must continue seamlessly so the layer can be tiled horizontally.
Colors warm and slightly hazy, lighter than the foreground, as if a little far away. Clean pixel art.
No characters, no animals, no text, no frame.
```

### ground

```
16-bit pixel art terrain texture sheet for a 2D side-scrolling game, chunky SNES-era pixel size.
Transparent background. A 2x2 grid of 4 separate square textures, each about 480x480 pixels with empty space between them:
1) top-left: golden desert sand with small pebbles and ripples, seamless tileable in all directions
2) top-right: carved sandstone blocks with simple geometric patterns and dark cracks between them, seamless tileable in all directions
3) bottom-left: sun-bleached horizontal wooden planks with rope bindings, seamless tileable in all directions
4) bottom-right: a side view of a strip of desert turf: sparse dry yellow-green scrub grass sticking up at the top against the transparent background, a sandy layer in the middle, packed sand at the bottom; seamless tileable left to right
Chunky readable pixels (each stone or clump about 1/6 of the tile width), 3-4 shading tones per material, bright sunlight from the upper left.
No text, no frame, no characters.
```
