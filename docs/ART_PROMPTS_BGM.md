# BGM 生成プロンプト（アーチクロニクル）

今のBGM（public/audio/bgm_*.mp3 の8曲）を、ゲームの雰囲気に合わせて作り直すためのプロンプト。
Suno（v4 以降）を想定。

**組み込み済み（DECISIONS 204）**：adventure・kingdom・heroes・grass・desert・castle・arena・summon・win・lose。**まだ**：forest（黄昏の高原）・sky（浮遊島の遺跡）・lair（魔物の巣）。他の音楽生成AIでも、「スタイル」の英文をそのまま説明文として使える。

## ゲームの雰囲気（曲作りの前提）

- 明るい空と緑のドット絵の戦場、アニメ調の一枚絵、紫と金のゴシック調のメニュー。
- 弓・魔法・砲台で山なりに撃ち合う、ターン制の戦い。かわいいキャラと魔物。
- 目指す音：**16ビット時代のJRPGの旋律の分かりやすさ ＋ 生のオーケストラの厚み**。チップチューンそのものではなく、きれいな今風の音質。
- 戦闘の曲は1回の戦いで何度もループするので、**主旋律が覚えやすく、うるさすぎない**こと（効果音や声が聞こえる余白を残す）。

## Suno での作り方

- **Instrumental（歌なし）をオン**にする。
- 「Style of Music」に下の **スタイル** を貼る。末尾に **共通スタイル** を続ける。
- 「Exclude styles」（あれば）に **除外** を貼る。
- 長さは 1分半〜3分のままでよい。ループ位置はこちらで探して切る（終わりのフェードアウトや締めの音が入っても大丈夫）。
- 1曲につき2〜4回生成して、いちばん合うものを選ぶ。届けるのは WAV が一番よい（MP3 でも可）。ファイル名は下の **ID** にする（例：`bgm_grass.wav`）。

**共通スタイル**（どの曲も末尾に足す）

```
instrumental, no vocals, loopable, JRPG game soundtrack, 16-bit era melody with live orchestra, clean modern mix
```

**除外**

```
vocals, lyrics, rap, EDM drop, dubstep, lo-fi noise, vinyl crackle, long silence
```

---

## A. タイトル・メニュー（3曲を順番に鳴らす）

### A1. `adventure` 冒険の始まり（タイトル画面）

```
uplifting fantasy adventure main theme, heroic french horn and trumpet melody, soaring strings, galloping string ostinato, glockenspiel sparkle, marching snare, bright major key, 118 BPM, sunny morning, the start of a journey
```

### A2. `kingdom` 失われた王国（編成・地図・各メニュー）

```
gentle fantasy town theme, flute melody, acoustic guitar, harp arpeggios, pizzicato strings, soft hand percussion, cozy and relaxed, slightly nostalgic, 92 BPM, D major
```

### A3. `heroes` 英雄たち（結果・遠征の地図）

```
warm hopeful campfire theme, piano and strings, soft horn countermelody, light celesta, nostalgic and proud, gentle build, 84 BPM, F major
```

---

## B. 戦闘（背景の5種＋要塞＋ボス）

ステージとの割り当て（届いたらこの形に付け替える）：

| ID | 曲 | ステージ |
|---|---|---|
| `grass` | 昼の草原 | はじまりの草原・ゆるやかな丘・せせらぎの土手 |
| `desert` | 夕焼けの渓谷 | 夕焼けの渓谷・つり橋の峡谷 |
| `forest` | 黄昏の高原 | 黄昏の高原 |
| `castle` | 砦の攻防 | 断崖の要塞・段々の砦跡 |
| `sky`（新） | 浮遊島の遺跡 | 浮遊島の遺跡 |
| `lair`（新） | 魔物の巣 | 魔物の巣 |
| `arena` | ボス戦 | ボス戦すべて |

### B1. `grass` 昼の草原（最初の戦い。いちばん多く聴く曲）

```
bright energetic field battle theme, playful fiddle and piccolo melody, bouncy pizzicato bass, tambourine, light drum kit, brass stabs, cheerful but driving, 140 BPM, G major
```

### B2. `desert` 夕焼けの渓谷

```
sunset canyon battle theme, adventurous fantasy western flavor, nylon guitar strumming, solo trumpet melody, hand drums and castanets, sweeping strings, warm dusty and brave, 132 BPM, A minor
```

### B3. `forest` 黄昏の高原

```
twilight highland battle theme, celtic tin whistle lead, uilleann pipe color, driving string ostinato, frame drums, bittersweet and windy, minor to major lift in chorus, 128 BPM, E dorian
```

### B4. `castle` 砦の攻防

```
fortress siege battle theme, martial snare rolls, low brass melody, timpani hits, string runs, choir pads, determined and tense, heroic chorus, 136 BPM, C minor
```

### B5. `sky` 浮遊島の遺跡（新）

```
floating sky ruins battle theme, airy and mysterious, harp and celesta arpeggios, soaring violin melody, wind chimes, light syncopated drums, ancient and hopeful, 126 BPM, lydian mode
```

### B6. `lair` 魔物の巣（新）

```
monster lair battle theme, dark and tense, low cello ostinato, pipe organ, staccato brass stabs, tribal toms, eerie choir, menacing but catchy melody, 144 BPM, D minor
```

### B7. `arena` ボス戦

```
epic boss battle theme, full orchestra and choir, aggressive string runs, heavy timpani, rock drums and distorted guitar layer, heroic brass counter-melody, dramatic and urgent, 160 BPM, B minor
```

---

## C. 短い曲（任意。今はプログラムの音で鳴らしている）

Suno は短い曲が作りにくいので、長めに作ってもらい、こちらで頭の数秒を切り出す。

### C1. `win` 勝利

```
short victory fanfare, triumphant brass and timpani, bright strings flourish, major key, ends with a held chord, JRPG victory jingle
```

### C2. `lose` 敗北

```
short defeat jingle, slow solo piano and soft strings, melancholic but gentle, descending melody, ends quietly
```

### C3. `summon` 召喚の演出

```
magical summoning build-up, rising harp glissando, shimmering celesta, swelling choir and strings, crescendo into a bright revelation chord
```
