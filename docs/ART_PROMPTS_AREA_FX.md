# 範囲系スキルのエフェクト画像の生成プロンプト（そのまま貼り付け用）

範囲系スキルの見た目を描いた絵にする（DECISIONS 303）。1〜6 は届いた絵を入れた。7（舞う粒）は ART_PROMPTS_FIELD_ART.md の 4 に引き継いだ（毒の泡・星を足した版。DECISIONS 475）。

## 共通のお願い

- **背景は透過（PNG）**。できなければ**真っ黒（#000000）**にする。灰色や色のついたもやが入ると、取り除くときに絵が薄くなる。
- 横 3:2（1536×1024 くらい）。効果が横幅いっぱいに広がるようにする。
- **地面の魔法陣（輪）の中心が、画像の下から 1 割くらいの所**に来るようにする。ゲームでは足もとに合わせて置き、場の半径の 2.5 倍の幅で表示する。
- 中にいるキャラが見えるよう、**中は透けている**こと。
- キャラ・文字・枠は入れない。
- 画風は聖域のドーム・雷雲（public/fields/）とそろえる。厚塗りで、光る、ファンタジーのスマホゲームの絵。

| # | 画像 | 置き場所（ファイル名） | 使う所 | 必須度 |
| --- | --- | --- | --- | --- |
| 1 | 吹雪 | `public/fields/zone_frost.webp` | 吹雪の場（2手番） | ◎（今は試しの絵） |
| 2 | 火の海 | `public/fields/zone_fire.webp` | 火の海の場（3手番） | ◎（今は試しの絵） |
| 3 | 桜の結界 | `public/fields/zone_sakura.webp` | 桜の結界の場（3手番） | ◎（今は試しの絵） |
| 4 | 闇の渦 | `public/fields/fx_vortex.webp` | 闇の渦が弾けて敵を引き寄せる一瞬 | ○ |
| 5 | 黄金の盾 | `public/fields/fx_gold_shield.webp` | 黄金の霧が広がり、仲間に盾が張られる一瞬 | ○ |
| 6 | 月夜 | `public/fields/fx_moon.webp` | 月夜の間、空に浮かぶ月 | △ |
| 7 | 舞う粒のシート | `public/fields/fx_particles.webp` | 場の中で舞い続ける雪・火の粉・花びらなど | ○ |

ファイル名は目安です。届いた絵はこちらで透過・縮小・名前付けをするので、元の PNG のままで構いません。

**同じ絵を2枚**（同じプロンプトで生成した別の絵）もらえると、交互に入れ替えて動きが出せるので、より良くなります（必須ではありません）。

---

## 1. 吹雪

```
Fantasy game spell effect sprite, side view, wide 3:2 image. A violent swirling BLIZZARD standing on the ground: a wide flat oval ring of frost and ice crystals lying on the ground with a faintly glowing pale-cyan magic rune circle, and rising from it a turbulent whirlwind of icy wind streaks, snowflakes and snow flurries spiraling upward, sharp ice shards jutting from the frozen ground around the ring. The whirlwind is see-through so characters inside can still be seen. Luminous white and pale blue colors with a few deeper blue accents, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The ground ring sits near the bottom of the image and the effect fills the full width. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 2. 火の海

```
Fantasy game spell effect sprite, side view, wide 3:2 image. A SEA OF FIRE on the ground: a wide flat oval area of cracked glowing molten ground with a faintly glowing orange magic rune circle, roaring tongues of flame rising from it, swirling embers and sparks floating upward. The flames are see-through enough that characters standing inside can still be seen. Luminous orange, yellow and deep red colors, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The ground oval sits near the bottom of the image and the effect fills the full width. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 3. 桜の結界

```
Fantasy game spell effect sprite, side view, wide 3:2 image. A CHERRY BLOSSOM BARRIER: a translucent softly glowing pink hemisphere dome of light resting on a wide flat oval sakura magic circle on the ground (cherry blossom flower pattern runes), soft pink light rays rising inside, many sakura petals swirling around and inside the dome, small sparkles. The dome is clearly see-through so characters inside can still be seen. Luminous soft pink, white and light magenta colors, gentle glow, painterly anime fantasy mobile game effect art, crisp edges. The ground circle sits near the bottom of the image and the dome fills the full width. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 4. 闇の渦（敵を引き寄せる一瞬）

```
Fantasy game spell effect sprite, front view, square 1:1 image, centered. A DARK VORTEX bursting open in mid-air: a swirling spiral of deep purple and black shadow energy pulling inward toward a bright violet-white core, curved streaks of dark mist and small purple sparks being sucked into the center, a faint ring of dark runes around it. Strong sense of inward pulling motion. Deep purple, magenta and black colors with a glowing violet core, painterly anime fantasy mobile game effect art, crisp edges. The vortex fills most of the image. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 5. 黄金の盾（仲間に盾が張られる一瞬）

```
Fantasy game spell effect sprite, side view, wide 3:2 image. A GOLDEN SHIELD blessing spreading over the ground: a wide flat oval of glowing golden mist on the ground with a faint golden rune circle, golden light motes and small hexagonal shield-shaped sparkles rising from it, a few translucent golden hexagon barrier fragments floating in the air. The middle is see-through so characters inside can still be seen. Luminous gold, warm yellow and white colors, glowing highlights, painterly anime fantasy mobile game effect art, crisp edges. The ground oval sits near the bottom of the image and the effect fills the full width. Transparent background (if not possible, pure black #000000). No characters, no text, no frame.
```

## 6. 月夜の月

```
Fantasy game sky element, square 1:1 image, centered. A huge glowing full moon with soft pale craters, surrounded by a soft silvery-lavender halo and a few thin wisps of night cloud drifting across its lower edge, a few tiny twinkling stars around it. Luminous pale ivory, silver and lavender colors, painterly anime fantasy mobile game art. Transparent background (if not possible, pure black #000000). No ground, no characters, no text, no frame.
```

## 7. 舞う粒のシート（横1列に6つ）

場の中で舞い続ける小さな粒です。今はただの光る点なので、ここが絵になると一番見違えます。

```
Game particle sprite sheet, 6 small particles in one horizontal row, evenly spaced, each centered in its own equal square cell, each readable at 16 pixels:
1) a delicate white six-pointed snowflake with a pale blue glow
2) a sharp small ice shard, pale blue and white
3) a glowing orange-yellow fire ember with a tiny flame tail
4) a single soft pink cherry blossom petal
5) a small purple-black shadow wisp with a violet glow
6) a small golden four-pointed sparkle star
Painterly glowing anime fantasy game style, crisp edges. Transparent background (if not possible, pure black #000000). No text, no grid lines, no frame.
```
