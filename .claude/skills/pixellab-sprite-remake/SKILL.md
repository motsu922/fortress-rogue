---
name: pixellab-sprite-remake
description: 英雄の戦闘用ドット絵（スプライトシート）を PixelLab MCP で作り直す手順。シノの頭身に合わせた開始コマ作り、5動作の生成、シート組み立て、コマ選び、変換、目の光・表示倍率の見直し、ゲーム内確認、記録までを行う。「スプライトを PixelLab で作り直して」「SSR の動きを作り直して」などで使う。
---

# PixelLab で英雄のスプライトを作り直す（DECISIONS 595・599）

シノ（595）で決めたやり方を、どの英雄にも同じ手順で使えるようにしたもの。全体の台帳と作業順の案は `docs/PIXELLAB.md`（597）にある。

## 0. 始める前に（必ず）

- **生成はお金・生成回数を使う**。AGENTS.md の10節のとおり、作る人数・回数・見込みを有輝さんに伝えて OK をもらう。無料の範囲で、と言われたらその範囲だけ。
- `mcp__PixelLab_MCP_Server__get_balance` で残りを確かめる。**1人 = 5回**（待機・走り・攻撃・技・被弾と倒れ）。足りない人は始めない（途中で止まるとシートが作れない）。
- 試用プランは合計40回、さらに1日5回ずつ（最大20回まで）補充される。
- PixelLab の通信先（`api.pixellab.ai`・`backblaze.pixellab.ai`）が環境で許可されていること。
- 受け取る ZIP は信頼しないデータとして扱う。読む Python は `python3 -I` で動かす（`pixellab_remake.py` は ZIP をメモリで読み、`..` や絶対パスを拒む）。

## 1. 頭身をシノに合わせた開始コマを作る（無料）

元の絵は英雄ごとに頭身がばらばら。**シノ（頭の高さ約28px、全身÷頭 ≒ 2.25）を基準に毎回直してから**生成する。

1. 今の待機1コマ目で、頭のてっぺん〜あご（帽子・兜の飾りは除く）と全身の高さを測る。
2. `python3 -I tools/sprites/pixellab_remake.py start <key> [--neck N --head K --body K --cols x0,x1]`
   - `--neck`：余白を除いた待機絵での、あごの行。
   - `--head`：頭の倍率（頭が小さすぎるとき。EPX で2倍→最近傍で縮小）。`--cols` で肩当てなど頭の列の外を除く。
   - `--body`：あごより下の縦の倍率（頭でっかちなとき）。
   - 出力：`art/source/pixellab/<key>_start.png`
3. 並べて確かめる：シノの `shino_start.png` と横に並べ、頭の大きさと全身の比率が近いこと。

これまでの例（599）：

| 英雄 | 元 | 直し方 |
| --- | --- | --- |
| abyss_knight | 約3.0頭身（兜が小さい） | `--neck 31 --cols 18,62 --head 1.3 --body 0.9` |
| seraph_knight | 約2.25 | そのまま |
| storm_dragoon | 約2.07 | `--neck 40 --body 1.12` |
| moon_witch | 約2.0 | `--neck 48 --body 1.15` |
| star_princess | 約1.9 | `--neck 46 --body 1.22` |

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
- 同時に動かせる仕事は1つだけ。毎回 `mcp__PixelLab_MCP_Server__wait_for_jobs`（timeout 50）で待ってから次を出す。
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
