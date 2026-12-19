# ストーリーの専用キャラ（仲間版）の戦闘のドット絵プロンプト（DECISIONS 479）

バルドとオルガは立ち絵（`public/portraits/story_baldo.webp`・`story_olga.webp`）しか無いので、仲間にするには戦闘のドット絵（6行のシート）が要ります。
各キャラの枠の中の文を丸ごとコピーして貼るだけで使えます。ザカール・ドラクスは敵の絵をそのまま使うので要りません。

## 毎回添付する参照画像（3枚）

1. そのキャラの立ち絵：バルドは `art/source/portraits/story/baldo.png`、オルガは `art/source/portraits/story/olga.png` …顔・服・持ち物の基準
2. `art/source/drax_v1.png`（竜狩り ドラクス）…いちばん新しいシート。6行の並び・コマの間隔・絵柄の基準
3. 女性のオルガは `art/source/flower_fairy_v2.png`、男性のバルドは `art/source/storm_dragoon_v6.png` …線・塗りの基準

## シートの並び（全員共通・プロンプトに書いてあります）

| 行 | 動き | コマ |
| --- | --- | --- |
| 1 | 待機（呼吸） | 3 |
| 2 | 歩き | 6 |
| 3 | 構え（ため） | 4 |
| 4 | 攻撃 | 7 |
| 5 | 被弾 | 4 |
| 6 | 倒れる | 6 |

---

## 騎士 SR　門番の騎士 バルド　→ `baldo`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached sprite sheet references.
Chibi character, 2.5 heads tall, about 150 pixels tall, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: the same man as the attached portrait. A weathered middle-aged knight with short brown hair, a short beard and a kind tired smile, no helmet, worn silver plate armor with torn edges, a dark red cape in tatters, a large navy blue kite shield with a gold cross, a long straight sword.
Facing right. Fully transparent background. No text, no glow, no aura, no shadow mist, no magic effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, shield held in front, sword lowered)
2) 6 frames walk cycle (heavy steady steps, shield forward)
3) 4 frames ready pose: raising the sword back over the shoulder, shield braced
4) 7 frames attack: throwing the sword forward like a spear in a strong overhand motion, then drawing a spare sword and returning to ready pose
5) 4 frames hurt (flinching backward behind the shield)
6) 6 frames defeat (staggering, kneeling on one knee leaning on the shield, falling, lying on the ground)
```

## 魔法使い SSR　門の研究者 オルガ　→ `olga`

```
16-bit pixel art sprite sheet for a 2D fantasy game, exactly the same art style, proportions, outline and shading as the attached sprite sheet references.
Chibi character, 2.5 heads tall, about 150 pixels tall, big gentle eyes, face clearly visible, dark purple-black 1-pixel outline, light from the upper left, 2-3 shading tones, medium saturation.
Character: the same woman as the attached portrait. A calm elegant sorceress with long wavy silver hair, a deep green and cream robe with gold trim, a small leather book pouch at the belt, a tall wooden staff topped with a violet crystal.
Facing right. Fully transparent background. No text, no glow, no aura, no magic circles, no spell effects, no motion trails. Frames evenly spaced with empty space between them, feet on the same baseline in every frame.
6 rows:
1) 3 frames idle (subtle breathing, staff held upright)
2) 6 frames walk cycle
3) 4 frames ready pose: raising the staff and holding the other palm open forward
4) 7 frames attack: thrusting the staff forward to cast a spell, then back to ready pose
5) 4 frames hurt (flinching backward)
6) 6 frames defeat (staggering, kneeling, falling, lying on the ground)
```
