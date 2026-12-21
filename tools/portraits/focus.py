"""旧版の立ち絵で頭の上端を推測するための資料用ツール（DECISIONS 425）。
現行版の src/data/portraitFocus.ts は両目の位置を手で指定する（DECISIONS 613）。この出力で上書きしない。

旧版の調査例  python3 -I tools/portraits/focus.py public/portraits oldFocus.ts
- 上から見て、不透明な画素が MIN_W 以上ある最初の行を頭の上とみる（杖の先・弓の端のような細い物は飛ばす）。
- 横の中心は、頭の上から BAND 行ぶんの不透明な画素の平均の位置。
- 手で直したい所は OVERRIDE に書く。
"""
import sys
from pathlib import Path
from PIL import Image

MIN_W = 34
BAND = 150
OVERRIDE: dict[str, tuple[int, int]] = {
    'glen': (183, 18), 'setsuna': (279, 17),
    'abyss_knight': (238, 135),  # 兜の角の上から
    'dragonblood': (224, 62),  # 髪が上で切れないように
    'flag_captain': (232, 205),  # 旗と槍先ではなく顔の上から（レオナ。DECISIONS 480）
    'cannon_princess': (190, 240),  # 大砲ではなく顔（左下）に合わせる
    'firework_maker': (240, 50),  # 花火筒・花火ではなく顔の上から（ヒバナ作り直し）
}


def focus(path: Path) -> tuple[int, int]:
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    a = im.getchannel('A').load()
    top = 0
    for y in range(h):
        if sum(1 for x in range(w) if a[x, y] > 128) >= MIN_W:
            top = y
            break
    xs = 0
    n = 0
    for y in range(top, min(h, top + BAND)):
        for x in range(w):
            if a[x, y] > 128:
                xs += x
                n += 1
    cx = round(xs / n) if n else w // 2
    return cx, top


def main() -> None:
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    rows = []
    for p in sorted(src.glob('*.webp')):
        cx, top = OVERRIDE.get(p.stem, focus(p))
        rows.append(f"  {p.stem}: [{cx}, {top}],")
    out.write_text(
        "import type { TankId } from './tanks';\n\n"
        "/**\n * 一枚絵（480×640）の顔のあたり：[横の中心, 頭の上]（画素）。召喚の10連の札で上半身を切り出す位置（DECISIONS 425）。\n"
        " * tools/portraits/focus.py で作る（手で直したい所はそちらの OVERRIDE に書いて作り直す）。\n */\n"
        "export const PORTRAIT_FOCUS: Partial<Record<TankId, readonly [number, number]>> = {\n"
        + "\n".join(rows) + "\n};\n"
    )


if __name__ == '__main__':
    main()
