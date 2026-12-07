# ストーリー画面の飾り絵（任意・DECISIONS 295）

今はコードだけで描いている（戦場の絵のサムネイル・金の縁・錠前・CLEAR の印など）。
下の絵が届けば差し替えると、もう一段豪華になる。なくても動く。

共通の指定（すべてのプロンプトの最後に付ける）：
> dark gothic fantasy mobile game UI, deep purple and antique gold palette, ornate filigree, crisp clean edges, front view, no text, no letters, isolated on pure black background, high detail, 2D game asset

| # | ファイル名 | 大きさ | プロンプト |
|---|---|---|---|
| 1 | `public/ui/stage_frame.png` | 700×400（透明の窓） | Ornate rectangular stage card frame, thin antique gold border with small amethyst gems at the four corners, delicate filigree along the top edge, the inside is completely empty and transparent window, slightly worn metal |
| 2 | `public/ui/stage_frame_boss.png` | 700×400（透明の窓） | Same ornate stage card frame but menacing: dark crimson and gold, small horned skull crest at top center, thorny filigree, ruby gems at the corners, empty transparent inside |
| 3 | `public/ui/stage_medallion.png` | 128×128 | Round heraldic medallion badge, gold rim with laurel engraving, deep purple enamel center left blank for a number, small star on top |
| 4 | `public/ui/stamp_clear.png` | 256×96 | Rubber-stamp style emblem, green-gold ink, rectangular double border, slightly rotated, worn ink texture, blank center for text |
| 5 | `public/ui/padlock.png` | 128×128 | Heavy ornate iron padlock with gold rivets and purple gem keyhole, gothic style |
| 6 | `public/ui/next_marker.png` | 160×96 | Golden arrow banner pointing down, small ribbon with sparkle, glowing, blank center for text |
| 7 | `public/ui/difficulty_badges.png` | 3 枚横並び 480×96 | Three small pill-shaped badges side by side: green emerald, amber topaz, red ruby, each with gold rim, blank center |
| 8 | `public/ui/reward_tile.png` | 280×264 | Square reward tile frame, gold border, soft radial glow in the empty center, little diamond ornaments in the corners |
| 9 | `public/ui/chapter_tab.png` | 700×112 | Long horizontal chapter tab plate, carved dark wood inlaid with gold trim, a small crest at each end, empty center for text |
| 10 | `public/ui/scene_window.png` | 900×480（透明の窓） | Wide ornate picture frame for a battlefield preview, gold frame with purple velvet inner edge and stone base where characters stand, transparent empty center |

届いたら：黒い背景を透明にして（tools の変換）、上のファイル名で置く。
