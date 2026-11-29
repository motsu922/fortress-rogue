# 画像生成プロンプト集（アーク・レジェンド）

画像生成AIで、ゲームに入れるキャラクター・モンスター・弾・エフェクトの素材を作るための指示文です。
仕上げ（背景抜き・コマ切り出し・大きさと足元の位置合わせ・減色）は変換ツールで行う前提なので、ここでは「絵柄とポーズがそろった画像」を作ることに集中します。

- プロンプトは **英語**のほうが安定します（日本語訳を添えています）。
- `{…}` の部分を差し替えて使います。
- シートの書式は [SPRITE_SPEC.md](SPRITE_SPEC.md) を参照。

---

## 0. 進め方（おすすめ順）

1. **共通スタイル**（1章）＋**職業の外見**（2章）＋**待機ポーズ**（3章の idle）で、8職業の「基準の1枚」を作る。気に入るまで何度も生成し直す。
2. 基準の1枚を **参照画像として添付**し、同じキャラで残りの動作（移動・構え・発動・被弾・撃破）を作る。
3. 1動作は「横一列に4コマ（発動は6〜8コマ）並んだ画像」で頼むと、コマ間の見た目がそろいやすい。
4. 生成した画像を送ってもらえれば、変換ツールでシートに仕上げて `manifest.json` に登録します。

### サービス別の注意

| サービス | 背景 | コツ |
| --- | --- | --- |
| ChatGPT（画像生成） | 「transparent background」で透明にできることが多い | 基準の1枚を添付して「同じキャラクターで」と続けて頼むと一貫しやすい |
| Midjourney | 透明にできない → **単色のマゼンタ背景（#FF00FF）**を指定し、あとで抜く | `--sref`（スタイル参照）・`--cref`（キャラ参照）に基準画像を指定。`--ar` でコマ並びに合う横長に |
| Stable Diffusion | 単色背景で生成して抜く | pixel art 系の LoRA を使うとドットが崩れにくい。ControlNet（OpenPose）でポーズを固定すると動作がそろう |

---

## 1. 共通スタイル（すべての素材の先頭に付ける）

```
16-bit pixel art game sprite, dark gothic fantasy RPG style, chibi proportions (head about 1/3 of body height), detailed shading with 3-4 tones per color, crisp 1-pixel dark outline, no anti-aliasing, no blur, limited palette, warm rim light from the upper left, full body, character facing right, side view, centered, feet on the bottom edge, plain {transparent background | solid magenta #FF00FF background}, no text, no frame, no ground shadow
```

> 16bitドット絵のゲーム用スプライト。ダークなゴシック系ファンタジー。頭身低め（頭が体の約1/3）、色ごとに3〜4段の陰影、1ドットの濃い輪郭、ぼかし無し、限られた色数、左上からの光。全身・右向き・真横・中央・足は下端。背景は透明（または単色マゼンタ）。文字・枠・影なし。

### ネガティブ（除外指定が使えるサービスのみ）

```
blurry, anti-aliasing, smooth gradient, 3d render, realistic, photo, text, watermark, signature, multiple characters, cropped feet, background scenery, ground, shadow, front view, facing left
```

---

## 2. 職業ごとの外見

共通スタイルの後ろに付けます。色は今のゲーム内の配色に合わせています。

### 騎士（防御・壁役）
```
a heavily armored knight, full plate armor in polished steel with gold trim, closed great helm with a red plume, flowing crimson cape, large kite shield with a gold cross on deep red, holding a spear, sturdy stance
```
> 金縁の鋼の全身鎧、赤い羽根飾りの兜、深紅のマント、赤地に金十字の大盾、槍。

### 弓使い（精密射撃・遠距離）
```
a young ranger archer, deep green hooded cloak, brown leather jerkin and bracers, quiver of arrows on the back, wooden longbow with gold fittings, alert expression, light agile build
```
> 深緑のフード付き外套、茶色の革鎧と籠手、背中に矢筒、金具付きの長弓。

### 魔法使い（広範囲・属性魔法）
```
a young witch mage, tall wide-brimmed purple witch hat with a gold band, long lavender hair, flowing violet robe with gold embroidery, holding a staff topped with a glowing purple crystal, magic sparkles
```
> 金帯の紫のとんがり帽子、長い薄紫の髪、金刺繍の紫のローブ、紫に光る水晶の杖。

