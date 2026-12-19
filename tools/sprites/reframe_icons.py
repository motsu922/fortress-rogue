"""
新しく作ったアイコンの枠を、今までのアイコンの枠にそろえる（DECISIONS 482）。
画像生成で後から作ったアイコンは、金の八角形の枠が細く、飾りの位置も違う。
今までのアイコン（既定は icon_rail）の枠を写し取り、新しいアイコンは枠の内側の絵だけを使って重ねる。

使い方: python3 tools/sprites/reframe_icons.py tin_soldier puppet_knight ...
  art/icons_cut/icon_{ID}.png を書き換える（convert_icons.py で切り出した直後に1回だけ実行する）
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CUT = ROOT / 'art' / 'icons_cut'
TEMPLATE = 'rail'
S = 192
# 手本（icon_rail）の枠の内側：左右・上下の内のふちと、四隅の斜めの辺（x+y の値）（手本の青い中身が細く残らないよう、内のふちぎりぎりまで）
LEFT, RIGHT, TOP, BOTTOM, DIAG = 15, 175, 23, 170, 71


def interior() -> np.ndarray:
    y, x = np.mgrid[0:S, 0:S]
    m = (x >= LEFT) & (x <= RIGHT) & (y >= TOP) & (y <= BOTTOM)
    m &= (x + y >= DIAG) & ((S - 1 - x) + y >= DIAG) & (x + (S - 1 - y) >= DIAG) & ((S - 1 - x) + (S - 1 - y) >= DIAG)
    return m


def main() -> None:
    ids = sys.argv[1:]
    tpl = np.array(Image.open(CUT / f'icon_{TEMPLATE}.png').convert('RGBA'))
    t = tpl.astype(int)
    # 斜めの辺と縦横の辺のつなぎ目に残る手本の青い中身も、中身として扱う（手本の中身は青い）
    blue = (t[..., 2] > t[..., 0] + 40) & (t[..., 2] > 70) & (t[..., 3] > 200)
    inside = interior() | blue
    frame = tpl.copy()
    frame[inside] = 0
    for icon_id in ids:
        p = CUT / f'icon_{icon_id}.png'
        im = np.array(Image.open(p).convert('RGBA').resize((S, S), Image.LANCZOS))
        out = frame.copy()
        out[inside] = im[inside]
        out[inside, 3] = 255
        Image.fromarray(out, 'RGBA').save(p, optimize=True)
        print('reframed', icon_id)


if __name__ == '__main__':
    main()
