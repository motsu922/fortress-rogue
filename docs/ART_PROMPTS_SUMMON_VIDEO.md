# 召喚（ガチャ）の演出を動画にするための生成プロンプト（そのまま貼り付け用）

今の召喚の演出（DECISIONS 154・155）は、ドット絵の戦場でキャラが宝箱へ玉を投げ、宝箱が開いて結晶と光の柱が出る、という流れをコードで動かしています。これを**動画に置き換える**ためのプロンプトです（DECISIONS 422）。

## 動画の分け方

動画を「共通の導入」＋「レアリティごとの開封」に分けます。抽選はガチャ画面で済んでいるので、ゲームは結果に合わせて導入のあとにつなぐ動画を選ぶだけです。キャラの姿は動画に入れません（結果のカードはこれまでどおりゲームが一枚絵で出す）。

| # | 動画 | 長さ | いつ流す | ファイル名 | 必須度 |
| --- | --- | --- | --- | --- | --- |
| 1 | 共通の導入（宝箱に光の玉が飛び込み、揺れる） | 4秒 | 毎回 | `summon_intro.mp4` | ◎ |
| 2 | R の開封（青い光） | 3秒 | 最高が R | `summon_open_r.mp4` | ◎ |
| 3 | SR の開封（紫の光） | 3〜4秒 | 最高が SR | `summon_open_sr.mp4` | ◎ |
| 4 | SSR の開封（宝箱が金に変わり、虹と金の光） | 5〜6秒 | 最高が SSR | `summon_open_ssr.mp4` | ◎ |
| 5 | SSR の昇格（青く開きかけて、金に化ける） | 6秒 | SSR のとき ときどき（4の代わり） | `summon_open_ssr_promote.mp4` | ○ |
| 6 | SSR の特別：星が降る | 5秒 | SSR のとき ときどき（4の代わり） | `summon_open_ssr_meteor.mp4` | △ |
| 7 | SSR の特別：竜が舞う | 5秒 | 同上 | `summon_open_ssr_dragon.mp4` | △ |
| 8 | 待機のループ（玉を投げる前の祭壇） | 4秒・ループ | ガチャ画面の後ろ | `summon_idle_loop.mp4` | △ |

## 共通の決まり（どの動画も）

- **横長 16:9**（1280×720 以上。1920×1080 だと安心）、24〜30fps。
- **カメラは固定**。宝箱は画面の中央やや右、地面に置かれ、どの動画でも同じ大きさ・同じ位置。
- **文字・数字・ロゴ・人物を入れない**。
- 1の**最後のコマ**と、2〜7の**最初のコマ**は「宝箱が白い光に包まれた画面」にそろえる。これで、どの開封につないでも切れ目が見えない。
- 2〜7の最後は、光の柱が立ったまま少し落ち着いた画面で止める（そこへゲームが「タップで結果へ」を重ねる）。

## 絵柄について

動画の生成は、ドット絵だと崩れやすいです。**一枚絵（イラスト調）に合わせる**のをおすすめします。参照画像があれば、一枚絵のシート（`art/source/portraits/knights_v2.png` など）か、宝箱の画像（`art/source/summon/chest_normal.png`・`chest_ssr.png`）を「最初のコマ」や参照として添付してください。
ドット絵のままにしたい場合は、各プロンプトの最初の文を `16-bit pixel art animation, crisp pixels, limited palette, ...` に変えてください。

## うまくいかないとき（最後に1文足す）

| 症状 | 足す文 |
| --- | --- |
| カメラが動く | `Static locked-off camera, no zoom, no pan, no camera shake except where described.` |
| 文字や記号が出る | `Absolutely no text, letters, numbers, logos or UI anywhere.` |
| 人が出てくる | `No people, no characters, no hands, no creatures except where described.` |
| 宝箱の形が途中で変わる | `The chest keeps exactly the same shape, size and position for the whole clip.` |
| 色が濁る・暗すぎる | `Vivid saturated colors, bright glowing light, high contrast.` |

---

## 1. 共通の導入 → `summon_intro.mp4`（4秒）

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera.
A twilight summoning altar on a grassy hill under a deep purple starry sky, soft floating light motes. In the center-right of the frame stands a sturdy wooden treasure chest with dark iron bands and a brass lock, resting on a glowing magic circle carved into stone.
0-1s: calm scene, the magic circle glows faintly and slowly rotates.
1-2.5s: a bright glowing orb of light streaks in from the left side of the frame in a high arc, leaving a sparkling trail, and strikes the chest.
2.5-3.5s: the chest rattles and shakes, light leaks from the gaps of the lid, the magic circle flares brighter.
3.5-4s: the whole chest is engulfed in a blinding white flash that fills most of the frame.
No text, no people, no characters.
```

## 2. R の開封 → `summon_open_r.mp4`（3秒）

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera, same twilight summoning altar and the same wooden treasure chest in the center-right of the frame.
0-0.5s: starts from a blinding white flash around the chest that quickly fades.
0.5-1.5s: the chest lid flips open and a cool sky-blue glowing crystal shoots up out of it, spinning.
1.5-3s: the crystal hovers above the chest and a tall pillar of soft blue light rises from it into the sky, small blue sparkles drifting down. The scene settles and holds.
Calm, gentle mood. No text, no people, no characters.
```

