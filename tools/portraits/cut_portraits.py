#!/usr/bin/env python3
"""
背景が透過の一枚絵シート（1枚に数体）から、1体ずつ切り出して public/portraits/<id>.webp（透過つき）にする。
背景の光のにじみ（半透明）は消し、キャラの縁はなめらかなまま残す。

  python3 tools/portraits/cut_portraits.py シート.png 上の段のid1,id2,.../下の段のid1,... 
  python3 tools/portraits/cut_portraits.py シート.png 'id:x0,y0,x1,y1[-除くx0,y0,x1,y1];id2:...' --boxes
（段が重なっていて横一直線で切れないシートは、キャラごとの範囲を手で指定する）
"""
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

LO, HI = 70, 200  # 不透明度 LO 未満は消す・HI 以上は不透明（その間はなめらかに）
OUT_W, OUT_H = 480, 640  # 3:4（data/portraits.ts と同じ）
PAD = 0.04


def clean_alpha(a: np.ndarray) -> np.ndarray:
    al = a[..., 3].astype(float)
    na = np.clip((al - LO) / (HI - LO), 0, 1) * 255
    out = a.copy()
    out[..., 3] = na.astype(np.uint8)
    return out


def components(mask: np.ndarray, min_area: int, with_pixels: bool = False):
    h, w = mask.shape
    seen = np.zeros_like(mask)
    comps = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        q = deque([(y0, x0)])
        seen[y0, x0] = True
        pts = []
        while q:
            y, x = q.popleft()
            pts.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(pts) >= min_area:
            ys, xs = zip(*pts)
            comps.append((min(ys), min(xs), max(ys) + 1, max(xs) + 1, len(pts), pts) if with_pixels else (min(ys), min(xs), max(ys) + 1, max(xs) + 1, len(pts)))
    return comps


def cut_points(profile: np.ndarray, n: int) -> list[int]:
    """profile を n 個に分ける切れ目：等分した位置の近く（±区間の 30%）で、いちばん絵の少ない所"""
    L = len(profile)
    k = np.convolve(profile, np.ones(9) / 9, mode='same')
    cuts = [0]
    for j in range(1, n):
        c = L * j / n
        r = int(L / n * 0.3)
        lo, hi = int(c - r), int(c + r)
        cuts.append(lo + int(np.argmin(k[lo:hi])))
    cuts.append(L)
    return cuts


def cut_box(a: np.ndarray, box: tuple, cid: str) -> None:
    piece = Image.fromarray(a).crop(box)
    # となりのキャラのはみ出し（小さなかけら）は消す：いちばん大きな塊の周りだけ残す
    pa = np.array(piece)
    m = Image.fromarray((pa[..., 3] >= 250).astype(np.uint8) * 255).resize((piece.width // 4, piece.height // 4), Image.BOX).point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.MaxFilter(3))
    mm = np.array(m) > 0
    comps = components(mm, 30, with_pixels=True)
    big = max(c[4] for c in comps)
    H4, W4 = mm.shape

    def touches(c):
        return c[0] <= 1 or c[1] <= 1 or c[2] >= H4 - 1 or c[3] >= W4 - 1

    # 大きな塊（本体）は残す。小さめの塊は、枠の端にかかっていなければ（＝となりのキャラのはみ出しでなければ）残す
    keep = [c for c in comps if c[4] >= big * 0.5 or (c[4] >= big * 0.01 and not touches(c))]
    km = np.zeros_like(mm)
    for c in keep:
        ys, xs = zip(*c[5])
        km[list(ys), list(xs)] = True
    km_img = Image.fromarray(km.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7)).resize((piece.width, piece.height), Image.NEAREST)
    mask = np.array(km_img) > 0
    pa[~mask, 3] = 0
    piece = Image.fromarray(pa)
    piece = piece.crop(piece.getbbox())
    w, h = piece.size
    # 3:4 の透明な台紙に、足もとをそろえて置く（余白 PAD）
    s = min(OUT_W * (1 - 2 * PAD) / w, OUT_H * (1 - 2 * PAD) / h)
    piece = piece.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    out = Image.new('RGBA', (OUT_W, OUT_H), (0, 0, 0, 0))
    out.alpha_composite(piece, ((OUT_W - piece.width) // 2, OUT_H - round(OUT_H * PAD) - piece.height))
    out.save(f'public/portraits/{cid}.webp', quality=86, method=6)
    print(cid, box, piece.size)



def main(src: str, spec: str) -> None:
    rows = [r.split(',') for r in spec.split('/')]
    a = clean_alpha(np.array(Image.open(src).convert('RGBA')))
    solid = (a[..., 3] >= 250).astype(float)
    ycuts = cut_points(solid.sum(axis=1), len(rows))
    for ri, ids in enumerate(rows):
        y0, y1 = ycuts[ri], ycuts[ri + 1]
        xcuts = cut_points(solid[y0:y1].sum(axis=0), len(ids))
        for ci, cid in enumerate(ids):
            cut_box(a, (xcuts[ci], y0, xcuts[ci + 1], y1), cid)


def place(piece: Image.Image, cid: str) -> None:
    piece = piece.crop(piece.getbbox())
    w, h = piece.size
    s = min(OUT_W * (1 - 2 * PAD) / w, OUT_H * (1 - 2 * PAD) / h)
    piece = piece.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    out = Image.new('RGBA', (OUT_W, OUT_H), (0, 0, 0, 0))
    out.alpha_composite(piece, ((OUT_W - piece.width) // 2, OUT_H - round(OUT_H * PAD) - piece.height))
    out.save(f'public/portraits/{cid}.webp', quality=86, method=6)
    print(cid, piece.size)


def main_boxes(src: str, spec: str) -> None:
    """段が重なっていて横一直線で切れないシート用：キャラごとの範囲を手で指定する（id:x0,y0,x1,y1;...）。
    範囲の端にかかった小さな塊（となりのキャラのはみ出し）は cut_box が消す"""
    a = clean_alpha(np.array(Image.open(src).convert('RGBA')))
    for part in spec.split(';'):
        cid, b = part.split(':')
        # 「範囲-除く範囲-除く範囲…」：除く範囲（となりのキャラの杖や裾）は先に透明にしてから切る
        rects = [tuple(int(v) for v in r.split(',')) for r in b.split('-')]
        aa = a.copy()
        for x0, y0, x1, y1 in rects[1:]:
            aa[y0:y1, x0:x1, 3] = 0
        cut_box(aa, rects[0], cid)


if __name__ == '__main__':
    if len(sys.argv) > 3 and sys.argv[3] == '--boxes':
        main_boxes(sys.argv[1], sys.argv[2])
    else:
        main(sys.argv[1], sys.argv[2])
