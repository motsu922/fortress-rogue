# 装備まわりのアイコン 画像生成プロンプト集（今後の分の予備を含む）

装備の作り直し（DECISIONS 308）で使うアイコンと、今後足す予定・足すかもしれない物のアイコンをまとめた。
**そのまま貼り付けて使える**形にしてある。シートごとに1回生成し、届いたらこちらで切り分けてゲームに入れる。

- 【必要】今すぐ使う物（今はコードで描いた仮のドット絵）
- 【あると良い】今の画面で使える物（無くても文字で動く）
- 【予備】まだゲームに無い物。将来の種類・効果のために先に作っておく

---

## 0. 共通のお願い

- 参照画像：今の装備品の絵（`public/sprites/gear/gear_hal.png` など）を**毎回添付**（絵柄・線・影をそろえる）。
- **背景は完全に透明**。円・枠・台座・文字・光の輪は描かない（レアリティの枠はゲームが描く）。
- 1枚のシートに並べて生成する。並び順はこの文書の番号どおり（切り分けを番号で行う）。
- サイズは2種類：
  - **装備品**（武器・防具・装飾品）：1つ **128×128**、中の 112×112 に収める。間は 32 ドット。約44ドットに縮めても分かる形。
  - **効果アイコン**（オプション・状態など）：1つ **64×64**、中の 56×56 に収める。間は 16 ドット。約24ドットに縮めても分かる形。

### 共通プロンプト（装備品用・128×128）

```
16-bit pixel art game UI icon, same art style, outline and shading as the attached reference image.
128x128 pixels, the subject fills the central 112x112 area, centered, bold readable silhouette that still reads at 44 pixels.
Dark purple-black 2-pixel outline, light from the upper left, 2-3 shading tones, medium saturation with small gold accents.
A sprite sheet of separate icons in a grid, each icon 128x128 with 32 pixels of empty space between them, {並べ方}:
{一覧}
Fully transparent background. No frame, no circle, no badge, no text, no letters, no glow halo around the icon.
```

### 共通プロンプト（効果アイコン用・64×64）

```
16-bit pixel art game UI symbol icon, same art style, outline and shading as the attached reference image.
64x64 pixels, the symbol fills the central 56x56 area, centered, very simple bold shapes that still read at 24 pixels.
Dark purple-black 2-pixel outline, light from the upper left, 2 shading tones, high contrast, one main color per icon.
A sprite sheet of separate icons in a grid, each icon 64x64 with 16 pixels of empty space between them, {並べ方}:
{一覧}
Fully transparent background. No frame, no circle, no badge, no text, no letters, no numbers, no glow halo.
```

`{並べ方}` には各シートに書いた並べ方（例：`5 icons per row, 2 rows`）を、`{一覧}` には番号付きの一覧をそのまま入れる。

### うまくいかないときの追加

- 背景に円や枠が付く → `Absolutely no background shapes, no circles, no frames.`
- 小さくすると潰れる → `Simplify details, thick shapes, high contrast.`
- 文字や数字が入る → `No text, no numbers, no symbols that look like letters.`
- 絵柄が参照とずれる → `Match the outline thickness and color palette of the attached reference exactly.`

---

## 1. 装備品（128×128）

### シート A【必要】武器 5種 — `5 icons in a single row`

```
1) a straight steel longsword with a blue gem in the gold crossguard, pointing up-right diagonally
2) a slim curved dagger with a pale mint-green blade and small swirling wind lines, pointing up-right diagonally
3) a heavy dwarven battle axe with a single wide steel blade and orange rune glow on the edge, wooden handle
4) a large hunting longbow of dark wood with gold tips, the string drawn with an arrow nocked
5) a tall wizard staff of dark purple wood topped with a glowing pale-blue star crystal
```

### シート B【必要】防具 4種 — `4 icons in a single row`

```
1) a brown leather traveler's vest armor with stitched seams and a buckled belt, front view
2) a polished steel knight's breastplate with shoulder pauldrons and a red gem in the center, front view
3) a flowing blue mage robe with white wind-pattern embroidery, front view on an invisible mannequin
4) an emerald green dragon-scale armor with overlapping scales, gold trim and a yellow gem, front view
```

### シート C【予備】武器 追加 10種 — `5 icons per row, 2 rows`

```
1) a long steel spear with a leaf-shaped blade and a red tassel, pointing up-right diagonally
2) a compact wooden crossbow with a loaded steel bolt, side view
3) a heavy two-handed war hammer with a square steel head and gold bands
4) a slender silver rapier with an ornate swept basket hilt, pointing up-right diagonally
5) a long flintlock musket of dark wood with brass fittings, pointing right
6) an open leather spellbook with glowing violet runes floating above the pages
7) a curved reaper scythe with a black blade and a bone handle
8) a slightly curved katana with a red-wrapped hilt and a round gold guard, pointing up-right diagonally
9) a pair of crossed short twin blades with green leather grips
10) a crystal wand with a pink heart-shaped gem and tiny sparkles
```

