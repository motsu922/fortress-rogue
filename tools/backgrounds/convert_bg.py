#!/usr/bin/env python3
"""
生成した背景・地面の絵を、ゲーム用に変換する（docs/ART_PROMPTS_BACKGROUND.md・DECISIONS 197）。

  python3 tools/backgrounds/convert_bg.py dayMeadow [twilightHighland ...]

入力（届いた物だけでよい）:
  art/source/backgrounds/{ID}_far.png     遠景（塗りつぶし）
  art/source/backgrounds/{ID}_mid.png     中景（透明）
  art/source/backgrounds/{ID}_ground.png  地面（透明・2×2：土・岩・木の板・草の帯）
出力:
  public/backgrounds/{ID}_far.png  高さ FAR_H。左右の端を混ぜて、横に繰り返してもつながるようにする
  public/backgrounds/{ID}_mid.png  遠景と同じ縮尺。絵のある行だけ残す。半透明は透明か不透明に分ける
  public/terrain/{ID}.png          TILE 四方の 土・岩・木の板 と、幅 TILE の草の帯を横に並べた1枚（上下左右に繰り返せる）
  art/preview/bg_{ID}.png          確認用
最後に、src/data/backgroundArt.ts の BG_ART に書く値（grassTop）を表示する。
"""
from __future__ import annotations

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source' / 'backgrounds'
OUT_BG = ROOT / 'public' / 'backgrounds'
OUT_T = ROOT / 'public' / 'terrain'
PREVIEW = ROOT / 'art' / 'preview'

FAR_H = 440  # 背景の画面の高さは 360。少し高くして、上を切る
SEAM = 40  # 左右の継ぎ目を混ぜる幅（変換後のドット）
TILE = 64  # 地面のタイル（ゲームの 64 ドット＝キャラ約2人分の幅）
TSEAM = 12


def loop_x(a: np.ndarray, s: int) -> np.ndarray:
    """右端 s 列を左端に混ぜてから右端を落とす → 横に繰り返してもつながる"""
    a = a.astype(np.float32)
    w = a.shape[1] - s
    out = a[:, :w].copy()
    k = (np.arange(s, dtype=np.float32) / s)[None, :, None]
    out[:, :s] = a[:, :s] * k + a[:, w:] * (1 - k)
    return out


def loop_y(a: np.ndarray, s: int) -> np.ndarray:
    return np.transpose(loop_x(np.transpose(a, (1, 0, 2)), s), (1, 0, 2))


def drop_specks(alpha: np.ndarray, min_area: int) -> np.ndarray:
    """小さな不透明のかけら（もやの中の点）を消す"""
    h, w = alpha.shape
    seen = np.zeros_like(alpha, bool)
    keep = alpha.copy()
    for y0, x0 in zip(*np.nonzero(alpha)):
        if seen[y0, x0]:
            continue
        comp, q = [], deque([(y0, x0)])
        seen[y0, x0] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) < min_area:
            for y, x in comp:
                keep[y, x] = False
    return keep


def convert_far(src: Path, dst: Path) -> tuple[float, Image.Image]:
    im = Image.open(src).convert('RGB')
    s = FAR_H / im.height
    im = im.resize((round(im.width * s), FAR_H), Image.Resampling.BOX)
    a = loop_x(np.array(im), SEAM)
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB')
    out.save(dst, optimize=True)
    return s, out


def convert_mid(src: Path, dst: Path, s: float) -> Image.Image:
    im = Image.fromarray(defringe(np.array(Image.open(src).convert('RGBA'))), 'RGBA')
    im = im.resize((round(im.width * s), round(im.height * s)), Image.Resampling.BOX)
    a = loop_x(np.array(im), SEAM)
    solid = drop_specks(a[..., 3] >= 128, 12)
    a[..., 3] = np.where(solid, 255, 0)
    a[~solid, :3] = 0
    rows = np.where(solid.any(1))[0]
    a = a[max(0, rows.min() - 1) :] if len(rows) else a
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    out.save(dst, optimize=True)
    return out


def defringe(a: np.ndarray, k: int = 3) -> np.ndarray:
    """生成した絵の透明の縁にある色のにじみ（赤・黄・緑の縁取り）を、元の大きさのまま k ドット削る"""
    solid = Image.fromarray(((a[..., 3] >= 200) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * k + 1))
    m = np.array(solid) > 0
    a = a.copy()
    a[~m] = 0
    return a


