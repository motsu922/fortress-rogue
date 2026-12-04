"""
背景が黒ではない画像（場面の絵と一緒に描かれたアイコン）から、わざのアイコンを切り出す。
枠の外側の濃い輪郭線の手前までを、切り出し窓の端から塗りつぶして透明にする。

使い方: python3 tools/sprites/cut_icons_scene.py art/source/anemone_harmonia_scenes_icons.png public/sprites/icons
（boxes に ID と切り出し窓を書く）
"""
import sys
from collections import deque
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
im = np.array(Image.open(src).convert('RGBA'))
boxes = {'puppet_turret': (355, 710, 640, 1010), 'puppet_volley': (628, 710, 912, 1010), 'encore': (902, 710, 1185, 1010)}
for k, (x0, y0, x1, y1) in boxes.items():
    c = im[y0:y1, x0:x1].copy()
    h, w = c.shape[:2]
    rgb = c[..., :3].astype(int)
    lum = rgb.mean(axis=2)
    block = lum < 70  # dark outline of the frame
    seen = np.zeros((h, w), bool); q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not block[y, x]: seen[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not block[y, x] and not seen[y, x]: seen[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny, nx = y+dy, x+dx
            if 0 <= ny < h and 0 <= nx < w and not block[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))
    c[seen, 3] = 0
    print(k, 'cleared', seen.mean())
    ys, xs = np.where(c[..., 3] > 0)
    c = c[ys.min():ys.max()+1, xs.min():xs.max()+1]
    h, w = c.shape[:2]; s = max(h, w)
    sq = np.zeros((s, s, 4), np.uint8)
    sq[(s-h)//2:(s-h)//2+h, (s-w)//2:(s-w)//2+w] = c
    Image.fromarray(sq).resize((192, 192), Image.LANCZOS).save(f'{out}/icon_{k}.png', optimize=True)
