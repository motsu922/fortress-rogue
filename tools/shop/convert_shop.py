"""
ショップの絵（docs/ART_PROMPTS_SHOP.md）を、ゲームで使う大きさ・形に変える。

- アイコン（黒い地）→ 端からつながる暗い所を透明にし、余白を切って正方形の PNG（public/sprites/shop/<id>.png）
  暗い所の明るさを不透明度にして黒を抜く（光のにじみが黒く残らない）。
- 店主（黒い地）→ 同じく黒を抜いて 480×640 の webp（public/shop/keeper.webp）
- 店内 → 16:9 に切って 1280×720 の webp（public/shop/bg.webp）

使い方: python3 tools/shop/convert_shop.py
"""
from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source' / 'shop'
ICONS = ['gems_1', 'gems_2', 'gems_3', 'gems_4', 'ad', 'pack', 'coins']
ICON_SIZE = 192


def cut_black(im: Image.Image, dark_max: int = 56, min_area: int = 1500) -> Image.Image:
    """端につながる暗い所と、囲まれていても大きな暗い所（髪と腕のすき間など）を地として抜く。"""
    a = np.array(im.convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    mx = a.max(axis=2)
    dark = mx < dark_max
    seen = np.zeros((h, w), bool)
    bg = np.zeros((h, w), bool)
    for sy, sx in zip(*np.nonzero(dark)):
        if seen[sy, sx]:
            continue
        comp, edge = [], False
        q = deque([(sy, sx)]); seen[sy, sx] = True
        while q:
            y, x = q.popleft(); comp.append((y, x))
            if y in (0, h - 1) or x in (0, w - 1):
                edge = True
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and dark[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; q.append((ny, nx))
        if edge or len(comp) >= min_area:
            ys, xs = zip(*comp); bg[list(ys), list(xs)] = True
    alpha = np.ones((h, w), np.float32)
    soft = np.clip((mx - 8) / (dark_max - 8), 0, 1) ** 1.3
    alpha[bg] = soft[bg]
    rgb = a.copy()
    k = bg & (alpha > 0)
    # 黒に重なっていたにじみは、不透明度で割って色を戻す（黒い縁が残らない）
    rgb[k] = np.clip(a[k] / np.maximum(alpha[k, None], 0.08) * 0.6 + a[k] * 0.4, 0, 255)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def trim_square(im: Image.Image, size: int, pad: float = 0.04) -> Image.Image:
    box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(box)
    s = max(im.size)
    sq = Image.new('RGBA', (s, s))
    sq.alpha_composite(im, ((s - im.width) // 2, (s - im.height) // 2))
    inner = round(size * (1 - pad * 2))
    sq = sq.resize((inner, inner), Image.LANCZOS)
    out = Image.new('RGBA', (size, size))
    out.alpha_composite(sq, ((size - inner) // 2, (size - inner) // 2))
    return out


def main() -> None:
    (ROOT / 'public' / 'sprites' / 'shop').mkdir(parents=True, exist_ok=True)
    (ROOT / 'public' / 'shop').mkdir(parents=True, exist_ok=True)
    for id_ in ICONS:
        im = trim_square(cut_black(Image.open(SRC / f'{id_}.png')), ICON_SIZE)
        im.save(ROOT / 'public' / 'sprites' / 'shop' / f'{id_}.png', optimize=True)
        print('icon', id_)
    k = cut_black(Image.open(SRC / 'keeper.png'), dark_max=34).resize((480, 640), Image.LANCZOS)
    k.save(ROOT / 'public' / 'shop' / 'keeper.webp', quality=88, method=6)
    bg = Image.open(SRC / 'bg.png').convert('RGB')
    w, h = bg.size
    ch = round(w * 9 / 16)
    if ch > h:
        cw = round(h * 16 / 9); bg = bg.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else:
        bg = bg.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
    bg.resize((1280, 720), Image.LANCZOS).save(ROOT / 'public' / 'shop' / 'bg.webp', quality=82, method=6)
    print('keeper, bg')


if __name__ == '__main__':
    main()
