# キャラ一枚絵（立ち絵・キービジュアル）：画像生成プロンプト（そのまま貼り付け用）

全41体の「一枚絵」（ガチャの演出・キャラ詳細・宣伝に使う大きな絵）のプロンプトです。各キャラの枠の中の文を**丸ごとコピーして貼るだけ**で使えます。

- キャラ一覧の画像：`docs/character_gallery.png`（今のゲーム内のドット絵。デザインの元）
- **参照画像（1枚）**：`docs/splash_refs/<ID>.png`（そのキャラのドット絵を大きくしたもの）を添付すると、髪型・服・武器がゲームと一致しやすくなります。
- 縦長（2:3、1024×1536 程度）。背景つき。文字・ロゴは入れない。
- 外見はゲーム内のドット絵に合わせて書いています（古いプロンプトと違う所は今の絵を優先）。

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| ドット絵になってしまう | `Not pixel art. Smooth high-resolution anime illustration.` |
| 服や武器が参照と違う | `Match the outfit, colors and weapon of the attached reference exactly.` |
| 文字が入る | `Absolutely no text, letters, logos or watermarks.` |
| 体が切れる | `Show the full body from head to feet, with space around the character.` |
| 頭身が高すぎる／低すぎる | `About 6 heads tall, youthful anime proportions.` |

## 一覧

| 職業 | キャラ（レア度） |
| --- | --- |
| 騎士 | 騎士（R）・見習い兵 トト（R）・紅蓮の剣士 カイエン（SR）・竜血の戦士 ガルド（SR）・影盾の騎士（SR）・深淵の黒騎士 ヴァルゼス（SSR）・天翼の聖騎士 セラフィナ（SSR） |
| 弓使い | 弓使い（R）・森の射手 リーフェ（SR）・影弓の狩人 ノクト（SR）・蒼雷の竜騎士 ジーク（SSR）・月光の狩姫 ルナリア（SSR） |
| 魔法使い | 魔法使い（R）・見習い魔法使い ポム（R）・宵闇の魔導士 ヴェスパー（SR）・氷雪の魔女 フリージア（SR）・月影の魔女 セレネ（SSR）・星詠みの皇女 アストレア（SSR）・冥府の召喚士（SSR） |
| 錬金術師 | 荷物持ち ゴンザ（R）・錬金術師（SR）・毒煙の錬金術師 ミアズマ（SR）・火薬師 ボルカ（SR）・時の錬金術師 クロノア（SSR）・黄金の錬成師 アウレリア（SSR） |
| 銃士 | 賭博師 ラッキ（R）・銃士（SR）・黒鉄の銃士 グレイヴ（SR）・早撃ちの少女 リリィ（SR）・魔弾の射手 ザミエル（SSR）・砲術姫 カノン（SSR） |
| 盗賊 | 盗賊（R）・猫耳の双剣士 ミャオ（SR）・軽業師 ピコ（SR）・影走りの暗殺者 シェイド（SSR）・紅頭巾の剣士 ルージュ（SSR） |
| 聖職者 | 聖職者（R）・桜花の巫女 サクヤ（SR）・黄昏の司祭 エルド（SR）・花舞の妖精姫 フローラ（SSR）・聖女 エルシア（SSR） |

---

# 騎士

## 騎士 R　騎士　→ `guardian`（男性）

鎧と盾の騎士。盾を構えて味方の前に立ち、近くの仲間への攻撃を肩代わりする。特攻で敵陣に切り込む機動力もある。受けるダメージは常に半分。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a young knight with short brown hair, a silver full helmet with the visor raised and a tall red plume, polished silver plate armor, a flowing red cape, a heater shield with a gold cross, a straight longsword.
Pose: standing firmly with the shield raised in front of an ally, sword ready.
Background: a sunlit castle courtyard with banners.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 騎士 R　見習い兵 トト　→ `rookie_guard`（男性）

