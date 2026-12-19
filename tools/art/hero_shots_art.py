#!/usr/bin/env python3
"""英雄ごとの投擲物の絵を、生成した並べ絵から1個ずつ切り出す（DECISIONS 480）。

使い方:
  python3 tools/art/hero_shots_art.py <シート番号 1-6> <並べ絵.png> [--dry]

並べ絵は上から下へ1段に1個。透明の行で段を分け、余白を切り、
public/sprites/proj_<名前>.png に書き、public/sprites/manifest.json の projectiles に登録する。
背景が透明でない絵は、四隅の色を背景として抜く。
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / 'public' / 'sprites'

# シートごとの段の順（上から）。名前は manifest の projectiles のキー
SHEETS = {
    1: ['hero_storm_dragoon', 'thunder_spear'],
    2: ['hero_storm', 'hero_elf_archer', 'hero_shadow_hunter', 'hero_phantom', 'hero_cat_blades', 'hero_abyss_knight'],
    3: ['hero_vulcan', 'hero_frost_witch', 'hero_star_princess', 'hero_sakura_miko', 'hero_flower_fairy', 'hero_harmonia'],
    4: ['hero_medic', 'hero_twilight_priest', 'hero_seraph_knight', 'hero_guardian', 'hero_crimson_sword', 'hero_dragonblood'],
    5: ['hero_vulcan_titan', 'hero_smoke_alchemist', 'hero_powder_alchemist', 'hero_porter', 'hero_clock_tinker', 'hero_anemone'],
    6: ['hero_phantom_mirage', 'hero_iron_gunner', 'hero_quick_gunner', 'hero_gambler', 'hero_marionetta'],
}
# 出力の横幅（px）。ゲーム内の長さは src/data/heroShots.ts の len で決まる。槍は長く細いので広め
OUT_W = {'hero_storm_dragoon': 192, 'thunder_spear': 208}
DEFAULT_W = 72


def alpha_of(img: Image.Image) -> np.ndarray:
    rgba = np.asarray(img.convert('RGBA')).astype(np.int16)
    a = rgba[..., 3]
    if (a < 250).mean() > 0.2:
        return a
    # 透明でない絵：四隅の平均色に近い所を背景にする
    h, w = a.shape
    corners = np.concatenate([rgba[:8, :8, :3].reshape(-1, 3), rgba[:8, -8:, :3].reshape(-1, 3), rgba[-8:, :8, :3].reshape(-1, 3), rgba[-8:, -8:, :3].reshape(-1, 3)])
    bg = corners.mean(axis=0)
    dist = np.abs(rgba[..., :3] - bg).sum(axis=2)
    return np.where(dist < 60, 0, 255).astype(np.int16)


def bands(mask_rows: np.ndarray, min_gap: int = 6, min_h: int = 6) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    start = None
    gap = 0
    for y, on in enumerate(mask_rows):
        if on:
            if start is None:
                start = y
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                end = y - gap + 1
                if end - start >= min_h:
                    out.append((start, end))
                start = None
                gap = 0
    if start is not None and len(mask_rows) - start >= min_h:
        out.append((start, len(mask_rows)))
    return out


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry' in sys.argv
    if len(args) != 2 or int(args[0]) not in SHEETS:
        print(__doc__)
        return 2
    names = SHEETS[int(args[0])]
    img = Image.open(args[1]).convert('RGBA')
    a = alpha_of(img)
    rows = (a > 24).sum(axis=1) > 2
    found = bands(rows)
    if len(found) != len(names):
        print(f'段の数が合いません: 見つかった {len(found)} / 期待 {len(names)} → {found}')
        return 1
    rgba = np.asarray(img).copy()
    rgba[..., 3] = np.minimum(rgba[..., 3], a.clip(0, 255).astype(np.uint8))
    clean = Image.fromarray(rgba)
    manifest_path = SPRITES / 'manifest.json'
    manifest = json.loads(manifest_path.read_text())
    for (y0, y1), name in zip(found, names):
        band = a[y0:y1]
        cols = np.where((band > 24).sum(axis=0) > 0)[0]
        x0, x1 = int(cols.min()), int(cols.max()) + 1
        piece = clean.crop((x0, y0, x1, y1))
        w = OUT_W.get(name, DEFAULT_W)
        h = max(1, round(piece.height * w / piece.width))
        piece = piece.resize((w, h), Image.LANCZOS)
        out = SPRITES / f'proj_{name}.png'
        print(f'{name}: {x1 - x0}x{y1 - y0} → {w}x{h} {out.name}')
        if not dry:
            piece.save(out, optimize=True)
            manifest.setdefault('projectiles', {})[name] = {'file': out.name, 'scale': 0.5}
    if not dry:
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
