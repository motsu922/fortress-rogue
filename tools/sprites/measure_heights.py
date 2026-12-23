"""英雄の表示倍率をそろえる表を src/rendering/unitHeights.ts に書き出す。

DECISIONS 281：身長ではなく「顔の大きさ」でそろえる。顔の大きさの物差しは
「両目の真ん中どうしの間隔」（待機1コマ目・元絵のピクセル）。
斜め向きの顔は目が寄って見えるので、補正後の顔を並べた絵（--faces）を見て、
顔の幅がそろうように値を直してある（目の間隔「相当」の値）。小さな点描きの絵では
肌色の自動判定が帽子・髪・兜に引っ張られて当てにならないので、目の間隔は
拡大図を見て手で測り、EYE に書く。
兜で目が見えない英雄（EYE に無い）は、身長でそろえる（DECISIONS 277 のやり方）。

倍率 = 目の間隔を全員の中央値に合わせる値。ただし体の大きさが極端に変わらないよう、
身長でそろえた倍率の 0.8〜1.25 倍に収める。

絵を差し替えたら、目を測り直して EYE を直し、もう一度実行する:
    python3 tools/sprites/measure_heights.py [--faces faces.png] [--sheet lineup.png]
対象の英雄は tools/sprites/hero_ids.txt（空白区切り）。
"""
import json
import statistics
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'public/sprites/manifest.json'
OUT = ROOT / 'src/rendering/unitHeights.ts'
IDS = (Path(__file__).parent / 'hero_ids.txt').read_text(encoding='utf-8').split()
TARGET_HEIGHT = 70
CLAMP = (0.8, 1.25)

# 両目の間隔（元絵のピクセル）。拡大図を見て手で測った値。
EYE = {
    'guardian': 11, 'storm': 11, 'vulcan': 11, 'vulcan_titan': 11, 'phantom_mirage': 11,
    'phantom': 11, 'medic': 11, 'crimson_sword': 11, 'dragonblood': 11, 'seraph_knight': 11,
    'elf_archer': 11, 'shadow_hunter': 11, 'storm_dragoon': 11, 'dusk_mage': 11, 'frost_witch': 11,
    'moon_witch': 11, 'star_princess': 11, 'anemone': 11, 'iron_gunner': 11, 'cat_blades': 11,
    'shadow_assassin': 11, 'shino': 11, 'glen': 11, 'setsuna': 11, 'hood_sword': 11, 'sakura_miko': 11, 'twilight_priest': 11,
    'flower_fairy': 11, 'moon_huntress': 11, 'powder_alchemist': 11, 'time_alchemist': 11,
    'gold_alchemist': 11, 'quick_gunner': 11, 'magic_marksman': 11, 'cannon_princess': 11,
    'acrobat': 11, 'saint': 11, 'harmonia': 11, 'marionetta': 11, 'rookie_guard': 11,
    'gambler': 11, 'apprentice_mage': 11, 'porter': 11, 'clock_tinker': 11,
    # DECISIONS 558：シノは結い髪の先ではなく顔の幅をレンと比較。ミャオは耳、サクヤは髪飾りを除く。
    # 最近の8人も対象に含める。顔幅を合わせたときに元の倍率が合う英雄は12相当。
    'life_mage': 11, 'magnet_tinker': 11, 'firework_maker': 11, 'flag_captain': 11,
    'zakar': 11, 'drax_hunter': 11, 'baldo': 11, 'olga': 11,
    # abyss_knight・smoke_alchemist は兜・仮面で目が見えないので身長でそろえる
    'commander': 11,
}

# 手で決めた倍率（上の決まりより優先。0.8〜1.25 の制限もかけない）。
# ヴァルゼスは角と大きな体のぶん身長でそろえると顔（兜）がほかより小さかった。兜の幅がほかの顔の幅と同じになる 1.3（DECISIONS 443）
# DECISIONS 599：PixelLab の作り直しで兜を1.3倍にしてシノの頭と同じ大きさにしたので、ヴァルゼスは 1.0。
# 細身の2人は待機時の顔と胴が小さい。通常時はシノと並ぶ約77px、変身時は約80px。
FIXED = {'abyss_knight': 1.091, 'glen': 1.12, 'setsuna': 1.12}
FORMS = {'form:glen_drake': 1.10, 'form:setsuna_wolf': 1.16}


