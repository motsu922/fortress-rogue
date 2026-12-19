"""
スライムの絵の各コマの頭に王冠を描き足して、キングスライムのコマを作る（DECISIONS 482）。
公開先のファイル数の上限（DECISIONS 374）があるので、別のファイルにせず、スライムの絵の下に7段を足す。
  python3 tools/art/king_slime_crown.py public/sprites/slime.png
もとのスライムの7段だけを読み（下に足した段は読み直さない）、上7段＝スライム・下7段＝キングスライムで書き戻す。
manifest.json の king_slime は行番号を +7 した animations を持つ。
"""
import sys
import numpy as np
from PIL import Image

src = sys.argv[1]
FW, FH = 72, 56
ROWS = 7
im = Image.open(src).convert('RGBA')
base = np.array(im)[: ROWS * FH].copy()
a = base.copy()
K = (34, 18, 10, 255)
Y = (246, 196, 64, 255)
D = (184, 122, 28, 255)
H = (255, 244, 170, 255)
R = (228, 56, 80, 255)
B = (90, 170, 255, 255)
# 王冠（13×10）。. は透明
PAT = [
    "...K.....K.....K...",
    "..KHK...KHK...KHK..",
    "..KYK...KYK...KYK..",
    "..KYYK.KYYYK.KYYK..",
    ".KYYYYKYYYYYKYYYYK.",
    ".KYYYYYYYYYYYYYYYK.",
    ".KHHHHHHHHHHHHHHHK.",
    ".KYRRYYYYBBYYYYRRK.",
    ".KYRRYYYYBBYYYYRRK.",
    ".KDDDDDDDDDDDDDDDK.",
    "..KKKKKKKKKKKKKKK..",
]
COL = {'K': K, 'Y': Y, 'D': D, 'H': H, 'R': R, 'B': B}
cw, ch = len(PAT[0]), len(PAT)
rows, cols = a.shape[0] // FH, a.shape[1] // FW
for r in range(rows):
    for c in range(cols):
        fr = a[r * FH:(r + 1) * FH, c * FW:(c + 1) * FW]
        op = fr[:, :, 3] > 40
        if op.sum() < 20:
            continue
        ys, xs = np.nonzero(op)
        top = ys.min()
        h = ys.max() - top
        # 頭のてっぺん（上から3行）の真ん中
        nub = xs[ys <= top + 2]
        cx = int(round(nub.mean()))
        # 平たいコマ（倒れる・潰れる）は王冠を体の上にのせるだけ、ふつうはてっぺんの突起を王冠で隠す
        bottom = top + (4 if h < 12 else 8)
        x0 = cx - cw // 2
        y0 = bottom - ch + 1
        for py, line in enumerate(PAT):
            for px, ch_ in enumerate(line):
                if ch_ == '.':
                    continue
                X, Yy = x0 + px, y0 + py
                if 0 <= X < FW and 0 <= Yy < FH:
                    fr[Yy, X] = COL[ch_]
Image.fromarray(np.concatenate([base, a], axis=0)).save(src, optimize=True)
print('ok', rows, cols)
