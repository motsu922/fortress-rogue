#!/usr/bin/env python3
"""
連鎖・変化（SR）の弾の絵（art/source/chain/sr_projectiles.png・6｜6｜5 の3段）を1つずつ切り出して public/chain/proj_<id>.png にする。
段と絵の切れ目は自動で探す。背景の薄いにじみ（不透明度 40 未満）は消す。高さ 96px にそろえる。

  python3 tools/chain/cut_sr.py
"""
import numpy as np
from PIL import Image

IDS = ['vulcan_titan', 'phantom_mirage', 'crimson_sword', 'dragonblood', 'elf_archer', 'shadow_hunter',
       'dusk_mage', 'frost_witch', 'smoke_alchemist', 'iron_gunner', 'cat_blades', 'sakura_miko',
       'twilight_priest', 'powder_alchemist', 'quick_gunner', 'acrobat', 'shadow_guard']
H = 96


def runs(v, th, min_len, gap):
    segs, s = [], None
    for i, x in enumerate(v):
        if x > th and s is None:
            s = i
        if x <= th and s is not None:
            segs.append((s, i))
            s = None
    if s is not None:
        segs.append((s, len(v)))
    m = []
    for g in segs:
        if m and g[0] - m[-1][1] < gap:
            m[-1] = (m[-1][0], g[1])
        else:
            m.append(g)
    return [g for g in m if g[1] - g[0] > min_len]


def main():
    im = Image.open('art/source/chain/sr_projectiles.png').convert('RGBA')
    a = np.array(im)
    a[..., 3] = np.where(a[..., 3] < 40, 0, a[..., 3])
    im = Image.fromarray(a)
    al = a[..., 3]
    boxes = []
    for y0, y1 in runs((al > 200).mean(axis=1), 0.01, 20, 1):
        for x0, x1 in runs((al[y0:y1] > 200).any(axis=0).astype(float), 0, 30, 14):
            boxes.append((x0, max(0, y0 - 30), x1, min(a.shape[0], y1 + 30)))
    assert len(boxes) == len(IDS), len(boxes)
    for b, cid in zip(boxes, IDS):
        p = im.crop((b[0] - 20 if b[0] >= 20 else 0, b[1], b[2] + 20, b[3]))
        p = p.crop(p.getbbox())
        s = H / p.height
        p = p.resize((max(1, round(p.width * s)), H), Image.LANCZOS)
        p.save(f'public/chain/proj_{cid}.png', optimize=True)
        print(cid, p.size)


if __name__ == '__main__':
    main()
