"""
連鎖の発動エフェクト（art/source/fx3/fx_link.png）は、コマが大きくなるにつれ光が隣とつながっていて、
自動の切り分け（等間隔）ではずれる。列ごとの不透明度の谷（コマとコマの境目）で切り、
すき間をあけて並べ直した art/source/fx3/fx_link_split.png を作る（convert_sprites.py はこちらを使う）。

  python3 tools/sprites/split_fx_link.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source' / 'fx3' / 'fx_link.png'
OUT = ROOT / 'art' / 'source' / 'fx3' / 'fx_link_split.png'
FRAMES = 8


def main() -> None:
    im = np.array(Image.open(SRC).convert('RGBA'))
    a = im[..., 3].astype(float)
    col = a.sum(0)
    sm = np.convolve(col, np.ones(15) / 15, 'same')
    xs = np.where(col > 500)[0]
    x0, x1 = int(xs.min()), int(xs.max())
    # 谷（近くでいちばん低い所）のうち、低い順に7つ＝コマの境目
    mins = [x for x in range(x0 + 40, x1 - 40) if sm[x] == sm[x - 25 : x + 26].min()]
    # コマの中の暗い所（鎖の穴）を谷と取り違えないよう、左右の山との比で深さを測る
    def depth(x: int) -> float:
        l = sm[max(x0, x - 160) : x].max(initial=0)
        r = sm[x : min(x1, x + 160)].max(initial=0)
        return min(l, r) / max(1.0, sm[x])
    cuts = sorted(sorted(mins, key=depth, reverse=True)[: FRAMES - 1])
    bounds = [x0 - 2] + cuts + [x1 + 2]
    ys = np.where((a > 0).any(1))[0]
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    fade = 18
    ramp = np.linspace(0, 1, fade)
    crops = []
    for i in range(FRAMES):
        c = im[y0:y1, bounds[i] : bounds[i + 1]].copy()
        if i > 0:
            c[:, :fade, 3] = (c[:, :fade, 3] * ramp[None, :]).astype(np.uint8)
        if i < FRAMES - 1:
            c[:, -fade:, 3] = (c[:, -fade:, 3] * ramp[::-1][None, :]).astype(np.uint8)
        crops.append(c)
    gap = 40
    W = sum(c.shape[1] for c in crops) + gap * (FRAMES + 1)
    out = np.zeros((y1 - y0, W, 4), dtype=np.uint8)
    x = gap
    for c in crops:
        out[:, x : x + c.shape[1]] = c
        x += c.shape[1] + gap
    Image.fromarray(out, 'RGBA').save(OUT)
    print('cuts', cuts, '->', OUT.name, out.shape[1], 'x', out.shape[0])


if __name__ == '__main__':
    main()
