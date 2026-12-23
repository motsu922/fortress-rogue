"""大技のドット演出：PixelLab の vfx 書き出し（art/source/vfx）を技ごとの色に塗り替えて並べ直す。

  python3 -I tools/art/skill_pixels.py

各ピクセルの明るさを、技の Blender 映像と同じ色（空・主色・光・白）の段に置き換える。
加算合成で映像に重ねるので、暗い段はほとんど足されず、明るい芯だけが光として乗る。
出力：public/fields/skills/px/<film>-burst.png・<film>-sigil.png と src/data/skillPixels.ts。
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art/source/vfx'
OUT = ROOT / 'public/fields/skills/px'

# film: (元の効果, 表示倍率, 主色, 光, 空)。色は heroSpecial.ts の ACCENTS と同じ。
FILMS = {
    'drake':   ('drake',   3, 0xff5017, 0xffdc70, 0x240409),
    'wolf':    ('frost',   3, 0x44caff, 0xc2faff, 0x061238),
    'abyss':   ('void',    2, 0xbb63ff, 0xff469e, 0x0c031d),
    'curtain': ('scatter', 3, 0xff599a, 0xffdc8a, 0x230623),
    'lyre':    ('glint',   3, 0x62ffe9, 0xffe49a, 0x073849),
    'banner':  ('pillar',  2, 0xff802f, 0xffed9b, 0x5f151c),
    'spear':   ('bolt',    3, 0x58faff, 0xb59cff, 0x060a32),
    'skull':   ('void',    2, 0x9e53ff, 0x60ffdc, 0x160829),
    'phoenix': ('blast',   2, 0xff4525, 0xffd24d, 0x290412),
    'stars':   ('scatter', 3, 0x99b5ff, 0xffdf83, 0x07092b),
    'tome':    ('volt',    3, 0x67f6ff, 0xe5b0ff, 0x19164a),
    'wings':   ('pillar',  2, 0x95ebff, 0xffe693, 0x235180),
    'flower':  ('scatter', 3, 0xff649c, 0xffd5e6, 0x180625),
    'night':   ('drake',   3, 0xff8947, 0xffd5e6, 0x030519),
    'prism':   ('hit',     3, 0xc26aff, 0xffccff, 0x150c29),
    'flare':   ('hit',     3, 0xffaa27, 0xffefa0, 0x150c29),
}
# 溜めの魔法陣は SSR だけ（R・SR は操作を止めない短い光のみ）。
SIGIL = [f for f in FILMS if f not in ('prism', 'flare', 'flower', 'night')]
COLS = 8


def rgb(c):
    return ((c >> 16) & 255, (c >> 8) & 255, c & 255)


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def ramp(color, light, sky):
    c, l, s = rgb(color), rgb(light), rgb(sky)
    keys = [s, mix(s, c, .55), c, mix(c, l, .5), l, mix(l, (255, 255, 255), .6)]
    return keys


def frames(name):
    meta = json.loads((SRC / f'{name}.json').read_text())
    sheet = Image.open(SRC / f'{name}.png').convert('RGBA')
    out = []
    for f in meta['frames']:
        r = f['frame']
        out.append((sheet.crop((r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h'])), f['duration'], f.get('pivot')))
    # 何も描かれていないコマは前後とも落とす（ゲームでは空白の待ち時間になる）
    while out and out[-1][0].getbbox() is None:
        out.pop()
    while out and out[0][0].getbbox() is None:
        out.pop(0)
    return out


def recolor(im, keys):
    px = im.load()
    w, h = im.size
    lum = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a:
                lum.append(.299 * r + .587 * g + .114 * b)
    if not lum:
        return im
    # 下端は0に固定：煙など暗い所は空の色のまま（加算でほとんど足されない）にし、明るい芯だけを光らせる。
    lo, hi = 0, max(lum)
    span = max(1, hi - lo)
    out = Image.new('RGBA', im.size)
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if not a:
                continue
            t = (.299 * r + .587 * g + .114 * b - lo) / span
            i = min(len(keys) - 1, int(t * len(keys)))
            op[x, y] = keys[i] + (a,)
    return out


def write(film, kind, src, scale, keys, lum_range=None):
    fr = frames(src)
    w, h = fr[0][0].size
    cols = min(COLS, len(fr))
    rows = (len(fr) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * w, rows * h))
    # 明るさの幅はコマ全体で揃える（コマごとに正規化すると消え際がちらつく）
    big = Image.new('RGBA', (w, h * len(fr)))
    for i, (im, _, _) in enumerate(fr):
        big.paste(im, (0, i * h))
    big = recolor(big, keys)
    for i in range(len(fr)):
        sheet.paste(big.crop((0, i * h, w, (i + 1) * h)), ((i % cols) * w, (i // cols) * h))
    sheet.save(OUT / f'{film}-{kind}.png', optimize=True)
    pivot = fr[0][2] or {'x': .5, 'y': .5}
    ms = sum(d for _, d, _ in fr)
    return {'w': w, 'h': h, 'frames': len(fr), 'ms': ms, 'scale': scale,
            'ox': round(pivot['x'], 4), 'oy': round(pivot['y'], 4)}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    bursts, sigils = {}, {}
    for film, (src, scale, c, l, s) in FILMS.items():
        keys = ramp(c, l, s)
        bursts[film] = write(film, 'burst', src, scale, keys)
        if film in SIGIL:
            sigils[film] = write(film, 'sigil', 'sigil', 2, keys)
    lines = [
        '// tools/art/skill_pixels.py が書き出す。手で直さない。',
        "import type { Film } from './skillFilms';",
        '',
        '/** 大技に重ねるドット絵の連番。w×h のコマを横8列で並べた1枚。ox/oy は中心の位置（0〜1）。 */',
        'export interface PixelSheet { w: number; h: number; frames: number; ms: number; scale: number; ox: number; oy: number }',
        '',
        'export const SKILL_BURSTS: Partial<Record<Film, PixelSheet>> = {',
        *[f'  {k}: {json.dumps(v).replace(chr(34), "")},' for k, v in bursts.items()],
        '};',
        '',
        '/** 溜めの魔法陣（輪の回転を繰り返す）。SSR の大技だけ。 */',
        'export const SKILL_SIGILS: Partial<Record<Film, PixelSheet>> = {',
        *[f'  {k}: {json.dumps(v).replace(chr(34), "")},' for k, v in sigils.items()],
        '};',
        '',
    ]
    (ROOT / 'src/data/skillPixels.ts').write_text('\n'.join(lines))
    print(len(bursts), 'bursts', len(sigils), 'sigils')


if __name__ == '__main__':
    main()
