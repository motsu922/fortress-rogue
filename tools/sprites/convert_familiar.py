#!/usr/bin/env python3
"""
使い魔（からくり）のシートと弾の絵を、ゲーム用のシートに変換する（DECISIONS 265）。

  python3 tools/sprites/convert_familiar.py

art/source/pixellab/fam_<種類>.json があれば、そちら（絵柄①の PixelLab のシート。DECISIONS 602）を使う。

原画（art/source/familiar_*_v2.png）は、背景が透明（またはマゼンタ一色）で、、6行（出る・待機・構える・撃つ・やられ・壊れる）でコマが並んだ絵。
  1. マゼンタ（とそのにじみ）を透明にする
  2. 行は「絵の無い横の帯」で分け、コマは「絵の無い縦のすき間」で分ける（決まったコマ数になるまで、狭いすき間からつなげる）
  3. 同じ倍率で縮め（なめらかに縮めてから、半透明を透明か不透明に分ける）、足元（いちばん下の行の絵の中心）をコマの下端中央にそろえる
  4. 全部のコマを同じ大きさにして、行ごとに並べた1枚のシートにする
  5. public/sprites/manifest.json の "familiars"（使い魔）と "familiarShot"（弾）に登録する
弾は横一列4コマ（回る）。
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source'
OUT = ROOT / 'public' / 'sprites'

ANIMS = ['appear', 'idle', 'aim', 'shoot', 'hit', 'break']
FPS = {'appear': 10, 'idle': 6, 'aim': 10, 'shoot': 14, 'hit': 12, 'break': 10}

# 種類 → 原画・各行のコマ数・待機のコマの高さ（ゲームの絵のドット。表示倍率 0.5 で戦闘の座標はこの半分）
SHEETS = {
    # pl_pick：PixelLab のシートから拾うコマを種類ごとに変える（大砲人形はやられの1コマ目で撃ってしまうので飛ばす）
    'cannon': {'file': 'familiar_cannon_v2.png', 'rows': [4, 3, 4, 5, 3, 5], 'idle_h': 66, 'pl_pick': {'hit': ('hurt_death', 2, 4), 'break': ('hurt_death', 5, 8)}},
    'soldier': {'file': 'familiar_soldier_v2.png', 'rows': [4, 3, 4, 5, 3, 5], 'idle_h': 52},
    'knight': {'file': 'familiar_knight_v2.png', 'rows': [4, 3, 4, 7, 4, 7], 'idle_h': 80, 'even': [3, 5]},
    # 冥府の兵（ザカールの冥府の門。DECISIONS 497）。原画は煙の背景を抜いた物（familiar_shadow_v1_raw.png → familiar_shadow_v1.png）。撃つ行は8コマ
    'shadow': {'file': 'familiar_shadow_v1.png', 'rows': [4, 3, 4, 8, 4, 7], 'idle_h': 76, 'even': [3, 5]},
}
SHOT = {'file': 'familiar_shot_v2.png', 'frames': 4, 'h': 20}

# 絵柄①で描き直した使い魔（DECISIONS 602）。PixelLab の5動作のシート（art/source/pixellab/fam_<種類>.png と .json。
# pixellab_remake.py sheet fam_<種類> で作る）から、6行（出る・待機・構える・撃つ・やられ・壊れる）を拾う。
# 縮めない（ドットをつぶさない）。表示倍率は待機の高さが今までと同じ（idle_h × 0.5）になるよう決める。
# 動作 → 使い魔の行：run＝出る、idle＝待機、cast＝構える、attack＝撃つ、hurt_death の前半＝やられ・後半＝壊れる
PL_PICK = {
    'appear': ('run', 1, 8), 'idle': ('idle', 0, 6), 'aim': ('cast', 1, 6),
    'shoot': ('attack', 1, 8), 'hit': ('hurt_death', 1, 3), 'break': ('hurt_death', 4, 8),
}


def key_out(path: Path) -> np.ndarray:
    """マゼンタの背景を透明にした RGBA（0〜255）"""
    src = np.array(Image.open(path).convert('RGBA'))
    a = src[..., :3].astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # マゼンタ：赤と青が強く、緑が弱い。にじみ（キャラの色と混ざった縁）も消す
    mag = (r > 150) & (b > 150) & (g < 110) & (np.abs(r - b) < 90)
    # 透明の原画（背景を抜いてある）はそのアルファも使う（半透明の縁は不透明か透明に分ける）
    alpha = np.where(mag | (src[..., 3] < 128), 0, 255).astype(np.uint8)
    out = np.dstack([a.astype(np.uint8), alpha])
    return out


def runs(mask: np.ndarray, min_gap: int) -> list[tuple[int, int]]:
    """True の続く区間（min_gap より狭いすき間はつなげる）"""
    idx = np.nonzero(mask)[0]
    if not len(idx):
        return []
    out = [[idx[0], idx[0]]]
    for i in idx[1:]:
        if i - out[-1][1] <= min_gap:
            out[-1][1] = i
        else:
            out.append([i, i])
    return [(s, e + 1) for s, e in out]


def merge_to(spans: list[tuple[int, int]], n: int) -> list[tuple[int, int]]:
    """区間が n 個になるまで、いちばん狭いすき間をつなげる"""
    spans = list(spans)
    while len(spans) > n:
        gaps = [spans[i + 1][0] - spans[i][1] for i in range(len(spans) - 1)]
        k = int(np.argmin(gaps))
        spans[k] = (spans[k][0], spans[k + 1][1])
        del spans[k + 1]
    return spans


def split_even(dens: np.ndarray, n: int) -> list[tuple[int, int]]:
    """絵の量 dens（線ごと）を n 個に、等間隔の付近のいちばん少ない所で分ける"""
    xs = np.nonzero(dens)[0]
    lo_, hi_ = int(xs.min()), int(xs.max()) + 1
    step = (hi_ - lo_) / n
    cuts = [lo_]
    for i in range(1, n):
        c = lo_ + step * i
        lo, hi = int(c - step * 0.3), int(c + step * 0.3)
        cuts.append(lo + int(np.argmin(dens[lo:hi])))
    cuts.append(hi_)
    return list(zip(cuts[:-1], cuts[1:]))


def cut_frames(img: np.ndarray, rows: list[int], even: tuple[int, ...] = ()) -> list[list[np.ndarray]]:
    """even：破片や光の尾がコマどうしをつなぐ行（等間隔の付近で切る）"""
    solid = img[..., 3] > 0
    row_spans = merge_to(runs(solid.any(axis=1), 6), len(rows))
    if len(row_spans) != len(rows):
        # 行どうしがくっついている原画：だいたい等間隔のはずなので、その付近でいちばん絵の少ない横の線で切る
        dens = solid.sum(axis=1)
        ys = np.nonzero(dens)[0]
        top, bot = int(ys.min()), int(ys.max()) + 1
        step = (bot - top) / len(rows)
        cuts = [top]
        for i in range(1, len(rows)):
            c = top + step * i
            lo, hi = int(c - step * 0.3), int(c + step * 0.3)
            cuts.append(lo + int(np.argmin(dens[lo:hi])))
        cuts.append(bot)
        row_spans = list(zip(cuts[:-1], cuts[1:]))
    out = []
    for r, ((y0, y1), n) in enumerate(zip(row_spans, rows)):
        band = img[y0:y1]
        col_spans = merge_to(runs((band[..., 3] > 0).any(axis=0), 3), n)
        if len(col_spans) != n or r in even:
            # コマどうしが（飛び散る破片などで）つながっている行：だいたい等間隔として、その付近でいちばん絵の少ない縦の線で切る
            col_spans = split_even((band[..., 3] > 0).sum(axis=0), n)
        out.append([band[:, x0:x1] for x0, x1 in col_spans])
    return out


def trim(a: np.ndarray) -> np.ndarray:
    ys, xs = np.nonzero(a[..., 3] > 0)
    if not len(ys):
        return a[:1, :1]
    return a[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1]


def shrink(a: np.ndarray, k: float) -> np.ndarray:
    im = Image.fromarray(a, 'RGBA')
    w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
    # 色は透明のところの色が混ざらないよう、アルファを掛けてから縮める
    pre = np.array(im).astype(np.float32)
    pre[..., :3] *= pre[..., 3:4] / 255
    small = np.array(Image.fromarray(pre.clip(0, 255).astype(np.uint8), 'RGBA').resize((w, h), Image.Resampling.BOX)).astype(np.float32)
    al = small[..., 3:4]
    rgb = np.where(al > 0, small[..., :3] * 255 / np.maximum(al, 1), 0)
    out = np.dstack([rgb, np.where(al[..., 0] >= 110, 255, 0)]).clip(0, 255).astype(np.uint8)
    return out


def feet_x(a: np.ndarray) -> float:
    """足元（下の 1/5 の絵）の横の中心"""
    h = a.shape[0]
    ys, xs = np.nonzero(a[h - max(2, h // 5):, :, 3] > 0)
    return float(xs.mean()) if len(xs) else a.shape[1] / 2


def build(kind: str, d: dict, manifest: dict) -> None:
    img = key_out(SRC / d['file'])
    frames = [[trim(f) for f in row] for row in cut_frames(img, d['rows'], tuple(d.get('even', ())))]
    k = d['idle_h'] / max(f.shape[0] for f in frames[1])
    small = [[trim(shrink(f, k)) for f in row] for row in frames]
    # コマの大きさ：足元の中心から左右どちらにも入る幅
    half = max(max(fx, f.shape[1] - fx) for row in small for f in row for fx in [feet_x(f)])
    fw = int(np.ceil(half * 2)) + 2
    fh = max(f.shape[0] for row in small for f in row) + 1
    cols = max(d['rows'])
    sheet = np.zeros((fh * len(d['rows']), fw * cols, 4), np.uint8)
    for r, row in enumerate(small):
        for c, f in enumerate(row):
            x0 = int(round(fw / 2 - feet_x(f)))
            y0 = fh - f.shape[0]
            sheet[r * fh + y0: r * fh + y0 + f.shape[0], c * fw + x0: c * fw + x0 + f.shape[1]] = f
    name = f'familiar_{kind}.png'
    Image.fromarray(sheet, 'RGBA').save(OUT / name, optimize=True)
    manifest.setdefault('familiars', {})[kind] = {
        'file': name, 'frameWidth': fw, 'frameHeight': fh, 'scale': 0.5,
        'animations': {a: {'row': i, 'frames': n, 'fps': FPS[a]} for i, (a, n) in enumerate(zip(ANIMS, d['rows']))},
    }
    print(kind, name, f'{fw}x{fh}', 'x', k)


def build_pixellab(kind: str, d: dict, manifest: dict) -> bool:
    jp = SRC / 'pixellab' / f'fam_{kind}.json'
    if not jp.exists():
        return False
    j = json.loads(jp.read_text(encoding='utf-8'))
    sheet = np.array(Image.open(SRC / 'pixellab' / j['sheet']).convert('RGBA'))
    cell, gap, names = j['cell'], j['gap'], j['row_names']
    cellat = lambda r, c: sheet[r * (cell + gap): r * (cell + gap) + cell, c * (cell + gap): c * (cell + gap) + cell]
    rows = []
    for a, n in zip(ANIMS, d['rows']):
        src, lo, hi = {**PL_PICK, **d.get('pl_pick', {})}[a]
        rows.append([cellat(names.index(src), int(round(i))) for i in np.linspace(lo, hi, n)])
    # どの行も同じ升目の同じ位置に足元があるので、全コマの絵の入る範囲を、待機の足元を中心・下端にして切り出す
    idle0 = rows[1][0][..., 3] > 0
    ys, _ = np.nonzero(idle0)
    foot_y = int(ys.max()) + 1
    fx = feet_x(rows[1][0][: foot_y])
    allm = np.zeros((cell, cell), bool)
    for row in rows:
        for f in row:
            allm |= f[..., 3] > 0
    ys, xs = np.nonzero(allm)
    half = int(np.ceil(max(fx - xs.min(), xs.max() + 1 - fx)))
    x0, y0 = int(round(fx)) - half, int(ys.min())
    fw, fh = half * 2, foot_y - y0
    out = np.zeros((fh * len(rows), fw * max(d['rows']), 4), np.uint8)
    for r, row in enumerate(rows):
        for c, f in enumerate(row):
            pad = np.zeros((cell + 2 * fw, cell + 2 * fw, 4), np.uint8)
            pad[fw:fw + cell, fw:fw + cell] = f
            out[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = pad[fw + y0: fw + foot_y, fw + x0: fw + x0 + fw]
    ih = foot_y - int(np.nonzero(idle0)[0].min())
    name = f'familiar_{kind}.png'
    Image.fromarray(out, 'RGBA').save(OUT / name, optimize=True)
    manifest.setdefault('familiars', {})[kind] = {
        'file': name, 'frameWidth': fw, 'frameHeight': fh, 'scale': round(d['idle_h'] * 0.5 / ih, 3),
        'animations': {a: {'row': i, 'frames': n, 'fps': FPS[a]} for i, (a, n) in enumerate(zip(ANIMS, d['rows']))},
    }
    print(kind, name, f'{fw}x{fh}', 'pixellab scale', manifest['familiars'][kind]['scale'])
    return True


def build_shot(manifest: dict) -> None:
    img = key_out(SRC / SHOT['file'])
    band = img
    spans = merge_to(runs((band[..., 3] > 0).any(axis=0), 3), SHOT['frames'])
    frames = [trim(band[:, x0:x1]) for x0, x1 in spans]
    k = SHOT['h'] / max(f.shape[0] for f in frames)
    small = [trim(shrink(f, k)) for f in frames]
    fw = max(f.shape[1] for f in small) + 2
    fh = max(f.shape[0] for f in small) + 2
    sheet = np.zeros((fh, fw * len(small), 4), np.uint8)
    for c, f in enumerate(small):
        # 玉（右寄りの丸い部分）を中心に：右端からそろえる
        x0 = c * fw + fw - 1 - f.shape[1]
        y0 = (fh - f.shape[0]) // 2
        sheet[y0: y0 + f.shape[0], x0: x0 + f.shape[1]] = f
    Image.fromarray(sheet, 'RGBA').save(OUT / 'familiar_shot.png', optimize=True)
    manifest['familiarShot'] = {'file': 'familiar_shot.png', 'frameWidth': fw, 'frameHeight': fh, 'frames': len(small), 'fps': 14, 'scale': 0.5}
    print('shot', f'{fw}x{fh}')


def main() -> None:
    mp = OUT / 'manifest.json'
    manifest = json.loads(mp.read_text(encoding='utf-8'))
    for kind, d in SHEETS.items():
        if build_pixellab(kind, d, manifest):
            continue
        if (SRC / d['file']).exists():
            build(kind, d, manifest)
    if (SRC / SHOT['file']).exists():
        build_shot(manifest)
    mp.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
