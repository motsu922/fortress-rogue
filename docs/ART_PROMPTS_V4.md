# キャラクター作り直し用プロンプト集（統一版）

全キャラの絵柄をそろえるための指示文です。**全員を同じ「共通スタイル」＋同じ参照画像＋同じシートの並び**で作ります。
キャラごとに変えるのは「外見」と「攻撃の動き」だけ。

---

## 1. 統一のルール（いちばん大事）

| 項目 | 決まり |
| --- | --- |
| 参照画像 | **毎回同じ1枚を添付**：`art/source/flower_fairy_v2.png`（花舞の妖精姫）。今いちばんきれいに入っている絵柄 |
| 頭身 | 2.5頭身（頭が体の約40%）。全員同じ |
| 大きさ | キャラの身長 約150ドット（大柄な騎士・黒騎士は160まで、小柄な妖精は140まで） |
| 顔 | **全員、顔を見せる**（目の光るフードの影顔はやめる）。目は大きめ・黒い瞳＋白いハイライト |
| 輪郭 | 濃い紫がかった黒の1ドット輪郭 |
| 光 | 左上から。影は2〜3段 |
| 色 | 彩度は中くらい。キャラごとにテーマ色を2色まで＋金のアクセント |
| 向き | 右向き・真横からやや斜め |
| 武器 | 右手（画面の手前側の手）に持つ |
| 背景 | **完全に透明**（白や市松模様を描かない） |
| エフェクト | **描かない**（光・オーラ・弾・斬撃の軌跡・魔法陣は全部ゲームが描く）。武器を振る動きだけ |
| 並べ方 | コマとコマの間を空ける。足の高さを全コマでそろえる |

---

