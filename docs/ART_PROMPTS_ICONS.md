# スキルボタン・装備品のアイコンの画像生成プロンプト

戦闘画面の下のボタン（わざ・跳ぶ・フック・放つ・待機）を文字からアイコンに替えるための指示文です。
キャラの絵（ART_PROMPTS_V4.md）と同じ絵柄にそろえます。

---

## 1. 統一のルール

| 項目 | 決まり |
| --- | --- |
| 参照画像 | キャラと同じ `art/source/flower_fairy_v2.png` を毎回添付（色味・輪郭をそろえるため） |
| 大きさ | 1つ **128×128ドット**。絵はその中の 112×112 に収め、まわりに8ドットの余白 |
| 形 | 正面からの単純な形。**ボタンの上で小さく（約60ドット）表示しても何か分かる**ように、シルエットをはっきり |
| 輪郭 | 濃い紫がかった黒の2ドット輪郭（小さく表示するので太め） |
| 光 | 左上から。影は2〜3段 |
| 背景 | **完全に透明**。円や枠・台座は描かない（枠はゲームが描く） |
| 文字 | 描かない |
| 色 | アイコンごとに「主な色」を1つ決め、金のアクセントを少し |

### まとめて頼むとき（おすすめ）

1枚に **4列×2段＝8個** 並べて頼むと絵柄がそろいやすいです。各マスは 128×128、マスの間を32ドット空けてください。こちらで切り分けます。

---

## 2. 共通プロンプト（`{アイコン}` を差し替え）

```
16-bit pixel art game UI icon, same art style, outline and shading as the attached reference image.
128x128 pixels, the subject fills the central 112x112 area, centered, front view, bold readable silhouette that still reads at 60 pixels.
Dark purple-black 2-pixel outline, light from the upper left, 2-3 shading tones, medium saturation with small gold accents.
Subject: {アイコン}
Fully transparent background. No frame, no circle, no badge, no text, no letters, no glow halo around the icon.
```

まとめて頼むときは、`Subject:` の行を次に置き換えます。

```
A sprite sheet of 8 separate icons in a grid of 4 columns and 2 rows, each icon 128x128 with 32 pixels of empty space between them:
1) {アイコン1}
2) {アイコン2}
...
8) {アイコン8}
```

うまくいかないときの追加：
- 背景に円や枠が付く → `Absolutely no background shapes, no circles, no frames.`
- 小さくすると潰れる → `Simplify details, thick shapes, high contrast.`

---

## 3. アイコンの一覧

ファイル名は `icon_{ID}.png`（例：`icon_meteor.png`）でお願いします。
同じわざは限定キャラ（色違い・別名）でも同じアイコンを使います。

### A. 共通の操作（5個）

| ID | ボタン | {アイコン} |
| --- | --- | --- |
| jump | 跳ぶ | `a pair of small leather boots with white speed wings and an upward curved arrow` |
| hook | フック | `an iron grappling hook with three claws and a coiled rope` |
| fire | 放つ | `a crimson round button-like crest with a golden starburst in the center` |
| end | 待機 | `a golden hourglass with purple sand` |
| swap | 交代（リアルタイム） | `two curved arrows chasing each other in a circle, silver and gold` |

### B. 基本攻撃（職業ごとに違う絵。7個）

| ID | 職業・わざ | {アイコン} |
| --- | --- | --- |
| normal_archer | 弓使い「矢」 | `a single wooden arrow with green fletching flying diagonally up-right` |
| normal_mage | 魔法使い「魔弾」 | `a glowing violet magic orb with a small crescent moon inside` |
| normal_alchemist | 錬金術師「薬瓶」 | `a round glass potion flask with orange liquid and a cork` |
| normal_cleric | 聖職者「光弾」 | `a small white-gold orb of holy light with a tiny cross shape` |
| normal_gunner | 銃士「銃撃」・銃弾 | `a brass bullet with a short orange muzzle flash behind it, flying right` |
| normal_spear | 投げ槍（竜騎士など） | `a slim steel throwing spear flying diagonally up-right` |
| normal_blade | 刃物を投げる（双剣など） | `a spinning steel throwing knife` |

### C. 職業のわざ（23個）

| ID | わざ（別名） | {アイコン} |
| --- | --- | --- |
| double | 二連撃（二連射・二刀投げ） | `two parallel arrows flying up-right, one slightly behind the other` |
| split | 拡散（拡散矢・吹雪・矢雨） | `one arrow splitting into five arrows fanning out downward` |
| rail | 狙撃（必中矢・狙撃弾） | `a crosshair scope reticle with a thin straight arrow through the center` |
| howitzer | 火球（大火球） | `a large heavy fireball with a dark rocky core` |
| meteor | 流星（隕石・月堕とし） | `a big meteor falling straight down with a short fiery tail above it` |
| thunder | 雷撃（月雷・蒼雷・黒雷） | `a jagged purple lightning bolt branching into two` |
| airstrike | 竜群の急襲（星の雨） | `three small dragon silhouettes diving in a row` |
| quake | 大地震（深淵割り） | `a cracked flat stone slab with a wide horizontal crack` |
| terrain | 地裂（竜爪・大爆薬） | `a deep V-shaped crater blast in a chunk of brown earth` |
| piercer | 貫通（徹甲弾） | `a pointed steel bolt piercing through a small brick wall` |
| bullet | 銃撃（銃士） | `a musket barrel firing a straight bullet to the right` |
| bullet_pierce | 貫通弾 | `a long pointed bullet passing through a thin wooden plank` |
| island | 浮島生成 | `a small floating rock island with grass on top and a cork potion bottle above it` |
| rally | 鼓舞の歌（強化薬・祈りの鐘） | `a golden bell with a red upward arrow` |
| repair | 癒しの光（癒しの花・癒しの舞） | `a green healing cross with small sparkles` |
| holy | 聖光 | `a radiant white-gold sun disc with a cross in the center` |
| poison | 毒霧の瓶（眠りの花粉） | `a green poison bottle with a skull mark and green mist` |
| snare | 足止めの罠（氷結・影縫い） | `a short dagger with an iron chain wrapped around it` |
| bulwark | 障壁（影の壁） | `a tall glowing blue barrier wall made of hexagon panels` |
| guard | 盾を構える（聖盾・受け流し） | `a large kite shield with a gold rim and a blue cross emblem` |
| leap | 特攻（天翔・突撃） | `a sword pointing forward with speed lines, dashing to the right` |
| stab | 刺突（双剣・影刺し） | `a short dagger thrusting forward with a sharp tip glint` |
| ambush | 闇討ち | `a dagger emerging from a purple-black shadow cloak` |

