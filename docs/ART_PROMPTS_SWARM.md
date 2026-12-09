# 群れの雑魚：画像生成プロンプト（そのまま貼り付け用）

ストーリーの群れに、ステージごとに違う雑魚を出すようにしました（DECISIONS 341）。新しい雑魚のうち絵が要るのは狼とスライムです（ハーピーは今の絵をそのまま使います）。下の枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

| 雑魚 | ID | 大きさ（仲間＝150） | 特徴 | 今の仮の絵 |
| --- | --- | --- | --- | --- |
| 灰色狼 | `wolf` | 横 120・高さ 80 くらい（四つ足） | とても速く走って、小刻みに噛みつく | **2026-12-09 に届いて組み込み済み**（DECISIONS 343） |
| スライム | `slime` | 横 70・高さ 55 くらい | 序盤の群れ。ぴょんぴょん跳ねて進み、体当たり | **2026-12-09 に届いて組み込み済み**（DECISIONS 348） |
| ミミック | `mimic` | 横 75・高さ 65 くらい | 宝箱に化けた魔物。動かず攻撃もしないが、倒すと必ず良い装備を落とす（DECISIONS 349） | **2026-12-09 に届いて組み込み済み**（DECISIONS 350） |

## 毎回添付する参照画像（2枚）

`art/source/goblin_archer_v4.png`（ゴブリン弓兵）と `art/source/orc_warrior_v4.png`（オーク戦士）。今の敵と同じ絵柄・線・塗り・6行の並びの基準です。

## シートの並び

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸・うなる） | 4 |
| 2 | 走る | 6 |
| 3 | 噛みつき | 7 |
| 4 | 遠吠え | 7 |
| 5 | 被弾 | 3 |
| 6 | 倒れる | 5 |

うまくいかないときに足す1行は `docs/ART_PROMPTS_ENEMIES.md` の表と同じです。

---

## 灰色狼 → `wolf`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference images (enemy monsters).
Enemy monster, a four-legged animal about 80 pixels tall at the head and about 120 pixels long, slightly more realistic than the chibi heroes, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones.
Monster: a lean, hungry grey wolf with shaggy dark grey and ash-white fur, a darker stripe along the back, glowing yellow eyes, bared white fangs, a torn ear, a scar across the muzzle, a bushy tail, and a frayed red rag tied around its neck as a pack mark.
Side view, facing LEFT. Fully transparent background. No text, no glow effects, no motion trails, no dust clouds. Frames evenly spaced with empty space between them, paws on the same baseline in every frame, the wolf exactly the same size in every frame.
6 rows:
1) 4 frames idle (low crouch, breathing, lips curling in a snarl)
2) 6 frames run cycle (fast gallop, body stretched long, legs fully extended then gathered)
3) 7 frames attack: crouching, lunging forward with jaws wide open, snapping shut, then landing back
4) 7 frames special: lifting the head and howling at the sky, then lowering back into a crouch
5) 3 frames hurt (recoiling backward, ears flat, eyes squinting)
6) 5 frames defeat (stumbling, collapsing onto its side, lying still)
```

届いたら `art/source/wolf.png` に置いて、ほかの魔物と同じ手順で切り出します（`public/sprites/manifest.json` の `wolf` の仮の行を差し替え）。

---

## スライム → `slime`

スライムのシートの並び：1 待機（ぷるぷる）4コマ／2 跳ねて進む 6コマ／3 体当たり 7コマ／4 分かれる・ふくらむ 7コマ／5 被弾 3コマ／6 倒れる（とけて消える）5コマ。

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference images (enemy monsters).
Enemy monster, a small round slime about 55 pixels tall and about 70 pixels wide, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones plus one bright highlight.
Monster: a cute but mischievous translucent bright green slime, a gooey teardrop-shaped blob with a wobbly base, two small black oval eyes and a tiny open mouth, a glossy white highlight on the upper left, a few darker green bubbles floating inside its body.
Side view, facing LEFT. Fully transparent background. No text, no glow effects, no motion trails, no splashes or puddles outside the body. Frames evenly spaced with empty space between them, the bottom of the slime on the same baseline in every frame (except while airborne in row 2), the slime the same size in every frame.
6 rows:
1) 4 frames idle (squishing down and stretching up gently, jiggling)
2) 6 frames hop forward: squash down, spring up stretched tall into the air, airborne, coming down, landing squashed flat, recovering
3) 7 frames attack: leaning back, then lunging forward in a body slam stretched horizontally, then bouncing back to normal
4) 7 frames special: puffing up bigger and bigger with a happy face, then shrinking back
5) 3 frames hurt (squashed sideways, eyes shut tight)
6) 5 frames defeat (deflating, melting into a flat green puddle, the puddle shrinking away to nothing)
```

届いたら `art/source/slime_v1_raw.png` に置いて、狼と同じ手順で切り出します（`public/sprites/manifest.json` の `slime` の仮の行を差し替え）。

---

## ミミック → `mimic`

ミミックのシートの並び：1 待機（宝箱のふり・ときどきふたが少し開く）4コマ／2 移動 6コマ（今は使わないが、並びをそろえるため）／3 かみつき 7コマ／4 舌をべろっと出して笑う 7コマ／5 被弾 3コマ／6 倒れる（ふたが外れて崩れる）5コマ。キングスライム・盾ゴブリン・ゴブリン弓兵は今ある絵を使うので、絵は要りません。

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference images (enemy monsters).
Enemy monster, a treasure chest mimic about 65 pixels tall and about 75 pixels wide, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones plus one bright highlight.
Monster: a wooden treasure chest with dark brown planks, shiny gold metal corners, gold bands and a gold keyhole lock on the front. It is secretly a monster: when the lid opens it reveals rows of sharp white teeth, a dark red mouth, a long purple tongue and one or two glowing yellow eyes inside. A few gold coins peek out of the mouth.
Side view (three-quarter), facing LEFT. Fully transparent background. No text, no glow effects, no motion trails, no loose coins flying outside the body. Frames evenly spaced with empty space between them, the bottom of the chest on the same baseline in every frame, the chest the same size in every frame.
6 rows:
1) 4 frames idle: a closed treasure chest pretending to be harmless, the lid lifting a tiny crack to show glowing eyes, then shutting again
2) 6 frames shuffle: the chest hopping forward a little on its bottom edge, lid slightly open
3) 7 frames attack: the lid flying wide open, lunging forward and biting with the teeth, snapping shut
4) 7 frames special: lid open, tongue sticking out and waggling, laughing, gold coins jingling inside
5) 3 frames hurt (lid rattling, eyes squeezed shut)
6) 5 frames defeat (the lid popping off, planks cracking, the chest collapsing into a pile of wood and gold coins)
```

届いたら `art/source/mimic_v1_raw.png` に置いて、狼・スライムと同じ手順で切り出します（`public/sprites/manifest.json` の `mimic` の仮の行を差し替え）。
