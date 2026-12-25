"""見下ろし戦闘の画面部品を切り出す（DECISIONS 722）。元絵は PixelLab の1枚 art/source/ui/valley_hud.png。
使い方: python3 -I tools/sprites/cut_valley_ui.py"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BOX = dict(gauge=(107, 66, 50, 253), card=(167, 66, 198, 86), portrait=(377, 66, 79, 86), tile=(466, 66, 57, 72),
           round=(530, 67, 50, 50), cost=(539, 125, 32, 31), red=(166, 162, 132, 47), purple=(310, 162, 133, 48),
           pipon=(457, 167, 35, 21), pipoff=(501, 167, 36, 21), bar=(167, 219, 275, 23), hp=(456, 219, 121, 20),
           plate=(457, 257, 86, 25))
sheet = Image.open(ROOT / 'art/source/ui/valley_hud.png').convert('RGBA')
out = ROOT / 'public/ui/valley'
out.mkdir(parents=True, exist_ok=True)
for name, (x, y, w, h) in BOX.items():
    im = sheet.crop((x, y, x + w, y + h))
    if name in ('red', 'purple'):
        # 引き伸ばすと真ん中の宝石がゆがむので、左右の端だけをつなぐ
        part = Image.new('RGBA', (100, h))
        part.paste(im.crop((0, 0, 50, h)), (0, 0))
        part.paste(im.crop((w - 50, 0, w, h)), (50, 0))
        im = part
    im.save(out / f'{name}.png', optimize=True)
