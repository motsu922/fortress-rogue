# ヒバナ（花火職人）の絵の作り直し（2026-12-20）

それまでのヒバナは、お蔵入りのカノン（大砲の姫）の絵を借りていた（DECISIONS 480）。有輝さん：「ヒバナの立ち絵とスプライトを作り直したい。花火師っぽい感じで」。祭りの花火職人の娘として作り直す。色は設定色（濃い紫・赤紫・橙・黄・桃）。

| 用途 | ファイル | 状況 |
| --- | --- | --- |
| 立ち絵 | `public/portraits/firework_maker.webp`（原画 `art/source/firework_maker_portrait_raw.png`） | 済み |
| ドット絵 | `public/sprites/firework_maker.png`（原画 `art/source/firework_maker_v1.png`） | 済み |

## ① 立ち絵

お手本：既存の立ち絵 1〜2 枚（sakura_miko・marionetta など）。

```
Premium Japanese fantasy gacha RPG character key art, vertical full-body portrait 3:4, isolated on true transparent background. Match the art style of the attached reference portraits: bright clean anime gacha illustration, crisp fine ink lines, glossy cel shading with soft painted gradients, warm rim light, vivid colors.
Original heroine HIBANA, the "Firework Artisan": a cheerful, energetic girl of about 16 from a family of festival fireworks makers, about 6.5 heads tall. Big bright amber-orange eyes, wide confident grin showing one small fang, a tiny soot smudge on her cheek. Short fluffy orange hair with a high spiky side ponytail that flares like a burst of sparks, a twisted magenta-and-white hachimaki headband tied at the side with long fluttering ends.
Outfit with bold readable color blocks in deep plum, magenta, orange and gold: a short festival happi coat in deep plum-purple, its back and sleeves printed with big orange and pink chrysanthemum-firework (kiku) patterns, sleeves rolled up and tied back with a gold tasuki cord; a white sarashi wrap and black fitted shorts; a wide magenta obi belt hung with three round firework shells (paper-wrapped spheres with fuses, in orange, pink and yellow) and a little brass match case; orange tabi socks and straw zori sandals with red straps; black fingerless gloves.
Prop: a LARGE firework launch tube carried on her right shoulder, made of thick bamboo bound with red-lacquered rope and gold bands, about as long as she is tall, with a painted flame-and-star pattern; smoke curls from its mouth. In her left hand she holds up a lit sparkler wand that spits golden sparks.
Pose: dynamic three-quarter view facing right, leaning back slightly with one foot raised, winking and pointing the tube upward-right; behind and above her a few small firework bursts (a pink peony burst, a gold willow trail) and drifting sparks, kept compact and close to her.
Frame the ENTIRE figure: hair tip, headband ends, the tube, both feet all inside the canvas, the figure fills about 90 percent of the height with slim transparent margins. No background scenery, no ground, no night sky, no text, no logo, no border.
```

## ② ドット絵シート（7行）

添付：1〜3 にレン・ミャオ・ルージュのシート（絵柄）、4 に①の立ち絵（デザイン）。

```
Style-transfer pixel sprite sheet. Use images 1, 2 and 3 as the EXACT art direction of the game (fine ornate JRPG pixel sprites, soft clustered shading with subtle highlights, delicate 1-pixel dark outlines, large expressive anime eyes, warm light, no thick outlines, no blur). Use image 4 ONLY as the character design reference and match its outfit and colors closely.
Single original character HIBANA, a cheerful firework artisan girl. Chibi about 2.5 heads tall with a big cute head like image 1, the same height as the characters in images 1-3. Big amber eyes, grin, face clearly visible.
Short fluffy orange hair with a spiky side ponytail, magenta-and-white twisted hachimaki headband with fluttering ends. Deep plum happi coat with big orange and pink firework-flower prints, gold tasuki cord, magenta obi with round firework shells in orange, pink and yellow, black shorts, orange tabi and straw sandals.
Prop: a large bamboo firework launch tube with red rope bindings and gold bands, carried on her right shoulder and pointing forward-up to the RIGHT, clearly readable in every frame.
All frames same scale, side view facing RIGHT, feet on the same baseline. Every sprite isolated with transparent margin around hair, headband, coat and tube, nothing touching. No text, scenery, cell borders, floor or shadows. Only tiny effects allowed where listed. True transparent alpha background.
Layout: EXACTLY 7 rows on a regular invisible grid, frames left to right:
Row 1 (4 frames): idle, bouncing lightly on her toes, tube resting on her shoulder, headband ends fluttering.
Row 2 (6 frames): energetic skipping walk cycle to the RIGHT.
Row 3 (4 frames): ready pose, lowering the tube to aim forward-up, lighting the fuse with a small match, tiny spark at the fuse.
Row 4 (7 frames): attack, the tube kicks back with recoil, a small puff of smoke at the mouth, she leans back laughing, then returns to ready.
Row 5 (2 frames): hurt, flinching backward with eyes shut, hair and headband frazzled.
Row 6 (5 frames): defeat, stumbling, sitting down, falling back, lying down with the tube rolled away and swirly eyes.
Row 7 (4 frames): special, tossing a round firework shell high with one hand while holding a sparkling wand, cheering with a big smile.
Precise grid, consistent size and alignment.
```

## ヒバナ「夜空の千輪」のスキルアイコン

2026-12-21、内蔵の画像生成で1枚を新規生成。ゲーム用は [icon_night_fireworks.webp](../public/sprites/icons/icon_night_fireworks.webp)（192×192、四隅は透過）。既存の「打ち上げ玉」「大玉スターマイン」と並べて使う。ElevenLabsのクレジット消費はなし。

### 生成時の指示

新規のゲーム素材を1枚だけ生成してください。日本製ファンタジー射撃RPG『ウィンクルクロニクル』の花火職人ヒバナの最上位スキル『夜空の千輪』の正方形アイコン。既存の打ち上げ玉と大玉スターマインに並ぶ第3のアイコン。正面から見た、四隅を斜めに切り落とした正方形の、太くきらきら輝く面取り純金の二重フレーム。上下辺の中央に小さなひし形の金の飾り。フレームは上下左右の画像の端に接するほど大きく、全体の96%以上を占める。フレーム外の四隅だけ完全透明、フレーム内部は不透明。深い濃紺から紫の夜空の中央上に大きく開いた豪華な和の菊花火を描き、まばゆい白金の芯から紅と金色の太い火花が球状に広がる。手前の下半分に、大きな金色の四芒星を先頭とする流星が3本、画面右上から左下へ斜めに長い光の尾を引いて降り注ぐ。遠景に小さい青緑色の花火ひとつ。明暗くっきり、ハイライトの効いた手描きの彩色、厚塗りの宝石のようなレアスキルの絵。小さいスマホ上で技の主題である花火と降る星が映える大胆なシルエットと太い線。文字、ロゴ、数字、人物、建物、地面、余分な外枠、影、余白は無し。
