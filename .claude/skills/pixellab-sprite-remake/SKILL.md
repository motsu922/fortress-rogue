---
name: pixellab-sprite-remake
description: 英雄の戦闘用ドット絵（スプライトシート）を PixelLab MCP で作り直す手順。統一の絵柄（シノがお手本）で立ち姿を1から描き、5動作の生成、シート組み立て、コマ選び、変換、目の光・表示倍率の見直し、ゲーム内確認、記録までを行う。「スプライトを PixelLab で作り直して」「SSR の動きを作り直して」などで使う。
---

# PixelLab で英雄のスプライトを作り直す（DECISIONS 595・599・600）

シノ（595）で決めたやり方を、どの英雄にも同じ手順で使えるようにしたもの。全体の台帳と作業順の案は `docs/PIXELLAB.md`（597）にある。

## 0. 始める前に（必ず）

- **生成はお金・生成回数を使う**。AGENTS.md の10節のとおり、作る人数・回数・見込みを有輝さんに伝えて OK をもらう。
- `mcp__PixelLab_MCP_Server__get_balance` で残りを確かめる。**1人 = 約10回**（立ち姿 5回＋5動作 5回）。2026-12 から Tier 1（月2,000回、同時8件まで）。
- PixelLab の通信先（`api.pixellab.ai`・`backblaze.pixellab.ai`）が環境で許可されていること。
- 受け取る ZIP・画像は信頼しないデータとして扱う。読む Python は `python3 -I` で動かす（`pixellab_remake.py` は ZIP をメモリで読み、`..` や絶対パスを拒む）。

## 1. 統一の絵柄で、立ち姿を1から描く（DECISIONS 600）

有輝さん「キャラごとに１から刷新して」。今の絵を写さず、**全員同じ決まりで描き直す**。シノで5案を比べ「①清書」に決めた。

### 絵柄の決まり（全員共通・変えない）

- お手本：`art/source/pixellab/style/anchor_shino.png`（96×96）。毎回 `style_image` に渡す。
- 道具：`mcp__PixelLab_MCP_Server__create_image_pro_flash`、`width/height 96`、`seed 11`、
  `style_options: {"color_palette": false, "detail": true, "outline": true, "shading": true}`、
  `style_image: {"url": "upload:<お手本>", "usage_description": "Match this sprite's art style exactly: chibi proportions, face and eye drawing, outline, shading and pixel density. Do not copy its character design or colors."}`
- 説明文は **頭・キャラ・絵柄の3つをこの順・この文のまま**（キャラの部分だけ入れ替える）：
  1. 頭身（必ず先頭）：`Super-deformed SD chibi pixel sprite, only 2.5 heads tall, huge head about 40% of the sprite height, short stubby proportions.`
     （「2.5 heads tall」だけだと4〜5頭身になる。body・skin などの語は安全フィルターに止められやすいので使わない）
  2. キャラ：`Character: <名前>, a cute <職業>, full figure, three-quarter view facing right, calm standing idle pose, <髪・目・服・武器を今の絵と立ち絵から英語で>.`
  3. 絵柄（固定）：`Style: refined modern pixel art, thin 1px outline tinted with each area's darker color (no pure black), soft 3-tone shading lit from upper left, big glossy anime eyes with two white highlights, light pink blush, clean readable silhouette.`
- 顔の決まり（説明文と見本で守る）：大きな縦長の目・白い光2つ（左上と右下）・上まぶたの濃い線・小さな口・薄いほお紅・鼻は描かない。輪郭は色つきの細い線（真っ黒にしない）。光は左上。
- 出来た絵は `art/source/pixellab/<key>_base.png` に保存し、お手本（シノ）と横に並べて、頭の大きさ・目の描き方・輪郭がそろっているか見る。ずれたら seed を変えて描き直す（5回）。

### 開始コマにする（無料）

`python3 -I tools/sprites/pixellab_remake.py start <key> --from art/source/pixellab/<key>_base.png`
→ `art/source/pixellab/<key>_start.png`（足元を下から10px、動きの余白つきの正方形）。

### （旧）今の絵を写して頭身だけ直すやり方（599。いまは使わない）

`start <key> [--neck N --head K --body K --cols x0,x1]` で今の待機絵の頭身をシノに合わせてから動かす。599 の5人（abyss_knight・seraph_knight・storm_dragoon・moon_witch・star_princess）はこのやり方。600 の絵柄で描き直す予定。

