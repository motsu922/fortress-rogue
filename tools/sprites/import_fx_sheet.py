#!/usr/bin/env python3
"""
固有スキルのエフェクト一覧シート（art/source/fx_unique_sheet.png。左に名前の札、右に8コマずつ20行＋弾の絵の行。
背景が透明ではなく光るグラデーションで塗られている）から、
  - エフェクト1種類ずつの横一列8コマの透明PNG（art/source/fx2/fx_{ID}.png）→ convert_sprites.py --only effects で変換
  - 弾の絵8個（public/sprites/proj_{わざID}.png と manifest.projectiles）
を作る。

背景の抜き方：各行の帯の上端と下端（行と行のすき間＝背景だけ）をぼかして縦に補間した色を背景とみなし、
そこからの色の差が大きいドットほど不透明にする（差が小さい＝背景のもやは透明）。

  python3 tools/sprites/import_fx_sheet.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source' / 'fx_unique_sheet.png'
OUT_FX = ROOT / 'art' / 'source' / 'fx2'
OUT = ROOT / 'public' / 'sprites'

# 左の名前の札の上端（行の位置）
TOPS = [9, 59, 107, 156, 207, 258, 309, 358, 406, 451, 495, 538, 583, 626, 669, 710, 751, 793, 835, 878, 948]
NAMES = ['lightning', 'moon', 'frost', 'gold', 'meteor', 'keg', 'cannon', 'spark', 'crack', 'shadow_bind',
         'sleep', 'sakura', 'time', 'revive', 'ward', 'decoy', 'burn', 'regen', 'slash', 'dice', 'projectiles']
X0 = 175  # 名前の札より右
# 弾の絵の並び → わざID と、ゲームでの長さ（戦闘座標）
PROJ = [('thunder_spear', 26), ('powder_keg', 16), ('cannon', 12), ('time_sand', 13), ('gold_flask', 13), ('moon_triple', 22), ('root_arrow', 22), ('dice_shot', 11)]


def cut_band(img: Image.Image, i: int) -> np.ndarray:
    im = np.array(img).astype(float)
    blur = np.array(img.filter(ImageFilter.GaussianBlur(3))).astype(float)
    H = im.shape[0]
    y0 = max(0, TOPS[i] - 8)
    y1 = (TOPS[i + 1] - 8) if i + 1 < len(TOPS) else min(H, TOPS[i] + 70)
    band = im[y0:y1, X0:]
    t = np.linspace(0, 1, y1 - y0)[:, None, None]
    bg = blur[y0, X0:][None] * (1 - t) + blur[y1 - 1, X0:][None] * t
    mag = np.sqrt(((band - bg) ** 2).sum(-1))
    a = np.clip((mag - 18) / 55, 0, 1)
    rgba = np.zeros(band.shape[:2] + (4,), np.uint8)
    rgba[..., :3] = np.clip(band, 0, 255)
    rgba[..., 3] = (a * 255).astype(np.uint8)
    return rgba


def main() -> None:
    img = Image.open(SRC).convert('RGB')
    OUT_FX.mkdir(parents=True, exist_ok=True)
    for i, n in enumerate(NAMES[:-1]):
        Image.fromarray(cut_band(img, i), 'RGBA').save(OUT_FX / f'fx_{n}.png')
    # 弾の絵：列の投影で8つに分ける
    band = cut_band(img, len(NAMES) - 1)
    vis = band[..., 3] > 60
    cols = vis.sum(0) > 1
    runs, s = [], None
    for x, v in enumerate(cols):
        if v and s is None:
            s = x
        if not v and s is not None:
            if x - s > 8:
                runs.append((s, x))
            s = None
    while len(runs) > len(PROJ):  # 近いかたまり同士をまとめる
        gaps = [runs[k + 1][0] - runs[k][1] for k in range(len(runs) - 1)]
        k = int(np.argmin(gaps))
        runs[k : k + 2] = [(runs[k][0], runs[k + 1][1])]
    if len(runs) != len(PROJ):
        raise SystemExit(f'弾の絵が {len(runs)} 個（{len(PROJ)} 個のはず）')
    manifest_path = OUT / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    for (x0, x1), (wid, world_w) in zip(runs, PROJ):
        crop = band[:, x0:x1]
        ys = np.where((crop[..., 3] > 60).any(1))[0]
        crop = crop[ys.min() : ys.max() + 1]
        im = Image.fromarray(crop, 'RGBA')
        tw = world_w * 2  # 表示倍率0.5
        th = max(2, round(im.height * tw / im.width))
        im = im.resize((tw, th), Image.Resampling.LANCZOS)
        arr = np.array(im)
        arr[arr[..., 3] < 24] = 0
        Image.fromarray(arr, 'RGBA').save(OUT / f'proj_{wid}.png', optimize=True)
        manifest.setdefault('projectiles', {})[wid] = {'file': f'proj_{wid}.png', 'scale': 0.5}
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('ok')


if __name__ == '__main__':
    main()
