# ストーリーの一枚絵：はじめの一行の入れ替え（騎士が加わる）用のプロンプト

DECISIONS 244 で、はじめの一行が「弓使い・魔法使い・聖職者」から **「弓使い・騎士・聖職者」** に変わり、魔法使いは 1-2 の後で仲間に加わるようになった。
今の一枚絵のうち、主人公が写っている絵は魔法使いが最初からいる前提で描かれている。描き直しが要るのは下の表のとおり。
すべて横長 16:9（1920×1080 程度）、文字なし。ファイル名は今と同じ（`art/source/story/<名前>.png` に置けば差し替わる）。

| # | 画像 | ファイル名 | 必須度 | 理由 |
| --- | --- | --- | --- | --- |
| 1 | 第1章の扉絵 | `ch1.png` | ◎ | 1-1 の始まりに出る。魔法使いがまだ仲間にいない場面なので、魔法使い → 騎士 |
| 2 | 紋章の復活（第一部のエンディング） | `ev_ending.png` | ○ | 「主人公の3人」として描いている。騎士を足して4人に |
| 3 | 第4章の扉絵 | `ch4.png` | ○ | 主人公の3人（魔法使い入り）。騎士を足して4人に |
| 4 | 星の戻った夜空（第二部の終わり） | `ev_ending2.png` | ○ | 同上 |
| 5 | 沼から立ち上がるヒュドラ | `ev_hydra.png` | △ | 一行5人の中に騎士がいない。騎士を足す |
| 6 | 浮遊島への道が開く | `ev_skyway.png` | △ | 同上 |

紋章が砕ける夜（`ev_shatter`）・第2・3・5・6章の扉絵・星の泉・影の紫晶竜は、主人公の顔ぶれが写っていないので**そのままでよい**。

参照画像：今の一枚絵のシートを1枚、主人公が写る絵は `public/portraits/storm.webp`・`guardian.webp`・`medic.webp`（4人の絵は `vulcan.webp` も）を添付すると絵柄がそろう。

主人公（共通の書き方）：
- 弓使い：a young forest archer with blond hair and green eyes, a green hooded cloak with gold trim, brown leather armor, a wooden longbow
- 騎士：a young knight with short brown hair, a silver visored helmet with a red plume, polished silver plate armor with gold trim, a long red cape, a longsword and a navy blue kite shield with a golden cross
- 聖職者：a gentle priestess with long blonde hair, a white hood with a gold cross, a white and gold robe, a golden cross staff
- 魔法使い（1-2 から）：a cheerful witch girl with long purple hair, a big purple witch hat with a golden crescent moon, a purple and gold robe, a glowing purple orb

うまくいかないときは `docs/ART_PROMPTS_STORY.md` の表（文字が入る・キャラが大きすぎる・縦長になる）の1行を最後に足す。

---

## 1. 第1章の扉絵「砕けた紋章」（必須）

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: a vast green meadow at sunrise with rolling hills, a small village with smoke from chimneys in the distance, and far above in the sky a huge glowing golden circular emblem shaped like an archway, cracked and breaking apart into shining fragments that fall toward the land like shooting stars.
Small goblins with bows emerging from the tall grass at the edge of a forest on the right.
Three small heroes seen from behind on a hilltop in the left foreground, looking up at the sky: a blond archer in a green hooded cloak with a longbow, a young knight in silver plate armor with a red plume on his helmet, a long red cape and a navy blue shield with a golden cross, standing slightly in front of the others, and a priestess in white and gold robes with a cross staff.
Hopeful but ominous mood, warm morning light, plenty of open sky in the upper area.
No text, no logo, no watermark, no frame.
```

## 2. 紋章の復活（第一部のエンディング）

```
High-quality anime fantasy ending illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, warm glowing light. Not pixel art.
Scene: on the edge of a floating sky island at sunrise, the restored golden archway emblem shines whole again in the sky, radiating gentle rays of light over a sea of clouds and the green lands far below.
In the foreground, four heroes stand together seen from behind and slightly to the side, smiling: a blond archer in a green hooded cloak holding a longbow, a young knight in silver plate armor with a red plume and a long red cape resting his navy blue cross shield on the ground, a witch girl with long purple hair and a big purple hat with a golden crescent moon, a gentle priestess in a white hood and white and gold robes with a golden cross staff. A crimson-haired swordsman with a red scarf and a blonde elf archer girl in a green cape stand a little apart, watching too.
Peaceful, triumphant, emotional mood, gold and pastel sky, small glowing fragments drifting like fireflies.
No text, no logo, no watermark, no frame.
```

## 3. 第4章の扉絵「消えゆく星」

今の `docs/ART_PROMPTS_STORY2.md` の「1. 第4章の扉絵」のプロンプトの、主人公の行だけを次に差し替える。

```
Four small heroes seen from behind on a low hill in the foreground, looking up worriedly: a blond archer in a green hooded cloak with a longbow, a young knight in silver plate armor with a red plume and a long red cape holding a navy blue cross shield, a witch girl with a big purple hat, a priestess in white and gold robes with a cross staff.
```

## 4. 星の戻った夜空（第二部の終わり）

今の `docs/ART_PROMPTS_STORY2.md` の「6. 星の戻った夜空」のプロンプトの、仲間の行だけを次に差し替える。

```
On the hill, many friends sit and stand together looking up: four young heroes (a blond archer in a green hooded cloak, a young knight in silver armor with a red plume and red cape, a witch girl with a big purple hat, a priestess in white and gold), a princess with long light-blue hair and a golden crown, a red-haired swordsman, an elf archer girl, and a swordswoman in a red hood sitting a little apart but smiling.
```

## 5. 沼から立ち上がるヒュドラ（2-6 の語り）

```
High-quality anime fantasy event illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, dramatic lighting. Not pixel art.
Scene: a dark misty swamp at dusk with dead twisted trees. A giant three-headed hydra with mossy green scales and long necks rises out of the murky water, the three heads towering high and roaring, water pouring off its body.
In the lower foreground, six small heroes seen from behind stand ready on a muddy bank: a young knight in silver plate armor with a red cape raising a navy blue cross shield at the front, an archer with a longbow, a witch with a big purple hat, a priestess in white, a crimson-haired swordsman with a red scarf and a flame-shaped sword, a blonde elf archer girl in a green cape.
Sickly green and dusky purple light, sense of overwhelming size.
No text, no logo, no watermark, no frame.
```

## 6. 浮遊島への道が開く（第2章の終わり）

```
High-quality anime fantasy event illustration, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, beautiful lighting. Not pixel art.
Scene: at dawn above a calm swamp, a large glowing golden fragment of an emblem floats in the air; a beam of golden light shoots from it into the clouds, and a bridge of light and floating stepping stones appears, leading up to distant floating islands in the sky.
Small heroes on the shore look up in wonder: a blond archer in a green cloak, a young knight in silver armor with a red plume and a red cape, a witch girl with a big purple hat, a priestess in white and gold, a crimson-haired swordsman with a red scarf, a blonde elf archer girl in a green cape.
Hopeful, majestic mood, soft pink and gold dawn sky.
No text, no logo, no watermark, no frame.
```