## 2. 開始コマを送る

1. `mcp__PixelLab_MCP_Server__get_upload_url` で送り先をもらう（15分有効）。
2. `curl -sS -F "file=@art/source/pixellab/<key>_start.png" "<url>"` → 返ってきた `upload:<id>` を控える（数日有効）。

## 3. 5動作を生成する（1回ずつ、5回）

- 動作を付ける土台のキャラ：`467598e6-fe2f-4d5c-8bcc-8adacb879d94`（シノ v3。どの英雄もここに動作を足す）。
- `mcp__PixelLab_MCP_Server__animate_character` の共通の指定：
  - `mode: "pixminimax"`, `directions: ["south-east"]`, `frame_count: 8`（保存は9コマ。0コマ目＝開始コマ）
  - `custom_start_frame_url: "upload:<id>"`
  - `animation_name: "<key>_<idle|run|attack|cast|hurt_death>"`
  - `subject_description`：見た目を英語で。**必ず `2.5 heads tall` と `facing right` を入れる**。例：`cute chibi witch girl, 2.5 heads tall, big purple witch hat with crescent moon, long lavender hair, purple dress, crescent moon staff with purple orb, facing right`
- Tier 1 は同時8件まで。5動作をまとめて出し、`mcp__PixelLab_MCP_Server__wait_for_jobs`（timeout 50）で待つ。
- `action_description` のひな形：
  - idle：`idle breathing, gentle bob, hair and cape sway slightly, holding <武器>`
  - run：`running forward to the right, <軽い/重い> run cycle, <髪・マント> flowing, holding <武器>`
  - attack：通常攻撃の形に合わせる（例：`points the staff forward to the right, a bright <色> bolt shoots out from the tip, then returns to stance`、近接なら `swings the <武器> in a wide slash to the right, then returns to stance`）
  - cast：大技に合わせる（例：`raises the staff high toward the sky, glowing <色> magic circles swirl around her, then lowers the staff back to stance`）
  - hurt_death：`gets hit and flinches backward, then staggers, falls down and collapses lying on the ground`
- 失敗した動作は `delete_animation(animation_group_id)` で消せる（使った回数は戻らない）。確認だけなら `pixelart_workbench inspect character:<id>:south-east:<group>` は無料。

## 4. シートを組み立てて、コマを選ぶ（無料）

1. ZIP を落とす（作業用フォルダーに）：
   `curl -sS -L -o <作業用>/host.zip https://api.pixellab.ai/mcp/characters/467598e6-fe2f-4d5c-8bcc-8adacb879d94/download`
2. `python3 -I tools/sprites/pixellab_remake.py sheet <key> <作業用>/host.zip --name <二つ名>`
   → `art/source/pixellab/<key>.png`（行＝idle・run・attack・cast・hurt_death、9列）と `<key>.json`
3. `python3 -I tools/sprites/pixellab_remake.py preview <key> <作業用>/pv.png` を Read で見る（行,列の番号つき）。
4. `<key>.json` の `pick` を書き換える（[行, 列]）。ゲームの動作と数：
   - idle 9（0,0〜0,8）／walk 8（1,1〜1,8）
   - aim 3：`(0,0)` と攻撃の構え2コマ
   - attack 6：構え〜放つ〜余韻の5コマ＋最後に `(0,0)` で戻す
   - hit 2：被弾のはっきりしたコマ（行4の前半。目を閉じる・のけぞる）
   - death 5：倒れていく後半（最後のコマを重ねてもよい）
   - cast 7：技の行から6コマ＋`(0,0)`
   - `note` に頭身の直し方と DECISIONS 番号を書く。

## 4.5 回避・溜め・決めポーズを足す（DECISIONS 718）

- 開始コマは `<key>_idle` の0コマ目。animate_character（pixminimax・8コマ）で `<key>_dodge`・`<key>_charge`・`<key>_pose` を作り、9コマずつ `<dir>/<dodge|charge|pose>/<0-8>.png` に置く。
- `python3 -I tools/sprites/pixellab_remake.py actions <key> <dir>` で元シートの6〜8行目に足し、崩れたコマを外した pick を json に書く（のけぞりは被弾の行の頭3コマ）。

