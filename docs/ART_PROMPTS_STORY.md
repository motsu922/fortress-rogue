# ストーリーモードの画像：生成プロンプト（そのまま貼り付け用）

会話に出るキャラ（主人公の3人・ライバル・敵の英雄）は一枚絵が全員そろっているので不要。魔物はドット絵を大きく出している。
足りないのは「語り」の場面と章の顔になる絵。**2026-12-04 に8種類とも届いて組み込み済み**（DECISIONS 178）。すべて横長 16:9（1920×1080 程度）、文字なし。

| # | 画像 | 使う所 | ファイル名 | 必須度 |
| --- | --- | --- | --- | --- |
| 1 | 第1章の扉絵 | 章を選ぶ画面の背景・章の始まり | `art/source/story/ch1.png` | ◎ |
| 2 | 第2章の扉絵 | 同上 | `art/source/story/ch2.png` | ◎ |
| 3 | 第3章の扉絵 | 同上 | `art/source/story/ch3.png` | ◎ |
| 4 | 紋章が砕ける夜 | 1-1 の最初の語り | `art/source/story/ev_shatter.png` | ○ |
| 5 | 沼から立ち上がるヒュドラ | 2-6 の語り | `art/source/story/ev_hydra.png` | △ |
| 6 | 浮遊島への道が開く | 2章の終わり | `art/source/story/ev_skyway.png` | ○ |
| 7 | 紋章の復活（エンディング） | 3-6 の後・第一部 完 | `art/source/story/ev_ending.png` | ◎ |
| 8 | 紋章のかけら（アイコン） | 章の進み具合・集めたかけらの表示 | `art/source/story/shard.png` | △ |

参照画像：1〜7 は一枚絵のシート（`art/source/portraits/` の送ってくれたもの）を1枚添付すると絵柄がそろう。主人公が写る絵は `public/portraits/storm.webp`・`vulcan.webp`・`medic.webp` も添付。

主人公の3人（共通の書き方）：
- 弓使い：a young forest archer with blond hair and green eyes, a green hooded cloak with gold trim, brown leather armor, a wooden longbow
- 魔法使い：a cheerful witch girl with long purple hair, a big purple witch hat with a golden crescent moon, a purple and gold robe, a glowing purple orb
- 聖職者：a gentle priestess with long blonde hair, a white hood with a gold cross, a white and gold robe, a golden cross staff

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 文字が入る | `Absolutely no text, letters, logos or watermarks.` |
| キャラが大きすぎて景色が見えない | `The characters are small in the frame; the landscape is the main subject.` |
| 縦長になる | `Wide horizontal 16:9 landscape composition.` |

---

## 1. 第1章の扉絵「砕けた紋章」

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: a vast green meadow at sunrise with rolling hills, a small village with smoke from chimneys in the distance, and far above in the sky a huge glowing golden circular emblem shaped like an archway, cracked and breaking apart into shining fragments that fall toward the land like shooting stars.
Small goblins with bows emerging from the tall grass at the edge of a forest on the right.
Three small heroes seen from behind on a hilltop in the left foreground, looking up at the sky: a blond archer in a green hooded cloak with a longbow, a witch girl with a big purple hat, a priestess in white and gold robes with a cross staff.
Hopeful but ominous mood, warm morning light, plenty of open sky in the upper area.
No text, no logo, no watermark, no frame.
```

## 2. 第2章の扉絵「黄昏の誓い」

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: a highland at twilight with an orange and violet sky, crumbling stone terrace ruins of an old fortress, mist rising from a dark swamp in the valley below, the silhouette of a giant many-headed serpent faintly visible in the fog.
On a ridge in the middle ground, two rival adventurers stand facing the ruins: a young swordsman with spiky crimson hair, a red headband, red and gold light armor, a long red scarf and a flame-shaped longsword, and an elf archer girl with long wavy blonde hair, pointed ears, a green short cape and a vine-wrapped wooden longbow.
Skeleton warriors rising from the ground among the ruins.
Bittersweet, dramatic mood, long shadows, glowing sunset rim light.
No text, no logo, no watermark, no frame.
```

