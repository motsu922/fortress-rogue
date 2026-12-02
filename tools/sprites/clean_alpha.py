#!/usr/bin/env python3
"""
背景のもや・光のにじみが「半透明」で入っている原画（キャラはほぼ不透明）から、背景を抜く。
不透明度 THRESH 未満を透明に、それ以上を不透明にして、小さなかけら（もやの中の点）を消す。

  python3 tools/sprites/clean_alpha.py 入力.png 出力.png [不透明度のしきい値=128]
（背景のもやが濃い原画はしきい値を上げる。例：ヴェスパーは 200）
"""
import sys
from collections import deque

import numpy as np
from PIL import Image

THRESH = 128
MIN_AREA = 400  # これより小さい不透明のかたまりは消す


def clean(src: str, dst: str, thresh: int = THRESH) -> None:
    a = np.array(Image.open(src).convert('RGBA'))
    solid = a[..., 3] >= thresh
    h, w = solid.shape
    seen = np.zeros_like(solid)
    keep = np.zeros_like(solid)
    for y0, x0 in zip(*np.nonzero(solid)):
        if seen[y0, x0]:
            continue
        comp = []
        q = deque([(y0, x0)])
        seen[y0, x0] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) >= MIN_AREA:
            ys, xs = zip(*comp)
            keep[list(ys), list(xs)] = True
    out = a.copy()
    out[..., 3] = np.where(keep, 255, 0)
    out[~keep, :3] = 0
    Image.fromarray(out, 'RGBA').save(dst)
    print(dst, 'kept', int(keep.sum()), 'px')


if __name__ == '__main__':
    clean(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else THRESH)
