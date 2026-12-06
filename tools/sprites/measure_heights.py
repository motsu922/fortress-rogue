"""英雄の身長（待機1コマ目の、足から頭までの絵の高さ）を測って、
src/rendering/unitHeights.ts に書き出す。ゲームはこの表で、英雄ごとの表示倍率を補正して
全員の身長をそろえる（DECISIONS 277）。

絵を差し替えたら、もう一度実行する:
    python3 tools/sprites/measure_heights.py
対象の英雄は tools/sprites/hero_ids.txt（空白区切り）。
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'public/sprites/manifest.json'
OUT = ROOT / 'src/rendering/unitHeights.ts'
IDS = (Path(__file__).parent / 'hero_ids.txt').read_text().split()


def content_height(path: Path, fw: int, fh: int, row: int) -> int:
    im = np.asarray(Image.open(path).convert('RGBA'))
    fr = im[row * fh:(row + 1) * fh, 0:fw, 3]
    ys = np.nonzero(fr.max(axis=1) > 0)[0]
    return int(ys[-1] - ys[0] + 1) if len(ys) else fh


def main():
    m = json.loads(MANIFEST.read_text())
    out = {}
    for uid in IDS:
        d = m['units'].get(uid)
        if not d:
            continue
        row = d.get('animations', {}).get('idle', {}).get('row', 0)
        out[uid] = content_height(ROOT / 'public/sprites' / d['file'], d['frameWidth'], d['frameHeight'], row)
    lines = [f"  {k}: {v}," for k, v in out.items()]
    OUT.write_text(
        "/**\n"
        " * 英雄の身長（シートの待機1コマ目の、足から頭までの絵の高さ・元絵のピクセル）。\n"
        " * tools/sprites/measure_heights.py が書き出す。手で直さない。DECISIONS 277。\n"
        " */\n"
        "export const UNIT_CONTENT_HEIGHT: Record<string, number> = {\n" + "\n".join(lines) + "\n};\n"
    )
    print(f'{len(out)} heroes ->', OUT.relative_to(ROOT))


if __name__ == '__main__':
    main()
