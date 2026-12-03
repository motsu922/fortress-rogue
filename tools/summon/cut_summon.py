#!/usr/bin/env python3
"""
召喚の演出の画像（1枚にまとめて届いたもの：art/source/summon/summon_sheet.png）を部品ごとに切り出して public/summon/ に置く。
段（宝箱｜結晶・ロゴ・バッジ｜カードの背景｜隕石・花びら・金貨）と、段の中の絵の切れ目は自動で探す。

  python3 tools/summon/cut_summon.py
"""
import numpy as np
from PIL import Image

SRC = 'art/source/summon/summon_sheet.png'
OUT = 'public/summon'


def segments(mask_cols: np.ndarray, min_w=10, merge=6):
    segs, s = [], None
    for x, v in enumerate(mask_cols):
        if v and s is None:
            s = x
        if not v and s is not None:
            segs.append((s, x))
            s = None
    if s is not None:
        segs.append((s, len(mask_cols)))
    m = []
    for sg in segs:
        if m and sg[0] - m[-1][1] < merge:
            m[-1] = (m[-1][0], sg[1])
        else:
            m.append(sg)
    return [g for g in m if g[1] - g[0] > min_w]


def rows(al):
    r = (al > 128).mean(axis=1)
    out, s = [], None
    for y, v in enumerate(r):
        if v > 0.003 and s is None:
            s = y
        if v <= 0.003 and s is not None:
            if y - s > 8:
                out.append((s, y))
            s = None
    if s is not None:
        out.append((s, len(r)))
    return out


def piece(im: Image.Image, box) -> Image.Image:
    p = im.crop(box)
    a = np.array(p)
    a[..., 3] = np.where(a[..., 3] < 30, 0, a[..., 3])  # 背景のごく薄いにじみは消す
    p = Image.fromarray(a)
    return p.crop(p.getbbox())


def strip(pieces, name, bottom=True):
    """同じ大きさのコマに並べる（bottom=True は足もと＝下端をそろえる、False は中心）"""
    W = max(p.width for p in pieces) + 4
    H = max(p.height for p in pieces) + 4
    out = Image.new('RGBA', (W * len(pieces), H), (0, 0, 0, 0))
    for i, p in enumerate(pieces):
        x = i * W + (W - p.width) // 2
        y = H - 2 - p.height if bottom else (H - p.height) // 2
        out.alpha_composite(p, (x, y))
    out.save(f'{OUT}/{name}.png', optimize=True)
    print(name, len(pieces), 'frames', W, 'x', H)
    return W, H


def main():
    im = Image.open(SRC).convert('RGBA')
    al = np.array(im)[..., 3]
    r = rows(al)
    assert len(r) == 4, r
    sizes = {}

    def items(band):
        y0, y1 = band
        return [(x0, y0, x1, y1) for x0, x1 in segments((al[y0:y1] > 128).any(axis=0))]

    chests = [piece(im, b) for b in items(r[0])]
    assert len(chests) == 8, len(chests)
    sizes['chest_normal'] = strip(chests[:4], 'chest_normal')
    sizes['chest_ssr'] = strip(chests[4:], 'chest_ssr')

    mid = items(r[1])
    assert len(mid) == 5, len(mid)
    for b, name in zip(mid, ['crystal_r', 'crystal_sr', 'crystal_ssr', 'logo_ssr', 'badge_new']):
        p = piece(im, b)
        p.save(f'{OUT}/{name}.png', optimize=True)
        print(name, p.size)

    bgs = items(r[2])
    assert len(bgs) == 3, len(bgs)
    for b, name in zip(bgs, ['bg_r', 'bg_sr', 'bg_ssr']):
        x0, y0, x1, y1 = b
        a = np.array(im)[y0:y1, x0:x1, 3]
        ys = np.where(a.mean(axis=1) > 200)[0]
        xs = np.where(a.mean(axis=0) > 200)[0]
        p = im.crop((x0 + xs[0] + 2, y0 + ys[0] + 2, x0 + xs[-1] - 1, y0 + ys[-1] - 1)).convert('RGB')
        p.save(f'{OUT}/{name}.webp', quality=88)
        print(name, p.size)

    small = [piece(im, b) for b in items(r[3])]
    assert len(small) == 16, len(small)
    sizes['meteor'] = strip(small[:8], 'meteor', bottom=False)
    sizes['particles'] = strip(small[8:], 'particles', bottom=False)
    print('SIZES', sizes)


if __name__ == '__main__':
    main()
