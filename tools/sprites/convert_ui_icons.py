#!/usr/bin/env python3
"""
画面のアイコン集（DECISIONS 269）を切り分ける。

  python3 tools/sprites/convert_ui_icons.py

原画 art/source/icons/ui_icons3.png：灰茶の背景に、暗い縁取りのアイコンが 6列×5段。金以外の色（赤い薬・緑の葉など）も混ざる。
  1. 明るく色のある所（金・赤・青・緑）を芯にし、縁取りの太さだけ広げて内側の穴を埋めた形を切り抜く
  2. まとまりごとに、真ん中がどのマスにあるかで振り分ける（マスの境をはみ出した絵も切れない）
  3. 1つずつ 128×128 の真ん中に置いて public/sprites/icons/icon_ui_{ID}.png に書く
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source' / 'icons' / 'ui_icons3.png'
OUT = ROOT / 'public' / 'sprites' / 'icons'
IDS = [
    ['swords', 'shield', 'wizard_hat', 'mace', 'bow', 'axe'],
    ['helmet', 'armor', 'gauntlet', 'boots', 'ring', 'crystal'],
    ['potion_red', 'potion_blue', 'herb', 'meat', 'bread', 'treasure'],
    ['party', 'person', 'handshake', 'map', 'compass', 'flag'],
    ['hourglass', 'fast_forward', 'refresh', 'gear', 'scales', 'castle'],
]
SIZE = 128
PAD = 4


def main() -> None:
    img = np.array(Image.open(SRC).convert('RGB')).astype(np.int32)
    h, w = img.shape[:2]
    ch, cw = h / len(IDS), w / len(IDS[0])
    lum = (img[..., 0] * 3 + img[..., 1] * 6 + img[..., 2]) / 10
    mx = img.max(axis=2)
    mn = img.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1)
    # 絵の芯：明るく色のある所（金・赤・青・緑）か、とても明るい所。背景（灰茶）とそのにじみは色が薄いか暗い
    core = ((mx > 120) & (sat > 0.45)) | ((mx > 150) & (sat > 0.35)) | (lum > 170)
    lab0, n0 = ndimage.label(core)
    sz0 = ndimage.sum(core, lab0, range(1, n0 + 1))
    core = np.isin(lab0, [i + 1 for i, v in enumerate(sz0) if v >= 60])
    # 縁取り（暗い線）の太さだけ広げ、内側の穴は埋める
    shape = ndimage.binary_fill_holes(ndimage.binary_dilation(core, iterations=9))
    # まとまりごとに、真ん中がどのマスにあるかで振り分ける（マスの境をはみ出した絵も切れない）
    lab, n = ndimage.label(shape)
    cents = ndimage.center_of_mass(shape, lab, range(1, n + 1))
    sizes = ndimage.sum(shape, lab, range(1, n + 1))
    alpha_all = np.clip((ndimage.gaussian_filter(shape.astype(np.float32), 0.8) - 0.15) / 0.7, 0, 1)
    for r, row in enumerate(IDS):
        for c, kind in enumerate(row):
            mine = [i + 1 for i, (cy, cx) in enumerate(cents) if int(cy // ch) == r and int(cx // cw) == c and sizes[i] >= 150]
            m = np.isin(lab, mine)
            m = ndimage.binary_dilation(m, iterations=2)
            a = alpha_all * m
            ys, xs = np.nonzero(a > 0.05)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            rgba = np.dstack([img[y0:y1, x0:x1].astype(np.uint8), (a[y0:y1, x0:x1] * 255).astype(np.uint8)])
            im = Image.fromarray(rgba, 'RGBA')
            k = (SIZE - PAD * 2) / max(im.width, im.height)
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.Resampling.LANCZOS)
            out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
            out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
            out.save(OUT / f'icon_ui_{kind}.png', optimize=True)


if __name__ == '__main__':
    main()