## 2. 共通プロンプト（全キャラ共通。`{外見}` と `{攻撃}` だけ差し替え）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached reference image.
Chibi character, 2.5 heads tall, about 150 pixels tall, big expressive eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: {外見}
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 4 frames idle (subtle breathing)
2) 6 frames walk cycle
3) 4 frames ready / charging pose (crouching slightly, weapon drawn back)
4) 7 frames attack: {攻撃}, then back to ready pose
5) 3 frames hurt (flinching backward)
6) 5 frames defeat (staggering, falling, lying on the ground)
```

うまくいかないときの追加：
- 絵柄がずれる → `Match the reference image exactly: same head size, same eye style, same outline color.`
- 光が描かれる → `Absolutely no glowing effects or particles.`
- コマがくっつく → `Leave at least 40 pixels of empty space between frames.`

---

## 3. キャラクター一覧

### 基本の8職業

| キャラ | {外見} | {攻撃} |
| --- | --- | --- |
| 騎士 `guardian` | `a young knight in polished silver plate armor with gold trim, helmet with open visor and a red plume, short red cape, kite shield with a gold cross on the left arm, longsword in the right hand` | `a wide horizontal sword slash` |
| 弓使い `storm` | `a young ranger with a green hooded cloak (hood down, short brown hair), brown leather vest and bracers, quiver on the back, wooden longbow` | `drawing the bow fully and releasing an arrow` |
| 魔法使い `vulcan` | `a young mage girl with short black hair, wide-brimmed purple witch hat with a gold band, purple robe with gold trim, wooden staff topped with a purple crystal` | `thrusting the staff forward to cast a spell` |
| 錬金術師 `vulcan_titan` | `a cheerful alchemist boy with messy orange hair, brass goggles on the forehead, brown leather apron, backpack full of potion bottles, holding a round green flask` | `winding up and throwing the flask` |
| 銃士 `phantom_mirage` | `a musketeer with a brown wide-brimmed hat, long dark red coat, red scarf, brown boots, long flintlock musket` | `aiming the musket and firing with strong recoil` |
| 盗賊 `phantom` | `a nimble thief with short black hair, dark grey hood down on the shoulders, long red scarf, light leather armor, a dagger in each hand` | `a quick lunging dagger stab` |
| 聖職者 `medic` | `a gentle priestess with long blonde hair, white hood with gold trim, white and purple robe, golden staff topped with a cross` | `raising the staff high in prayer, then pointing it forward` |
| 召喚士 `commander` | `a summoner girl with long purple hair, dark purple robe with small horn-shaped ornaments on the hood, holding a staff with a violet gem` | `sweeping the staff forward as if commanding a summon` |

### ガチャ限定 SSR

| キャラ | {外見} | {攻撃} |
| --- | --- | --- |
| 天翼の聖騎士 `seraph_knight` | `a holy knight girl with golden hair, a small halo, white feathered wings on the back, white and gold armor, holy longsword` | `a wide horizontal sword slash` |
| 月影の魔女 `moon_witch` | `a witch girl with long silver hair and cat ears, purple witch hat with a golden crescent moon, purple and black dress, staff topped with a crescent moon` | `thrusting the staff forward to cast a spell` |
| 花舞の妖精姫 `flower_fairy` | `a fairy princess with long pink hair, a crown of pink flowers, petal-shaped pink and white dress, translucent pink wings, small flower wand` | `waving the flower wand forward` |
| 星詠みの皇女 `star_princess` | `a princess with long light-blue hair, a golden tiara with a star, blue and gold gown, tall staff topped with a golden star` | `raising the star staff and pointing it forward` |
| 深淵の黒騎士 `abyss_knight` | `a dark knight in spiky black armor with gold lines, helmet with a glowing red visor slit, tattered red cape, crimson greatsword` | `a heavy two-handed greatsword slash` |
| 蒼雷の竜騎士 `storm_dragoon` | `a dragon knight in blue armor with a dragon-head helmet, gold horns, long lance` | `a strong forward lance thrust` |
| 紅頭巾の剣士 `hood_sword` | `a swordswoman with short dark hair, red hooded cloak with the hood up but face visible, white tunic, short sword` | `a fast diagonal sword slash` |
| 冥府の召喚士 `abyss_summoner` | `a dark summoner with pale skin and long black hair, black and violet robe with bone ornaments, staff topped with a small dragon skull` | `sweeping the staff forward as if commanding a summon` |
| 影走りの暗殺者 `shadow_assassin` | `an assassin with a purple hood up (eyes visible), purple mask over the mouth, dark purple outfit, curved dagger` | `a quick lunging dagger stab` |

### ガチャ限定 SR

| キャラ | {外見} | {攻撃} |
| --- | --- | --- |
| 紅蓮の剣士 `crimson_sword` | `a hot-blooded young swordsman with spiky red hair, orange and red tunic, flame-patterned sword` | `a wide horizontal sword slash` |
| 猫耳の双剣士 `cat_blades` | `a cat-eared girl with white hair and a tail, purple and black outfit, a short sword in each hand` | `a quick double slash with both swords` |
| 氷雪の魔女 `frost_witch` | `a witch girl with long light-blue hair, blue witch hat with a snowflake, white and blue robe, staff topped with an ice crystal` | `thrusting the staff forward to cast a spell` |
| 森のエルフ弓兵 `elf_archer` | `an elf archer with long pointed ears, blonde hair, green hood down, green tunic, golden longbow` | `drawing the bow fully and releasing an arrow` |
| 桜花の巫女 `sakura_miko` | `a shrine maiden with pink hair and a cherry blossom hair ornament, white top and red hakama, holding a sakura branch` | `waving the sakura branch forward` |
| 竜血の戦士 `dragonblood` | `a warrior with dark blue hair and small dragon horns, red scarf, dark armor, large scythe` | `a wide scythe swing` |
| 影盾の騎士 `shadow_guard` | `a sturdy knight in dark steel armor with purple trim, closed helmet with a purple plume, huge tower shield, short spear` | `throwing the spear forward from behind the shield` |
| 影弓の狩人 `shadow_hunter` | `a hunter with dark green hood up (face visible), dark leather armor, black longbow` | `drawing the bow fully and releasing an arrow` |
| 宵闇の魔導士 `dusk_mage` | `a mage with dark violet witch hat with orange stars, dark violet robe, staff with an orange orb` | `thrusting the staff forward to cast a spell` |
| 毒煙の錬金術師 `smoke_alchemist` | `an alchemist with a gas mask pushed up on the head, green hair, olive coat, belt of green poison bottles` | `throwing a green bottle` |
| 黒鉄の銃士 `iron_gunner` | `a gunner girl with silver hair, black iron armored coat, black hat, long black rifle` | `aiming the rifle and firing with strong recoil` |
| 黄昏の司祭 `twilight_priest` | `a priest with white hair, white and orange robes, staff with a small golden bell` | `raising the bell staff and ringing it forward` |

---

## 4. 作る順番（おすすめ）

1. **基本の8職業**：いちばん目に入るので最初に作る。
2. 1人目（騎士）ができたら、それも参照画像に加え、2人目以降は「妖精姫＋騎士」の2枚を添付する。こうすると男女どちらも絵柄が安定しやすい。
3. SSR → SR の順。

## 5. 送ってもらうとき

- 1キャラ1枚。ファイル名に名前を入れる（例：`knight.png`、`moon_witch.png`）。
- 届いたら、こちらで背景抜き・コマ分け・大きさ合わせをして、まとめて差し替えます。並びが6行と違っても大丈夫です（コマ番号で指定し直します）。

---

# 敵キャラクター（統一版）

仲間と同じ絵柄にそろえつつ、敵らしく見せるための指示文です。仲間と同じく**全員を同じ共通スタイル＋同じ参照画像**で作ります。

## 6. 敵の統一ルール

| 項目 | 決まり |
| --- | --- |
| 参照画像 | **2枚を毎回添付**：`flower_fairy_v2.png`（絵柄・線・塗りの基準）＋ `orc_chief_v2.png`（モンスターの描き込みの基準） |
| 頭身 | 仲間より少しリアル寄り（ゴブリン2.5頭身・オーク3頭身・大型ボスは自由） |
| 目 | 黄色か赤の光る目（白目なし）で、敵とひと目で分かるように |
| 大きさ | 仲間の身長150ドットを基準に、ゴブリン110・ネクロマンサー160・オーク戦士170・オーク族長185 |
| 色 | 仲間より少し暗め・濁った色（緑・茶・紫・暗い赤）。金のアクセントは族長・ボスだけ |
| ほかの決まり | 仲間と同じ（右向き・透明背景・エフェクトを描かない・コマの間を空ける・足の高さをそろえる） |

## 7. 敵の共通プロンプト（`{外見}` `{攻撃}` `{特殊}` `{身長}` を差し替え）

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, outline and shading as the attached reference images (cute chibi style, but this is a menacing monster enemy).
Monster: {外見}
About {身長} pixels tall, glowing eyes, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, slightly darker and dirtier colors than the heroes.
Facing right. Fully transparent background. No text, no glow, no aura, no magic effects, no projectiles, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 4 frames idle
2) 6 frames walk cycle
3) 7 frames attack: {攻撃}
4) 7 frames special move: {特殊}
5) 3 frames hurt
6) 5 frames defeat (falling and lying on the ground)
```