## 3. 第3章の扉絵「浮遊島の深淵」

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: floating sky islands above a sea of clouds at night, ancient white stone ruins and arches on the islands, long crystal corridors of glowing purple amethyst, strong wind blowing clouds and banners.
In the far distance on the largest island, a gigantic purple amethyst dragon with crystal spikes along its back and huge wings spread, roaring at the sky; a black knight in horned pitch-black armor with a torn dark purple cape and a horned summoner in violet robes stand before it as small silhouettes.
Deep blue and violet palette with purple crystal glow, a few bright stars, sense of great height.
No text, no logo, no watermark, no frame.
```

## 4. 紋章が砕ける夜（1-1 の語り）

```
High-quality anime fantasy event illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, dramatic lighting. Not pixel art.
Scene: a quiet starry night sky over sleeping countryside. High in the sky, a huge ancient golden emblem shaped like a stone archway with glowing runes silently shatters; cracks of white light run across it and hundreds of glowing golden fragments scatter outward across the sky.
Below, dark shadows of monsters begin to stir in the forests and hills, small red eyes glowing.
No characters in the foreground. Silent, awe-inspiring and ominous mood, deep navy sky, golden light.
No text, no logo, no watermark, no frame.
```

## 5. 沼から立ち上がるヒュドラ（2-6 の語り）

```
High-quality anime fantasy event illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, dramatic lighting. Not pixel art.
Scene: a dark misty swamp at dusk with dead twisted trees. A giant three-headed hydra with mossy green scales and long necks rises out of the murky water, the three heads towering high and roaring, water pouring off its body.
In the lower foreground, five small heroes seen from behind stand ready on a muddy bank: an archer with a longbow, a witch with a big purple hat, a priestess in white, a crimson-haired swordsman with a red scarf and a flame-shaped sword, a blonde elf archer girl in a green cape.
Sickly green and dusky purple light, sense of overwhelming size.
No text, no logo, no watermark, no frame.
```

## 6. 浮遊島への道が開く（第2章の終わり）

```
High-quality anime fantasy event illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, beautiful lighting. Not pixel art.
Scene: at dawn above a calm swamp, a large glowing golden fragment of an emblem floats in the air; a beam of golden light shoots from it into the clouds, and a bridge of light and floating stepping stones appears, leading up to distant floating islands in the sky.
Small heroes on the shore look up in wonder: a blond archer in a green cloak, a witch girl with a big purple hat, a priestess in white and gold, a crimson-haired swordsman with a red scarf, a blonde elf archer girl in a green cape.
Hopeful, majestic mood, soft pink and gold dawn sky.
No text, no logo, no watermark, no frame.
```

## 7. 紋章の復活（エンディング）

```
High-quality anime fantasy ending illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, warm glowing light. Not pixel art.
Scene: on the edge of a floating sky island at sunrise, the restored golden archway emblem shines whole again in the sky, radiating gentle rays of light over a sea of clouds and the green lands far below.
In the foreground, the three heroes stand together seen from behind and slightly to the side, smiling: a blond archer in a green hooded cloak holding a longbow, a witch girl with long purple hair and a big purple hat with a golden crescent moon, a gentle priestess in a white hood and white and gold robes with a golden cross staff. A crimson-haired swordsman with a red scarf and a blonde elf archer girl in a green cape stand a little apart, watching too.
Peaceful, triumphant, emotional mood, gold and pastel sky, small glowing fragments drifting like fireflies.
No text, no logo, no watermark, no frame.
```

## 8. 紋章のかけら（アイコン）

```
A single game item icon on a plain black background, centered, square 1:1. Smooth painted fantasy game icon style with clean edges. Not pixel art.
Item: a glowing fragment of an ancient golden emblem, an irregular shard of gold-rimmed crystal with a small part of a carved rune on it, emitting a soft warm golden glow and a few tiny sparkles.
No text, no logo, no watermark, no frame.
```
