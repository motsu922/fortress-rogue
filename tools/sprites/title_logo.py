"""タイトルロゴ（DECISIONS 744）：緑の地を透過し、帯に正式名と欧文を金の文字で重ねて public/ui/title_logo.webp にする。
python3 -I tools/sprites/title_logo.py <ShipporiMincho-ExtraBold.ttf> <Cinzel[wght].ttf>   （どちらも Google Fonts、OFL）"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
RAW, OUT = 'art/source/ui/title_logo_v3_raw.png', 'public/ui/title_logo.webp'
BAND = (1177, 1029)  # 帯の中央（元の絵の座標）

a = np.asarray(Image.open(RAW).convert('RGB')).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
# 緑の強さ＝ほかの2色をどれだけ上回るか。縁は半透明にし、にじんだ緑を引く
other = np.maximum(r, b)
alpha = np.clip(1 - (g - other - 30) / 170, 0, 1)
rgb = np.stack([r, np.minimum(g, other), b], -1) / np.maximum(alpha, .05)[..., None]
img = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')


def gold(text, font, y, space):
    """上が明るく下が濃い金。文字の間は space だけ空ける"""
    mask = Image.new('L', img.size, 0)
    d = ImageDraw.Draw(mask)
    widths = [d.textlength(c, font=font) for c in text]
    x = BAND[0] - (sum(widths) + space * (len(text) - 1)) / 2
    for c, w in zip(text, widths):
        d.text((x, y), c, font=font, fill=255, anchor='ls')
        x += w + space
    x0, y0, x1, y1 = mask.getbbox()
    t = np.clip((np.arange(img.height) - y0) / (y1 - y0), 0, 1)[:, None, None]
    ramp = np.array([255, 246, 205]) * (1 - t) + np.array([232, 176, 66]) * t
    fill = np.broadcast_to(ramp, (img.height, img.width, 3)).astype(np.uint8)
    img.paste(Image.fromarray(fill, 'RGB'), (0, 0), mask)


gold('ウィンクルクロニクル', ImageFont.truetype(sys.argv[1], 92), 1036, 6)
latin = ImageFont.truetype(sys.argv[2], 44)
latin.set_variation_by_axes([800])
gold('VINCULUM CHRONICLE', latin, 1089, 10)

out = img.crop(Image.fromarray(((alpha > .1) * 255).astype(np.uint8)).getbbox())
out = out.resize((1280, round(out.height * 1280 / out.width)), Image.LANCZOS)
out.save(OUT, quality=88, method=6)
print(out.size)
