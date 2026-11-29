# 画像生成の要望まとめ（2026-11-29 時点）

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

## ★優先1：新しい職業（今は別の職業の色違いで代用中）

### 1. 剣士 `swordsman`（今は騎士の青い色違い。槍と盾を持っているのが合っていない）

外見：
```
a young swordsman in light blue steel armor with silver trim, short dark blue cape, spiky dark blue hair, no helmet, no shield, wielding a long straight sword with both hands, determined expression, athletic build
```

| 動作 | 動き |
| --- | --- |
| 発動（斬撃） | `swinging the long sword in a wide horizontal slash in front, follow-through, then back to a ready stance` |
| 特殊（跳躍） | `crouching then leaping forward into the air with the sword held back, airborne pose, then landing crouch` |
| 構え | `lowering the body and pulling the sword back, ready to leap` |

### 2. 忍者 `ninja`（今は盗賊の色違い）

外見：
```
a ninja in dark navy garb, black face mask covering the mouth, long dark red scarf trailing behind, headband with a small metal plate, light leather arm guards, shuriken pouch on the belt, slim agile build
```

| 動作 | 動き |
| --- | --- |
| 発動（手裏剣） | `throwing a shuriken forward with a quick arm snap` |
| 特殊（跳躍・乱れ手裏剣） | `springing high into the air in a spinning flip, throwing several shuriken in a spread` |
| 構え | `crouching low, shuriken held between fingers, ready` |

### 3. 弾：手裏剣（忍者用。今は短剣の絵で代用）

```
16-bit pixel art, a single four-pointed steel shuriken (ninja throwing star), dark grey with bright edges, top-down flat view, centered, plain transparent background, no text, about 32x32 pixels
```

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

### 6. 8職業の高解像度版（作り直し・任意）

今の一覧シートはキャラが小さく輪郭がぼやけています。キャラ1体が縦200ドット以上・コマ間に余白ありで作り直すと、ゲーム内の見た目がかなり良くなります。
職業ごとの外見と発動の動きは [ART_PROMPTS.md](ART_PROMPTS.md) の 2章・3章のまま使えます。特殊（7行目）の動きは次のとおり。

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