### シート D【予備】防具 追加 10種 — `5 icons per row, 2 rows`

```
1) a silver chainmail shirt with a leather collar, front view
2) a dark hooded ninja garb with a black scarf and purple sash, front view on an invisible mannequin
3) a white and gold priest vestment with a holy sun emblem, front view on an invisible mannequin
4) a red lacquered samurai chest armor with gold cords, front view
5) a thick brown fur cloak with a bone clasp, front view
6) a translucent pale-blue crystal armor with glowing edges, front view
7) a bone armor made of white ribs and skulls with dark leather straps, front view
8) a golden holy plate armor with white wings engraved on the chest, front view
9) a light green ranger tunic with leaf patterns and a quiver strap, front view on an invisible mannequin
10) a black and crimson witch dress-robe with a high collar and moon embroidery, front view on an invisible mannequin
```

### シート E【予備】装飾品 追加 10種 — `5 icons per row, 2 rows`

```
1) a single gold earring with a dangling teardrop sapphire
2) a thick leather belt with a large ornate gold buckle
3) a pair of brown leather fingerless gauntlets with steel knuckle plates
4) a white porcelain half mask with red swirl markings
5) a small silver tiara with a purple gem in the center
6) a round gold brooch with a ruby surrounded by tiny pearls
7) a long flowing red scarf, loosely knotted
8) a gold monocle with a thin chain
9) a paper talisman charm with a red tassel and a wooden bead
10) a small glass hourglass pendant with glowing gold sand
```

---

## 2. 効果アイコン（64×64）

置き場所：1枚の `public/sprites/icons/opt_sheet.png` にまとめる（並び順は `src/ui/gearIcon.ts` の `OPT_SHEET`。キーは表の右端で、ゲームの `GearKey` と同じ）。

### シート F【あると良い】今あるオプション 12種 — `6 icons per row, 2 rows`

```
1) a red heart with a small upward arrow
2) a single steel sword pointing up with a small upward arrow
3) a round steel shield with a small upward arrow
4) a winged boot with speed lines
5) a footprint trail with an arrow
6) a dotted arc trajectory line ending in an arrowhead
7) a wind swirl crossed out with a red slash
8) a crosshair aimed at a small head silhouette
9) a pickaxe breaking a brown rock with debris
10) a grappling hook with a short rope and a downward arrow
11) a grappling hook with a long stretched rope and an outward arrow
12) a green plus sign with small sparkles
```

| 番号 | 効果 | キー | 番号 | 効果 | キー |
| --- | --- | --- | --- | --- | --- |
| 1 | 最大HP | hp | 7 | 受ける風の影響 | wind |
| 2 | 攻撃力 | atk | 8 | ヘッドショット威力 | weak |
| 3 | 防御力 | def | 9 | 地形を壊す力 | crater |
| 4 | 素早さ | spd | 10 | フックの消費 | hookCost |
| 5 | 移動エネルギー | move | 11 | フックの距離 | hookRange |
| 6 | 予測の矢印の長さ | guide | 12 | 回復・強化の量 | support |

### シート G【あると良い】新しいオプション 13種 — `5 icons per row, 3 rows`

```
1) a gold crown with a red sword crossing it
2) a skull wrapped in a green poison swirl
3) a cracked red heart with a flaming sword behind it
4) a cracked red heart behind a small steel shield
5) two glowing arrows linked by a golden chain
6) a golden chain link radiating sparkles
7) an orange explosion burst with an outward arrow ring
8) a purple magic circle with four outward arrows
9) a green poison droplet next to a small flame
10) a heart with a plus sign and a downward incoming arrow
11) a red skull with a small green heart
12) a long arrow flying right with motion lines and a small target far away
13) a short dagger thrust with a burst right in front of it
```

| 番号 | 効果 | キー | 番号 | 効果 | キー |
| --- | --- | --- | --- | --- | --- |
| 1 | ボス特攻 | boss | 8 | スキル範囲 | area |
| 2 | 状態異常特攻 | status | 9 | 継続ダメージ | dot |
| 3 | 瀕死時の攻撃力 | lowAtk | 10 | 受ける回復量 | healRecv |
| 4 | 瀕死時の被ダメージ軽減 | lowDef | 11 | 撃破時の回復 | killHeal |
| 5 | 連鎖時ダメージ | chainDmg | 12 | 遠距離ダメージ | far |
| 6 | 連鎖効果の増幅 | chainPow | 13 | 近距離ダメージ | near |
| 7 | 爆発範囲 | blast | | | |

### シート H【あると良い】職業専用のオプション 7種 — `7 icons in a single row`

職業の紋章のような形で、どれも同じ金の小さな星を右上に付けて「職業専用」と分かるようにする。