def bbox(a: np.ndarray) -> tuple[int, int, int, int]:
    m = a[..., 3] > 40
    ys, xs = np.where(m)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def convert_ground(src: Path, dst: Path) -> tuple[int, Image.Image]:
    a = np.array(Image.open(src).convert('RGBA'))
    if (a[..., 3] < 40).mean() < 0.02:
        # 透明になっていない（黒い背景）：暗い所を透明扱いにする
        a[..., 3] = np.where(a[..., :3].max(-1) > 24, 255, 0)
    H, W = a.shape[:2]
    quads = [a[: H // 2, : W // 2], a[: H // 2, W // 2 :], a[H // 2 :, : W // 2], a[H // 2 :, W // 2 :]]
    tiles = []
    for q in quads[:3]:
        x0, y0, x1, y1 = bbox(q)
        ins = round(min(x1 - x0, y1 - y0) * 0.05)  # 縁のにじみと、端の欠けを避けて内側を使う
        x0, y0, x1, y1 = x0 + ins, y0 + ins, x1 - ins, y1 - ins
        side = min(x1 - x0, y1 - y0)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        sq = q[cy - side // 2 : cy - side // 2 + side, cx - side // 2 : cx - side // 2 + side]
        n = TILE + TSEAM
        t = np.array(Image.fromarray(sq, 'RGBA').resize((n, n), Image.Resampling.BOX)).astype(np.float32)
        t = loop_y(loop_x(t, TSEAM), TSEAM)
        t[..., 3] = 255
        tiles.append(np.clip(t, 0, 255).astype(np.uint8))
    # 草の帯
    q = defringe(quads[3])
    x0, y0, x1, y1 = bbox(q)
    ins = round((x1 - x0) * 0.04)
    strip = q[y0 : y1 - ins, x0 + ins : x1 - ins]
    n = TILE + TSEAM
    sh = round(strip.shape[0] * n / strip.shape[1])
    g = np.array(Image.fromarray(strip, 'RGBA').resize((n, sh), Image.Resampling.BOX)).astype(np.float32)
    g = loop_x(g, TSEAM)
    g[..., 3] = np.where(g[..., 3] >= 128, 255, 0)
    cover = (g[..., 3] > 0).mean(1)
    grass_top = int(np.argmax(cover >= 0.85))
    g = np.clip(g, 0, 255).astype(np.uint8)
    hh = max(TILE, g.shape[0])
    sheet = np.zeros((hh, TILE * 4, 4), np.uint8)
    for i, t in enumerate(tiles):
        sheet[:TILE, i * TILE : (i + 1) * TILE] = t
    sheet[: g.shape[0], 3 * TILE : 4 * TILE] = g
    out = Image.fromarray(sheet, 'RGBA')
    out.save(dst, optimize=True)
    return grass_top, out


def main() -> None:
    ids = sys.argv[1:]
    if not ids:
        print(__doc__)
        sys.exit(1)
    OUT_BG.mkdir(parents=True, exist_ok=True)
    OUT_T.mkdir(parents=True, exist_ok=True)
    PREVIEW.mkdir(parents=True, exist_ok=True)
    for tid in ids:
        entry = []
        parts: list[Image.Image] = []
        far = SRC / f'{tid}_far.png'
        s = FAR_H / 1024
        if far.exists():
            s, fim = convert_far(far, OUT_BG / f'{tid}_far.png')
            parts.append(fim.convert('RGBA'))
            entry.append('layers: true')
        mid = SRC / f'{tid}_mid.png'
        if mid.exists():
            mim = convert_mid(mid, OUT_BG / f'{tid}_mid.png', s)
            if parts:
                comp = parts[0].copy()
                comp.alpha_composite(mim, (0, comp.height - mim.height))
                parts[0] = comp
            else:
                parts.append(mim)
        ground = SRC / f'{tid}_ground.png'
        if ground.exists():
            gt, gim = convert_ground(ground, OUT_T / f'{tid}.png')
            # 確認用：4つを 3×3 に並べて継ぎ目を見る
            big = Image.new('RGBA', (gim.width * 3, gim.height * 3))
            for i in range(3):
                for j in range(3):
                    big.paste(gim, (i * gim.width, j * gim.height))
            parts.append(big.resize((big.width * 2, big.height * 2), Image.Resampling.NEAREST))
            entry.append(f'ground: {{ grassTop: {gt} }}')
        if parts:
            W = max(p.width for p in parts)
            H = sum(p.height + 8 for p in parts)
            pv = Image.new('RGBA', (W, H), (40, 160, 60, 255))
            y = 0
            for p in parts:
                pv.alpha_composite(p, (0, y))
                y += p.height + 8
            pv.save(PREVIEW / f'bg_{tid}.png')
        print(f"  {tid}: {{ {', '.join(entry)} }},")


if __name__ == '__main__':
    main()