def idle_frame(d) -> np.ndarray:
    im = Image.open(ROOT / 'public/sprites' / d['file']).convert('RGBA')
    fw, fh = d['frameWidth'], d['frameHeight']
    idle = d.get('animations', {}).get('idle', {})
    cols = im.width // fw
    i = idle.get('start', idle.get('row', 0) * cols)  # 空きマスを詰めたシートは start（DECISIONS 682）
    x, y = (i % cols) * fw, (i // cols) * fh
    return np.asarray(im.crop((x, y, x + fw, y + fh)))


def content_height(fr: np.ndarray) -> int:
    ys = np.nonzero(fr[..., 3].max(axis=1) > 0)[0]
    return int(ys[-1] - ys[0] + 1) if len(ys) else fr.shape[0]


def main():
    m = json.loads(MANIFEST.read_text(encoding='utf-8'))['units']
    frames = {u: idle_frame(m[u]) for u in IDS if u in m}
    height = {u: content_height(f) for u, f in frames.items()}
    hk = {u: TARGET_HEIGHT / h for u, h in height.items()}
    eye_after = [EYE[u] * hk[u] for u in frames if u in EYE]
    # DECISIONS 600：描き直しの途中で中央値が動くと、描き直していない英雄の大きさまで変わるので 12 に固定（これまでの中央値）
    target = 12.0  # statistics.median(eye_after)
    norm = {}
    for u in frames:
        k = target / EYE[u] if u in EYE else hk[u]
        norm[u] = FIXED[u] if u in FIXED else round(min(max(k, hk[u] * CLAMP[0]), hk[u] * CLAMP[1]), 3)
    lines = [f"  {k}: {v}," for k, v in norm.items()]
    lines += [f"  '{k}': {v}," for k, v in FORMS.items() if k in m]
    OUT.write_text(
        "/**\n"
        " * 英雄ごとの表示倍率の補正（顔の大きさ＝両目の間隔をそろえる）。\n"
        " * tools/sprites/measure_heights.py が書き出す。手で直さない。DECISIONS 277・281。\n"
        " */\n"
        "export const UNIT_SCALE_NORM: Record<string, number> = {\n" + "\n".join(lines) + "\n};\n", encoding="utf-8"
    )
    print(f'{len(norm)} heroes ->', OUT.relative_to(ROOT), f'(目の間隔の目標 {target:.1f}px)')
    if '--sheet' in sys.argv:
        sheet(frames, norm, Path(sys.argv[sys.argv.index('--sheet') + 1]))
    if '--faces' in sys.argv:
        faces(frames, norm, Path(sys.argv[sys.argv.index('--faces') + 1]))


def faces(frames, norm, path: Path):
    """確かめ用：補正後の倍率で、全員の顔のあたりだけを同じ大きさの枠で並べた絵。"""
    S, cw, ch = 4, 200, 144
    ids = list(frames)
    out = Image.new('RGBA', (9 * cw, -(-len(ids) // 9) * (ch + 14)), (40, 34, 52, 255))
    dr = ImageDraw.Draw(out)
    for i, u in enumerate(ids):
        im = Image.fromarray(frames[u])
        im = im.crop(im.getbbox())
        k = norm[u] * S
        im = im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST)
        y0 = int(im.height * 0.10)
        c = im.crop((im.width // 2 - cw // 2, y0, im.width // 2 + cw // 2, y0 + ch))
        x, y = (i % 9) * cw, (i // 9) * (ch + 14)
        out.alpha_composite(c, (x, y))
        dr.text((x + 2, y + ch + 1), f"{u[:16]} {EYE.get(u, '-')}", fill=(255, 255, 255, 255))
    out.save(path)


def sheet(frames, norm, path: Path):
    """確かめ用：全員を補正後の倍率で並べた絵（顔の大きさがそろっているか見る）。"""
    S = 3
    cells = []
    for u, f in frames.items():
        im = Image.fromarray(f)
        bb = im.getbbox()
        im = im.crop(bb)
        k = norm[u] * S
        cells.append((u, im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.NEAREST)))
    cw = max(c.width for _, c in cells) + 8
    ch = max(c.height for _, c in cells) + 18
    cols = 11
    out = Image.new('RGBA', (cols * cw, -(-len(cells) // cols) * ch), (40, 34, 52, 255))
    dr = ImageDraw.Draw(out)
    for i, (u, c) in enumerate(cells):
        x, y = (i % cols) * cw, (i // cols) * ch
        out.alpha_composite(c, (x + (cw - c.width) // 2, y + ch - 16 - c.height))
        dr.text((x + 2, y + ch - 14), u[:14], fill=(255, 255, 255, 255))
    out.save(path)


if __name__ == '__main__':
    main()
