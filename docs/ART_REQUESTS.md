# 画像生成の要望まとめ（2026-11-29 時点・新しい絵柄の取り込み後に更新）

ゲームに足りない絵・作り直したい絵の一覧です。上から優先順。
指示文はそのまま画像生成AI（ChatGPT など）に貼れる英語にしてあります。詳しい書き方は [ART_PROMPTS.md](ART_PROMPTS.md)。

---

## 共通のお願い（どの素材にも）

| 項目 | 内容 |
| --- | --- |
| 背景 | **透明**（できなければ単色マゼンタ #FF00FF） |
| 向き | **右向き・真横**（左向きはゲームが反転） |
| 大きさ | キャラ1体が**縦200ドット以上**（今の一覧シートは約55ドットで小さく、細部がつぶれている） |
| 並べ方 | 1動作 = **横一列**。コマどうしは**くっつけず余白をあける**（前回は隣のコマと接していた所があった） |
| 足元 | 全コマで足の位置（高さ）をそろえる |
| 光・オーラ | 半透明の光は透過処理で消えやすいので、**光なしの絵**で。光はゲーム側のエフェクトで足す |
| 絵柄 | 今の8職業（一覧シート `art/source/party_sheet.png`）と同じ頭身・塗り。**一覧シートを参照画像として添付**すると揃いやすい |

### 共通スタイル（各指示文の先頭に付ける）

```
16-bit pixel art game sprite, dark gothic fantasy RPG style, chibi proportions (head about 1/3 of body height), detailed shading with 3-4 tones per color, crisp 1-pixel dark outline, no anti-aliasing, no blur, limited palette, warm rim light from the upper left, full body, character facing right, side view, feet on the bottom edge, plain transparent background, no text, no frame, no ground shadow, no glow
```

### 1キャラに必要な動作（7行）

| 行 | 動作 | コマ数 | 動きの指示（`{動き}` に入れる） |
| --- | --- | --- | --- |
| 1 | 待機 | 4 | `idle pose, standing still, subtle breathing`（ゲームでは1コマ目で静止） |
| 2 | 移動 | 4 | `walk cycle, alternating legs` |
| 3 | 構え | 4 | `readying the weapon, building power` |
| 4 | 発動（基本攻撃） | 8 | 職業ごと（下表） |
| 5 | 被弾 | 3 | `flinching backward from a hit` |
| 6 | 撃破 | 4 | `staggering then falling to lie on the ground` |
| 7 | 特殊 | 6 | 職業ごと（下表）。跳躍・特殊なわざのときに再生 |

動作ごとの頼み方（基準の1枚を添付して、同じ会話で）：

```
Same character as the reference image, same art style, colors and proportions.
Sprite sheet, {コマ数} frames in a single horizontal row, {動き}, evenly spaced with empty space between frames, same size in every frame, plain transparent background, facing right.
```

---

## ★優先1：一覧シートに無い職業（今は剣士の絵を色替えで代用中）

新しい一覧シート（`art/source/party_sheet_v2.png`：黒背景・顔が影で目だけ光るフードの絵柄）を**参照画像として添付**し、同じ絵柄・同じ動作の並び（待機4・移動4・構え3・発動6・被弾3・撃破4）で頼んでください。

### 1. 盗賊 `phantom`（今は剣士のフードを灰色にしたもの）

```
Same art style as the reference sheet. A thief in a dark grey hood with a dark red scarf, face hidden in shadow with two glowing yellow eyes, light leather armor, holding a short dagger in each hand.
```
発動：`quickly slashing and throwing a dagger forward`

### 2. 忍者 `ninja`（今は剣士のフードを紺色にしたもの）

```
Same art style as the reference sheet. A ninja in dark navy garb with a hood and a long red scarf trailing behind, face hidden in shadow with two glowing eyes, slim agile build, holding shuriken.
```
発動：`throwing a shuriken forward with a quick arm snap`
特殊（あれば7行目に6コマ）：`springing high into the air in a spinning flip`

### 3. 弾：手裏剣（忍者用。今は短剣の絵で代用）

```
16-bit pixel art, a single four-pointed steel shuriken (ninja throwing star), dark grey with bright edges, centered, plain transparent background, no text, about 32x32 pixels
```

### 4. ゴブリン・オーク・竜を新しい絵柄に（任意）

敵はまだ前の絵柄です。新しい絵柄にそろえたい場合は、一覧シートとネクロマンサーを参照画像にして作り直してください（動作の並びは今のモンスターと同じ：待機4・移動4・攻撃6・特殊6・被弾3・撃破4）。

---

## 優先2：あると良くなるもの

### 4. 斬撃の軌跡エフェクト（今はコードで描いた白い弧）

```
16-bit pixel art game effect, sprite sheet, 6 frames in a single horizontal row, a white and pale blue crescent sword slash arc sweeping from top to bottom in front of the character, then fading, evenly spaced, plain transparent background, no text
```

### 5. 跳躍の踏み切り・着地の土煙（今はコードで描いた煙）

```
16-bit pixel art game effect, sprite sheet, 6 frames in a single horizontal row, a burst of brown dust and small pebbles kicked up from the ground spreading left and right, then fading, evenly spaced, plain transparent background, no text
```

### 6. （済）8職業の作り直し

新しい一覧シートで差し替え済み。

### 6b. 参考：特殊の動き

特殊（7行目）を足すときの動きの例。

| 職業 | 特殊（`{動き}`） |
| --- | --- |
| 騎士 | `planting the shield and raising a protective wall` |
| 弓使い | `aiming high and releasing a volley of arrows` |
| 魔法使い | `summoning a large fireball above the staff` |
| 錬金術師 | `tossing a big bubbling poison flask` |
| 銃士 | `bracing and firing a piercing shot with heavy recoil` |
| 盗賊 | `throwing a chained dagger trap` |
| 聖職者 | `kneeling in prayer as light gathers` |
| 召喚士 | `summoning a spectral dragon from a dark circle` |

---

## 優先3：任意

### 7. 装備の見た目違い（`skins`）

同じ職業の色・装飾違い。装備品ごとに差し替えられます。ART_PROMPTS.md 4章の例を参照。

---

## 不要になったもの（作らなくてよい）

- トロール・グリフィン：ゲームから削除済み。
- 歩兵（ゴブリン槍兵）・スケルトン魔導士：絵はあるが、使うキャラがいないため未使用。

---

## 送ってもらうとき

- ファイル名に職業と動作を入れてください（例：`swordsman_attack.png`、`ninja_cast.png`）。
- 1動作1枚でも、全部を1枚にまとめた一覧シートでもかまいません。
- 届いたら、変換ツールで背景抜き・コマ切り出し・大きさと足元合わせをして、ゲームに組み込みます（色違いの代用は外します）。
