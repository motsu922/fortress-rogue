# 第三部「冥府の門」の絵：画像生成プロンプト（そのまま貼り付け用）

第一部・第二部と同じ作り方です。枠の中の英文を丸ごと画像生成に貼り、できた絵を送ってもらえれば、こちらで縮小・切り抜き・組み込みをします。

- 一枚絵（扉絵・出来事）：横長 16:9（1920×1080 程度）、文字なし。参照に `public/story/ch4.webp` などの今の一枚絵を1枚添付すると絵柄がそろいます。
- 立ち絵：縦長 2:3（1024×1536 程度）、全身。背景は無地の明るい灰色（あとで透過に切り抜くため）。参照に今の立ち絵（`public/portraits/guardian.webp` など）を1枚添付。
- うまくいかないとき：`docs/ART_PROMPTS_STORY.md` と `docs/ART_PROMPTS_SPLASH.md` の「足す文」の表をそのまま使えます。

主人公4人（共通の書き方）：
- 弓使い：a young forest archer with blond hair and green eyes, a green hooded cloak with gold trim, brown leather armor, a wooden longbow
- 騎士（アルト）：a young knight with short brown hair, a silver visored helmet with a red plume, polished silver plate armor with gold trim, a long red cape, a longsword and a navy blue kite shield with a golden cross
- 聖職者：a gentle priestess with long blonde hair, a white hood with a gold cross, a white and gold robe, a golden cross staff
- 魔法使い（ルミナ）：a cheerful witch girl with long purple hair, a big purple witch hat with a golden crescent moon, a purple and gold robe, a glowing purple orb

| # | 画像 | ファイル名 | 出る所 | 必須度 |
| --- | --- | --- | --- | --- |
| 1 | 第7章の扉絵「迷い出る死者」 | `ch7.png` | 章を選ぶ画面・7-1 の始まり | ◎ |
| 2 | 第8章の扉絵「冥府の都」 | `ch8.png` | 同上・8-1 | ◎ |
| 3 | 第9章の扉絵「十年の門」 | `ch9.png` | 同上・9-1 | ◎ |
| 4 | 門が閉じる（第三部の終わり） | `ev_ending3.png` | 9-6 の最後 | ◎ |
| 5 | 崖の上の黒い門と番犬 | `ev_gate.png` | 7-6 の語り | ○ |
| 6 | 冥府の白い花畑 | `ev_flowers.png` | 9章の語り | △ |
| 7 | バルド（アルトの父）の立ち絵 | `baldo.png` | 9章の会話・エンディング | ◎ |
| 8 | オルガ（ルミナの師匠）の立ち絵 | `olga.png` | 8〜9章の会話・エンディング | ◎ |
| 9 | ザカール（召喚士・リナの父）の立ち絵 | `zakar.png` | 8〜9章の会話 | ○（今は女性の「冥府の召喚士」の絵で話している） |

---

## 1. 第7章の扉絵「迷い出る死者」

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: a quiet village at midnight under a pale moon. On the outskirts, a long procession of pale, translucent ghosts and skeleton soldiers walks silently along a dirt road toward the north, led by a knight in old, rusted armor. A small stone church with a bell tower stands in the middle ground, its bell glowing faintly.
Four small heroes stand on a low hill in the left foreground, seen from behind, watching the procession: a blond archer in a green hooded cloak with a longbow, a young knight in silver plate armor with a red plume and a navy blue shield with a golden cross, a priestess in white and gold robes with a cross staff, and a witch girl with a big purple hat and a glowing purple orb.
Eerie, quiet and sad mood, cold blue moonlight with soft green ghost light. Plenty of open night sky in the upper area.
No text, no logo, no watermark, no frame.
```

## 2. 第8章の扉絵「冥府の都」

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: the underworld. A vast colorless valley in shades of gray, with a single huge purple moon in a dark sky. A slow gray river winds through the valley, and many small glowing souls drift above the water like lanterns. In the distance, a city of black stone towers, and one tall black tower stands apart at the edge of the city.
Four small heroes walk along the riverbank in the left foreground, seen from behind: a blond archer in a green hooded cloak, a young knight in silver armor with a red plume and red cape, a priestess in white and gold robes, and a witch girl with a big purple hat holding a glowing orb. They are the only warm colors in the scene.
Melancholic, mysterious mood, desaturated world with purple moonlight.
No text, no logo, no watermark, no frame.
```

