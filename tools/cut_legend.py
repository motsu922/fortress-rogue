import sys
from PIL import Image
import numpy as np
from scipy import ndimage
up, out = sys.argv[1], sys.argv[2]
# 1. 大きな絵 5種 → 256×256（中 224）を横に並べる
im = Image.open(up + '/big.png').convert('RGBA'); A = np.array(im)
m = ndimage.binary_dilation(A[:, :, 3] > 40, iterations=3)
lab, n = ndimage.label(m)
sz = ndimage.sum(np.ones(m.shape), lab, range(1, n + 1))
objs = ndimage.find_objects(lab)
comps = sorted([i for i in range(n) if sz[i] > 2000], key=lambda i: objs[i][1].start)
assert len(comps) == 5
sheet = Image.new('RGBA', (1280, 256))
for k, i in enumerate(comps):
    sl = objs[i]
    crop = A[sl].copy(); crop[lab[sl] != i + 1] = 0
    c = Image.fromarray(crop)
    s = 224 / max(c.size)
    c = c.resize((max(1, round(c.size[0] * s)), max(1, round(c.size[1] * s))), Image.LANCZOS)
    sheet.alpha_composite(c, (k * 256 + (256 - c.size[0]) // 2, (256 - c.size[1]) // 2))
sheet.save(out + '/legend_sheet.png', optimize=True)
# 2. 枠 → 128×128
fr = Image.open(up + '/frame.png').convert('RGBA').resize((128, 128), Image.LANCZOS)
fr.save(out + '/frame_legend.png', optimize=True)
# 3. 光の柱 6コマ → 128×256 を横に
F = Image.open(up + '/fx.png').convert('RGBA'); a = np.array(F)[:, :, 3]
col = (a > 40).sum(0) > 0
runs = []; s0 = None
for x, v in enumerate(col):
    if v and s0 is None: s0 = x
    if not v and s0 is not None: runs.append((s0, x)); s0 = None
runs = [r for r in runs if r[1] - r[0] > 100]
assert len(runs) == 6, runs
H = F.size[1]; W = round(H * 128 / 256)
fx = Image.new('RGBA', (768, 256))
for k, (x0, x1) in enumerate(runs):
    cx = (x0 + x1) // 2
    c = F.crop((cx - W // 2, 0, cx - W // 2 + W, H)).resize((128, 256), Image.LANCZOS)
    fx.alpha_composite(c, (k * 128, 0))
fx.save(out + '/drop_legend.png', optimize=True)
print('ok')