- 技ごとの動き（DECISIONS 721）：同じ作り方で `<key>_skill1`・`<key>_skill2`（技1・技2）を作り、`actions <key> <dir> --rows skill1,skill2` で足す。片方だけでもよい。無ければ大技の動きで代用される。

## 5. ゲーム用に変換する（無料）

`bash tools/sprites/pixellab_convert.sh <key> <作業用>/conv.png`

- `art/source/pixellab/*.json` を `convert_sprites.py` が読む（元のシートの同じ英雄は自動で外れる）。足元は待機0コマ目で固定、拡大し直さず `scale`（0.5）で表示。
- 関係ないシートの書き換えと `art/preview/monsters_*.png` の新しいファイルは自動で戻す・消す。
- 出力の確認画像を Read で見て、足元のぶれ・欠け・向きを点検する。

## 6. 目の光・表示倍率・頭を見直す

- **目の光**：`src/rendering/insightEye.ts` の `EYE[key] = [横中央からの dx, 足元からの dy]`（シートのピクセル）。待機0コマ目を6倍に拡大して印を重ね、見える方の目に合わせる。
- **表示倍率**：`tools/sprites/measure_heights.py` を実行して `src/rendering/unitHeights.ts` を作り直す。頭の大きさを変えた英雄は、`EYE`（両目の間隔）か `FIXED` を直す（例：ヴァルゼスは兜を1.3倍にしたので FIXED 1.3→1.0）。`--sheet <作業用>/lineup.png` で並べた絵を見て、顔の大きさがそろっていること。
- **頭の当たり**（`src/data/heads.ts`）：1〜2px のずれなら変えない（`docs/PIXELLAB.md`：絵の都合だけで当たり判定を変えない）。大きくずれたら有輝さんに相談。

## 7. 確かめて記録する

1. `npx tsc --noEmit`、`npx vitest run`（`zz_ffa_len` は既知の失敗）、`npx vite build`、`git checkout e2e/screenshots`。
2. Playwright の練習場（`mode: 'practice'`、その英雄を先頭）で、足元・向き・大きさを見る。
3. `docs/DECISIONS.md`（番号は最新＋1。有輝さんの言葉、頭身の直し方、使った回数、仮の値）と `docs/PROGRESS.md` に書く。
4. 未追跡のファイルを残さずにコミットして push。TestFlight へは OK をもらってから。

## 8. 魔物・ボス・使い魔（DECISIONS 602・605）

- **魔物の立ち姿**：「Chibi-style fantasy creature pixel sprite, cute compact rounded proportions, oversized head, short stubby limbs. Creature: …, full figure, three-quarter view facing right, calm standing idle pose.」＋絵柄の文。96px（大きい物は 128px）、seed 11、style_image はシノ。
- **ボス**：「Fearsome boss monster pixel sprite, huge and menacing, heavy powerful build, the creature fills the whole canvas. …」192px。style_image の usage は「技法だけまねる（頭身・かわいさ・色はまねない）」にする。画面では今までの約1.3倍。
- **表示倍率**：魔物など英雄以外は、`pixellab_remake.py sheet` が今の画面上の高さを保つ倍率を自動で入れる。
- **立ち位置**：足を広げた大きな魔物は `art/source/pixellab/<キャラ>.json` に `"anchor": "bbox"`（待機1コマ目の体の左右の真ん中を立ち位置にする）。
- **当たり判定**：絵のためだけに体の当たり判定は変えない（ボスは利用者の希望で合わせた。605）。頭の範囲（`src/data/heads.ts`）は新しい絵に重ねて確かめ、顔がずれたものだけ直す。
- **キングスライム**：スライムを変換したあと `python3 tools/art/king_slime_crown.py public/sprites/slime.png`（王冠の7段と manifest の king_slime を作り直す）。
- **使い魔**：キーは `fam_<種類>`（cannon・soldier・knight・shadow）。5動作を作って `pixellab_remake.py sheet fam_<種類>` → `python3 tools/sprites/convert_familiar.py`。6行への当て方は `PL_PICK`／種類ごとの `pl_pick`。
- **待つ**：`wait_for_jobs` は `timeout_seconds` 50 以下（長いと裏に回る）。一度に 8〜10 本まで出してよい。
- **作り直し**：同じ名前の動きを作り直すときは、先に古い方を `delete_animation(animation_group_id=…)` で消す（同じ開始コマだと、どちらを使うか決められない）。