村の自警団の新入り。勇気だけは人一倍。打たれ弱いが、倒れるとその場で大爆発する。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a nervous but brave village guard boy with messy brown hair, a dented oversized iron pot helmet, a patched brown tunic, a small round wooden shield, a short rusty sword, a bandage on the cheek.
Pose: gripping his sword with both hands, knees shaking but eyes determined.
Background: a small farming village gate at dusk.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 騎士 SR　紅蓮の剣士 カイエン　→ `crimson_sword`（男性）

熱血の突撃隊長。考えるより先に剣が出る。炎の剣で跳び込み、斬った敵を炎上させる。受けるダメージは常に半分。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a hot-blooded young swordsman with spiky crimson hair and a red headband, red and gold light armor, a long red scarf, a broad longsword with a flame-shaped blade.
Pose: charging forward and swinging the flaming sword, scarf whipping in the wind.
Background: a battlefield with embers and burning sky.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 騎士 SR　竜血の戦士 ガルド　→ `dragonblood`（男性）

竜の血を浴びた無口な大男。跳び込んだ着地の衝撃で、大地ごと叩き割る。受けるダメージは常に半分。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a huge silent warrior with a wild mane of long crimson hair, a stern face with small dragon scales on the cheeks, heavy dark red and gold armor with dragon motifs, a tattered dark red cape, a large red dragon-scale shield with a golden dragon crest, a heavy broadsword.
Pose: landing from a leap and smashing the ground, cracks and rocks flying.
Background: a volcanic canyon with dragon bones.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 騎士 SR　影盾の騎士　→ `shadow_guard`（男性）

影の大盾を構える騎士。守りの壁を築き、そばの仲間への攻撃を和らげる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a quiet knight in dark steel and violet armor, a closed visor helmet with a purple plume, a short purple cape, a tall violet tower shield with a silver fleur-de-lis crest, a short spear.
Pose: planting the tower shield into the ground like a wall, spear pointed forward.
Background: a dark gothic castle gate under a violet sky.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 騎士 SSR　深淵の黒騎士 ヴァルゼス　→ `abyss_knight`（男性）

魔剣に魂を喰われかけた堕ちた騎士。勝利だけを渇望する。大地を割って足場ごと崩し、倒すたびに力を取り戻す。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a fallen black knight in jagged pitch-black full armor with a horned helmet and glowing purple eye slits, a long torn dark purple cape, a cursed demonic greatsword dripping with violet shadow.
Pose: raising the cursed greatsword, the ground splitting beneath him.
Background: a ruined abyss with purple lightning.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 騎士 SSR　天翼の聖騎士 セラフィナ　→ `seraph_knight`（女性）

天から降りた守り手。仲間の盾になることを誇りにする。跳び込んだ道の仲間に守りの羽を授け、遠くの仲間まで肩代わりする。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a noble holy knight woman with long golden hair, a small golden tiara, large white feathered wings, white and gold armored dress, a shining longsword and a white kite shield.
Pose: descending from the sky with wings spread, shielding allies behind her.
Background: heavenly clouds and golden light.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

# 弓使い

## 弓使い R　弓使い　→ `storm`（男性）

森の射手。放物線を描く矢で障害物の向こうを狙う。頭を射抜けば一撃で倒す。拡散矢は何本も当たり、大きなボスに特に効く。身軽。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a young forest archer with blond hair and green eyes, a green hooded cloak with gold trim, brown leather armor, a quiver of arrows, a wooden longbow.
Pose: drawing the bow fully and aiming upward at a high arc.
Background: a deep green forest with light shafts.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 弓使い SR　森の射手 リーフェ　→ `elf_archer`（女性）

風の声を聴く森の少女。のんびり屋だが矢は外さない。矢は風に流されない。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a laid-back elf girl with long wavy blonde hair and pointed ears, a green leaf and white flower hair ornament, a green short cape over a white and brown hunter outfit, leather boots, a wooden longbow wrapped with vines.
Pose: relaxed smile while drawing the bow, wind blowing her hair.
Background: a deep green forest with light shafts.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 弓使い SR　影弓の狩人 ノクト　→ `shadow_hunter`（男性）

