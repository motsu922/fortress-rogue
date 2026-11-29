# 画像生成の要望まとめ（2026-11-29 更新：全体のクオリティを上げるために）

ゲームの中で、まだ**コードで描いている絵**や**前の絵柄のまま**の所を、効果の大きい順に並べました。
指示文はそのまま画像生成AI（ChatGPT など）に貼れる英語です。

- 「ゲーム側の対応」が **要** の素材は、届いたら読み込む仕組みを作ってから組み込みます（作るのはこちら）。
- キャラ・敵は今の仕組みのまま差し替えられます。

---

## 共通のお願い

| 項目 | 内容 |
| --- | --- |
| 絵柄 | 今のキャラ（`art/source/party_sheet_v2.png`・`thief_v2.png`・`monsters_v2.png`）と同じ。**どれかを参照画像として添付** |
| 背景 | 透明（できなければ単色マゼンタ #FF00FF）。背景画像だけは塗りつぶしでよい |
| 光・もや | キャラの周りのぼんやりした光は入れない（透明部分の処理で消える／汚れる） |
| 並べ方 | コマどうしは離す。大きさ・足元の高さをそろえる |

### 共通スタイル（各指示文の先頭に付ける）

```
16-bit pixel art, dark gothic fantasy RPG, muted purple, crimson and dusk colors, crisp 1-pixel dark outlines, 3-4 shading tones per color, no anti-aliasing, no blur, no text, no watermark
```

---

## ★A. いちばん効果が大きいもの

### A1. 残りの敵3体（前の絵柄のまま浮いている）　ゲーム側の対応：不要

`monsters_v2.png` を添付し、同じ並び（**1体につき2行**：上＝待機4｜攻撃5〜6、下＝移動4｜特殊5〜6｜被弾2＋撃破3）で。

```
Same art style and layout as the reference sheet. Sprite sheet of {敵}, two rows: top row = 4 idle frames, then 6 attack frames ({攻撃}); bottom row = 4 walk frames, then 6 special frames ({特殊}), then 2 hurt frames and 3 defeat frames. Facing right, transparent background, frames evenly spaced.
```

| 敵 | {敵} | {攻撃} | {特殊} |
| --- | --- | --- | --- |
| ゴブリン爆弾兵 | `a small green goblin with brass goggles and a sack of black bombs on its back` | `throwing a lit round bomb` | `hurling a huge barrel bomb overhead` |
| ゴブリン呪術師 | `a small goblin shaman with a bone skull mask with feathers and a bone totem staff` | `casting a cursed green fireball` | `raising the totem as green healing light glows` |
| オーク族長 | `a big orc chieftain with a horned iron helmet, fur cape and a huge war axe` | `swinging the war axe` | `roaring a war cry` |

### A2. 背景（今はコードで描いた単純な雲・岩）　ゲーム側の対応：**要**

ステージ4つ × 重ねる層4枚。**横に繋げても継ぎ目が出ない**（左右がつながる）絵にしてください。

| 層 | 大きさ | 内容 | 透明 |
| --- | --- | --- | --- |
| 空 | 1920×1080 | 空・月や夕日・星 | 不要 |
| 遠景 | 1920×540 | 遠くの山や城のシルエット | 下以外は透明 |
| 中景 | 1920×540 | 岩のアーチ・塔・遺跡 | 透明 |
| 近景 | 1920×360 | 手前の岩・草・枯れ木（画面下端） | 透明 |

```
{共通スタイル}, side-scrolling game background layer, {層}, seamless horizontally tileable, {ステージ}
```

| ステージ | {ステージ} |
| --- | --- |
| 夕焼けの渓谷 | `crimson dusk sky with a low orange sun, red rock arches and mesas, a distant gothic castle` |
| 浮島の遺跡 | `violet night sky with stars, floating rock islands with broken white stone pillars, misty` |
| 黄昏の高原 | `deep purple twilight with a huge pale moon, jagged rock spires with glowing cyan crystals, a lonely tower` |
| 竜の巣（ボス） | `volcanic cave lair with purple amethyst crystals, glowing lava cracks, bones and treasure` |

### A3. 地形のテクスチャ（今はコードで描いた模様）　ゲーム側の対応：**要**

壊れる地面の中身です。**128×128・上下左右に繋がる**模様で1枚ずつ。

```
{共通スタイル}, seamless tileable texture, 128x128 pixels, side view cross-section of {素材}, flat lighting
```

| 素材 | {素材} |
| --- | --- |
| 土 | `dark reddish-brown earth with small pebbles and roots` |
| 岩 | `grey-violet stone with cracks` |
| 石垣（砦） | `old castle stone bricks` |
| 砂 | `dusty sand with small stones` |
| 木 | `dark wooden planks with nails` |
| 草の縁（地表の上端） | `a strip of grass and small flowers growing on top of soil, 128x24, transparent above the grass` |

### A4. 装備品のアイコン10種（今はコードで描いた粗いドット）　ゲーム側の対応：**要**（差し替えは簡単）

1個ずつ **128×128**、正面・中央、背景透明。

```
{共通スタイル}, single RPG item icon, centered, 128x128, transparent background, {装備}
```

