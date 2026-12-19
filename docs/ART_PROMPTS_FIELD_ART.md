# 戦場に残る場の絵（残り4種）の生成プロンプト（そのまま貼り付け用）

有輝さん「酸の雲のようなフィールド効果はすべてイラスト描画にしたい」（DECISIONS 475）。
火の海・桜の結界・吹雪・聖域・雷雲・月・闇の渦・黄金の盾はもう絵になっている（ART_PROMPTS_AREA_FX.md・ART_PROMPTS_FIELD_SKILLS.md）。
まだコードの図形や光る点で描いているのは次の4つ。

| # | 絵 | 使う所 | 大きさ | 必須度 |
| --- | --- | --- | --- | --- |
| 1 | 瘴気の雲 | ミアズマ系の「瘴気の雲」。毒の雲が3手番残り、風に流れる | 横 3:2（1536×1024） | ◎ |
| 2 | 凍る大地 | 「凍る大地」。踏むと滑る氷の床が3手番残る | 横 3:2（1536×1024） | ◎ |
| 3 | 星門（入口）＋ 出口 | アストレアの「星門」。2つの門が組になる | 縦 2:3（1024×1536） | ○（出口は△） |
| 4 | 舞う粒6つ | 場の中で舞い続ける雪・氷のかけら・火の粉・花びら・毒の泡・星 | 横長（1536×256） | ○ |

- 各1枚でよい。コマ割りのアニメは要らない（動きはゲームの側で、揺らす・ふくらませる・明滅させる）。
- **背景は透過（PNG）**。できなければ**真っ黒（#000000）**。灰色や色のついたもやが入ると、取り除くときに絵が薄くなる。
- 中のキャラが見えるよう、**場の絵は中が透けている**こと。キャラ・文字・枠は入れない。
- 画風は火の海・吹雪・桜の結界とそろえる（厚塗りで光る、ファンタジーのスマホゲームのエフェクト絵）。
- 届いた絵は `tools/art/field_fx_art.py` で透過・切り抜き・縮小し、`public/fields/` に置いて `src/ui/fieldArt.ts` の `FIELD_ART_READY` に名前を足す。

---

## 1. 瘴気の雲

```
Fantasy game spell effect sprite, side view, wide 3:2 image. A TOXIC ACID MIASMA CLOUD hovering low over the ground: a heavy, slowly churning cloud of sickly green and yellow-green poison mist with darker violet-green shadows inside, small glowing acid droplets and bubbles dripping and popping, thin wisps curling at the edges, and beneath it a wide flat oval of faintly glowing green rune circle on the ground. The cloud is low and see-through so characters inside can still be seen. Luminous toxic green, lime and pale yellow colors with a few deep purple accents, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The ground circle sits near the bottom of the image and the cloud fills the full width. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 2. 凍る大地

```
Fantasy game spell effect sprite, side view, wide 3:2 image. A FROZEN GROUND field: a wide flat oval sheet of glossy, slippery blue-white ice lying on the ground with a faintly glowing pale-cyan rune circle carved into it, small sharp ice crystals and frost spikes growing around the rim, a thin layer of cold mist drifting low over the surface, a few glints of light on the ice. The effect is LOW and flat, no tall walls, so characters standing on it are fully visible. Luminous white, pale cyan and light blue colors with a few deeper blue accents, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The oval sits near the bottom of the image and fills the full width. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 3. 星門（入口）

```
Fantasy game magic portal sprite, front view, tall 2:3 image, centered. A STAR GATE: an upright oval portal ring made of swirling violet and white starlight, the inside a deep purple-blue swirl of galaxies and tiny twinkling stars spiraling toward a bright center, small four-pointed stars orbiting along the ring, a few thin streams of stardust trailing off the edges. The center is see-through enough that what is behind can faintly be seen. Luminous violet, lavender, white and deep blue colors, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The portal fills most of the image height. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

### 3b. 星門（出口）※無くてもよい（無ければ入口の絵を金色に染める）

```
Fantasy game magic portal sprite, front view, tall 2:3 image, centered. A STAR GATE EXIT: an upright oval portal ring made of swirling golden and ivory starlight, the inside a warm swirl of soft golden light and tiny twinkling stars spiraling outward from a bright white center, small four-pointed stars orbiting along the ring, a few thin streams of golden stardust trailing off the edges. The center is see-through enough that what is behind can faintly be seen. Luminous gold, warm ivory, white and soft amber colors, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The portal fills most of the image height. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 4. 舞う粒（横1列に6つ）

今は全部ただの光る点。ここが絵になると、火の海・桜の結界・吹雪も含めて全部の場が見違える。

```
Game particle sprite sheet, wide image about 1536 x 256, exactly 6 small particles in one horizontal row, evenly spaced, each centered in its own equal square cell with empty space around it, each readable at 16 pixels:
1) a delicate white six-pointed snowflake with a pale blue glow
2) a sharp small ice shard, pale blue and white
3) a glowing orange-yellow fire ember with a tiny flame tail
4) a single soft pink cherry blossom petal
5) a small round toxic green poison bubble with a bright highlight
6) a small violet-white four-pointed sparkle star
Painterly glowing anime fantasy game style, crisp edges. Transparent background (if not possible, pure black #000000). No text, no grid lines, no frame.
```

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 雲や氷が不透明でキャラが隠れそう | `The effect is mostly transparent, only its edges and highlights glow.` |
| 粒が6つにならない・くっつく | `Exactly six separate particles with clear empty space between them.` |
| 文字が入る | `Absolutely no text, letters or numbers anywhere.` |
