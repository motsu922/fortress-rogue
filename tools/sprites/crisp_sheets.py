"""できあがったドット絵のシート（public/sprites）の輪郭をくっきりさせる（DECISIONS 577）。

縁が薄く背景に溶けるキャラだけに、いちばん外側の1ドットを、その色を暗くした線にする
（convert_sprites.py の 'crisp' の rim と同じ。黒一色ではなく元の色を暗くする。幅1ドットの細い所は暗くしない）。
すでに輪郭が濃いキャラ（騎士・弓・盗賊など）には、かけない。

二重にかけると黒くなりすぎるので、かけた後のファイルの中身（ハッシュ）を crisp_done.json に記録し、
同じ中身ならとばす。切り出し直してファイルが変わったら、もう一度かかる。

    python3 tools/sprites/crisp_sheets.py          # かける
    python3 tools/sprites/crisp_sheets.py --check  # かかっていないものを表示するだけ
"""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / 'public/sprites'
DONE = Path(__file__).parent / 'crisp_done.json'
RIM_DARK = 0.38  # convert_sprites.py と同じ（仮）

# 縁が薄いキャラのシート（待機の絵を並べて見て、縁の暗いドットの割合が低いものから選んだ）。
# marionetta.png・firework_maker.png は convert_sprites.py の 'crisp' で切り出し時にかけている
FILES = [
    'anemone.png', 'olga.png', 'flag_captain.png', 'harmonia.png', 'gold_alchemist.png', 'flower_fairy.png',
    'saint.png', 'frost_witch.png', 'cat_blades.png', 'sakura_miko.png', 'clock_tinker.png', 'moon_huntress.png',
    'shadow_hunter.png', 'life_mage.png', 'drax.png', 'crimson_sword.png', 'elf_archer.png',
]


def rim(im: np.ndarray, k: float = RIM_DARK) -> np.ndarray:
    o = im[..., 3] > 0
    pad = np.pad(o, 1)
    edge = (~pad[:-2, 1:-1]) | (~pad[2:, 1:-1]) | (~pad[1:-1, :-2]) | (~pad[1:-1, 2:])
    edge &= o
    thin = (~pad[1:-1, :-2] & ~pad[1:-1, 2:]) | (~pad[:-2, 1:-1] & ~pad[2:, 1:-1])
    edge &= ~thin
    out = im.copy()
    out[edge, :3] = (out[edge, :3].astype(float) * k).astype(np.uint8)
    return out


def digest(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main() -> None:
    check = '--check' in sys.argv
    done = json.loads(DONE.read_text(encoding='utf-8')) if DONE.exists() else {}
    for f in FILES:
        p = SPRITES / f
        if done.get(f) == digest(p):
            continue
        if check:
            print('未処理', f)
            continue
        out = Image.fromarray(rim(np.array(Image.open(p).convert('RGBA'))), 'RGBA')
        out.save(p, optimize=True)
        done[f] = digest(p)
        print('くっきり', f)
    if not check:
        DONE.write_text(json.dumps(done, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