合計 35個（A 5・B 7・C 23）＋装備品 11個（D）。全部を一度に作らなくても、よく使う基本の7職業の分（A・B と C の double・split・rail・howitzer・meteor・rally・island・bullet・bullet_pierce・repair・holy・snare・ambush・guard・leap・stab）から始めれば十分です。

---

### D. 装備品（11個）— レアリティでエフェクトを変える

スキルのアイコンと同じ「金の八角形の枠」に入れて、**枠の色と中の光でレアリティが一目で分かる**ようにします。
3枚に分けて頼みます（同じレアリティを1枚にまとめると、光り方がそろいます）。

#### 共通（装備品）

```
Game UI item icon, polished hand-painted pixel-art style with crisp dark outlines, same style as the attached reference icon sheet.
Each icon inside an octagonal ornate frame with small diamond studs at top and bottom, the item centered and large, bold readable silhouette that still reads at 60 pixels.
Pure black background outside the frames. No text, no letters, no numbers.
{レアリティの見た目}
A sheet of {数} separate icons in one row, each about 400x400 pixels, with 40 pixels of empty black space between them:
{アイコンの一覧}
```

参照画像：これまでのスキルアイコンのシート（`art/source/icons/icons_sheet1.png` など）を1枚添付すると、枠と絵柄がそろいます。

#### {レアリティの見た目}

| レア | 貼る文 |
| --- | --- |
| R | `Rarity R (common): plain bronze frame without gems, a calm dark blue-gray background inside the frame with a soft simple gradient, no glow, no particles. The item looks simple and well-worn.` |
| SR | `Rarity SR (rare): silver frame with small violet gems at the corners, a deep purple background inside with a soft violet glow behind the item, a few small violet sparkles around it. The item looks finely crafted.` |
| SSR | `Rarity SSR (legendary): radiant gold frame with large red and blue jewels at the corners, a bright golden radial light burst behind the item, many shining star sparkles and floating light particles, a subtle rainbow shimmer on the frame edge. The item looks magnificent and legendary.` |

#### {アイコンの一覧}

**1枚目：R（5個）**
```
1) worn brown leather travel boots with brass buckles
2) a silver ring with a small cyan protective gem
3) a heavy iron bracer with a red gem
4) a long pure white feather with a pale blue tip, a hair ornament
5) a light green feather with small swirling wind lines around it, a hair ornament
```

**2枚目：SR（3個）**
```
1) an ornate golden circlet with a red hawk-eye gem in the center and small wing motifs
2) a fiery orange orb held in a dark iron claw setting, with yellow flame patterns inside
3) a pair of green acrobat gloves with a small coiled rope and a silver hook charm
```

**3枚目：SSR（3個）**
```
1) an elegant gold necklace with a crescent moon pendant and a pale blue moonstone
2) a black hooded cloak with crimson lining and gold clasps, folded
3) an ornate purple talisman with gold filigree and a glowing green rune gem
```

並び順はこの番号どおりにしてください（こちらで `gear_hal.png` などに切り分けます）。

| 番号 | ID | 装備 |
| --- | --- | --- |
| R-1〜5 | hal, mina, gou, sora, kaze | 旅人のブーツ・守りの指輪・力の腕輪・遠見の羽根・風読みの羽根 |
| SR-1〜3 | rei, kagura, jin | 鷹眼のサークレット・爆炎の宝珠・軽業の手袋 |
| SSR-1〜3 | artemis, crow, elena | 月女神の首飾り・影渡りの外套・賢者の護符 |

うまくいかないときの追加：
- レアリティの差が小さい → `Make the rarity difference very obvious: R is plain and dull, SSR is extremely bright and sparkling.`
- 枠の形がばらつく → `All frames must be identical in shape and size, only colors and effects differ.`

ゲーム側でも、SSR の装備はカードに星のきらめき、SR は紫の縁の光を重ねます（絵のエフェクトと合わせて二重に目立たせる）。

---

## 4. 届いたら（ゲーム側の対応）

- 切り分けて `public/sprites/icons/` に置き、ボタンを「アイコン＋小さな名前」に替えます（名前を消すと分かりにくいので、ボタンの下に小さく残すのがおすすめ）。
- アイコンが無いわざは今の文字のボタンのまま表示します（全部そろうまで遊べます）。
- 装備品は `public/sprites/gear/` に置き、今のコード描きのドット絵と差し替えます（届いていない物は今の絵のまま）。
