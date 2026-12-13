#!/usr/bin/env python3
"""灰色背景＋薄紫のもやの絵から背景を抜き、もやは半透明の紫として残す（ザカール用）。
  python3 remove_bg_smoke.py in.png out.png
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

LUM_MIN = 118   # これより明るい所を端からたどる
SPAN = 100      # 背景からこれだけ暗いと不透明
PROTECT = None


def run(src, dst):
    im = np.array(Image.open(src).convert('RGB')).astype(np.float32)
    lum = im @ np.array([0.299, 0.587, 0.114], np.float32)
    border = np.concatenate([im[:4].reshape(-1, 3), im[-4:].reshape(-1, 3), im[:, :4].reshape(-1, 3), im[:, -4:].reshape(-1, 3)])
    bg = np.median(border, 0)
    bgl = float(bg @ np.array([0.299, 0.587, 0.114]))
    cand = lum > LUM_MIN
    lab, n = ndi.label(cand)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    reach = np.isin(lab, list(edge))
    chroma = im.max(-1) - im.min(-1)
    a = np.ones(lum.shape, np.float32)
    L = np.clip(bgl - lum, 0, None)
    # 色の差も見る（明るい紫）
    a_r = np.clip(np.maximum(L / SPAN, (chroma - 6) / 90), 0, 1)
    a[reach] = a_r[reach]
    a[reach & (a < 0.06)] = 0
    # 囲まれた明るい紫のすき間（マントの内側など）も同じく半透明に
    lab2, n2 = ndi.label(cand & ~reach)
    for i in range(1, n2 + 1):
        m = lab2 == i
        if m.sum() >= 500:
            mc = im[m].mean(0)
            if mc[2] > mc[0] + 5:
                a[m] = a_r[m]
    # 守る形（骨の頭など背景に近い色の部分）：多角形の中は不透明
    if PROTECT:
        from PIL import ImageDraw
        pm = Image.new('L', (im.shape[1], im.shape[0]), 0)
        ImageDraw.Draw(pm).polygon(PROTECT, fill=255)
        pm = np.array(pm.filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(0.8))) / 255.0
        a = np.maximum(a, pm.astype(np.float32))
    a3 = a[..., None]
    rgb = np.where(a3 > 0.02, (im - (1 - a3) * bg) / np.maximum(a3, 0.02), 0)
    rgb = np.clip(rgb, 0, 255)
    out = np.concatenate([rgb, a3 * 255], -1).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(dst)
    print(dst, bg, f'{(a == 0).mean() * 100:.1f}% transparent')


if __name__ == '__main__':
    if len(sys.argv) > 3:
        v = [float(x) for x in sys.argv[3].split(',')]
        PROTECT = list(zip(v[0::2], v[1::2]))
    run(sys.argv[1], sys.argv[2])
