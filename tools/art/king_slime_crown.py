"""
スライムの絵の各コマの頭に王冠を描き足して、キングスライムのコマを作る（DECISIONS 482）。
公開先のファイル数の上限（DECISIONS 374）があるので、別のファイルにせず、スライムの絵の下に7段を足す。
  python3 tools/art/king_slime_crown.py public/sprites/slime.png
もとのスライムの7段だけを読み（下に足した段は読み直さない）、上7段＝スライム・下7段＝キングスライムで書き戻す。
manifest.json の king_slime は行番号を +7 した animations を持つ（このスクリプトが slime の項目から作り直す。表示倍率は slime の1.6倍）。
"""
import json
import sys
import numpy as np
from PIL import Image

src = sys.argv[1]
# コマの大きさは manifest の slime から読む（602 で描き直して 96×64 になった）
_m = json.load(open('public/sprites/manifest.json'))['units']['slime']
# 空きマスを詰めたシート（tools/sprites/repack_sheets.py。DECISIONS 682）は行の並びではないので、そのままでは使えない
if any('start' in a for a in _m.get('animations', {}).values()):
    sys.exit('slime.png は空きマスを詰めてある。行の並びの絵（取り込み直したもの）にかけてから repack_sheets.py を流すこと')
FW, FH = _m['frameWidth'], _m['frameHeight']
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
        # 体のてっぺん＝いちばん幅の広い行の4割以上の幅が、下へ4行続く最初の行
        # （頭の芽や、上に離れた細い効果の線では決めない。602）
        cnt = op.sum(axis=1)
        w = cnt >= max(8, cnt.max() * 0.4)
        wide = [y for y in range(len(w) - 4) if w[y:y + 5].all()]
        if not wide:
            continue
        top = int(wide[0])
        h = int(np.nonzero(op.any(axis=1))[0].max()) - top
        xs = np.nonzero(op[top:top + 4].any(axis=0))[0]
        cx = int(round((xs.min() + xs.max()) / 2))
        # 王冠の下の縁を体に3点めり込ませて、頭の芽を隠す。平たいコマ（倒れる・潰れる）は浅め
        bottom = top + (2 if h < 12 else 3)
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
mp = 'public/sprites/manifest.json'
man = json.load(open(mp))
k = json.loads(json.dumps(man['units']['slime']))
k['scale'] = round(k['scale'] * 1.6, 3)
for an in k['animations'].values():
    an['row'] += ROWS
man['units']['king_slime'] = k
open(mp, 'w').write(json.dumps(man, ensure_ascii=False, indent=2) + '\n')
print('ok', rows, cols)