| 装備 | {装備} |
| --- | --- |
| 旅人のブーツ | `worn brown leather travel boots` |
| 守りの指輪 | `silver ring with a blue protective gem` |
| 力の腕輪 | `heavy bronze bracer with a red gem` |
| 風読みの羽根 | `a long white feather with a light green glint` |
| 鷹眼のサークレット | `golden circlet with a hawk-eye emerald` |
| 爆炎の宝珠 | `a fiery orange orb in a dark iron claw setting` |
| 疾風のマント | `a short teal cloak billowing in the wind` |
| 月女神の首飾り | `silver necklace with a pale moonstone pendant` |
| 影渡りの外套 | `a black hooded cloak with a crimson lining` |
| 賢者の護符 | `a purple talisman with a green rune gem` |

### A5. キャラクターの立ち絵（バストアップ）10職業　ゲーム側の対応：**要**

編成・召喚・タイトルの画面で、今は小さなドット絵を拡大しています。大きな絵があると見栄えが大きく変わります。
**512×512・胸から上・右向き斜め・背景透明**。参照画像にその職業の行を添付してください。

```
{共通スタイル}, character portrait bust shot, 512x512, three-quarter view facing right, transparent background, same character design as the reference: {職業}
```

対象：剣士・騎士・弓使い・魔法使い・錬金術師・銃士・盗賊・聖職者・召喚士（＋敵の顔：ネクロマンサー・竜。ボス戦の登場演出用、任意）

---

## B. あると良くなるもの

### B1. 召喚・宝箱の演出　ゲーム側の対応：**要**

| 素材 | 大きさ | 指示文（{共通スタイル} の後ろに） |
| --- | --- | --- |
| 宝箱（閉→開く6コマ） | 1コマ256×256 | `sprite sheet, 6 frames in a row, an ornate dark wooden treasure chest with gold trim opening, light bursting out` |
| 召喚陣（回る4コマ） | 1コマ384×384 | `sprite sheet, 4 frames in a row, a glowing violet magic summoning circle with runes, top-down view, slowly rotating` |
| カードの裏（R・SR・SSR） | 各256×384 | `a card back for a fantasy gacha, {bronze / silver / gold and purple} ornate frame, gothic pattern` |

### B2. UIの部品（今はコードで描いた枠）　ゲーム側の対応：**要**

伸び縮みさせる（9分割する）ので、**四隅の飾りと真ん中の無地がはっきり分かれた**絵で。

| 部品 | 大きさ | 指示文 |
| --- | --- | --- |
| パネル | 256×256 | `UI panel frame, dark violet stone with antique gold corner ornaments, plain center` |
| ボタン（通常・押下・選択の3枚） | 各256×96 | `UI button, dark violet with gold trim, {normal / pressed darker / selected glowing gold edge}, plain center` |
| ゲージ（枠・中身の2枚） | 512×32 | `UI gauge bar frame, gold trim` ／ `gauge fill, {green HP / blue stamina}` |
| タイトルロゴ | 1200×300 | `game title logo "ARC LEGEND", gothic fantasy lettering, gold with purple glow, transparent background` |

ロゴは英字だけで頼み、日本語「アーク・レジェンド」はゲーム側で文字として重ねるのがおすすめです（画像生成は日本語が崩れやすい）。

### B3. エフェクト（今はコードで描いているもの）　ゲーム側の対応：**要**（今の仕組みに近い形で入れられる）

横一列・6〜8コマ・背景透明。

| エフェクト | 指示文 |
| --- | --- |
| 剣の一閃 | `a white and pale violet crescent sword slash arc, then fading` |
| 刺突 | `a short sharp red stab flash with sparks` |
| 跳躍の土煙 | `a burst of dust and pebbles kicked up from the ground, spreading left and right` |
| 着地の衝撃 | `a ring-shaped dust shockwave on the ground` |
| 死霊の雷（連鎖） | `a jagged purple lightning bolt, horizontal, flickering` |
| 回復 | `rising golden sparkles and small crosses` |
| 石の壁が立ち上がる | `a stone wall rising out of the ground with debris` |

### B4. 状態のアイコン　ゲーム側の対応：**要**

32×32、背景透明：毒（緑のしずく）・足止め（鎖）・攻撃強化（赤い上向き矢印）・回復（緑の十字）・スタミナ（青い稲妻）・風（なびく旗）。

### B5. 弾　ゲーム側の対応：不要

| 弾 | 指示文 |
| --- | --- |
| 呪いの髑髏（ネクロマンサー） | `a small flaming purple skull projectile, facing right, 48x48, transparent background` |
| フックの爪とロープ | `a small iron grappling hook claw, 32x32` |

---

## C. 任意

- 勝利・敗北の画面の一枚絵（1920×1080：勝利＝夕日の丘で掲げる剣、敗北＝暗い雨の戦場）。
- 装備の見た目違い（`skins`）：同じ職業の色違い。ART_PROMPTS.md の4章。

---

## もう作らなくてよいもの

- トロール・グリフィン・忍者：廃止済み。
- 歩兵（ゴブリン槍兵）・スケルトン魔導士：使う場面がない。
- 8職業・盗賊・ゴブリン弓兵・オーク戦士・ネクロマンサー・竜：新しい絵で差し替え済み。

---

## 送ってもらうとき

- ファイル名に中身を入れてください（例：`bg_canyon_far.png`、`tex_dirt.png`、`icon_boots.png`、`portrait_knight.png`）。
- 一覧シートにまとめても、1枚ずつでもかまいません。