## 8. 敵一覧

| 敵 | {身長} | {外見} | {攻撃} | {特殊} |
| --- | --- | --- | --- | --- |
| ゴブリン弓兵 `goblin_archer` | 110 | `a small green goblin archer with big pointed ears, red hood, ragged leather, crude short bow` | `drawing the short bow and shooting` | `aiming high and shooting several arrows in a row` |
| ゴブリン爆弾兵 `goblin_bomber` | 110 | `a small green goblin with brass goggles, leather cap, red bandana, a big sack of black bombs on the back` | `lighting a round bomb and throwing it` | `lifting a big barrel bomb over the head and hurling it` |
| ゴブリン呪術師 `goblin_shaman` | 110 | `a small goblin shaman wearing a big bone skull mask with red feathers, bone necklace, bone totem staff` | `swinging the totem staff to throw a curse` | `raising the totem staff with both hands to heal allies` |
| ネクロマンサー `necromancer` | 160 | `a hooded necromancer in tattered purple robes, pale skull-like face, staff topped with a large skull` | `pointing the skull staff forward to fire a curse` | `raising both arms to call lightning from the dead` |
| オーク戦士 `orc_warrior` | 170 | `a muscular green orc warrior with tusks, red mohawk, spiked iron shoulder pad, leather harness, big battle axe` | `throwing the battle axe forward` | `lifting the axe high and slamming it into the ground` |
| オーク族長 `orc_chief` | 185 | `an orc chieftain with a horned iron helmet, white fur cape, red cloth, skull belt, huge double-bladed axe` | `a heavy overhead axe swing` | `roaring a war cry with both fists raised` |

