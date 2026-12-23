"""
歩き・待機・被弾のコマのがたつきを取る（書き出したスプライトシートの後処理）。

原画のコマは「足元」を基準に並べているが、歩きでは足が前後に開くため、
足元の位置で揃えると体（頭・胴）が1コマごとに左右へ跳ぶ（最大で十数ドット）。
ここでは各コマの上半身（姿の上から55%）の重心を、その職業の待機の上半身の位置に揃え直す。
何度かけても結果は同じ（揃っていればずらさない）。

使い方:  python3 tools/sprites/stabilize.py [--check]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'public' / 'sprites'
ROWS_TO_FIX = ('idle', 'walk', 'hit')
UPPER = 0.55


def torso_x(f: np.ndarray) -> float | None:
    a = f[..., 3] > 40
    ys, xs = np.where(a)
    if len(xs) == 0:
        return None
    top, bot = ys.min(), ys.max()
    cut = top + (bot - top) * UPPER
    sel = ys <= cut
    return float(xs[sel].mean())


def stabilize(write: bool = True) -> dict:
    manifest = json.loads((OUT / 'manifest.json').read_text(encoding='utf-8'))
    report: dict = {}
    for uid, u in manifest.get('units', {}).items():
        path = OUT / u['file']
        if 'animations' not in u or not path.exists():  # 変身の一枚絵（form:…）などは対象外
            continue
        sheet = np.array(Image.open(path).convert('RGBA'))
        fw, fh = u['frameWidth'], u['frameHeight']
        anims = u['animations']
        idle = anims.get('idle')
        cols = sheet.shape[1] // fw

        def cell(a: dict, i: int) -> tuple[int, int]:
            # i コマ目の左上（空きマスを詰めたシートは start から通し番号で数える。DECISIONS 682）
            n = a.get('start', a['row'] * cols) + i
            return (n // cols) * fh, (n % cols) * fw

        # 基準：待機の上半身の位置（中央値）
        ref = []
        if idle:
            for i in range(idle['frames']):
                y0, x0 = cell(idle, i)
                fr = sheet[y0 : y0 + fh, x0 : x0 + fw]
                t = torso_x(fr)
                if t is not None:
                    ref.append(t)
        if not ref:
            continue
        target = float(np.median(ref))
        done_rows = set()
        shifts = {}
        for name in ROWS_TO_FIX:
            a = anims.get(name)
            first = cell(a, 0) if a else None
            if not a or a['frames'] < 2 or first in done_rows:
                continue
            done_rows.add(first)
            row = []
            for i in range(a['frames']):
                y0, x0 = cell(a, i)
                fr = sheet[y0 : y0 + fh, x0 : x0 + fw].copy()
                t = torso_x(fr)
                if t is None:
                    row.append(0)
                    continue
                dx = int(round(target - t))
                # 1ドット以内は揃っているとみなす（何度かけても結果が変わらないように）
                if abs(dx) <= 1:
                    dx = 0
                # はみ出さない範囲に抑える
                xs = np.where(fr[..., 3] > 0)[1]
                dx = max(-int(xs.min()), min(dx, fw - 1 - int(xs.max())))
                if dx:
                    out = np.zeros_like(fr)
                    if dx > 0:
                        out[:, dx:] = fr[:, : fw - dx]
                    else:
                        out[:, : fw + dx] = fr[:, -dx:]
                    sheet[y0 : y0 + fh, x0 : x0 + fw] = out
                row.append(dx)
            if any(row):
                shifts[name] = row
        if shifts:
            report[uid] = shifts
            if write:
                Image.fromarray(sheet, 'RGBA').save(path, optimize=True)
    return report


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='書き出さずにずらす量だけ表示する')
    args = ap.parse_args()
    print(json.dumps(stabilize(write=not args.check), ensure_ascii=False))


if __name__ == '__main__':
    main()
