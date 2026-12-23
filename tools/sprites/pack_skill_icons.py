"""
わざ・連鎖のアイコン（art/icons_cut/icon_{ID}.png、192×192）を1枚の絵にまとめる。
公開先のファイル数に上限があるため、1つずつのファイルにはしない（DECISIONS 374）。

使い方: python3 tools/sprites/pack_skill_icons.py
出力: public/sprites/icons/skill_icons.webp と skill_icons.json（{"size":192,"cols":N,"ids":[...]}）
WebP は可逆（lossless・exact）で、PNG とピクセル単位で同じ。ファイルが小さい（約 9.2MB → 約 7.7MB。DECISIONS 682）。
ゲームは1枚のテクスチャのまま、アイコンごとに名前付きのコマと icon_{ID} の別名を置いて使う（src/rendering/iconAtlas.ts）。
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'icons_cut'
OUT = ROOT / 'public' / 'sprites' / 'icons'
SIZE = 192
COLS = 10


def main() -> None:
    files = sorted(SRC.glob('icon_*.png'))
    ids = [f.stem[len('icon_'):] for f in files]
    rows = -(-len(ids) // COLS)
    sheet = Image.new('RGBA', (COLS * SIZE, rows * SIZE))
    for i, f in enumerate(files):
        im = Image.open(f).convert('RGBA')
        if im.size != (SIZE, SIZE):
            im = im.resize((SIZE, SIZE), Image.LANCZOS)
        sheet.alpha_composite(im, ((i % COLS) * SIZE, (i // COLS) * SIZE))
    sheet.save(OUT / 'skill_icons.webp', lossless=True, quality=100, method=6, exact=True)
    (OUT / 'skill_icons.json').write_text(json.dumps({'size': SIZE, 'cols': COLS, 'ids': ids}, ensure_ascii=False) + '\n')
    print(len(ids), 'icons', sheet.size)


if __name__ == '__main__':
    main()
