#!/usr/bin/env python3
"""
メニューのアイコン（DECISIONS 267）を切り分ける。

  python3 tools/sprites/convert_menu_icons.py

原画（暗い背景に金のアイコンが格子状に並ぶ）：
  art/source/icons/menu_icons.png  3列×2段：召喚・設定・ショップ／ミッション・お知らせ・メール
  art/source/icons/menu_icons2.png 4列×3段：対戦・守り・仲間・荷物／物語・薬・強化・贈り物／イベント・優勝杯・門・道しるべ
  1. 金の部分（明るく黄色い）を見つけ、縁取り（暗い線）の太さだけ広げ、内側の穴を埋めて形にする
  2. 形の外を透明にし、縁はなめらかに
  3. 1つずつ 192×192 の真ん中に置いて public/sprites/icons/icon_menu_{ID}.png に書く
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'sprites' / 'icons'
SHEETS = [
    (ROOT / 'art' / 'source' / 'icons' / 'menu_icons.png', [['summon', 'settings', 'shop'], ['mission', 'news', 'mail']]),
    (ROOT / 'art' / 'source' / 'icons' / 'menu_icons2.png', [['battle', 'shield', 'party', 'bag'], ['story', 'potion', 'forge', 'gift'], ['event', 'trophy', 'gate', 'expedition']]),
]
SIZE = 192
PAD = 6


def main() -> None:
    for src, ids in SHEETS:
        if src.exists():
            cut(src, ids)


def cut(src: Path, ids: list[list[str]]) -> None:
    img = np.array(Image.open(src).convert('RGB')).astype(np.int32)
    h, w = img.shape[:2]
    ch, cw = h // len(ids), w // len(ids[0])
    for r, row in enumerate(ids):
        for c, kind in enumerate(row):
            cell = img[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]
            R, G, B = cell[..., 0], cell[..., 1], cell[..., 2]
            gold = (R > 150) & (G > 90) & (R - B > 60)
            # 小さなかけら（背景の光のにじみ）を除いて、いちばん大きいまとまりたちを残す
            lab, n = ndimage.label(gold)
            sizes = ndimage.sum(gold, lab, range(1, n + 1))
            keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 150])
            shape = ndimage.binary_dilation(keep, iterations=9)
            shape = ndimage.binary_fill_holes(shape)
            # 隣のアイコンがはみ出した切れ端（マスの縁に触れているまとまり）は捨てる
            lab2, n2 = ndimage.label(shape)
            sz = ndimage.sum(shape, lab2, range(1, n2 + 1))
            edge_ids = set(np.unique(np.concatenate([lab2[0], lab2[-1], lab2[:, 0], lab2[:, -1]]))) - {0}
            shape &= ~np.isin(lab2, [i for i in edge_ids if sz[i - 1] < 0.15 * sz.max()])
            keep &= shape
            # 縁取りの外側（背景の光）を削る：暗い縁取りの色か金だけを残す
            lum = (R * 3 + G * 6 + B) / 10
            edge = shape & ~ndimage.binary_erosion(shape, iterations=3)
            shape &= ~(edge & (lum > 45) & ~keep)
            alpha = ndimage.gaussian_filter(shape.astype(np.float32), 0.8)
            alpha = np.clip((alpha - 0.15) / 0.7, 0, 1)
            ys, xs = np.nonzero(alpha > 0.05)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            rgba = np.dstack([cell[y0:y1, x0:x1].astype(np.uint8), (alpha[y0:y1, x0:x1] * 255).astype(np.uint8)])
            im = Image.fromarray(rgba, 'RGBA')
            k = (SIZE - PAD * 2) / max(im.width, im.height)
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.Resampling.LANCZOS)
            out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
            out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
            out.save(OUT / f'icon_menu_{kind}.png', optimize=True)
            print(kind, im.size)


if __name__ == '__main__':
    main()