### 錬金術師（爆発・状態異常）
```
a cheerful alchemist, messy ginger spiky hair, brass goggles on the forehead, brown leather apron and coat with many pouches, belts full of glass potion bottles, holding a round flask of glowing green liquid, a backpack with bubbling green bottles
```
> ぼさぼさの赤茶の髪、額に真鍮のゴーグル、ポケットだらけの革のエプロン、腰に薬瓶、緑に光る丸フラスコ。

### 銃士（直線攻撃・貫通）
```
a musketeer gunslinger, wide-brimmed brown leather hat, long dark red coat, brown boots, holding a long flintlock musket with brass fittings aimed forward, confident smirk
```
> つば広の茶色の革帽子、長い暗赤色のコート、真鍮金具のフリントロック式長銃。

### 盗賊（機動・妨害）
```
a shadowy thief, dark hood with glowing red eyes, red scarf covering the lower face, black leather armor, twin curved daggers, crouched agile pose
```
> 暗いフードに赤く光る目、口元を覆う赤いスカーフ、黒い革鎧、二本の曲刀の短剣、低い構え。

### 聖職者（回復・支援）
```
a gentle priestess cleric, white hooded robe with gold trim, long blonde hair, golden holy staff topped with a radiant cross and a halo of light, soft holy glow
```
> 金縁の白いフード付きローブ、長い金髪、光を放つ十字の金の聖杖。

### 召喚士（召喚・持続戦）
```
a dark summoner, curved black horns, long purple hair, dark violet robe with magenta glowing runes, holding a twisted staff with a purple orb, a small spectral purple dragon familiar floating behind
```
> 黒い曲がった角、長い紫の髪、赤紫に光る紋様の暗紫のローブ、紫の宝珠のねじれた杖、背後に紫の幻竜。

---

## 3. 動作（6種類）

職業の外見の後ろに付けます。**基準の1枚を参照画像として添付**し、`same character as the reference` を入れると見た目がそろいやすくなります。

| 動作 | コマ数 | プロンプト |
| --- | --- | --- |
| 待機 | 4 | `sprite sheet, 4 frames in a single horizontal row, idle breathing animation loop, subtle up and down body motion, same character in every frame, evenly spaced, same size` |
| 移動 | 4 | `sprite sheet, 4 frames in a single horizontal row, walk cycle animation facing right, alternating legs, same character in every frame, evenly spaced` |
| 照準・構え | 4 | `sprite sheet, 4 frames in a single horizontal row, aiming / readying animation: raising the weapon and drawing back, building power, same character, evenly spaced` |
| 射撃・発動 | 6〜8 | `sprite sheet, 8 frames in a single horizontal row, attack animation: {職業別の動き}, ends back in a ready pose, same character, evenly spaced` |
| 被弾 | 3 | `sprite sheet, 3 frames in a single horizontal row, hurt animation: flinching backward from a hit, brief pain expression, same character, evenly spaced` |
| 撃破 | 4 | `sprite sheet, 4 frames in a single horizontal row, defeat animation: staggering then falling backward to lie on the ground, same character, evenly spaced` |

### 発動の「職業別の動き」

| 職業 | {職業別の動き} |
| --- | --- |
| 騎士 | `thrusting the spear forward from behind the shield` |
| 弓使い | `drawing the bow fully and releasing an arrow` |
| 魔法使い | `raising the staff and casting a burst of purple magic` |
| 錬金術師 | `winding up and throwing a glowing green flask` |
| 銃士 | `firing the musket with a bright muzzle flash and recoil` |
| 盗賊 | `quickly slashing and throwing a dagger` |
| 聖職者 | `raising the holy staff as golden light radiates` |
| 召喚士 | `channeling dark energy as the spectral dragon roars forward` |

### 1枚目（基準）の頼み方の例（ChatGPT）

```
16-bit pixel art game sprite, dark gothic fantasy RPG style, chibi proportions (head about 1/3 of body height), detailed shading with 3-4 tones per color, crisp 1-pixel dark outline, no anti-aliasing, no blur, limited palette, warm rim light from the upper left, full body, character facing right, side view, centered, feet on the bottom edge, plain transparent background, no text, no frame, no ground shadow.
A heavily armored knight, full plate armor in polished steel with gold trim, closed great helm with a red plume, flowing crimson cape, large kite shield with a gold cross on deep red, holding a spear, sturdy stance.
Single idle pose, one character only.
```

### 2枚目以降の頼み方の例（同じ会話で、基準画像を添付して）

```
Same character as the reference image, same art style, same colors and proportions.
Sprite sheet, 8 frames in a single horizontal row, attack animation: thrusting the spear forward from behind the shield, ends back in a ready pose, evenly spaced, same size in every frame, plain transparent background, facing right.
```

---

