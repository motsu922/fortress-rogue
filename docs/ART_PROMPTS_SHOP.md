# ショップの画像：生成プロンプト（そのまま貼り付け用）

今のショップ（DECISIONS 182）は、素材（経験の書・強化石・輝石）や装備の絵はあるものを使っている。ダイヤの4商品はすべて同じダイヤの絵で、背景はふつうの画面の空。
足りないのは次の9種類。**2026-12-04 に9種類とも届いて組み込み済み**（DECISIONS 183）。変換は `python3 tools/shop/convert_shop.py`（アイコンの黒い地を透明にする）。

| # | 画像 | 使う所 | ファイル名 | 形 | 必須度 |
| --- | --- | --- | --- | --- | --- |
| 1 | ショップの店内 | ショップの背景（上に暗い幕を敷く） | `art/source/shop/bg.png` | 横長 16:9 | ◎ |
| 2 | 店主 | 日替わりの画面の端に立つ・台詞 | `art/source/shop/keeper.png` | 縦長 3:4 | ○ |
| 3 | ダイヤの粒 | ダイヤ 120 の商品 | `art/source/shop/gems_1.png` | 正方形 | ◎ |
| 4 | ダイヤの小袋 | ダイヤ 650 の商品 | `art/source/shop/gems_2.png` | 正方形 | ◎ |
| 5 | ダイヤの宝箱 | ダイヤ 1400 の商品 | `art/source/shop/gems_3.png` | 正方形 | ◎ |
| 6 | ダイヤの山 | ダイヤ 3800 の商品 | `art/source/shop/gems_4.png` | 正方形 | ◎ |
| 7 | 広告の水晶玉 | 「広告を見る」の札・品ぞろえアップのボタン | `art/source/shop/ad.png` | 正方形 | ○ |
| 8 | 強化パックの包み | 強化パックの札（中身のアイコンの横） | `art/source/shop/pack.png` | 正方形 | △ |
| 9 | 金貨の袋 | 「金貨の袋」パック | `art/source/shop/coins.png` | 正方形 | △ |

参照画像：1・2 は一枚絵のシート（`art/source/portraits/` の送ってくれたもの）を1枚添付すると絵柄がそろう。3〜9 は今のダイヤのアイコン（`public/sprites/ui/cur_gems.png`）と経験の書（`public/sprites/items/book_m.png`）を添付すると、色と描き込みがそろう。

## うまくいかないとき（最後に1行足す）

| 症状 | 足す文 |
| --- | --- |
| 文字・値札が入る | `Absolutely no text, letters, numbers, price tags, logos or watermarks.` |
| アイコンに枠や地面が付く | `Only the object on a pure flat black background, no frame, no ground, no shadow plate.` |
| 4つのダイヤの大きさの差が分からない | `The amount of gems must clearly look larger than a small handful.`（4番以降に） |
| 店主が小さい | `Waist-up portrait, the character fills most of the frame.` |

---

## 1. ショップの店内

```
High-quality anime fantasy background art, wide horizontal 16:9 composition. Smooth painted anime style, soft cel shading, warm atmospheric lighting. Not pixel art.
Scene: the cozy interior of a magical merchant's shop at night in a fantasy town. Wooden shelves full of glowing potion bottles, old spell books, rolled scrolls and small treasure chests; a big wooden counter in the center with a brass scale and a glowing blue crystal ball on it; hanging lanterns giving warm orange light; a few floating blue gems sparkling in the air; purple velvet curtains on both sides; a round window showing a starry purple night sky.
Mood: inviting, mysterious, dark purple and warm gold color palette.
No people. The center of the image is calm and slightly dark so menus can be placed over it.
Absolutely no text, letters, signs with writing, logos or watermarks.
```

## 2. 店主

```
High-quality anime fantasy character art, vertical 3:4 composition, waist-up. Smooth painted anime style, soft cel shading, clean line art. Not pixel art.
Character: a cheerful young fox-eared merchant girl with fluffy orange hair and a big fox tail, golden eyes, a mischievous smile, wearing a dark purple merchant coat with gold buttons and trim, a small round monocle, a leather satchel full of scrolls; she holds up a shining blue diamond between two fingers and winks at the viewer.
Background: plain flat black.
No text, no logo, no watermark, no frame.
```

## 3〜6. ダイヤ（4段階）

4枚とも同じ書き出し（共通）の後に、それぞれの「Item:」行を続ける。

共通：
```
A single game item icon on a plain black background, centered, square 1:1. Smooth painted fantasy game icon style with clean edges, bright cyan-blue faceted diamonds with white highlights and small sparkles. Not pixel art.
```

3. ダイヤの粒（いちばん少ない）
```
Item: a small handful of three or four little cyan-blue cut diamonds lying together, a couple of tiny sparkles.
No text, no logo, no watermark, no frame.
```

4. ダイヤの小袋
```
Item: a small brown leather drawstring pouch, open at the top and overflowing with cyan-blue cut diamonds, a few diamonds spilled in front of it, soft blue glow.
No text, no logo, no watermark, no frame.
```

5. ダイヤの宝箱
```
Item: an open wooden treasure chest with gold metal bands, filled to the brim with glowing cyan-blue cut diamonds, light shining up out of the chest, many sparkles.
No text, no logo, no watermark, no frame.
```

6. ダイヤの山（いちばん多い）
```
Item: a huge heap of countless glowing cyan-blue cut diamonds piled into a small mountain, with one giant diamond on the top, strong blue glow and radiant light rays, many sparkles. It must look much more valuable than a treasure chest.
No text, no logo, no watermark, no frame.
```

## 7. 広告の水晶玉

```
A single game item icon on a plain black background, centered, square 1:1. Smooth painted fantasy game icon style with clean edges. Not pixel art.
Item: a magical crystal ball on a small golden stand, inside it a glowing orange play-button-like triangle made of swirling light, orange and purple magical glow, a few sparkles around it.
No text, no logo, no watermark, no frame.
```

## 8. 強化パックの包み

```
A single game item icon on a plain black background, centered, square 1:1. Smooth painted fantasy game icon style with clean edges. Not pixel art.
Item: a bundle wrapped in dark purple cloth tied with a gold ribbon and a bow, a small golden star charm hanging from the ribbon, soft golden glow, a few sparkles.
No text, no logo, no watermark, no frame.
```

## 9. 金貨の袋

```
A single game item icon on a plain black background, centered, square 1:1. Smooth painted fantasy game icon style with clean edges. Not pixel art.
Item: a fat brown burlap money sack tied with a rope, overflowing with shiny gold coins, several gold coins spilled in front of it, warm golden glow.
No text, no logo, no watermark, no frame.
```
