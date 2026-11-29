#!/usr/bin/env python3
"""
背景に白〜薄い灰色の市松模様が「絵として」描き込まれている画像（透明になっていない画像）から、背景を透明にする。

  python3 tools/sprites/remove_checker.py 入力.png 出力.png

画像の端から、白っぽく色の無い（彩度の低い明るい）ドットだけをたどって塗りつぶし、そこを透明にする。
キャラクターは濃い輪郭線で囲まれているので、内側の白い部分（目・骨・光）は残る。
"""
import sys

import numpy as np
from PIL import Image

MIN_BRIGHT = 205  # これより明るく
MAX_SAT = 14  # RGB の最大と最小の差がこれ以下（色が無い）
HAZE_ALPHA = 170  # これより薄い（半透明の）ドットは背景のもやとみなす


def remove(src: str, dst: str) -> float:
    a = np.array(Image.open(src).convert('RGBA'))
    rgb = a[..., :3].astype(np.int16)
    # 白っぽく色の無いドット、または半透明のもや（αが低い）を背景の候補にする
    bgish = ((rgb.min(-1) >= MIN_BRIGHT) & ((rgb.max(-1) - rgb.min(-1)) <= MAX_SAT)) | (a[..., 3] < HAZE_ALPHA)
    reach = np.zeros_like(bgish)
    reach[0, :] = bgish[0, :]
    reach[-1, :] = bgish[-1, :]
    reach[:, 0] = bgish[:, 0]
    reach[:, -1] = bgish[:, -1]
    while True:
        grow = reach.copy()
        grow[1:] |= reach[:-1]
        grow[:-1] |= reach[1:]
        grow[:, 1:] |= reach[:, :-1]
        grow[:, :-1] |= reach[:, 1:]
        grow &= bgish
        if (grow == reach).all():
            break
        reach = grow
    a[reach] = 0
    # 残った部分は不透明にする（内側に残った半透明は輪郭の中なので絵の一部）
    a[~reach, 3] = 255
    Image.fromarray(a, 'RGBA').save(dst)
    return float(reach.mean())


if __name__ == '__main__':
    print(f'{remove(sys.argv[1], sys.argv[2]) * 100:.1f}% を透明にしました')
