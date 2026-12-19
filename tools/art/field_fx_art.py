"""
戦場に残る場の絵（有輝さん作、DECISIONS 475）をゲーム用にそろえる。
  python3 tools/art/field_fx_art.py <名前> <元の絵>
名前：
  zone_ice / zone_miasma  … 凍る大地・瘴気の雲（横 640px の透過 webp）
  gate / gate_exit        … 星門の入口・出口（縦 480px の透過 webp）
  particles               … 舞う粒6つの横並び（1コマ 48×48、横 288px の透過 webp → fx_particles.webp）
- 背景が透過ならそのまま使う。黒い背景なら、明るさをそのまま透け具合にする（光る絵なので、暗い所ほど透ける）。
- 絵のある範囲で切り抜く（場の絵は地面の輪が下の端に来る）。
出力は public/fields/。できたら src/ui/fieldArt.ts の FIELD_ART_READY に名前を足す。
"""
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'fields')
CELL = 48  # src/ui/fieldArt.ts の PARTICLE_CELL と同じ
FLOOR = 10  # これより暗い所は完全に透明（黒い背景のむら）


def to_rgba(path):
    im = Image.open(path)
    im.load()
    rgba = np.asarray(im.convert('RGBA')).astype(np.float32)
    a = rgba[..., 3]
    if a.min() < 250 and (a < 16).mean() > 0.05:
        return rgba  # 背景が透過している
    rgb = rgba[..., :3]
    lum = rgb.max(axis=2)
    alpha = np.clip((lum - FLOOR) / (255 - FLOOR), 0, 1) ** 0.85
    safe = np.maximum(alpha, 1e-3)[..., None]
    col = np.clip(rgb / 255 / safe, 0, 1) * 255  # 透けにした分だけ色を明るく戻す（重ねたときに元の色になる）
    out = np.dstack([col, alpha * 255])
    return out


def crop(rgba, thr=12):
    ys, xs = np.nonzero(rgba[..., 3] > thr)
    if len(xs) == 0:
        return rgba
    return rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def image(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')


def fit_width(im, w):
    return im.resize((w, max(1, round(im.height * w / im.width))), Image.LANCZOS)


def fit_height(im, h):
    return im.resize((max(1, round(im.width * h / im.height)), h), Image.LANCZOS)


def particles(path):
    rgba = to_rgba(path)
    # 透過の絵でも、粒のまわりの暗い影の輪は消す（ゲームでは光として重ねるので、暗い所は透けにする）
    lum = rgba[..., :3].max(axis=2)
    rgba = rgba.copy()
    rgba[..., 3] *= np.clip((lum - 20) / 120, 0, 1)
    content = crop(rgba)
    w = content.shape[1]
    sheet = Image.new('RGBA', (CELL * 6, CELL), (0, 0, 0, 0))
    for i in range(6):
        cell = crop(content[:, round(i * w / 6):round((i + 1) * w / 6)])
        im = image(cell)
        s = (CELL - 4) / max(im.width, im.height)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        sheet.alpha_composite(im, (i * CELL + (CELL - im.width) // 2, (CELL - im.height) // 2))
    return sheet


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    name, src = sys.argv[1], sys.argv[2]
    os.makedirs(OUT, exist_ok=True)
    if name == 'particles':
        out = particles(src)
        dest = os.path.join(OUT, 'fx_particles.webp')
    elif name in ('zone_ice', 'zone_miasma'):
        out = fit_width(image(crop(to_rgba(src))), 640)
        dest = os.path.join(OUT, f'{name}.webp')
    elif name in ('gate', 'gate_exit'):
        out = fit_height(image(crop(to_rgba(src))), 480)
        dest = os.path.join(OUT, f'{name}.webp')
    else:
        print(f'知らない名前: {name}')
        sys.exit(1)
    out.save(dest, 'WEBP', quality=88, method=6)
    print(f'{dest} {out.size}')


if __name__ == '__main__':
    main()
