#!/usr/bin/env python3
"""PixelLab で戦闘用ドット絵の動きを作り直すための道具（DECISIONS 595・596）。

手順は .claude/skills/pixellab-sprite-remake/SKILL.md。
  start <キャラ>            今のシートの待機1コマ目を、PixelLab に渡す最初のコマ（正方形）にする
  sheet <キャラ> <zip>      PixelLab の書き出し（ZIP）から <キャラ>_* の動き5本を升目に並べ、
                            art/source/pixellab/<キャラ>.png と .json（変換の設定）を作る
  preview <キャラ> <png>    元シート（升目）に行・コマ番号を書いた確認用の画像を作る
  actions <キャラ> <dir>    回避・溜め・決めポーズ（DECISIONS 718）の9コマを元シートの6〜8行目に足し、
                            崩れたコマを外した pick（dodge・charge・pose と、被弾の行から flinch）を json に書く。
                            <dir>/<dodge|charge|pose>/<0-8>.png（0コマ目＝今の待機絵と同じ絵）

ZIP は外から来たものなので、展開先の外へ出るパスは拒む（python3 -I で動かす）。
"""
from __future__ import annotations

import argparse
import io
import json
import re
import sys
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / 'public' / 'sprites'
PL_DIR = ROOT / 'art' / 'source' / 'pixellab'
# 行の並び（PixelLab で作る動き5本）。名前は animate_character の animation_name の「<キャラ>_」の後ろ
ROWS = ['idle', 'run', 'attack', 'cast', 'hurt_death']
GAP = 40
# 9コマ（0＝元の待機絵＋作った8コマ）の行から、ゲームの動作に使うコマ。キャラごとに json で直す
# DECISIONS 600：シノで選んだコマを全員の初期値にする（気になるキャラだけ json で直す）
DEFAULT_PICK = {
    'idle': [[0, i] for i in range(9)],
    'walk': [[1, i] for i in range(1, 9)],
    'aim': [[0, 0], [2, 1], [2, 2]],
    'attack': [[2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [0, 0]],
    'hit': [[4, 1], [4, 3]],
    'death': [[4, 4], [4, 5], [4, 6], [4, 7], [4, 8]],
    'cast': [[3, 1], [3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [0, 0]],
}
# 章ボス（DECISIONS 660）：6本（被弾を別に作る）× 17コマ（0＝立ち姿＋作った16コマ）
BOSS_ROWS = ['idle', 'run', 'attack', 'cast', 'hurt', 'hurt_death']
BOSS_PICK = {
    'idle': [[0, i] for i in range(17)],
    'walk': [[1, i] for i in range(1, 17)],
    'aim': [[0, 0], [2, 1], [2, 2]],
    'attack': [[2, i] for i in range(1, 17)],
    'hit': [[4, i] for i in range(1, 13)],
    'death': [[5, i] for i in range(1, 17)],
    'cast': [[3, i] for i in range(1, 17)],
}
HERO_IDS = set((Path(__file__).parent / 'hero_ids.txt').read_text(encoding='utf-8').split())


def bbox(a: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(a[..., 3] > 0)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def scale2x(a: np.ndarray) -> np.ndarray:
    """ドット絵向けの2倍拡大（EPX）。輪郭の段差を保ったまま滑らかにする"""
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
    P = p[1:-1, 1:-1]
    A, B, C, D = p[:-2, 1:-1], p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1]
    eq = lambda x, y: (x == y).all(-1)
    out = np.zeros((a.shape[0] * 2, a.shape[1] * 2, 4), np.uint8)
    for (dy, dx), (s1, s2, o1, o2) in {(0, 0): (C, A, D, B), (0, 1): (A, B, C, D), (1, 0): (D, C, B, A), (1, 1): (B, D, A, C)}.items():
        m = (eq(s1, s2) & ~eq(s1, o1) & ~eq(s2, o2))[..., None]
        out[dy::2, dx::2] = np.where(m, s1, P)
    return out


def resize_pixel(a: np.ndarray, w: int, h: int) -> np.ndarray:
    """大きくするときは EPX で2倍・4倍にしてから最近傍で縮める（にじみ無し・半透明無し）"""
    src = a
    while src.shape[1] < w * 2 or src.shape[0] < h * 2:
        src = scale2x(src)
    return np.array(Image.fromarray(src).resize((w, h), Image.NEAREST))


def reproportion(f: np.ndarray, neck: int, head_k: float, body_k: float, cols: tuple[int, int] | None = None) -> np.ndarray:
    """頭身をそろえる（DECISIONS 599）。あごの行 neck より上の頭（cols の列だけ。肩当てなどを外すため）を head_k 倍、
    残り（体）を縦だけ body_k 倍にして、頭を体の上に重ねる（髪や兜は肩にかぶるので）。頭の横中央とあごの位置は動かさない"""
    c0, c1 = cols or (0, f.shape[1])
    head = f[:neck, c0:c1].copy()
    rest = f.copy()
    rest[:neck, c0:c1] = 0
    hb = bbox(head)
    head = head[hb[1]:hb[3] + 1, hb[0]:hb[2] + 1]
    hx, htop = c0 + hb[0], hb[1]
    nh = resize_pixel(head, round(head.shape[1] * head_k), round(head.shape[0] * head_k)) if head_k != 1 else head
    nr = np.array(Image.fromarray(rest).resize((rest.shape[1], round(rest.shape[0] * body_k)), Image.NEAREST)) if body_k != 1 else rest
    chin = round((htop + head.shape[0]) * body_k)  # 拡大後の頭の下端を置く行
    left = round(hx + head.shape[1] / 2 - nh.shape[1] / 2)
    top = chin - nh.shape[0]
    pad = max(0, -top), max(0, -left)
    W = max(nr.shape[1], left + nh.shape[1]) + pad[1]
    H = max(nr.shape[0], chin) + pad[0]
    out = np.zeros((H, W, 4), np.uint8)
    out[pad[0]:pad[0] + nr.shape[0], pad[1]:pad[1] + nr.shape[1]] = nr
    region = out[pad[0] + top:pad[0] + chin, pad[1] + left:pad[1] + left + nh.shape[1]]
    m = nh[..., 3] > 0
    region[m] = nh[m]
    x0, y0, x1, y1 = bbox(out)
    return out[y0:y1 + 1, x0:x1 + 1]


def idle_cell(im: np.ndarray, man: dict) -> np.ndarray:
    """待機の1コマ目。空きマスを詰めたシート（DECISIONS 682）は start、無ければ row の頭"""
    fw, fh = man['frameWidth'], man['frameHeight']
    cols = im.shape[1] // fw
    idle = man['animations']['idle']
    i = idle.get('start', idle['row'] * cols)
    x, y = (i % cols) * fw, (i // cols) * fh
    return im[y:y + fh, x:x + fw]


def cmd_start(key: str, neck: int | None = None, head_k: float = 1.0, body_k: float = 1.0, cols: tuple[int, int] | None = None,
              src: Path | None = None) -> None:
    if src is not None:  # 1から描き直した立ち姿（DECISIONS 600。art/source/pixellab/<key>_base.png）
        f = np.array(Image.open(src).convert('RGBA'))
    else:
        man = json.loads((SPRITES / 'manifest.json').read_text(encoding='utf-8'))['units'][key]
        im = np.array(Image.open(SPRITES / man['file']).convert('RGBA'))
        fw, fh = man['frameWidth'], man['frameHeight']
        f = idle_cell(im, man)
    x0, y0, x1, y1 = bbox(f)
    f = f[y0:y1 + 1, x0:x1 + 1]
    if neck is not None:
        f = reproportion(f, neck, head_k, body_k, cols)
    h, w = f.shape[:2]
    size = min(256, max(112, int(np.ceil(max(h, w) * 1.6 / 8) * 8)))  # animate_character の開始コマは 256 まで  # 動きの余白。pixminimax は 8コマなら大きさに関係なく1回分
    canvas = np.zeros((size, size, 4), np.uint8)
    ox, oy = size // 2 - w // 2 - size // 16, size - 10 - h  # 足元は下から10px、少し左寄せ（前方の斬撃・投げ物の余白）
    canvas[oy:oy + h, ox:ox + w] = f
    PL_DIR.mkdir(parents=True, exist_ok=True)
    out = PL_DIR / f"{key.replace(':', '_')}_start.png"
    Image.fromarray(canvas).save(out)
    print(f'{out.relative_to(ROOT)}  {size}x{size}（体 {w}x{h}）')


def _crop(a: np.ndarray) -> np.ndarray:
    x0, y0, x1, y1 = bbox(a)
    return a[y0:y1 + 1, x0:x1 + 1]


def load_frames(zpath: Path, key: str) -> dict[str, list[Image.Image]]:
    """ZIP の Idle/animations/<key>_<動き>[-<group>]/<向き>/frame_NNN.png を読む（展開せずにメモリ上で）。
    同じ名前の動きが2つ以上あるとき（作り直し。後ろに -<group> が付く）は、0コマ目が今の開始コマ
    （art/source/pixellab/<key>_start.png）と同じものを使う（DECISIONS 600）"""
    z = zipfile.ZipFile(zpath)
    pat = re.compile(rf'^[^/]+/animations/({re.escape(key.replace(':', '_'))}_([a-z_]+?)(2?)(?:-[0-9a-f]{{8}})?)/[a-z-]+/frame_(\d{{3}})\.png$')
    found: dict[str, dict[str, dict[int, Image.Image]]] = {}
    redo: set[str] = set()
    for n in z.namelist():
        if n.startswith('/') or '..' in n.split('/'):
            raise SystemExit(f'ZIP の中に危ないパス：{n}')
        m = pat.match(n)
        if m and m.group(2) in ROWS:
            found.setdefault(m.group(2), {}).setdefault(m.group(1), {})[int(m.group(4))] = Image.open(io.BytesIO(z.read(n))).convert('RGBA')
            if m.group(3):  # <動き>2 は作り直し（DECISIONS 660）。あればそちらを使う
                redo.add(m.group(1))
    missing = [r for r in ROWS if r not in found]
    if missing:
        raise SystemExit(f'ZIP に {key}_{missing} がありません（animation_name を確かめる）')
    sp = PL_DIR / f"{key.replace(':', '_')}_start.png"
    start = _crop(np.array(Image.open(sp).convert('RGBA'))) if sp.exists() else None
    out = {}
    for r in ROWS:
        cands = found[r]
        if any(c in redo for c in cands):
            cands = {c: v for c, v in cands.items() if c in redo}
        if len(cands) > 1 and start is not None:
            def score(name: str) -> float:
                f0 = _crop(np.array(cands[name][0]))
                if f0.shape != start.shape:
                    return 1e9
                return float(np.abs(f0.astype(int) - start.astype(int)).mean())
            name = min(cands, key=score)
        else:
            name = sorted(cands)[0]
        out[r] = [cands[name][i] for i in sorted(cands[name])]
    return out


def cmd_sheet(key: str, zpath: Path, name: str, boss: bool = False) -> None:
    global ROWS
    if boss:
        ROWS = BOSS_ROWS
    rows = load_frames(zpath, key)
    # 各動きの0コマ目（＝元の待機絵）の左端と足元が、全行で同じ位置に来るようにずらす
    anchors = {r: bbox(np.array(fs[0])) for r, fs in rows.items()}
    ax = max(a[0] for a in anchors.values()) + 8
    ay = max(a[3] for a in anchors.values()) + 8
    offs = {r: (ax - a[0], ay - a[3]) for r, a in anchors.items()}
    cell = max(max(ox + f.width, oy + f.height) for r, (ox, oy) in offs.items() for f in rows[r])
    cell = int(np.ceil((cell + 8) / 8) * 8)
    ncol = max(len(fs) for fs in rows.values())
    sheet = Image.new('RGBA', (ncol * (cell + GAP) - GAP, len(ROWS) * (cell + GAP) - GAP))
    for ri, r in enumerate(ROWS):
        ox, oy = offs[r]
        for i, f in enumerate(rows[r]):
            c = Image.new('RGBA', (cell, cell))
            c.alpha_composite(f, (ox, oy))
            sheet.alpha_composite(c, (i * (cell + GAP), ri * (cell + GAP)))
    PL_DIR.mkdir(parents=True, exist_ok=True)
    sheet.save(PL_DIR / f"{key.replace(':', '_')}.png", optimize=True)
    jpath = PL_DIR / f"{key.replace(':', '_')}.json"
    d = json.loads(jpath.read_text(encoding='utf-8')) if jpath.exists() else {
        'key': key, 'name': name or key, 'out': f'{key}.png', 'scale': 0.5, 'min_fw': 0, 'pick': BOSS_PICK if boss else DEFAULT_PICK,
    }
    man = json.loads((SPRITES / 'manifest.json').read_text(encoding='utf-8'))['units'].get(key)
    if man and not jpath.exists():
        # DECISIONS 600：ほかのキャラと共有の画像（スライムとキングスライムなど）は別名にして、共有相手を壊さない
        units = json.loads((SPRITES / 'manifest.json').read_text(encoding='utf-8'))['units']
        shared = sum(1 for u in units.values() if u.get('file') == man['file']) > 1
        d['out'] = f"{key.replace(':', '_')}.png" if shared else man['file']
        if key in HERO_IDS:
            d['scale'] = 0.5  # 英雄は顔の大きさで measure_heights がそろえる
        else:  # 魔物などは画面での高さを今と同じにする
            old = np.array(Image.open(SPRITES / man['file']).convert('RGBA'))
            of = idle_cell(old, man)
            oh = bbox(of)[3] - bbox(of)[1] + 1
            nb = bbox(np.array(rows['idle'][0]))
            d['scale'] = round(man['scale'] * oh / (nb[3] - nb[1] + 1), 3)
    d.update({'sheet': f"{key.replace(':', '_')}.png", 'cell': cell, 'gap': GAP, 'rows': [len(rows[r]) for r in ROWS], 'row_names': ROWS})
    jpath.write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{(PL_DIR / d["sheet"]).relative_to(ROOT)}  升目 {cell}px × {ncol}列 × {len(ROWS)}行 / {jpath.relative_to(ROOT)}')


# 回避・溜め・決めポーズ（DECISIONS 718）。PixelLab で待機0コマ目から作った9コマ（0＝待機絵＋8コマ）を足す
ACTION_ROWS = ['dodge', 'charge', 'pose']
# 被弾ののけぞりは、今の被弾・撃破の行（4行目）の頭3コマを使う（新しく作らない）
FLINCH_PICK = [[4, 1], [4, 2], [4, 3]]


def bad_frame(f: np.ndarray, f0: np.ndarray) -> bool:
    """残像の帯・白い塊・大きな光の円など、ゲームで1コマだけ出すと崩れて見えるコマ。
    待機絵より不透明な面積が1.45倍を超える、または白っぽいドットが待機絵の面積の2割を超えて増えたもの"""
    def area_white(a: np.ndarray) -> tuple[int, int]:
        m = a[..., 3] > 0
        rgb = a[..., :3].astype(int)
        mx, mn = rgb.max(-1), rgb.min(-1)
        return int(m.sum()), int(((mx > 225) & (mx - mn < 40) & m).sum())
    a0, w0 = area_white(f0)
    a, w = area_white(f)
    return a / a0 > 1.45 or (w - w0) / a0 > 0.2


def cmd_actions(key: str, src: Path, rows_to_add: list[str]) -> None:
    ACTION_ROWS = rows_to_add
    k = key.replace(':', '_')
    jpath = PL_DIR / f'{k}.json'
    d = json.loads(jpath.read_text(encoding='utf-8'))
    sheet = np.array(Image.open(PL_DIR / d['sheet']).convert('RGBA'))
    c, g = d['cell'], d['gap']
    base_rows = [n for n, r in zip(d['rows'], d['row_names']) if r not in ACTION_ROWS]
    names = [r for r in d['row_names'] if r not in ACTION_ROWS]
    old = [[sheet[ri * (c + g):ri * (c + g) + c, i * (c + g):i * (c + g) + c] for i in range(n)] for ri, n in enumerate(base_rows)]
    new = {a: [np.array(Image.open(src / a / f'{i}.png').convert('RGBA')) for i in range(9)] for a in ACTION_ROWS}
    ib = bbox(old[0][0])
    idle0 = old[0][0][ib[1]:ib[3] + 1, ib[0]:ib[2] + 1]
    offs = {}
    for a, fs in new.items():
        nb = bbox(fs[0])
        if not np.array_equal(fs[0][nb[1]:nb[3] + 1, nb[0]:nb[2] + 1], idle0):
            raise SystemExit(f'{key} {a}: 0コマ目が今の待機絵と違う（開始コマを確かめる）')
        offs[a] = (ib[0] - nb[0], ib[1] - nb[1])
    # 足したコマが升目からはみ出すときは、升目を広げて全部の行を同じだけずらす（足元は待機0コマ目で決まるので変わらない）
    px = -min(0, *(ox for ox, _ in offs.values()))
    py = -min(0, *(oy for _, oy in offs.values()))
    need = c + max(px, py)
    for a, fs in new.items():
        for f in fs:
            b = bbox(f)
            need = max(need, b[2] + 1 + offs[a][0] + px, b[3] + 1 + offs[a][1] + py)
    cell = int(np.ceil(need / 8) * 8)
    rows = [list(r) for r in old]
    for a in ACTION_ROWS:
        rows.append(new[a])
    ncol = max(len(r) for r in rows)
    out = np.zeros((len(rows) * (cell + g) - g, ncol * (cell + g) - g, 4), np.uint8)
    for ri, fs in enumerate(rows):
        a = (names + ACTION_ROWS)[ri]
        dx, dy = (px, py) if a not in ACTION_ROWS else (offs[a][0] + px, offs[a][1] + py)
        for i, f in enumerate(fs):
            y0, x0 = ri * (cell + g), i * (cell + g)
            b = bbox(f)
            part = f[b[1]:b[3] + 1, b[0]:b[2] + 1]
            ty, tx = b[1] + dy, b[0] + dx
            h, w = part.shape[:2]
            region = out[y0 + ty:y0 + ty + h, x0 + tx:x0 + tx + w]
            m = part[..., 3] > 0
            region[m] = part[m]
    Image.fromarray(out).save(PL_DIR / d['sheet'], optimize=True)
    base = len(names)
    pick = {kk: v for kk, v in d['pick'].items() if kk not in ACTION_ROWS}
    if 'dodge' in ACTION_ROWS:
        pick['flinch'] = FLINCH_PICK
    dropped = {}
    for j, a in enumerate(ACTION_ROWS):
        keep = [i for i in range(1, 9) if not bad_frame(new[a][i], new[a][0])]
        dropped[a] = [i for i in range(1, 9) if i not in keep]
        pick[a] = [[base + j, i] for i in keep]
    d.update({'pick': pick, 'cell': cell, 'rows': base_rows + [9] * len(ACTION_ROWS), 'row_names': names + ACTION_ROWS})
    jpath.write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{key}: 升目 {c}->{cell}px、外したコマ {dropped}')


def cmd_preview(key: str, out: Path) -> None:
    d = json.loads((PL_DIR / f"{key.replace(':', '_')}.json").read_text(encoding='utf-8'))
    im = Image.open(PL_DIR / d['sheet']).convert('RGBA')
    bg = Image.new('RGBA', im.size, (80, 80, 100, 255))
    bg.alpha_composite(im)
    dr = ImageDraw.Draw(bg)
    c, g = d['cell'], d['gap']
    for ri, n in enumerate(d['rows']):
        for i in range(n):
            dr.text((i * (c + g) + 2, ri * (c + g) + 2), f'{ri},{i}', fill=(255, 255, 0, 255))
    bg.save(out)
    print(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('start')
    s.add_argument('key')
    s.add_argument('--neck', type=int, help='頭身を直すとき：待機絵（余白を除いた）のあごの行')
    s.add_argument('--head', type=float, default=1.0, help='頭の倍率')
    s.add_argument('--body', type=float, default=1.0, help='体（あごより下）の縦の倍率')
    s.add_argument('--cols', type=lambda v: tuple(int(x) for x in v.split(',')), help='頭の列の範囲 x0,x1（肩当てなどを外す）')
    s.add_argument('--from', dest='src', type=Path, help='今の待機絵の代わりに使う立ち姿の PNG（1から描き直した絵）')
    s = sub.add_parser('sheet')
    s.add_argument('key')
    s.add_argument('zip', type=Path)
    s.add_argument('--name', default='')
    s.add_argument('--boss', action='store_true', help='章ボス：被弾を含む6本・17コマの行')
    s = sub.add_parser('actions')
    s.add_argument('key')
    s.add_argument('dir', type=Path)
    s.add_argument('--rows', default=','.join(ACTION_ROWS), help='足す行（例: skill1,skill2）。ほかの行はそのまま残す')
    s = sub.add_parser('preview')
    s.add_argument('key')
    s.add_argument('out', type=Path)
    a = ap.parse_args()
    if a.cmd == 'start':
        cmd_start(a.key, a.neck, a.head, a.body, a.cols, a.src)
    elif a.cmd == 'sheet':
        cmd_sheet(a.key, a.zip, a.name, a.boss)
    elif a.cmd == 'actions':
        cmd_actions(a.key, a.dir, a.rows.split(','))
    else:
        cmd_preview(a.key, a.out)


if __name__ == '__main__':
    sys.exit(main())
