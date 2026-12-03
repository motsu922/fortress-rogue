# 連鎖・変化（SR）の弾の画像の生成プロンプト（そのまま貼り付け用）

連鎖の第2段階（SR の「変化」）で、**SR のキャラを通り抜けた弾の見た目が、そのキャラらしい弾に変わる**ための画像です。1枚のシートに17個まとめて描いてもらいます（届いたら切り分けます）。

- 弾は画面で小さく（高さ 20〜30px 前後）見えるので、**形がはっきりしていて、光っている**ことが大事です。
- 弾はすべて**右向き**（右へ飛んでいる形）で描いてください。軌跡（尾）はゲームのほうで描くので、弾の本体だけで大丈夫です。
- 参照画像：`art/source/summon/summon_sheet.png`（結晶と隕石の絵柄の基準）を添付してください。

## 並び（左上から右へ、6個ずつ3段。最後の段は5個）

| # | キャラ | 弾の見た目 |
| --- | --- | --- |
| 1 | 錬金術師 | 泡立つ緑の毒の小瓶 |
| 2 | 銃士 | 青白く光る細長い魔力の弾丸 |
| 3 | カイエン（紅蓮の剣士） | 燃えさかる大きな火の玉 |
| 4 | ガルド（竜血の戦士） | 赤い竜の頭の形の炎の弾 |
| 5 | リーフェ（森の射手） | 若葉と風の渦をまとった緑の矢 |
| 6 | ノクト（影弓の狩人） | 黒い影と紫のもやの矢 |
| 7 | ヴェスパー（宵闇の魔導士） | 渦を巻く紫の闇の球 |
| 8 | フリージア（氷雪の魔女） | とがった青い氷の結晶 |
| 9 | ミアズマ（毒煙の錬金術師） | 緑の毒煙のかたまり（どくろの模様が少し浮かぶ） |
| 10 | グレイヴ（黒鉄の銃士） | 黒鉄の徹甲弾（先が赤く熱い） |
| 11 | ミャオ（猫耳の双剣士） | 白い猫の爪あとの形の三日月の刃 |
| 12 | サクヤ（桜花の巫女） | 桜の花の形の光の弾 |
| 13 | エルド（黄昏の司祭） | 橙と紫の黄昏色の光の球 |
| 14 | ボルカ（火薬師） | 導火線に火のついた小さな火薬樽 |
| 15 | リリィ（早撃ちの少女） | ピンクの弾丸と小さな星 |
| 16 | ピコ（軽業師） | 赤と黄色のしまのジャグリングの玉 |
| 17 | 影盾の騎士 | 紫に光る小さな盾の形の弾 |

## プロンプト

```
Game projectile sprite sheet, exactly the same glowing painterly fantasy style as the attached reference (the crystals and the meteor).
17 magical projectiles on a fully transparent background, arranged left to right in rows: 6 in the first row, 6 in the second row, 5 in the third row, evenly spaced with plenty of empty space between them.
Every projectile points to the RIGHT (flying to the right), is drawn at the same size (about 120 pixels wide), has a bright core and a soft glow, and has bold simple shapes that stay readable when shrunk to 24 pixels. No motion trails or tails behind them.
In order:
1) a small bubbling green poison flask
2) a slim pale-blue glowing magic bullet
3) a large blazing fireball
4) a red fire bullet shaped like a dragon head
5) a green arrow wrapped in young leaves and a swirl of wind
6) a black shadow arrow with violet mist
7) a swirling violet orb of darkness
8) a sharp pointed blue ice crystal
9) a clump of green poison smoke with a faint skull shape
10) a black iron armor-piercing bullet with a red-hot tip
11) a white crescent-shaped blade like a cat's claw mark
12) a glowing pink cherry blossom flower
13) an orange and purple twilight-colored light orb
14) a tiny powder keg with a lit fuse
15) a pink bullet with a few small stars
16) a red and yellow striped juggling ball
17) a small glowing purple shield-shaped bullet
No text, no numbers, no labels, no frames.
```

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 背景が透明にならない | `The background must be fully transparent, no white or black fill.` |
| 数や並びがずれる | `Exactly 17 objects: 6, 6 and 5 in three rows, in the listed order.` |
| 向きがばらばら | `All projectiles face right.` |
| 尾が描かれる | `No trails, no tails, only the projectile itself.` |

17個そろわなくても、届いた分から使います（無い弾は、色を変えた今の弾のまま）。