## 3. SR の開封 → `summon_open_sr.mp4`（3〜4秒）

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera, same twilight summoning altar and the same wooden treasure chest in the center-right of the frame.
0-0.5s: starts from a blinding white flash around the chest that quickly fades.
0.5-1.5s: the chest bursts open with a strong gust, and a radiant violet-magenta crystal shoots up, trailing purple sparks.
1.5-3.5s: the crystal hovers above the chest and a bright pillar of purple light erupts into the sky, a ring of purple energy expands across the ground, glittering purple and silver particles swirl around the pillar. The scene settles and holds.
Exciting, magical mood, noticeably more intense than a normal summon. No text, no people, no characters.
```

## 4. SSR の開封 → `summon_open_ssr.mp4`（5〜6秒）

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera except a brief screen shake, same twilight summoning altar in the center-right of the frame.
0-0.5s: starts from a blinding white flash around the chest.
0.5-2s: the flash fades to reveal that the wooden chest has transformed into a luxurious royal treasure chest of polished gold with red velvet panels and large ruby and sapphire gems; golden light rays radiate from behind it, the sky darkens dramatically.
2-3s: the golden chest blasts open with a brief screen shake, and a brilliant gold crystal rockets upward.
3-6s: a massive pillar of golden light with rainbow edges erupts into the sky, the clouds part in a circle, a shimmering rainbow arc forms, golden sparkles and glittering light rain down across the whole scene. The scene settles into a glorious glowing hold.
Epic, triumphant, celebratory mood, the most spectacular result. No text, no people, no characters.
```

## 5. SSR の昇格（ときどき）→ `summon_open_ssr_promote.mp4`（6秒）

いったん R のように見せてから化ける「確定の昇格」です。

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera except a brief screen shake, same twilight summoning altar and the same wooden treasure chest in the center-right of the frame.
0-0.5s: starts from a blinding white flash around the chest that fades.
0.5-2s: the chest lid begins to open and soft blue light leaks out, it looks like an ordinary summon.
2-2.5s: suddenly the chest slams shut, everything freezes for a beat, then golden cracks of light split across the chest.
2.5-3.5s: the wooden chest shatters its shell and transforms into a luxurious gold treasure chest with red velvet and large gems, with a burst of golden light and a brief screen shake.
3.5-6s: the golden chest blasts open, a brilliant gold crystal rockets up, a massive pillar of golden light with rainbow edges erupts into the sky, golden sparkles rain down. The scene settles into a glorious glowing hold.
Surprise twist, then epic and triumphant. No text, no people, no characters.
```

## 6. SSR の特別：星が降る → `summon_open_ssr_meteor.mp4`（5秒）

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera except a brief screen shake, same twilight summoning altar in the center-right of the frame.
0-0.5s: starts from a blinding white flash around the chest.
0.5-2s: the flash fades to reveal a luxurious gold treasure chest with red velvet and large gems; the night sky fills with countless shooting stars streaking diagonally.
2-3s: one huge blazing golden meteor falls from the upper left and strikes the chest with a brief screen shake and a shockwave of light.
3-5s: the chest bursts open and a massive pillar of golden light with rainbow edges erupts upward, stardust and golden sparkles rain down. The scene settles into a glowing hold.
Epic, cosmic mood. No text, no people, no characters.
```

## 7. SSR の特別：竜が舞う → `summon_open_ssr_dragon.mp4`（5秒）

```
High-quality anime fantasy game cutscene, painterly illustrated style, 16:9, static locked-off camera, same twilight summoning altar in the center-right of the frame.
0-0.5s: starts from a blinding white flash around the chest.
0.5-2s: the flash fades to reveal a luxurious gold treasure chest with red velvet and large gems; a long, graceful golden eastern-style dragon made of light emerges from the clouds and spirals around the scene.
2-3.5s: the light dragon circles the chest once and dives into it; the chest blasts open.
3.5-5s: a massive pillar of golden light with rainbow edges erupts upward, the dragon's light trail dissolves into golden sparkles that rain down. The scene settles into a glowing hold.
Majestic, legendary mood. No text, no people; the only creature is the glowing light dragon.
```

## 8. 待機のループ → `summon_idle_loop.mp4`（4秒・ループ）

```
High-quality anime fantasy game background animation, painterly illustrated style, 16:9, static locked-off camera, seamless loop where the last frame matches the first frame.
A twilight summoning altar on a grassy hill under a deep purple starry sky. In the center-right stands the wooden treasure chest with dark iron bands on a softly glowing magic circle carved into stone.
The magic circle slowly rotates and pulses, small light motes drift upward, stars twinkle, grass sways gently in the wind. Nothing else happens.
Calm and inviting. No text, no people, no characters.
```

---

## 届いたら

`art/source/summon/video/` に置いてください。組み込み（導入→開封の切り替え、スキップ、動画が無い・読めないときは今のコードの演出に戻す）はこちらでやります。