夜にだけ狩りをする寡黙な狩人。影縫いの矢で獲物の足を縫い止める。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a quiet night hunter young man with messy black hair covering his eyes, a dark green hooded cloak with gold trim, dark leather armor, a black recurve bow, a quiver of black arrows on the back.
Pose: crouching on a branch and aiming silently.
Background: a dark forest at night with fireflies.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 弓使い SSR　蒼雷の竜騎士 ジーク　→ `storm_dragoon`（男性）

雷竜と心を通わせた若き竜騎士。真っ直ぐで負けず嫌い。雷をまとった槍を投げ、高く跳んで着地の衝撃で敵を打つ。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a spirited young dragon knight with silver-white hair, a blue and silver dragoon helmet shaped like dragon horns, blue and silver armor, a long lightning spear crackling with electricity.
Pose: leaping high and throwing the lightning spear downward, a blue thunder dragon behind him.
Background: stormy sky with lightning.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 弓使い SSR　月光の狩姫 ルナリア　→ `moon_huntress`（女性）

月夜の狩猟祭で無敗の王女。三本の矢で獲物を射抜く。歩かずに構えると、狙いがさらに冴える。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a proud huntress princess with long silver hair in a high ponytail, a small silver tiara with a crescent moon, a white and silver hunting outfit with a short cape, white gloves, an ornate silver longbow.
Pose: releasing three arrows at once under the full moon.
Background: a moonlit lake and forest.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

# 魔法使い

## 魔法使い R　魔法使い　→ `vulcan`（女性）

炎と星の魔法使い。魔法の弾は敵を追いかけて曲がるので当てやすい。敵の頭上へ放った隕石は、その敵めがけて一直線に落ちる。足は遅い。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a cheerful witch girl with long purple hair, a big purple witch hat with a golden crescent moon, a purple and gold robe, a glowing purple orb.
Pose: casting a homing fireball from her hand, a meteor falling in the distance.
Background: a starry night sky over ancient ruins.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 魔法使い R　見習い魔法使い ポム　→ `apprentice_mage`（女性）

呪文をよく噛む。でも魔力の量だけは底なし。攻撃せずに待つほど、次の魔法が大きくなる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a clumsy apprentice mage girl with fluffy light-brown hair, round glasses, an oversized floppy brown witch hat, a plain brown robe that is too long, a short crooked wooden wand.
Pose: tripping on her robe while an unexpectedly huge spell bursts from her wand.
Background: a cozy magic school library.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 魔法使い SR　宵闇の魔導士 ヴェスパー　→ `dusk_mage`（男性）

黄昏時にだけ笑う皮肉屋の魔導士。魔弾は獲物を逃さない（追尾の範囲が広い）。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a sarcastic young sorcerer with sleek dark purple hair and a smirk, a dark purple pointed hat with gold patterns, a deep purple and black coat with gold trim, a black staff topped with a violet orb.
Pose: pointing the staff casually while violet homing orbs swirl around him.
Background: a twilight sky over a ruined tower.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 魔法使い SR　氷雪の魔女 フリージア　→ `frost_witch`（女性）

雪山に住む人見知りの魔女。怒ると何もかも凍らせる。凍った敵は手番が遅れ、次の一撃に弱くなる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a shy witch girl with long icy blue hair, a big white and blue witch hat with snowflake ornaments, a pale blue and white fur-trimmed robe, a crystal staff topped with an ice crystal.
Pose: hiding half her face behind the hat brim as blizzards swirl around her.
Background: a snowy mountain peak.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 魔法使い SSR　月影の魔女 セレネ　→ `moon_witch`（女性）

月の満ち欠けとともに力を増す気まぐれな魔女。手番ごとに魔力が満ち、大技を放つと新月に戻る。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a whimsical witch with long lavender-silver hair, a purple witch hat with a crescent moon and stars, a purple and white dress, a staff topped with a crescent moon.
Pose: floating in the air with chain lightning spreading from her staff, phases of the moon behind her.
Background: a starry night sky over ancient ruins.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 魔法使い SSR　星詠みの皇女 アストレア　→ `star_princess`（女性）

