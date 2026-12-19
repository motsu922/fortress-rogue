"""レア敵（宝晶トカゲ・蒼晶トカゲ・晶王竜。DECISIONS 478）の絵：紫晶竜の絵の色相を回して、金・青・虹色の3枚を作る。
使い方: python3 -I tools/art/recolor_rare.py public/sprites/dragon.png public/sprites
"""
import colorsys
import sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
# 名前 → (色相 0〜1（None は虹色）, 彩度, 明るさの倍率)。元の色相は捨てて1色に塗り直す（陰影は明るさで残る）
VARIANTS = {
    'rare_gold': (0.115, 0.75, 1.25),   # 金
    'rare_azure': (0.55, 0.7, 1.15),    # 青
    'rare_king': (None, 0.55, 1.3),     # 虹色（位置で色相を変える）
}

im = Image.open(SRC).convert('RGBA')
W, H = im.size
px = im.load()
for name, (dh, sm, vm) in VARIANTS.items():
    out = Image.new('RGBA', (W, H))
    po = out.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if dh is None:
                h = ((y % 104) / 104 * 0.9 + (x % 160) / 160 * 0.25) % 1.0
            else:
                h = dh
            s = min(1.0, sm * (0.6 + 0.4 * s))
            v = min(1.0, v * vm)
            rr, gg, bb = colorsys.hsv_to_rgb(h, s, v)
            po[x, y] = (int(rr * 255), int(gg * 255), int(bb * 255), a)
    out.save(f'{OUT}/{name}.png', optimize=True)
    print('wrote', name)
