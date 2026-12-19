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
from PIL import Image, ImageFilter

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


def components(mask: np.ndarray, step: int = 4, grow: int = 3) -> list[dict]:
    """つながった塊を探す（縮小した絵で。近くの粒は grow だけ太らせてまとめる）"""
    small = Image.fromarray((mask * 255).astype(np.uint8)).resize((mask.shape[1] // step, mask.shape[0] // step), Image.BOX)
    small = small.point(lambda v: 255 if v > 20 else 0)
    if grow:
        small = small.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    m = np.asarray(small) > 0
    h, w = m.shape
    lab = np.zeros((h, w), dtype=np.int32)
    out = []
    n = 0
    for sy in range(h):
        for sx in range(w):
            if not m[sy, sx] or lab[sy, sx]:
                continue
            n += 1
            stack = [(sy, sx)]
            lab[sy, sx] = n
            pts = []
            while stack:
                y, x = stack.pop()
                pts.append((y, x))
                for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= yy < h and 0 <= xx < w and m[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        stack.append((yy, xx))
            ys = [p[0] for p in pts]
            xs = [p[1] for p in pts]
            out.append({'area': len(pts), 'cy': sum(ys) / len(ys) * step, 'box': (min(xs) * step, min(ys) * step, (max(xs) + 1) * step, (max(ys) + 1) * step), 'label': n})
    return out, lab, step


def pick_items(a: np.ndarray, count: int) -> list[tuple[int, int, int, int]] | None:
    """段ごとに1個：大きい塊を縦の位置で count 段に分け、各段でいちばん大きい塊を選ぶ"""
    for thr, grow in ((60, 0), (24, 0), (24, 1), (120, 0)):
        comps, lab, step = components(a > thr, grow=grow)
        if not comps:
            continue
        big = max(c['area'] for c in comps)
        comps = [c for c in comps if c['area'] >= big * 0.04]
        if len(comps) < count:
            continue
        comps.sort(key=lambda c: c['cy'])
        gaps = sorted(range(1, len(comps)), key=lambda i: comps[i]['cy'] - comps[i - 1]['cy'], reverse=True)[: count - 1]
        cuts = [0] + sorted(gaps) + [len(comps)]
        rows = [comps[cuts[i]:cuts[i + 1]] for i in range(count)]
        # 段どうしの間が段の中より広いことを確かめる
        if any(not r for r in rows):
            continue
        boxes = []
        for r in rows:
            c = max(r, key=lambda c: c['area'])
            x0, y0, x1, y1 = c['box']
            # 太らせた分を戻して、元の解像度で余白を切る
            sub = a[y0:y1, x0:x1] > 24
            region = np.kron(lab[y0 // step:y1 // step, x0 // step:x1 // step] == c['label'], np.ones((step, step), dtype=bool))[: sub.shape[0], : sub.shape[1]]
            sub = sub & region
            ys, xs = np.where(sub)
            if len(ys) == 0:
                break
            boxes.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1, c['label'], thr, grow))
        else:
            return boxes, lab, step
    return None


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry' in sys.argv
    if len(args) != 2 or int(args[0]) not in SHEETS:
        print(__doc__)
        return 2
    names = SHEETS[int(args[0])]
    img = Image.open(args[1]).convert('RGBA')
    a = alpha_of(img)
    res = pick_items(a, len(names))
    if not res:
        print('段ごとに分けられませんでした')
        return 1
    boxes, lab, step = res
    rgba = np.asarray(img).copy()
    rgba[..., 3] = np.minimum(rgba[..., 3], a.clip(0, 255).astype(np.uint8))
    clean = Image.fromarray(rgba)
    manifest_path = SPRITES / 'manifest.json'
    manifest = json.loads(manifest_path.read_text())
    for (x0, y0, x1, y1, label, _thr, _grow), name in zip(boxes, names):
        # 選んだ塊だけを残し、隣の物のはみ出しは消す
        keep = np.kron(lab == label, np.ones((step, step), dtype=bool))
        keep = np.pad(keep, ((0, max(0, a.shape[0] - keep.shape[0])), (0, max(0, a.shape[1] - keep.shape[1]))))[: a.shape[0], : a.shape[1]]
        part = np.asarray(clean).copy()
        part[..., 3] = np.where(keep, part[..., 3], 0)
        piece = Image.fromarray(part).crop((x0, y0, x1, y1))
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