## 4. 装備の見た目違い（任意）

同じ職業の色・装飾だけを変えた版です。基準画像を添付し、後ろに付けます。

| 例 | プロンプト |
| --- | --- |
| 鋼鉄装備 | `same character, recolored armor in cold blue steel with silver trim` |
| 聖騎士装備 | `same character, white and gold holy armor with a glowing halo motif` |
| 黒騎士装備 | `same character, black armor with dark purple trim and a tattered cape` |
| 竜騎士装備 | `same character, crimson dragon-scale armor with horned helmet` |

ゲームでは装備品ごとに差し替えられます（`manifest.json` の `skins`）。

---

## 5. モンスター（敵）

共通スタイルの `character facing right` はそのまま使います（ゲーム側で左右反転します）。

| モンスター | プロンプト |
| --- | --- |
| ゴブリン弓兵 | `a small green goblin archer, big pointed ears, yellow eyes, ragged red bandana, crude short bow, loincloth` |
| ゴブリン爆弾兵 | `a small green goblin bomber, brass goggles, sack of black round bombs on the back, holding a lit bomb` |
| ゴブリン呪術師 | `a small goblin shaman, bone skull mask with feathers, bone necklace, holding a bone totem staff` |
| オーク戦士 | `a muscular green orc warrior, tusks, red mohawk, spiked steel shoulder pad, leather harness, big battle axe` |
| オーク族長 | `an orc chieftain, horned iron helmet, fur cape, scarred green skin, war axe, commanding pose` |
| トロール | `a huge hunched stone-grey troll, mossy back, long arms reaching the ground, small yellow eyes, wooden club` |
| グリフィン | `a griffin with a white eagle head and golden lion body, large brown feathered wings spread, flying pose` |
| 紫晶竜（ボス） | `a giant purple amethyst dragon, crystal spikes along the back, huge membrane wings spread, head low breathing fire, very large boss monster` |

紫晶竜は大きく作るので、1コマを 256×192 以上にするのがおすすめです。

---

## 6. 弾（右向き・小さく）

```
16-bit pixel art game projectile icon, side view pointing right, crisp outline, no anti-aliasing, plain transparent background, {弾の説明}
```

| 弾 | {弾の説明} |
| --- | --- |
| 矢 `arrow` | `a wooden arrow with red fletching and a steel tip` |
| 銃弾 `bullet` | `a small brass musket ball with a short motion streak` |
| 薬瓶 `potion` | `a round glass flask of glowing green liquid with a cork` |
| 爆弾 `bomb` | `a black round bomb with a lit fuse` |
| 魔法弾 `orb` | `a glowing purple magic orb with sparkles` |
| 氷の刃 | `a sharp blue ice shard` |
| 火球 | `a blazing fireball with a flame tail` |

---

## 7. 着弾・爆発エフェクト（今後の差し替え用）

```
16-bit pixel art game effect, sprite sheet, 6 frames in a single horizontal row, {エフェクト}, evenly spaced, plain transparent background, no text
```

| 種類 | {エフェクト} |
| --- | --- |
| 炎の爆発 | `fiery orange explosion expanding then fading into smoke` |
| 土煙 | `brown dirt and rock debris burst from the ground` |
| 魔法 | `purple magic burst with sparkling shards` |
| 氷 | `blue ice crystals erupting upward then shattering` |
| 毒 | `green poison cloud billowing and dissipating` |
| 聖なる光 | `golden pillar of holy light rising with sparkles` |

（エフェクトの画像差し替えはまだゲーム側が対応していません。素材ができたら組み込みます）

---

## 7b. 剣士・忍者（今は騎士・盗賊の絵を色違いで代用中）

一覧シート（6動作：待機4・移動4・構え4・発動8・被弾3・撃破4）と同じ指示文で、{キャラ} を次に差し替えてください。

| 職業 | {キャラ} |
| --- | --- |
| 剣士 `swordsman` | `a young swordsman in light blue steel armor with a short cape, wielding a long sword, no shield, no helmet, spiky dark blue hair` |
| 忍者 `ninja` | `a ninja in dark navy garb with a face mask and a long scarf, throwing shuriken, light and agile pose` |

剣士の「発動」は剣を横に大きく振る動き、忍者の「発動」は手裏剣を投げる動きにしてください。

---

## 8. 送ってもらうときのお願い

- ファイル名に職業と動作を入れてください（例：`knight_idle.png`、`knight_attack.png`）。
- 1コマずつの画像でも、横一列の画像でもかまいません。
- 背景が単色（マゼンタなど）の場合は、その色を教えてください。