星の運命を読む亡国の皇女。流星を呼び、星の導きで魔弾を敵の頭へ導く。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: an elegant princess of a fallen kingdom with very long light blue hair, a golden crown with a star, a white blue and gold royal gown, a golden staff topped with a star.
Pose: calling down a shower of shooting stars with eyes closed in prayer.
Background: a vast galaxy and falling stars.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 魔法使い SSR　冥府の召喚士　→ `abyss_summoner`（女性）

冥府の竜を呼ぶ召喚士。竜の群れで空から襲い、星を落とす。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: an eerie summoner woman with long dark violet hair, small black horns, a dark purple and black robe with skull and dragon motifs, a high-collared cape, a staff topped with a dragon skull.
Pose: summoning a swarm of dark dragons from a portal behind her.
Background: the underworld with purple flames.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

# 錬金術師

## 錬金術師 R　荷物持ち ゴンザ　→ `porter`（男性）

パーティの荷物を全部背負う力持ち。戦いは苦手だが、仲間を担いで好きな所へ投げ込める。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a big gentle porter man with a shaved head and a short beard, a kind smile, a sleeveless beige work shirt, thick arms, a huge overloaded backpack piled with bags, pots and a rolled blanket.
Pose: lifting a small ally onto his shoulder, ready to throw them forward.
Background: a mountain road with a caravan.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 錬金術師 SR　錬金術師　→ `vulcan_titan`（男性）

仲間を活かす錬金術師。薬瓶を当てた敵には「弱点の印」が付き、仲間の次の一撃が1.3倍に。強化薬は仲間の攻撃を高め、次の手番も早める。浮島で足場や壁を作る。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a young alchemist with spiky orange hair and goggles on his head, a brown coat with many potion vials, a belt of flasks, holding a bubbling potion.
Pose: throwing a potion bottle that bursts into a glowing weak-point mark on an enemy.
Background: a cluttered alchemy workshop with glowing flasks.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 錬金術師 SR　毒煙の錬金術師 ミアズマ　→ `smoke_alchemist`（男性）

毒の研究に取り憑かれたマスクの男。悪気はない。毒を受けた敵は、仲間の攻撃に弱くなる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: an eccentric alchemist wearing a plague-doctor beak mask with round green lenses, gray hair, a wide-brimmed brown hat, a long brown leather coat with many green vials, a glass flask of bubbling green liquid.
Pose: holding up the flask as green poison smoke curls around him.
Background: a misty swamp laboratory.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 錬金術師 SR　火薬師 ボルカ　→ `powder_alchemist`（男性）

爆発こそ芸術と言い張る陽気な火薬職人。爆薬樽を仕掛け、爆風で起爆して大爆発させる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a cheerful bomb-maker man with wild spiky orange hair, soot smudges on the cheeks, a big grin, round goggles on the forehead, a sleeveless orange and brown work vest, thick leather gloves, a powder keg.
Pose: grinning while lighting the fuse of a powder keg, a big explosion behind him.
Background: a quarry with smoke and fireworks.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 錬金術師 SSR　時の錬金術師 クロノア　→ `time_alchemist`（女性）

時の砂を調合する少女。いつも少しだけ未来を見ている。仲間の手番を早め、敵の手番を遅らせる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a calm young alchemist girl with short teal hair and a long side braid, a monocle, a teal hat with gold gears, a deep teal coat with gold clockwork patterns, a brass pocket watch, an hourglass.
Pose: sand of time flowing from the hourglass, giant clock gears floating around her.
Background: a cluttered alchemy workshop with glowing flasks.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 錬金術師 SSR　黄金の錬成師 アウレリア　→ `gold_alchemist`（女性）

万物を黄金に変える貴婦人。高飛車だが面倒見がいい。黄金にした敵は動けず、印は2回まで効く。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: an elegant haughty noblewoman alchemist with long wavy golden hair, a small white and gold hat with a feather, a white and gold ruffled dress with a short alchemist coat.
Pose: laughing confidently while turning an enemy into gold with a flick of her fingers.
Background: a golden treasury.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

# 銃士

## 銃士 R　賭博師 ラッキ　→ `gambler`（男性）

