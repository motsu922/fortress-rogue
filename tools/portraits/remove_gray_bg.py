#!/usr/bin/env python3
"""無地の灰色背景（透過でない）の立ち絵から背景を抜く。
背景色は場所ごとに推定（ゆるいグラデーション対応）、端からつながる背景色の所を透明にし、
輪郭は色の差でなめらかにして背景色の混じりを取り除く。囲まれた大きな背景色の穴も抜く。
  python3 remove_gray_bg.py in.png out.png
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T_REACH = 26   # 背景とみなす色の差（端からつながる所）
T_HOLE = 12    # 囲まれた穴を抜く色の差（きびしめ）
HOLE_AREA = 1500
LO, HI = 8, 42  # 輪郭のなめらかさ（色の差 LO→透明、HI→不透明）


def run(src, dst):
    im = np.array(Image.open(src).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    mx, mn = im.max(-1), im.min(-1)
    cand0 = ((mx - mn) < 18) & (mn > 150) & (mx < 235)
    # 端の帯から背景色を推定 → 背景候補のなめらかな平均
    wgt = cand0.astype(np.float32)
    sig = 60
    num = np.stack([ndi.gaussian_filter(im[..., c] * wgt, sig) for c in range(3)], -1)
    den = ndi.gaussian_filter(wgt, sig)[..., None]
    bg = np.where(den > 1e-3, num / np.maximum(den, 1e-3), np.median(im[cand0], 0))
    d = np.abs(im - bg).max(-1)
    cand = d < T_REACH
    lab, n = ndi.label(cand)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    reach = np.isin(lab, list(edge))
    # 囲まれた穴（杖と体のすき間など）
    lab2, n2 = ndi.label(d < T_HOLE)
    sizes = ndi.sum(np.ones_like(d), lab2, range(1, n2 + 1))
    big = [i + 1 for i, s in enumerate(sizes) if s >= HOLE_AREA]
    holes = np.isin(lab2, big) & ~reach
    bgmask = reach | holes
    # 輪郭の帯：背景から 3 ドット以内は色の差でなめらかに
    near = ndi.binary_dilation(bgmask, iterations=3) & ~bgmask
    alpha = np.ones((h, w), np.float32)
    alpha[bgmask] = 0
    alpha[near] = np.clip((d[near] - LO) / (HI - LO), 0, 1)
    # 背景色の混じりを除く
    a3 = alpha[..., None]
    rgb = np.where(a3 > 0.02, (im - (1 - a3) * bg) / np.maximum(a3, 0.02), 0)
    rgb = np.clip(rgb, 0, 255)
    out = np.concatenate([rgb, alpha[..., None] * 255], -1).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(dst)
    print(dst, f'{(alpha == 0).mean() * 100:.1f}% transparent')


if __name__ == '__main__':
    run(sys.argv[1], sys.argv[2])
