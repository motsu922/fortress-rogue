"""章ボス12体の戦闘シートを PixelLab の ZIP から作る（DECISIONS 660）。
使い方: python3 -I tools/sprites/boss_sheets.py <ZIP> [ボス番号…]
各ボスで pixellab_remake.py sheet --boss を呼んだあと、コマ選び（崩れたコマを外す）と表示倍率（今の高さのまま）を書く。
そのあと bash tools/sprites/pixellab_convert.sh chapter_boss_N で public/sprites に変換する。
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PL = ROOT / 'art' / 'source' / 'pixellab'
NAMES = ['オークの族長', '沼のヒュドラ', '紫晶竜', '星の泉の番人', '鎖断ちの巨人', '影の紫晶竜',
         '冥府の番犬', '召喚士ザカール', '冥門のザカール', '竜血の巨人', '竜血のヒュドラ', '目覚めた亡骸']
# 画面での待機の高さ（px）。前の1枚絵と同じ大きさ＝当たり判定もそのまま
HEIGHT = [67, 246, 212, 147, 190, 210, 236, 51, 59, 192, 282, 214]
# 行：0 待機 / 1 歩き / 2 攻撃 / 3 詠唱 / 4 被弾 / 5 倒れる。各行 17 コマ（0＝立ち姿）
SKIP = {  # 外すコマ（赤い閃光・関係ない炎など）
    1: {3: range(3, 9)},
    2: {4: [3]},
    6: {4: range(1, 6)},  # 作り直した被弾（hurt2）の前半は息を吐いている
    7: {4: range(7, 17)},  # 後半は色が変わる
    8: {4: [3]},
    12: {4: [3, 4, 5]},
}
IDLE_FROM = {11: 1}  # 立ち姿だけ少し暗いボスは、動きのコマ（1コマ目）で立たせる


def bbox_h(im: Image.Image) -> int:
    a = np.array(im.convert('RGBA'))[..., 3]
    ys = np.where(a.any(axis=1))[0]
    return int(ys.max() - ys.min() + 1)


def build(n: int, zpath: Path) -> None:
    key = f'chapter_boss_{n}'
    j = PL / f'{key}.json'
    if j.exists():
        j.unlink()  # コマ選びと倍率を毎回ここから書き直す
    subprocess.run([sys.executable, '-I', str(ROOT / 'tools/sprites/pixellab_remake.py'), 'sheet', key, str(zpath), '--boss', '--name', NAMES[n - 1]], check=True)
    d = json.loads(j.read_text(encoding='utf-8'))
    skip = SKIP.get(n, {})
    row = lambda r, a: [[r, i] for i in range(a, 17) if i not in skip.get(r, ())]
    d['pick'] = {
        'idle': row(0, IDLE_FROM.get(n, 0))[:1],  # 待機は1コマ目で止める決まり（DECISIONS 49）なので1枚だけ
        'walk': row(1, 1),
        'aim': [[0, 0], [2, 1], [2, 2]],
        'attack': row(2, 1),
        'cast': row(3, 1),
        'hit': row(4, 1)[::2],  # 1コマおき（被弾は短く）
        'death': row(5, 1),
    }
    sheet = Image.open(PL / d['sheet'])
    c, g = d['cell'], d['gap']
    # 消えて空になったコマ（影の竜が煙になって散る終わりなど）は外す。変換の足元合わせが空のコマを扱えない
    alpha = np.array(sheet.convert('RGBA'))[..., 3]
    filled = lambda r, i: int((alpha[r * (c + g):r * (c + g) + c, i * (c + g):i * (c + g) + c] > 0).sum())
    full = filled(0, 0)
    d['pick'] = {a: [f for f in fs if filled(*f) > full * 0.03] for a, fs in d['pick'].items()}
    h = bbox_h(sheet.crop((0, 0, c, c)))
    d['scale'] = round(HEIGHT[n - 1] / h, 3)
    d['anchor'] = 'bbox'
    j.write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(key, '高さ', h, '→ 倍率', d['scale'])


if __name__ == '__main__':
    z = Path(sys.argv[1])
    for n in [int(x) for x in sys.argv[2:]] or range(1, 13):
        build(n, z)
