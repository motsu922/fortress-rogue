#!/usr/bin/env python3
"""
エフェクトの原画（横一列8コマ）の背景のにじみを取る。
  python3 tools/sprites/clean_fx.py 入力.png 出力.png glow|haze
glow: 縁の真っ赤・真っ黄の半透明のにじみだけ消す（光るエフェクト向け）
haze: さらに、画像の端から続く白〜灰色の半透明のもやを消す（爆発の煙の背景など）
"""
from PIL import Image
import numpy as np
from collections import deque
src, dst, mode = sys.argv[1], sys.argv[2], sys.argv[3]
a = np.array(Image.open(src).convert('RGBA')).astype(int)
rgb, al = a[..., :3], a[..., 3]
mx, mn = rgb.max(-1), rgb.min(-1)
sat = mx - mn
# 縁のにじみ（真っ赤・真っ黄の半透明）を消す
fringe = (al < 220) & (((rgb[..., 0] > 190) & (rgb[..., 1] < 90) & (rgb[..., 2] < 90)) | ((rgb[..., 0] > 190) & (rgb[..., 1] > 170) & (rgb[..., 2] < 80)))
al = np.where(fringe, 0, al)
if mode == 'haze':
    # 白〜灰色のもや（色が無く半透明）を、画像の端からたどって消す
    cand = ((sat < 40) & (mn > 90) & (al < 245)) | (al < 140) | fringe
    h, w = al.shape
    seen = np.zeros_like(cand)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cand[y, x]: seen[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x] and not seen[y, x]: seen[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny, nx = y+dy, x+dx
            if 0 <= ny < h and 0 <= nx < w and cand[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))
    al = np.where(seen, 0, al)
al = np.where(al < 20, 0, al)
out = np.concatenate([rgb, al[..., None]], -1).astype(np.uint8)
Image.fromarray(out, 'RGBA').save(dst)