```
1) a knight's kite shield with a gold star in the upper right corner
2) a bow with an arrow hitting a small head target, gold star in the upper right corner
3) a glowing homing magic orb with a curved trail, gold star in the upper right corner
4) a bubbling alchemy flask with a target mark, gold star in the upper right corner
5) a flintlock pistol with speed lines, gold star in the upper right corner
6) a thief's dagger with a curved return arrow, gold star in the upper right corner
7) a priest's holy staff with a small clock, gold star in the upper right corner
```

| 番号 | 効果 | キー |
| --- | --- | --- |
| 1 | 【騎士】盾の肩代わり範囲 | c_guard |
| 2 | 【弓使い】ヘッドショット時の威力 | c_archer |
| 3 | 【魔法使い】追尾の範囲 | c_mage |
| 4 | 【錬金術師】弱点の印の倍率 | c_alch |
| 5 | 【銃士】素早さ | c_gun |
| 6 | 【盗賊】刺突で戻る移動力 | c_thief |
| 7 | 【聖職者】回復で仲間の手番を早める | c_cleric |

### シート I【予備】これから入るかもしれない効果 15種 — `5 icons per row, 3 rows`

設計案（docs/EQUIPMENT_DESIGN_PHASE1.md）で「固有効果（C）」「保留」「後回し」「見送り」にした物。決まったときにすぐ使えるように。

```
1) a stopwatch with a circular counter-clockwise arrow
2) an hourglass with a plus sign
3) an hourglass with a minus sign over a purple status bubble
4) an arrow piercing straight through two thin walls
5) three chain links with a plus sign
6) a skull next to a stopwatch with a counter-clockwise arrow
7) a crosshair on a head next to a stopwatch with a counter-clockwise arrow
8) three small crosshairs in a row with an upward arrow
9) a plain simple arrow with a small upward arrow
10) a glowing spell star with a small upward arrow
11) a purple downward arrow over a cracked enemy shield
12) a sword breaking through a cracked shield
13) a fast arrow with long motion lines and speed streaks
14) a shield with a green leaf, a sparkle and a small poison bubble crossed out
15) a flame, an ice crystal and a lightning bolt grouped together
```

| 番号 | 効果（設計案の ID） | 番号 | 効果（設計案の ID） |
| --- | --- | --- | --- |
| 1 | クールタイム短縮（COOLDOWN_REDUCTION） | 9 | 通常攻撃ダメージ（BASIC_DMG） |
| 2 | 効果の持続（EFFECT_DURATION） | 10 | スキルダメージ（SKILL_DMG） |
| 3 | 状態異常の時間短縮（STATUS_DURATION_REDUCTION） | 11 | 弱体化の強さ（DEBUFF_POWER） |
| 4 | 貫通（PROJECTILE_PIERCE） | 12 | 防御無視（DEF_PEN） |
| 5 | 連鎖の上限（CHAIN_LIMIT） | 13 | 弾の速さ（PROJECTILE_SPEED） |
| 6 | 撃破時クールタイム短縮（KILL_CDR） | 14 | 状態異常耐性（STATUS_RES） |
| 7 | ヘッドショット時クールタイム短縮（HEADSHOT_CDR） | 15 | 属性（ELEMENT_DMG / ELEMENT_RES） |
| 8 | 連続ヘッドショット（HEADSHOT_STREAK） | | |

### シート J【予備】装備の画面の小さな記号 10種 — `5 icons per row, 2 rows`

```
1) a small gold padlock, closed
2) a small silver padlock, open
3) a funnel filter symbol
4) up and down sorting arrows
5) a green upward triangle
6) a red downward triangle
7) a gold anvil with a hammer
8) a small coin pouch with a gold coin
9) a sparkling magnifying glass
10) a small blue level-up arrow with a star
```

| 番号 | 使い道 |
| --- | --- |
| 1・2 | ロック中・ロックなし |
| 3 | 絞り込み |
| 4 | 並べ替え |
| 5・6 | 比べて上・下（▲▼の代わり） |
| 7 | 強化 |
| 8 | 売る |
| 9 | 詳しく見る |
| 10 | 装備レベル |

---

## 3. 届けてほしい順番（おすすめ）

1. シート A・B（必要。今の仮のドット絵を差し替える）
2. シート G・F・H（今の装備の画面ですぐ使える）
3. シート J（画面の記号）
4. シート C・D・E・I（予備。種類や効果を増やすときに使う）

届いた絵はこちらで切り分け、使える物から順にゲームに入れる。まだ使わない予備は `art/source/` に保管しておく。

**状況（2026-12-08）**：全シート（A〜J）が届いて取り込み済み。ゲームで使用：A・B・F・G・H・J（J は一部）。保管：C・D・E・I（`art/source/gear_icons/spare/`）。DECISIONS 309・310。