全財産を賭けるのが生きがい。たいてい負ける。運命のサイコロは、6の目なら大物も落とす。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a cheeky gambler young man with slicked-back dark green hair, a crooked grin, a worn green vest over a white shirt with rolled sleeves, a loose red tie, a small flintlock pistol, two white dice.
Pose: tossing a die into the air with the pistol in the other hand, cards flying.
Background: a smoky tavern with a card table.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 銃士 SR　銃士　→ `phantom_mirage`（男性）

長銃の名手。銃弾は相手に向かってほぼ真っ直ぐ飛び、風の影響を受けない。頭を撃ち抜けば一撃で倒す。見晴らしの良い場所で強い。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a young musketeer with brown hair, a large brown tricorn hat with a white feather, a red scarf, brown and red coat, a long musket.
Pose: aiming the musket straight ahead from a high vantage point.
Background: a windswept cliff fortress at sunset.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 銃士 SR　黒鉄の銃士 グレイヴ　→ `iron_gunner`（男性）

黒い鎧の傭兵。弾丸は並んだ敵ごと貫く（貫通弾が5体まで貫く）。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a stoic mercenary with short gray-white hair and a red scar on the face, a wide-brimmed dark hat, black heavy iron armor plates over a dark coat, a long heavy black rifle with iron fittings.
Pose: firing the heavy rifle, the bullet piercing through a line of enemies.
Background: a ruined fortress wall at dusk.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 銃士 SR　早撃ちの少女 リリィ　→ `quick_gunner`（女性）

酒場で育った早撃ち娘。抜くのも撃つのも誰より速い。3発の連射で押し切る。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: an energetic gunslinger girl with pink-red hair, a small brown cowboy hat with a feather, a white shirt with a red neckerchief, a brown leather vest and short skirt, boots, flintlock pistols.
Pose: spinning and firing three rapid shots with a wink.
Background: a frontier saloon street.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 銃士 SSR　魔弾の射手 ザミエル　→ `magic_marksman`（男性）

跳ね返る魔弾を操る謎の射手。物陰に逃げ場はない。狙いは自然と敵へ吸い寄せられる。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a mysterious marksman with long black hair tied back, sharp red eyes, a black tricorn hat with a red feather, a long black coat with dark red lining and silver buttons, a long ornate black musket.
Pose: firing a magic bullet that ricochets around a wall, trailing red light.
Background: a dark misty graveyard.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 銃士 SSR　砲術姫 カノン　→ `cannon_princess`（女性）

大砲を背負う小柄な姫君。反動で毎回ちょっと転ぶ。大砲は大爆発し、重装なので爆風に強い。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a small determined princess with orange hair in two buns, a tiny golden crown, a red and gold military-style dress with epaulettes, sturdy boots, a big brass hand cannon.
Pose: firing the huge cannon and being blown slightly backward by the recoil.
Background: castle walls with smoke and confetti.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

# 盗賊

## 盗賊 R　盗賊　→ `phantom`（男性）

影に紛れる盗賊。打たれ弱いが身軽で、跳ぶのに移動力を使わず、刺突が当たると移動力が戻るので「刺して離れる」が得意。足止めの罠で敵の手番を大きく遅らせ、闇討ちの後は身を隠す。背後から刺すと1.6倍。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a nimble young thief with spiky black hair, a red scarf, brown leather armor, two short daggers.
Pose: dashing forward low to the ground and stabbing, shadows trailing behind him.
Background: moonlit rooftops of a medieval town.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 盗賊 SR　猫耳の双剣士 ミャオ　→ `cat_blades`（女性）

気まぐれな猫族の双剣使い。二本の刃でじゃれつく（刺突が2回当たる）。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a playful cat-eared girl with short white hair, white cat ears and a long white cat tail, golden cat eyes, a short black and red ninja-style outfit with a red scarf, two short curved daggers.
Pose: pouncing like a cat with both daggers, tail curled.
Background: rooftops under a full moon with cherry blossoms.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 盗賊 SR　軽業師 ピコ　→ `acrobat`（男性）