### 大型ボス（動かないので「歩く」の行の代わりに「威嚇」）

ボスは仲間の3〜4倍の大きさです。並びは次の5行にしてください。

```
5 rows:
1) 4 frames idle
2) 4 frames intimidating roar
3) 7 frames attack: {攻撃}
4) 7 frames special move: {特殊}
5) 3 frames hurt, then 4 frames defeat (collapsing)
```

| ボス | 大きさ | {外見} | {攻撃} | {特殊} |
| --- | --- | --- | --- | --- |
| 紫晶竜 `dragon` | 横幅 450 | `a giant purple amethyst dragon with bronze horns and spikes, large membrane wings, glowing violet crystal in the chest` | `rearing back and breathing (mouth wide open, no fire drawn)` | `spreading the wings and stomping the ground` |
| 単眼の巨人 `cyclops` | 身長 400 | `a giant one-eyed cyclops in rusty spiked armor, tattered war banner on the back, skull belt, huge spiked club` | `smashing the spiked club down` | `beating its chest and roaring` |
| 水晶ゴーレム `golem` | 身長 380 | `a giant stone golem made of purple rocks with large cyan crystals growing from the shoulders and back, glowing cyan core in the chest` | `a heavy downward punch into the ground` | `thrusting both fists forward` |
| ヒュドラ `hydra` | 横幅 420 | `a giant three-headed hydra with mossy green scales, long necks, sharp teeth, heavy tail` | `the three heads lunging forward to bite one after another` | `all three heads rearing back and spitting (mouths wide open, no liquid drawn)` |

### 追加候補の敵（今はいない。作れば追加できる）

| 敵 | {身長} | {外見} | {攻撃} | {特殊} |
| --- | --- | --- | --- | --- |
| スケルトン兵 | 140 | `a skeleton soldier with a rusty helmet, cracked round shield and a notched sword` | `a sword slash` | `raising the shield and rattling the bones` |
| コウモリ（飛行） | 80 | `a giant purple bat with red eyes and torn wings, flying pose` | `diving forward to bite` | `screeching with wings spread` |
| スライム | 90 | `a big green slime with a cute but evil face, a small crown on top` | `jumping forward and splashing` | `splitting into two smaller slimes` |
| ダークエルフの弓兵 | 150 | `a dark elf archer with grey skin, white hair, black leather armor, black recurve bow` | `drawing the bow and shooting` | `shooting an arrow straight up into the sky` |
| ゴブリン槍兵 | 110 | `a small green goblin with a wooden spear and a pot helmet` | `a quick spear thrust` | `charging forward with the spear` |

## 9. 作る順番（敵）

1. よく出てくる順：ゴブリン弓兵 → オーク戦士 → ゴブリン爆弾兵 → ゴブリン呪術師 → オーク族長 → ネクロマンサー
2. 大型ボス4体
3. 追加候補（作ったものから敵として登録）
