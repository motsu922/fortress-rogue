#!/usr/bin/env python3
"""
組み合わせの4人（DECISIONS 480）の弾の絵2枚（art/source/combo_proj/projectiles_{1,2}.png、透明背景で縦に3つずつ）から
public/sprites/proj_{わざID}.png と manifest.projectiles を作る。周りの淡い光（半透明）は落とす。

  python3 tools/sprites/import_combo_proj.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source' / 'combo_proj'
OUT = ROOT / 'public' / 'sprites'
# (原画, 縦の範囲, わざID, 戦闘座標での横幅)
PROJ = [
    ('projectiles_1.png', (40, 300), 'flame_bolt', 16),
    ('projectiles_1.png', (330, 560), 'magnet_shot', 11),
    ('projectiles_1.png', (590, 990), 'big_magnet', 17),
    ('projectiles_2.png', (30, 260), 'firework', 12),
    ('projectiles_2.png', (290, 660), 'starmine', 18),
    ('projectiles_2.png', (665, 985), 'flag_throw', 26),
]
CORE = 150  # これより薄いαは光とみなして落とす


def main() -> None:
    manifest_path = OUT / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    for file, (y0, y1), wid, world_w in PROJ:
        im = np.array(Image.open(SRC / file).convert('RGBA'))[y0:y1].copy()
        im[im[..., 3] < CORE] = 0
        ys, xs = np.where(im[..., 3] > 0)
        crop = Image.fromarray(im[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1], 'RGBA')
        tw = world_w * 2  # 表示倍率0.5
        th = max(2, round(crop.height * tw / crop.width))
        arr = np.array(crop.resize((tw, th), Image.Resampling.LANCZOS))
        arr[..., 3] = np.where(arr[..., 3] >= 110, 255, 0)
        Image.fromarray(arr, 'RGBA').save(OUT / f'proj_{wid}.png', optimize=True)
        manifest.setdefault('projectiles', {})[wid] = {'file': f'proj_{wid}.png', 'scale': 0.5}
        print(wid, tw, th)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