## 3. 第9章の扉絵「十年の門」

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, rich atmospheric lighting. Not pixel art.
Scene: the deepest place of the underworld. A long, wide corridor lined on both sides with tall statues of knights in black armor. At the far end stands an enormous ancient gate of black stone carved with arch-shaped emblems, slightly open, with dark purple light and shadows pouring out of the gap.
Four small heroes stand at the near end of the corridor in the foreground, seen from behind, facing the gate: a blond archer with a longbow, a young knight in silver armor with a red plume, red cape and a navy blue shield with a golden cross, a priestess in white with a cross staff, and a witch girl with a big purple hat.
Tense, solemn final-chapter mood, strong perspective toward the gate, purple and gold light.
No text, no logo, no watermark, no frame.
```

## 4. 門が閉じる（第三部の終わり）

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, warm emotional lighting. Not pixel art.
Scene: a huge black stone gate slowly closing. Through the last narrow gap glows a soft white light and a field of white flowers on the other side, where a tall robed man and a small girl stand hand in hand, seen as gentle silhouettes. A single white flower petal floats out through the gap into the wind.
In the foreground, four small heroes seen from behind watch the gate close, together with an older knight in dark, worn armor with a navy blue shield bearing a golden cross, and a woman mage with silver hair in a long dark green robe.
Bittersweet, peaceful mood. Dawn light begins to replace the purple darkness.
No text, no logo, no watermark, no frame.
```

## 5. 崖の上の黒い門と番犬（○）

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, dramatic lighting. Not pixel art.
Scene: a black gate standing open on top of a high rocky cliff at night, with dark purple mist spilling out. In front of the gate, a giant three-headed hellhound with black fur, glowing red eyes and chains around its necks howls at the sky.
Four small heroes at the bottom of the cliff in the foreground, ready to fight: a blond archer drawing a longbow, a young knight in silver armor with a red plume raising a navy blue shield with a golden cross, a priestess in white with a cross staff, and a witch girl with a big purple hat casting a purple light.
Dramatic, menacing mood, storm clouds, red and purple light.
No text, no logo, no watermark, no frame.
```

## 6. 冥府の白い花畑（△）

```
High-quality anime fantasy key visual, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, soft lighting. Not pixel art.
Scene: inside the gray, colorless underworld, one small hollow is full of color: a meadow of white flowers glowing softly, under the purple moon. A faint, translucent little girl with short hair in a simple white dress sits among the flowers, smiling, partly transparent like a spirit.
Four small heroes stand at the edge of the meadow in the foreground, seen from behind.
Quiet, tender, slightly sad mood. Everything outside the meadow stays gray.
No text, no logo, no watermark, no frame.
```

## 7. バルド（アルトの父）の立ち絵

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Character: a middle-aged knight in his forties, short brown hair with gray at the temples, a short beard, a calm and tired but kind face. He wears heavy silver plate armor that has darkened and cracked after ten years in the underworld, with faint purple shadow wisps clinging to the edges. A torn red cape. He holds a longsword and a large navy blue kite shield with a golden cross (the same crest as his son).
Pose: standing tall and steady, shield in front, looking slightly down with a gentle expression.
Background: plain light gray, no scenery (for easy cutout).
No text, no logo, no watermark, no frame.
```

## 8. オルガ（ルミナの師匠）の立ち絵

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Character: a graceful woman mage in her late thirties with long silver hair tied loosely, sharp but warm eyes, small round glasses. She wears a long dark green and gold robe with a high collar, a short cape, and many small pouches and scrolls on her belt. Broken iron shackles still hang from her wrists. She holds an old wooden staff topped with a pale purple crystal.
Pose: standing calmly with one hand raised, a small purple magic circle floating above her palm, a faint teacher-like smile.
Background: plain light gray, no scenery (for easy cutout).
No text, no logo, no watermark, no frame.
```

## 9. ザカール（召喚士・リナの父）の立ち絵（○）

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Character: a tall, gaunt man in his fifties with long black hair streaked with white, hollow cheeks and grief-stricken dark violet eyes. He wears a dark purple and black robe with faded gold arch-shaped emblems (he was once a guardian of the emblem), a high-collared black cape, and a small white flower tucked at his chest. He holds a staff topped with a dragon skull wrapped in purple shadow.
Pose: standing with the staff raised, dark purple shadows rising around him, a desperate and sorrowful expression rather than an evil one.
Background: plain light gray, no scenery (for easy cutout).
No text, no logo, no watermark, no frame.
```
