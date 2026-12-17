"""
遠征の絵（有輝さん作、DECISIONS 469）をゲーム用にそろえる。
  python3 tools/art/expedition_art.py <元の絵のフォルダ>
- node_*.png / relic_*.png（黒い背景のアイコン）→ public/sprites/expedition/（透過 PNG。マス 192px・秘宝 256px）
  黒い背景は端から塗りつぶして透明にし、暗い縁は明るさに応じて半透明にする（光の輪が自然に残る）。
  指輪の穴のように周りを囲まれた大きな真っ黒も抜く（中の小さな黒い線や影は残す）。
- ev_*.png（16:9 の一枚絵）→ public/story/<id>.webp（1280×720）
"""
import os, sys
from collections import deque
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
T = 60  # これより暗い所は背景（またはその縁の光）
WORK = 512


def components(mask):
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    out = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]:
            continue
        n += 1
        q = deque([(y0, x0)])
        lab[y0, x0] = n
        pts = []
        edge = False
        while q:
            y, x = q.popleft()
            pts.append((y, x))
            if y in (0, h - 1) or x in (0, w - 1):
                edge = True
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n
                    q.append((yy, xx))
        out.append((edge, pts))
    return out


def key_icon(src, dst, size):
    im = Image.open(src).convert('RGB').resize((WORK, WORK), Image.LANCZOS)
    a = np.asarray(im).astype(np.float64)
    lum = a.max(axis=2)
    bg = np.zeros(lum.shape, bool)
    for edge, pts in components(lum <= T):
        ys, xs = zip(*pts)
        if edge or (len(pts) >= WORK * WORK * 0.002 and lum[ys, xs].mean() < 14):
            bg[ys, xs] = True
    alpha = np.full(lum.shape, 255.0)
    alpha[bg] = np.clip(lum[bg] / T * 255, 0, 255)
    m = bg & (alpha > 0)
    a[m] = np.clip(a[m] * 255 / alpha[m][:, None], 0, 255)
    out = Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS)
    out.save(dst, optimize=True)


def scene(src, dst):
    im = Image.open(src).convert('RGB')
    w, h = im.size
    tw = min(w, round(h * 16 / 9))
    th = round(tw * 9 / 16)
    im = im.crop(((w - tw) // 2, (h - th) // 2, (w - tw) // 2 + tw, (h - th) // 2 + th)).resize((1280, 720), Image.LANCZOS)
    im.save(dst, 'WEBP', quality=82, method=6)


def main(srcdir):
    icons = os.path.join(ROOT, 'public/sprites/expedition')
    os.makedirs(icons, exist_ok=True)
    for f in sorted(os.listdir(srcdir)):
        p = os.path.join(srcdir, f)
        stem = os.path.splitext(f)[0]
        if f.startswith('node_'):
            key_icon(p, os.path.join(icons, stem + '.png'), 192)
        elif f.startswith('relic_'):
            key_icon(p, os.path.join(icons, stem + '.png'), 256)
        elif f.startswith('ev_'):
            scene(p, os.path.join(ROOT, 'public/story', stem + '.webp'))
        else:
            continue
        print('ok', f)


if __name__ == '__main__':
    main(sys.argv[1])