サーカス出身の綱渡り名人。フックで宙を舞い、着いた勢いのまま刺す。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a playful circus acrobat kid with messy light-green hair, a red and yellow diamond-patterned harlequin outfit with a jester hat and bells, light shoes, a grappling hook with a coiled rope.
Pose: swinging through the air on the grappling rope with a big grin.
Background: a circus tent and a town skyline.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 盗賊 SSR　影走りの暗殺者 シェイド　→ `shadow_assassin`（男性）

名も顔も捨てた暗殺者。影に分身を残して攻撃をかわし、弱った敵を背後から一撃で仕留める。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a mysterious assassin with the lower face covered by a dark scarf, sharp crimson eyes, a dark purple hood with faint gold patterns, a purple-black outfit with a long torn red scarf, a reverse-grip black dagger.
Pose: appearing behind the enemy from the shadows, a shadow clone fading beside him.
Background: moonlit rooftops of a medieval town.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 盗賊 SSR　紅頭巾の剣士 ルージュ　→ `hood_sword`（女性）

赤い頭巾の少女剣士。斬るたびに勢いづく。通り道の敵をまとめて斬り抜ける。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a girl swordswoman with silver hair and red eyes, a crimson hooded cape, a red and white dress with dark boots, a slim sword.
Pose: slashing through several enemies in one dash, red cape swirling.
Background: a dark fairy-tale forest.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

---

# 聖職者

## 聖職者 R　聖職者　→ `medic`（女性）

祈りを捧げる聖職者。仲間を癒し、聖なる光で広い範囲を焼く。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a gentle priestess with long blonde hair, a white hood with a gold cross, a white and gold robe, a golden cross staff.
Pose: praying as warm holy light heals allies around her.
Background: a cathedral interior with stained glass light.
Simple, clean composition with a soft background.
No text, no logo, no watermark, no frame.
```

## 聖職者 SR　桜花の巫女 サクヤ　→ `sakura_miko`（女性）

桜の社の巫女。花びらとともに仲間の穢れ（毒・足止め・眠り）を祓う。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a gentle shrine maiden girl with long pink hair tied with red ribbons, cherry blossom hair ornaments, a white and red miko outfit with pink sakura patterns, a gohei purification wand with white paper streamers.
Pose: waving the gohei as a storm of cherry blossom petals purifies allies.
Background: a shinto shrine with blooming cherry trees.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 聖職者 SR　黄昏の司祭 エルド　→ `twilight_priest`（男性）

老いた司祭。傷の深い者ほど手厚く癒やす（HPが半分以下の仲間への回復が2倍）。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a kind old priest with long white hair and a long white beard, gentle eyes, an orange and deep brown twilight-colored robe with gold embroidery, a tall golden staff topped with a ring and a small bell.
Pose: ringing the bell staff, warm orange light falling on wounded allies.
Background: a hillside chapel at sunset.
Dynamic composition with rich lighting and a detailed background.
No text, no logo, no watermark, no frame.
```

## 聖職者 SSR　花舞の妖精姫 フローラ　→ `flower_fairy`（女性）

花畑の妖精の姫。眠りの花粉でいたずらもする。癒した仲間には花の再生が続く。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a fairy princess with long pink hair and a flower crown, translucent fairy wings, a pink and white petal dress, holding a flower wand.
Pose: dancing in the air scattering glowing sleepy pollen.
Background: a magical flower garden.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```

## 聖職者 SSR　聖女 エルシア　→ `saint`（女性）

奇跡を一度だけ起こせると伝わる聖女。静かに祈る。倒れた仲間を起こし、そばの仲間を守る。

```
High-quality anime fantasy character illustration, full body, vertical 2:3 composition. Smooth painted anime style with clean lineart, soft cel shading and rim light. Not pixel art.
Use the attached pixel-art sprite only as the design reference: keep the same hairstyle, hair color, outfit, colors and weapon.
Character: a serene saint with very long white hair, gentle eyes, a white veil with a golden circlet, a flowing white and pale gold robe with blue accents, a tall golden staff topped with a ring and a small bell.
Pose: eyes closed in prayer as a fallen ally rises in a pillar of light.
Background: a cathedral interior with stained glass light.
Spectacular gacha splash art: dramatic composition, intense lighting, magical particles and a highly detailed background.
No text, no logo, no watermark, no frame.
```
