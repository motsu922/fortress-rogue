#!/usr/bin/env python3
"""
画像素材 → ゲーム用スプライトシートの変換ツール（docs/SPRITE_SPEC.md 準拠）。

  python3 tools/sprites/convert_sprites.py            # art/source → public/sprites
  python3 tools/sprites/convert_sprites.py --check    # 変換結果の検査だけ（書き出さない）

処理:
  1. 背景透過の整理：半透明（α<128）を透明、それ以外を不透明にする。細かいゴミ（孤立した数ドット）を消す
  2. 減色：職業ごとに最大 COLORS 色のパレットに落とす（ディザなし）
  3. 縮小：BLOCK×BLOCK ドットごとに最も多い色を選ぶ（混色しない＝最近傍系の縮小。輪郭がぼけない）
  4. 足元合わせ：各コマの足元（いちばん下の行）の中心を、コマの下端中央にそろえる
  5. 横一列の原画（発動など）は、足元の位置で1コマずつ切り分ける（等分では切らない）。
     隣のコマの髪・エフェクトが入り込んだ部分は、切り出し窓の端に触れている塊を消して取り除き、
     本体と隣のコマがつながっていた場合は警告する
  6. 全職業で同じコマの大きさ（FRAME_W×FRAME_H）にそろえ、8列×6行のシートに並べる
  7. public/sprites/manifest.json に登録する（無い動作は待機の1コマで代用し、"missing" に記録）

必要: Python 3 と Pillow・numpy
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'art' / 'source'
OUT = ROOT / 'public' / 'sprites'
PREVIEW = ROOT / 'art' / 'preview'

# 原画（約1200px四方）の BLOCK ドットをゲームの1ドットにする。14 → 弓使いの身長が約69ドット（表示倍率0.5で戦闘座標35＝当たり判定の高さ。頭が弱点の位置に重なる）
BLOCK = 14
COLORS = 40
ALPHA_CUT = 128
COLS, ROWS = 8, 6
ANIMS = ['idle', 'walk', 'aim', 'attack', 'hit', 'death']
DEFAULT_FRAMES = {'idle': 4, 'walk': 4, 'aim': 4, 'attack': 8, 'hit': 3, 'death': 4}
DEFAULT_FPS = {'idle': 6, 'walk': 10, 'aim': 10, 'attack': 18, 'hit': 12, 'death': 8}
SCALE = 0.5  # 表示倍率（ズーム2倍で1ドット＝画面1px）
# 小さく・ぼやけた原画（ゲームの大きさより原画のほうが小さい／ほぼ同じ）は、ドット絵として描き直す：1ドットを1.5倍の大きさにして（表示倍率 ×1.5）、
# 多数決の縮小と輪郭で、くっきりさせる。大きくくっきりした原画は、従来どおり（なめらかに縮小して減色）の細かいドット
PIXELIZE_K = 1.5
RIM_DARK = 0.38  # くっきりの輪郭：外側の1ドットの明るさ（元の色に掛ける）
PIXELIZE_IF = 0.6  # 従来の倍率で、原画を 0.6〜1.0 倍で使う（＝原画が小さくぼやけている）ときに描き直す。拡大が要る大きな絵（ボス）は従来どおり

# 職業ID（ゲーム内部ID）→ 素材。strip は横一列の原画（frames コマ）
CLASSES: dict[str, dict] = {
    'storm': {'name': '弓使い', 'idle': 'archer_base.png'},
    'phantom': {'name': '盗賊', 'idle': 'thief_base.png'},
    'vulcan_titan': {'name': '錬金術師', 'idle': 'alchemist_base.png'},
    'medic': {'name': '聖職者', 'idle': 'cleric_base.png', 'attack': {'strip': 'cleric_attack.png', 'frames': 8}},
    'commander': {'name': '召喚士', 'idle': 'summoner_base.png'},
}
# 採用していない別案（プレビューだけ作る）
ALTERNATES = {'storm': 'archer_alt.png', 'phantom': 'thief_alt.png'}
OUT_NAMES = {'hood_sword': 'hood_sword', 'shadow_guard': 'shadow_guard', 'shadow_hunter': 'shadow_hunter', 'dusk_mage': 'dusk_mage', 'smoke_alchemist': 'smoke_alchemist', 'iron_gunner': 'iron_gunner', 'twilight_priest': 'twilight_priest', 'abyss_summoner': 'abyss_summoner', 'shadow_assassin': 'shadow_assassin', 'seraph_knight': 'seraph_knight', 'moon_witch': 'moon_witch', 'flower_fairy': 'flower_fairy', 'star_princess': 'star_princess', 'abyss_knight': 'abyss_knight', 'storm_dragoon': 'storm_dragoon', 'crimson_sword': 'crimson_sword', 'cat_blades': 'cat_blades', 'frost_witch': 'frost_witch', 'elf_archer': 'elf_archer', 'sakura_miko': 'sakura_miko', 'dragonblood': 'dragonblood', 'swordsman': 'swordsman', 'storm': 'archer', 'phantom': 'thief', 'vulcan_titan': 'alchemist', 'medic': 'cleric', 'commander': 'summoner', 'guardian': 'knight', 'vulcan': 'mage', 'phantom_mirage': 'musketeer'}


# ---------- 基本処理 ----------
def load(path: Path) -> np.ndarray:
    return np.array(Image.open(path).convert('RGBA'))


def components(mask: np.ndarray) -> np.ndarray:
    """4近傍の連結成分ラベル（0=背景）。scipy なしの素朴な実装"""
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    cur = 0
    for y0 in range(h):
        for x0 in range(w):
            if not mask[y0, x0] or lab[y0, x0]:
                continue
            cur += 1
            stack = [(y0, x0)]
            lab[y0, x0] = cur
            while stack:
                y, x = stack.pop()
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = cur
                        stack.append((ny, nx))
    return lab


def build_palette(images: list[np.ndarray], method: str = 'median') -> Image.Image:
    """method='octree' は面積の小さい色（例：エルドの紫）も残しやすい。既定はメディアンカット"""
    px = np.concatenate([im[im[..., 3] >= ALPHA_CUT][:, :3] for im in images])
    if len(px) > 400_000:
        px = px[:: len(px) // 400_000]
    strip = Image.fromarray(px.reshape(1, -1, 3).astype(np.uint8), 'RGB')
    m = Image.Quantize.FASTOCTREE if method == 'octree' else Image.Quantize.MEDIANCUT
    return strip.quantize(colors=COLORS, method=m, dither=Image.Dither.NONE)


def reduce(im: np.ndarray, pal: Image.Image) -> np.ndarray:
    """減色＋BLOCK単位の多数決縮小（混色しない）。戻り値は RGBA"""
    h, w = im.shape[:2]
    H, W = (h + BLOCK - 1) // BLOCK, (w + BLOCK - 1) // BLOCK
    pad = np.zeros((H * BLOCK, W * BLOCK, 4), dtype=np.uint8)
    pad[:h, :w] = im
    opaque = pad[..., 3] >= ALPHA_CUT
    idx = np.array(Image.fromarray(pad[..., :3], 'RGB').quantize(palette=pal, dither=Image.Dither.NONE))
    idx = np.where(opaque, idx.astype(np.int32), -1)
    blocks = idx.reshape(H, BLOCK, W, BLOCK).transpose(0, 2, 1, 3).reshape(H, W, BLOCK * BLOCK)
    colors = np.array(pal.getpalette()[: COLORS * 3], dtype=np.uint8).reshape(-1, 3)
    out = np.zeros((H, W, 4), dtype=np.uint8)
    n = len(colors)
    for y in range(H):
        for x in range(W):
            b = blocks[y, x]
            b = b[b >= 0]
            if len(b) < BLOCK * BLOCK * 0.45:
                continue
            c = np.bincount(b, minlength=n).argmax()
            out[y, x, :3] = colors[c]
            out[y, x, 3] = 255
    return out


def clean(img: np.ndarray, min_size: int = 4) -> np.ndarray:
    """孤立した小さな塊（ゴミ）を消す"""
    lab = components(img[..., 3] > 0)
    sizes = np.bincount(lab.ravel())
    small = np.isin(lab, np.where(sizes < min_size)[0]) & (lab > 0)
    img = img.copy()
    img[small] = 0
    return img


def feet(img: np.ndarray) -> tuple[int, float]:
    """足元：2ドット以上ある最下行と、その下3行の不透明ドットの中心x"""
    op = img[..., 3] > 0
    rows = op.sum(1)
    bottom = max(y for y in range(len(rows)) if rows[y] >= 2)
    xs = np.where(op[max(0, bottom - 3) : bottom + 1].any(0))[0]
    return bottom, float(xs.mean())


# ---------- 横一列の原画を足元で切り分ける ----------
def split_strip(im: np.ndarray, frames: int) -> tuple[list[np.ndarray], list[str]]:
    op = im[..., 3] >= ALPHA_CUT
    rows = op.sum(1)
    bottom = max(y for y in range(len(rows)) if rows[y] > 0)
    band = op[bottom - 22 : bottom + 1].sum(0)
    xs = np.where(band > 0)[0]
    clusters: list[list[int]] = []
    for x in xs:
        if clusters and x - clusters[-1][1] <= 60:
            clusters[-1][1] = x
        else:
            clusters.append([x, x])
    warnings: list[str] = []
    if len(clusters) != frames:
        raise SystemExit(f'足元が {len(clusters)} か所見つかりました（{frames} コマのはず）。原画の並びを確認してください')
    centers = [(a + b) / 2 for a, b in clusters]
    bounds = [0] + [round((centers[i] + centers[i + 1]) / 2) for i in range(frames - 1)] + [im.shape[1]]
    out = []
    for i in range(frames):
        x0, x1 = bounds[i], bounds[i + 1]
        win = im[:, x0:x1].copy()
        lab = components(win[..., 3] >= ALPHA_CUT)
        # 本体：足元の帯にかかる最大の塊
        fb = lab[bottom - 22 : bottom + 1]
        ids, counts = np.unique(fb[fb > 0], return_counts=True)
        main = ids[counts.argmax()]
        keep = np.zeros(lab.max() + 1, dtype=bool)
        keep[main] = True
        for c in range(1, lab.max() + 1):
            if c == main:
                continue
            ys, xs2 = np.where(lab == c)
            touches_edge = xs2.min() == 0 or xs2.max() == win.shape[1] - 1
            if not touches_edge:
                keep[c] = True  # 自分のコマの中のエフェクト・小物
        mys, mxs = np.where(lab == main)
        if (mxs.min() == 0 and i > 0) or (mxs.max() == win.shape[1] - 1 and i < frames - 1):
            warnings.append(f'コマ{i + 1}: 隣のコマとつながった部分があり、切り分けが不完全な可能性があります')
        removed = (~keep[lab]) & (lab > 0)
        if removed.sum() > 50:
            warnings.append(f'コマ{i + 1}: 隣のコマから入り込んだ部分（{int(removed.sum())}ドット、原画の解像度）を取り除きました')
        win[~keep[lab]] = 0
        out.append(win)
    return out, warnings


def scale_to(im: np.ndarray, factor: float) -> np.ndarray:
    if abs(factor - 1) < 1e-3:
        return im
    h, w = im.shape[:2]
    return np.array(Image.fromarray(im, 'RGBA').resize((max(1, round(w * factor)), max(1, round(h * factor))), Image.Resampling.NEAREST))


def solid_height(im: np.ndarray) -> int:
    ys = np.where((im[..., 3] >= ALPHA_CUT).any(1))[0]
    return int(ys.max() - ys.min() + 1)


# ---------- 本体 ----------
def frames_single(report: dict) -> dict[str, dict[str, list[np.ndarray]]]:
    """1職業1枚の大きな原画（＋横一列の発動原画）から"""
    frames_by_class: dict[str, dict[str, list[np.ndarray]]] = {}
    for cid, cfg in CLASSES.items():
        idle_src = load(SRC / cfg['idle'])
        srcs = {'idle': [idle_src]}
        if 'attack' in cfg:
            strip = load(SRC / cfg['attack']['strip'])
            parts, warns = split_strip(strip, cfg['attack']['frames'])
            report['warnings'] += [f"{cfg['name']}（発動）{w}" for w in warns]
            # 縮尺合わせ：発動の1コマ目（待機と同じ構え）の高さを待機の原画にそろえる
            k = solid_height(idle_src) / solid_height(parts[0])
            srcs['attack'] = [scale_to(p, k) for p in parts]
        pal = build_palette([f for fs in srcs.values() for f in fs])
        frames_by_class[cid] = {a: [clean(reduce(f, pal)) for f in fs] for a, fs in srcs.items()}
    return frames_by_class


# ---------- 一覧シート（全職業×全動作が1枚に並んだ原画） ----------
GRID = {
    'file': 'party_sheet.png',
    # 上から並んでいる職業（ゲーム内ID）
    'rows': ['guardian', 'storm', 'vulcan', 'vulcan_titan', 'phantom_mirage', 'phantom', 'medic', 'commander'],
    # 弓使いの待機1コマ目の身長を何ドットにするか（表示倍率0.5で当たり判定の高さ35にそろう）
    'archer_height': 69,
}
GRID_NAMES = {'hood_sword': '紅頭巾の剣士', 'shadow_guard': '影盾の騎士', 'shadow_hunter': '影弓の狩人', 'dusk_mage': '宵闇の魔導士', 'smoke_alchemist': '毒煙の錬金術師', 'iron_gunner': '黒鉄の銃士', 'twilight_priest': '黄昏の司祭', 'abyss_summoner': '冥府の召喚士', 'shadow_assassin': '影走りの暗殺者', 'seraph_knight': '天翼の聖騎士', 'moon_witch': '月影の魔女', 'flower_fairy': '花舞の妖精姫', 'star_princess': '星詠みの皇女', 'abyss_knight': '深淵の黒騎士', 'storm_dragoon': '蒼雷の竜騎士', 'crimson_sword': '紅蓮の剣士', 'cat_blades': '猫耳の双剣士', 'frost_witch': '氷雪の魔女', 'elf_archer': '森のエルフ弓兵', 'sakura_miko': '桜花の巫女', 'dragonblood': '竜血の戦士', 'swordsman': '剣士', 'guardian': '騎士', 'storm': '弓使い', 'vulcan': '魔法使い', 'vulcan_titan': '錬金術師', 'phantom_mirage': '銃士', 'phantom': '盗賊', 'medic': '聖職者', 'commander': '召喚士'}


def runs(mask1d: np.ndarray, gap: int) -> list[tuple[int, int]]:
    xs = np.where(mask1d)[0]
    out: list[tuple[int, int]] = []
    for x in xs:
        if out and x - out[-1][1] <= gap:
            out[-1] = (out[-1][0], x)
        else:
            out.append((x, x))
    return out


def frames_grid(report: dict) -> dict[str, dict[str, list[np.ndarray]]]:
    """見出し（動作名の枠）と行（職業）を自動で見つけ、各動作の範囲をコマ数ぶんに切り分ける。
    コマの境目は等分位置の近くで「絵の無い（少ない）列」を探して決める。各コマの横位置はコマの中心でそろえる
    （原画の並びの中での踏み込み・のけぞりの動きを保つ）。縦位置は足元でそろえる。"""
    global ANCHOR
    ANCHOR = 'center'
    im = load(SRC / GRID['file'])
    op = im[..., 3] >= ALPHA_CUT
    headers = runs(op[10:70].sum(0) > 20, 5)
    if len(headers) != len(ANIMS):
        raise SystemExit(f'動作の見出しが {len(headers)} 個見つかりました（{len(ANIMS)} 個のはず）')
    x_body = headers[0][0] - 12
    bands = runs(op[75:, x_body:].sum(1) > 0, 3)
    bands = [(a + 75, b + 75) for a, b in bands]
    if len(bands) != len(GRID['rows']):
        raise SystemExit(f'職業の行が {len(bands)} 本見つかりました（{len(GRID["rows"])} 本のはず）')
    counts = [DEFAULT_FRAMES[a] for a in ANIMS]
    raw: dict[str, dict[str, list[np.ndarray]]] = {}
    for (y0, y1), cid in zip(bands, GRID['rows']):
        raw[cid] = {}
        for gi, (a, n) in enumerate(zip(ANIMS, counts)):
            gx0 = headers[gi][0] - 12 if gi > 0 else x_body
            gx1 = headers[gi + 1][0] - 12 if gi + 1 < len(headers) else im.shape[1]
            band = op[y0 - 2 : y1 + 3, gx0:gx1]
            proj = band.sum(0)
            content = np.where(proj > 0)[0]
            c0, c1 = content.min(), content.max() + 1
            w = (c1 - c0) / n
            cuts = [c0]
            for k in range(1, n):
                ideal = c0 + w * k
                lo, hi = int(ideal - w * 0.3), int(ideal + w * 0.3) + 1
                cuts.append(lo + int(np.argmin(proj[lo:hi])))
            cuts.append(c1)
            frames = []
            for k in range(n):
                sx0, sx1 = gx0 + cuts[k], gx0 + cuts[k + 1]
                crop = im[y0 - 2 : y1 + 3, sx0:sx1].copy()
                lab = components(crop[..., 3] >= ALPHA_CUT)
                if lab.max() == 0:
                    report['warnings'].append(f'{GRID_NAMES[cid]}・{a} {k + 1}コマ目が空です')
                    frames.append(crop)
                    continue
                sizes = np.bincount(lab.ravel())
                sizes[0] = 0
                main = sizes.argmax()
                drop = np.zeros(lab.max() + 1, dtype=bool)
                for c in range(1, lab.max() + 1):
                    if c == main:
                        continue
                    xs2 = np.where(lab == c)[1]
                    if xs2.min() == 0 or xs2.max() == crop.shape[1] - 1:
                        drop[c] = True  # 隣のコマからはみ出した部分
                if drop.any():
                    report['warnings'].append(f'{GRID_NAMES[cid]}・{a} {k + 1}コマ目：隣のコマの一部を取り除きました')
                crop[drop[lab]] = 0
                # 境目の列に3ドット以上の絵がある＝隣のコマと重なっていて、切れている可能性がある
                if (k > 0 and proj[cuts[k]] >= 3) or (k < n - 1 and proj[min(len(proj) - 1, cuts[k + 1])] >= 3):
                    report['warnings'].append(f'{GRID_NAMES[cid]}・{a} {k + 1}コマ目：隣のコマと接していて、境目で切れている可能性があります')
                frames.append(crop)
            raw[cid][a] = frames
    # 縮尺：全職業共通（弓使いの待機1コマ目の身長を基準）
    f = GRID['archer_height'] / solid_height(raw['storm']['idle'][0])
    report['grid_scale'] = round(f, 4)
    out: dict[str, dict[str, list[np.ndarray]]] = {}
    for cid, anims in raw.items():
        scaled = {a: [upscale(fr, f) for fr in fs] for a, fs in anims.items()}
        pal = build_palette([fr for fs in scaled.values() for fr in fs])
        out[cid] = {a: [clean(posterize(fr, pal)) for fr in fs] for a, fs in scaled.items()}
    return out


# ---------- 一覧シート 第2版（黒背景・見出しなし。2026-11 の絵柄変更） ----------
# 行＝職業、横＝動作のまとまり（待機4・移動4・構え3・発動・被弾3・撃破4）。まとまりの横位置は全行で共通。
# 発動の後ろに付いている弾・閃光・毒霧などのエフェクトのコマはゲーム側で描くので切り捨てる（attack の end まで）。
GRID2 = {
    'file': 'party_sheet_v2.png',
    'groups': {'idle': (0, 290, 4), 'walk': (290, 500, 4), 'aim': (500, 705, 3), 'hit': (1085, 1255, 3), 'death': (1255, 1536, 4)},
    # 職業ID・発動の右端（ここから右はエフェクト）・発動のコマ数
    'rows': [
        ('swordsman', 1062, 6),
        ('guardian', 1068, 6),
        ('storm', 980, 5),
        ('vulcan', 962, 5),
        ('vulcan_titan', 985, 5),
        ('phantom_mirage', 1035, 6),
        ('medic', 1068, 6),
        ('commander', 950, 4),
    ],
    'archer_height': 46,
}
# 一覧シートに無い職業は、剣士（赤いフード・剣）の行を色替えして作る：職業ID → (色相°, 彩度, 明るさの倍率)
RECOLOR: dict[str, tuple[float, float, float]] = {}  # 盗賊は専用の絵（thief_v2.png）を収録したので色替えは不要


def recolor_hood(im: np.ndarray, hue: float, sat: float, val: float) -> np.ndarray:
    """赤〜ピンク系の色（フード・マント）だけを別の色に塗り替える（肌・金具・剣はそのまま）"""
    rgb = im[..., :3].astype(np.float32) / 255
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = mx - mn
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx)
    nz = d > 1e-6
    hr = nz & (mx == r)
    hg = nz & (mx == g) & ~hr
    hb = nz & ~hr & ~hg
    h[hr] = ((g - b)[hr] / d[hr]) % 6
    h[hg] = (b - r)[hg] / d[hg] + 2
    h[hb] = (r - g)[hb] / d[hb] + 4
    h *= 60
    s_ = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    red = ((h >= 330) | (h <= 14)) & (s_ > 0.28) & (im[..., 3] > 0)
    v = np.clip(mx * val, 0, 1)
    c = v * sat
    hh = (hue / 60) % 6
    x = c * (1 - abs(hh % 2 - 1))
    m = v - c
    i = int(hh)
    rr, gg, bb = [(c, x, 0), (x, c, 0), (0, c, x), (0, x, c), (x, 0, c), (c, 0, x)][i]
    out = im.copy()
    for k, comp in enumerate((rr, gg, bb)):
        ch = np.asarray(comp + m) if not np.isscalar(comp) else comp + m
        out[..., k] = np.where(red, np.clip(ch * 255, 0, 255), im[..., k]).astype(np.uint8)
    return out


def split_group(im: np.ndarray, op: np.ndarray, y0: int, y1: int, gx0: int, gx1: int, n: int, label: str, report: dict) -> list[np.ndarray]:
    band = op[y0:y1, gx0:gx1]
    proj = band.sum(0)
    content = np.where(proj > 0)[0]
    c0, c1 = int(content.min()), int(content.max()) + 1
    w = (c1 - c0) / n
    cuts = [c0]
    for k in range(1, n):
        ideal = c0 + w * k
        lo, hi = int(ideal - w * 0.3), int(ideal + w * 0.3) + 1
        cuts.append(lo + int(np.argmin(proj[lo:hi])))
    cuts.append(c1)
    frames = []
    for k in range(n):
        crop = im[y0:y1, gx0 + cuts[k] : gx0 + cuts[k + 1]].copy()
        lab = components(crop[..., 3] >= ALPHA_CUT)
        if lab.max() > 0:
            sizes = np.bincount(lab.ravel())
            sizes[0] = 0
            main = sizes.argmax()
            drop = np.zeros(lab.max() + 1, dtype=bool)
            for c in range(1, lab.max() + 1):
                if c == main:
                    continue
                xs2 = np.where(lab == c)[1]
                if xs2.min() == 0 or xs2.max() == crop.shape[1] - 1:
                    drop[c] = True
            crop[drop[lab]] = 0
        if (k > 0 and proj[cuts[k]] >= 3) or (k < n - 1 and proj[min(len(proj) - 1, cuts[k + 1])] >= 3):
            report['warnings'].append(f'{label} {k + 1}コマ目：隣のコマと接していて、境目で切れている可能性があります')
        # 半透明の光（もや）は落とす
        crop[crop[..., 3] < ALPHA_CUT] = 0
        frames.append(crop)
    return frames


def raw_grid(grid: dict, report: dict, only: set[str] | None = None) -> dict[str, dict[str, list[np.ndarray]]]:
    """行＝職業・横＝動作のまとまり の一覧シートから、職業ごとの原画のコマを切り出す（縮小前）"""
    im = load(SRC / grid['file'])
    op = im[..., 3] >= ALPHA_CUT
    bands = [(a, b) for a, b in runs(op.sum(1) > 3, 4) if b - a > 30]
    if len(bands) != len(grid['rows']):
        raise SystemExit(f'{grid["file"]}: 職業の行が {len(bands)} 本見つかりました（{len(grid["rows"])} 本のはず）')
    raw: dict[str, dict[str, list[np.ndarray]]] = {}
    for (y0, y1), row in zip(bands, grid['rows']):
        cid, atk_end, atk_n = row[:3]
        if cid is None or (only is not None and cid not in only):
            continue
        ya, yb = y0 - 3, y1 + 4
        groups = dict(grid['groups'])
        if len(row) > 3:
            groups.update(row[3])
        groups['attack'] = (grid.get('attack_x', 705), atk_end, atk_n)
        raw[cid] = {a: (split_group(im, op, ya, yb, *groups[a], f'{GRID_NAMES[cid]}・{a}', report) if a in groups else []) for a in ANIMS}
        hi = np.median([solid_height(f) for f in raw[cid]['idle']])
        for an in ('walk', 'aim', 'attack', 'hit'):
            if not raw[cid][an]:
                continue
            k = float(np.clip(hi / np.median([solid_height(f) for f in raw[cid][an]]), 1, 1.3))
            if k > 1.02:
                raw[cid][an] = [upscale(f, k) for f in raw[cid][an]]
    return raw


# 第2版の一覧シートの行 → ガチャ限定「影の一族」のキャラ
SHADOW_SERIES = {'swordsman': 'hood_sword', 'guardian': 'shadow_guard', 'storm': 'shadow_hunter', 'vulcan': 'dusk_mage', 'vulcan_titan': 'smoke_alchemist', 'phantom_mirage': 'iron_gunner', 'medic': 'twilight_priest', 'commander': 'abyss_summoner'}

# 統一版（第4版）の1体1枚のシートで作る基本職（第3版の一覧シートからは作らない）
V4_CLASSES = {'guardian', 'storm', 'vulcan', 'phantom_mirage', 'phantom', 'vulcan_titan', 'medic', 'commander'}

# 職業ごとの大きさの補正（原画の描かれた大きさの違いをそろえる）
CLASS_SCALE = {'guardian': 0.85}

# 第3版（2026-11）：顔の見える丸い頭身の一覧シート。構えの列は無い（待機で代用）。剣士は騎士に統合したので不要
GRID3 = {
    'file': 'party_sheet_v3.png',
    'groups': {'idle': (0, 300, 4), 'walk': (300, 595, 4), 'hit': (1085, 1300, 3), 'death': (1300, 1536, 3)},
    'attack_x': 595,
    # 職業ID（None＝使わない行）・発動の右端（ここから右は弾・閃光などのエフェクト）・発動のコマ数
    'rows': [
        ('guardian', 975, 5, {'hit': (1110, 1300, 3)}),  # 騎士は原画が大きめに描かれているので CLASS_SCALE で縮める  # 騎士は「！」のポーズが境目にかかるので被弾の範囲を右へ
        ('storm', 990, 5),
        ('vulcan', 1007, 6),
        ('vulcan_titan', 950, 5),
        ('phantom_mirage', 962, 5),
        ('phantom', 950, 5),  # 盗賊（後ろの紫の三日月は切り捨て）
        ('medic', 985, 6),
        ('commander', 905, 5),
    ],
}


# ガチャ限定キャラの一覧シート（左に顔の絵と名前の札。行＝キャラ、横＝待機6｜発動｜被弾4｜撃破3）
GACHA = {
    'file': 'gacha_sheet.png',
    'skip_left': 215,
    'groups': {'idle': (215, 440, 4), 'aim': (488, 575, 1), 'hit': (1075, 1305, 4), 'death': (1305, 1536, 3)},
    # 職業ID・発動の範囲（後ろの弾・閃光などのエフェクトは含めない）・コマ数・行ごとの上書き
    'rows': [
        ('seraph_knight', (575, 880, 5), {'hit': (1245, 1305, 1)}),  # 三日月の閃光は切り捨て
        ('moon_witch', (585, 980, 7), {}),
        ('flower_fairy', (578, 936, 6), {}),
        ('star_princess', (578, 985, 7), {}),
        ('abyss_knight', (572, 962, 6), {}),
        ('storm_dragoon', (576, 988, 7), {}),
        ('elf_archer', (580, 930, 6), {}),
        ('sakura_miko', (568, 926, 6), {}),
        ('dragonblood', (574, 1010, 7), {}),
    ],
    'height': 46,  # 待機の身長（ドット）の中央値をこれにそろえる（職業の一覧シートの弓使いと同じ）
}


# 専用の詳しいシートで変換するガチャ限定キャラ（一覧シートからは作らない）
DETAILED = {'flower_fairy', 'abyss_knight', 'moon_witch', 'seraph_knight', 'star_princess'}


def frames_gacha(report: dict) -> dict[str, dict[str, list[np.ndarray]]]:
    im = load(SRC / GACHA['file'])
    op = im[..., 3] >= ALPHA_CUT
    op[:, : GACHA['skip_left']] = False
    bands = [(a, b) for a, b in runs(op.sum(1) > 2, 5) if b - a >= 25]
    if len(bands) != len(GACHA['rows']):
        raise SystemExit(f'{GACHA["file"]}: 行が {len(bands)} 本見つかりました（{len(GACHA["rows"])} 本のはず）')
    raw: dict[str, dict[str, list[np.ndarray]]] = {}
    for (y0, y1), (cid, atk, extra) in zip(bands, GACHA['rows']):
        if cid in DETAILED:
            continue  # 詳しい専用シートがあるキャラは、そちら（モンスターと同じ変換）を使う
        groups = {**GACHA['groups'], 'attack': atk, **extra}
        r = {a: split_group(im, op, y0 - 3, y1 + 4, *g, f'{GRID_NAMES[cid]}・{a}', report) for a, g in groups.items()}
        r['walk'] = list(r['idle'])  # 移動の絵は無いので待機のコマで足踏み
        raw[cid] = r
    f = GACHA['height'] / float(np.median([solid_height(r['idle'][0]) for r in raw.values()]))
    out: dict[str, dict[str, list[np.ndarray]]] = {}
    for cid, anims in raw.items():
        pal, cols = unit_palette([fr for fs in anims.values() for fr in fs])
        out[cid] = {a: [clean(pixelize(fr, f, pal, cols)) for fr in fs] for a, fs in anims.items() if fs}
    return out


def frames_grid_v3(report: dict) -> dict[str, dict[str, list[np.ndarray]]]:
    global ANCHOR
    ANCHOR = 'center'
    raw = raw_grid(GRID3, report)
    # 縮尺：第3版の弓使いの身長を基準に、剣士（第2版）は第2版の弓使いとの比で合わせる
    f3 = GRID2['archer_height'] / solid_height(raw['storm']['idle'][0])
    v2 = raw_grid(GRID2, report)
    f2 = GRID2['archer_height'] / solid_height(v2['storm']['idle'][0])
    report['grid_scale'] = round(f3, 4)
    for cid in V4_CLASSES:
        raw.pop(cid, None)  # 統一版（第4版）の絵があるものは、モンスターと同じ変換で作る
    out: dict[str, dict[str, list[np.ndarray]]] = frames_gacha(report)
    # 前の一覧シート（第2版）の8人は、ガチャ限定「影の一族」として使う
    for src_id, new_id in SHADOW_SERIES.items():
        anims = v2[src_id]
        pal, cols = unit_palette([fr for fs in anims.values() for fr in fs])
        out[new_id] = {a: [clean(pixelize(fr, f2, pal, cols)) for fr in fs] for a, fs in anims.items() if fs}
    for cid, anims in raw.items():
        f = (f2 if cid == 'swordsman' else f3) * CLASS_SCALE.get(cid, 1)
        pal, cols = unit_palette([fr for fs in anims.values() for fr in fs])
        out[cid] = {a: [clean(pixelize(fr, f, pal, cols)) for fr in fs] for a, fs in anims.items() if fs}
    # 描き直し（第8版・*_v8.png）が届いたキャラは、古い一覧シートからは作らない（モンスターと同じ変換で作る）
    for cid in [c for c in out if (SRC / f'{c}_v8.png').exists()]:
        out.pop(cid)
    return out


def frames_grid_v2(report: dict) -> dict[str, dict[str, list[np.ndarray]]]:
    global ANCHOR
    ANCHOR = 'center'
    im = load(SRC / GRID2['file'])
    op = im[..., 3] >= ALPHA_CUT
    bands = [(a, b) for a, b in runs(op.sum(1) > 3, 4) if b - a > 30]
    if len(bands) != len(GRID2['rows']):
        raise SystemExit(f'職業の行が {len(bands)} 本見つかりました（{len(GRID2["rows"])} 本のはず）')
    raw: dict[str, dict[str, list[np.ndarray]]] = {}
    for (y0, y1), (cid, atk_end, atk_n) in zip(bands, GRID2['rows']):
        ya, yb = y0 - 3, y1 + 4
        groups = dict(GRID2['groups'])
        groups['attack'] = (705, atk_end, atk_n)
        raw[cid] = {a: split_group(im, op, ya, yb, *groups[a], f'{GRID_NAMES[cid]}・{a}', report) for a in ANIMS}
        # 原画は動作ごとに描かれた大きさが少し違う（移動・構え・被弾が小さめ）。各動作の背の高さの中央値を待機にそろえる（撃破は除く）
        hi = np.median([solid_height(f) for f in raw[cid]['idle']])
        for an in ('walk', 'aim', 'attack', 'hit'):
            k = float(np.clip(hi / np.median([solid_height(f) for f in raw[cid][an]]), 1, 1.3))
            if k > 1.02:
                raw[cid][an] = [upscale(f, k) for f in raw[cid][an]]
                report.setdefault('group_scale', {})[f'{cid}.{an}'] = round(k, 3)
    for cid, (hue, sat, val) in RECOLOR.items():
        raw[cid] = {a: [recolor_hood(f, hue, sat, val) for f in fs] for a, fs in raw['swordsman'].items()}
    f = GRID2['archer_height'] / solid_height(raw['storm']['idle'][0])
    report['grid_scale'] = round(f, 4)
    out: dict[str, dict[str, list[np.ndarray]]] = {}
    for cid, anims in raw.items():
        pal, cols = unit_palette([fr for fs in anims.values() for fr in fs])
        out[cid] = {a: [clean(pixelize(fr, f, pal, cols)) for fr in fs] for a, fs in anims.items()}
    return out


def upscale(im: np.ndarray, f: float) -> np.ndarray:
    """小さな原画をゲームの大きさへ（なめらかに拡大してから、αの2値化と減色で輪郭を立てる）。
    横幅は中心がずれないよう偶数ドットにそろえる"""
    h, w = im.shape[:2]
    nw = max(2, int(round(w * f / 2)) * 2)
    nh = max(1, round(h * f))
    return np.array(Image.fromarray(im, 'RGBA').resize((nw, nh), Image.Resampling.LANCZOS))


def posterize(im: np.ndarray, pal: Image.Image) -> np.ndarray:
    """αの2値化＋パレットへの減色（ディザなし）"""
    opaque = im[..., 3] >= ALPHA_CUT
    idx = np.array(Image.fromarray(im[..., :3], 'RGB').quantize(palette=pal, dither=Image.Dither.NONE))
    colors = np.array(pal.getpalette()[: COLORS * 3], dtype=np.uint8).reshape(-1, 3)
    out = np.zeros_like(im)
    out[..., :3] = colors[np.minimum(idx, len(colors) - 1)]
    out[..., 3] = np.where(opaque, 255, 0)
    out[~opaque, :3] = 0
    return out


# ---------- ドット絵として描き直す（ぼやけた原画をくっきりさせる） ----------
OUTLINE = (28, 18, 30)
PIXEL_COLORS = 32


def unit_palette(frames: list[np.ndarray]) -> tuple[Image.Image, np.ndarray]:
    """1体ぶんの全コマで共通のパレット（コマごとに色がちらつかないように）"""
    px = np.concatenate([f[f[..., 3] >= ALPHA_CUT][:, :3] for f in frames if (f[..., 3] >= ALPHA_CUT).any()])
    if len(px) > 300_000:
        px = px[:: len(px) // 300_000]
    pal = Image.fromarray(px.reshape(1, -1, 3).astype(np.uint8), 'RGB').quantize(colors=PIXEL_COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    cols = np.array(pal.getpalette()[: PIXEL_COLORS * 3], dtype=np.uint8).reshape(-1, 3)
    return pal, cols


def pixelize(im: np.ndarray, f: float, pal: Image.Image, cols: np.ndarray, outline: bool = True) -> np.ndarray:
    """原画を f 倍のドット絵にする。
    1) 少しだけ輪郭を立てる（アンシャープ）  2) 共通パレットへ減色  3) 縮小先の1ドットに入る原画の範囲で、いちばん多い色を選ぶ（混色しない）
    4) 外側に1ドットの濃い輪郭を足す。なめらかに縮小してから減色する方法より、ぼやけずに輪郭がくっきりする"""
    if f > 1:  # 拡大が必要なとき（小さな原画）は最近傍で整数倍まで上げてから縮める
        n = int(np.ceil(f))
        im = np.array(Image.fromarray(im, 'RGBA').resize((im.shape[1] * n, im.shape[0] * n), Image.Resampling.NEAREST))
        f /= n
    if f < 0.5:  # 大きく縮める（細かく描かれた大きな原画）：まず目標の2倍までなめらかに縮め、2×2の多数決で仕上げる
        im = upscale(im, 2 * f)
        f = 0.5
    sharp = np.array(Image.fromarray(im, 'RGBA').filter(ImageFilter.UnsharpMask(radius=1.2, percent=110, threshold=2)))
    sharp[..., 3] = im[..., 3]
    op = sharp[..., 3] >= ALPHA_CUT
    idx = np.array(Image.fromarray(sharp[..., :3], 'RGB').quantize(palette=pal, dither=Image.Dither.NONE)).astype(np.int32)
    idx[~op] = -1
    h, w = op.shape
    oh, ow = max(1, int(round(h * f))), max(2, int(round(w * f / 2)) * 2)
    ys = (np.arange(oh + 1) * (h / oh)).astype(int)
    xs = (np.arange(ow + 1) * (w / ow)).astype(int)
    out = np.zeros((oh, ow, 4), dtype=np.uint8)
    n = len(cols)
    for y in range(oh):
        for x in range(ow):
            b = idx[ys[y] : max(ys[y] + 1, ys[y + 1]), xs[x] : max(xs[x] + 1, xs[x + 1])].ravel()
            k = b[b >= 0]
            if len(k) < len(b) * 0.5:
                continue
            out[y, x, :3] = cols[min(n - 1, np.bincount(k, minlength=n).argmax())]
            out[y, x, 3] = 255
    if outline:
        o = out[..., 3] > 0
        ring = np.zeros_like(o)
        ring[1:] |= o[:-1]
        ring[:-1] |= o[1:]
        ring[:, 1:] |= o[:, :-1]
        ring[:, :-1] |= o[:, 1:]
        ring &= ~o
        out = np.pad(out, ((1, 1), (1, 1), (0, 0)))
        ring = np.pad(ring, 1)
        o2 = np.pad(o, 1)
        ring2 = np.zeros_like(o2)
        ring2[1:] |= o2[:-1]
        ring2[:-1] |= o2[1:]
        ring2[:, 1:] |= o2[:, :-1]
        ring2[:, :-1] |= o2[:, 1:]
        ring2 &= ~o2
        out[ring2] = (*OUTLINE, 255)
    return out


def sharpen(im: np.ndarray) -> np.ndarray:
    """縮めた絵の縁を立てる（くっきり。'crisp' の指定）。透明度はそのまま"""
    out = np.array(Image.fromarray(im, 'RGBA').filter(ImageFilter.UnsharpMask(radius=1.0, percent=120, threshold=2)))
    out[..., 3] = im[..., 3]
    return out


def rim(im: np.ndarray, k: float = RIM_DARK) -> np.ndarray:
    """いちばん外側の1ドット（透明と上下左右で接するドット）を、その色を暗くした線にする（くっきり。'crisp' の指定）。
    黒一色ではなく元の色を暗くするので、髪は濃い橙・服は濃い紫の線になる。外へ足さないので大きさは変わらない"""
    o = im[..., 3] > 0
    edge = np.zeros_like(o)
    pad = np.pad(o, 1)
    edge |= ~pad[:-2, 1:-1]
    edge |= ~pad[2:, 1:-1]
    edge |= ~pad[1:-1, :-2]
    edge |= ~pad[1:-1, 2:]
    edge &= o
    # 幅1ドットの細い所（操り糸・髪の先など）は暗くしない：線ごと暗くなって色が消えるため
    thin = (~pad[1:-1, :-2] & ~pad[1:-1, 2:]) | (~pad[:-2, 1:-1] & ~pad[2:, 1:-1])
    edge &= ~thin
    out = im.copy()
    out[edge, :3] = (out[edge, :3].astype(float) * k).astype(np.uint8)
    return out


def anchor_x(f: np.ndarray) -> float:
    return f.shape[1] / 2 if ANCHOR == 'center' else feet(f)[1]


ANCHOR = 'feet'


def convert(write: bool, source: str = 'grid') -> dict:
    report: dict = {'classes': {}, 'warnings': [], 'source': source}
    frames_by_class = frames_grid_v3(report) if source == 'grid3' else frames_grid_v2(report) if source == 'grid2' else frames_grid(report) if source == 'grid' else frames_single(report)

    # コマの大きさ：全職業・全コマが入る最小の大きさ（8の倍数）
    left = right = top = 0
    for anims in frames_by_class.values():
        for fs in anims.values():
            for f in fs:
                b = feet(f)[0]
                cx = anchor_x(f)
                ys, xs = np.where(f[..., 3] > 0)
                left = max(left, cx - xs.min())
                right = max(right, xs.max() - cx)
                top = max(top, b - ys.min())
    fw = int(np.ceil((2 * max(left, right) + 4) / 8) * 8)
    fh = int(np.ceil((top + 4) / 8) * 8)
    report['frame'] = [fw, fh]

    manifest_path = OUT / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {}
    manifest.setdefault('units', {})
    for cid, anims in frames_by_class.items():
        sheet = np.zeros((fh * ROWS, fw * COLS, 4), dtype=np.uint8)
        anim_defs = {}
        missing = []
        for row, a in enumerate(ANIMS):
            fs = anims.get(a)
            if not fs:
                missing.append(a)
                anim_defs[a] = {'row': 0, 'frames': 1, 'fps': 1, 'loop': a in ('idle', 'walk')}
                continue
            for i, f in enumerate(fs[:COLS]):
                b = feet(f)[0]
                cx = anchor_x(f)
                ox = int(round(fw / 2 - cx)) + i * fw
                oy = fh - 2 - b + row * fh
                h, w = f.shape[:2]
                region = sheet[max(0, oy) : oy + h, max(0, ox) : ox + w]
                src = f[max(0, -oy) : max(0, -oy) + region.shape[0], max(0, -ox) : max(0, -ox) + region.shape[1]]
                m = src[..., 3] > 0
                region[m] = src[m]
            n = min(len(fs), COLS)
            anim_defs[a] = {'row': row, 'frames': n, 'fps': DEFAULT_FPS[a] if n > 1 else 1, 'loop': a in ('idle', 'walk')}
        name = OUT_NAMES[cid]
        report['classes'][cid] = {'name': GRID_NAMES[cid], 'file': f'{name}.png', 'frames': {a: len(fs) for a, fs in anims.items()}, 'missing': missing}
        if write:
            OUT.mkdir(parents=True, exist_ok=True)
            Image.fromarray(sheet, 'RGBA').save(OUT / f'{name}.png', optimize=True)
            manifest['units'][cid] = {
                'file': f'{name}.png',
                'frameWidth': fw,
                'frameHeight': fh,
                'anchorY': round((fh - 2) / fh, 4),
                'scale': SCALE * PIXELIZE_K if source in ('grid2', 'grid3') else SCALE,
                'animations': anim_defs,
                'missing': missing,
            }
    if write:
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        write_previews(frames_by_class, fw, fh)
    return report


def checker(w: int, h: int, s: int = 8) -> Image.Image:
    yy, xx = np.mgrid[0:h, 0:w]
    c = np.where(((yy // s) + (xx // s)) % 2 == 0, 70, 90).astype(np.uint8)
    return Image.fromarray(np.stack([c, c + 10, c + 30, np.full_like(c, 255)], -1), 'RGBA')


def write_previews(frames_by_class: dict, fw: int, fh: int) -> None:
    """確認用：職業ごとに収録済みのコマだけを横に並べる（3倍・市松模様の背景・赤線＝足元の基準線）"""
    PREVIEW.mkdir(parents=True, exist_ok=True)
    z = 3
    lines = []
    for cid in frames_by_class:
        sheet = Image.open(OUT / f'{OUT_NAMES[cid]}.png')
        cells = []
        for row, a in enumerate(ANIMS):
            n = len(frames_by_class[cid].get(a, []))
            for i in range(min(n, COLS)):
                cells.append(sheet.crop((i * fw, row * fh, (i + 1) * fw, (row + 1) * fh)))
        line = Image.new('RGBA', (len(cells) * (fw + 2), fh), (30, 30, 30, 255))
        for i, c in enumerate(cells):
            bg = checker(fw, fh, 4)
            bg.alpha_composite(c)
            arr = np.array(bg)
            arr[fh - 2, :, :3] = (255, 80, 80)
            line.paste(Image.fromarray(arr), (i * (fw + 2), 0))
        lines.append(line.resize((line.width * z, line.height * z), Image.Resampling.NEAREST))
    W = max(l.width for l in lines)
    out = Image.new('RGBA', (W, sum(l.height + 10 for l in lines)), (30, 30, 30, 255))
    y = 0
    for l in lines:
        out.paste(l, (0, y))
        y += l.height + 10
    out.save(PREVIEW / 'sheets.png')
    # 別案
    alts = []
    for cid, file in ALTERNATES.items():
        im = load(SRC / file)
        pal = build_palette([im])
        f = clean(reduce(im, pal))
        bg = checker(f.shape[1], f.shape[0], 4)
        bg.alpha_composite(Image.fromarray(f, 'RGBA'))
        alts.append(bg.resize((f.shape[1] * 4, f.shape[0] * 4), Image.Resampling.NEAREST))
    if alts:
        aw = sum(a.width + 16 for a in alts)
        ah = max(a.height for a in alts)
        sheet = Image.new('RGBA', (aw, ah), (30, 30, 30, 255))
        x = 0
        for a in alts:
            sheet.paste(a, (x, 0))
            x += a.width + 16
        sheet.save(PREVIEW / 'alternates.png')


# ---------- モンスターの一覧シート（1枚に1〜4体。行＝動作、横＝コマ） ----------
# rows：上から並んでいる動作と、各体のコマ数（左の体から順）
# target：待機1コマ目の大きさ（戦闘座標）。h=身長、w=横幅。scale：表示倍率
MONSTER_SHEETS = [
    {
        'file': 'monsters_goblins.png',
        'skip_top': 120, 'skip_left': 90,  # 見出しと行ラベルの帯
        'columns': [90, 442, 778, 1145, 1536],  # 体ごとの横の範囲（境目のx）
        'units': [
            {'key': 'old:goblin_archer', 'name': 'ゴブリン弓兵（旧絵・新しい絵に差し替え済み）', 'target': {'h': 27}},
            {'key': 'old:goblin_bomber', 'name': 'ゴブリン爆弾兵（旧絵）', 'target': {'h': 27}},
            {'key': 'old:goblin_shaman', 'name': 'ゴブリン呪術師（旧絵）', 'target': {'h': 27}},
            {'key': 'extra:goblin_spearman', 'name': 'ゴブリン槍兵（歩兵の廃止により未使用）', 'target': {'h': 27}},
        ],
        'rows': [('idle', [4, 4, 4, 4]), ('walk', [4, 4, 4, 4]), ('attack', [6, 6, 6, 6]), ('cast', [6, 6, 6, 6]), ('hit', [3, 3, 3, 3]), ('death', [4, 4, 4, 4])],
    },
    {
        'file': 'monsters_orcs.png',
        'units': [
            {'key': 'old:orc_warrior', 'name': 'オーク戦士（旧絵）', 'target': {'h': 40}},
            {'key': 'old:orc_chief', 'name': 'オーク族長（旧絵）', 'target': {'h': 44}},
        ],
        'columns': [0, 745, 1536],
        'rows': [('idle', [4, 4]), ('walk', [4, 4]), ('attack', [7, 6]), ('cast', [7, 6]), ('hit', [3, 3]), ('death', [4, 4])],
    },
    {
        'file': 'monsters_dragon.png',
        'units': [{'key': 'old:dragon', 'name': '紫晶竜（旧絵）', 'target': {'w': 240}, 'scale': 1.0}],
        'rows': [('idle', [4]), ('walk', [4]), ('attack', [4]), ('cast', [6]), ('hit', [3]), ('death', [4])],
    },
    {
        'file': 'monsters_skeleton.png',
        'units': [{'key': 'extra:skeleton', 'name': 'スケルトン魔導士（ゲーム内に該当なし）', 'target': {'h': 35}}],
        'rows': [('idle', [4]), ('walk', [4]), ('attack', [8]), ('cast', [8]), ('hit', [3]), ('death', [4])],
    },
    # 新しい絵柄（2026-11）：1体につき2行。上の行＝待機4｜攻撃｜（別ポーズ・未使用）、下の行＝移動4｜特殊｜被弾2＋撃破3
    {
        'file': 'monsters_v2.png',
        'layout': 'pairs',
        'no_norm': True,  # 新しい絵は動作ごとの大きさがそろっている（撃破・特殊の1コマ目は立ち姿ではないので比べない）
        'groups': [0, 450, 1012, 1536],
        'units': [
            {'key': 'old:goblin_archer_prev', 'name': 'ゴブリン弓兵', 'target': {'h': 27}, 'counts': (5, 5)},
            {'key': 'old:orc_warrior_prev', 'name': 'オーク戦士', 'target': {'h': 40}, 'counts': (6, 6)},
            {'key': 'old:necromancer_v2', 'name': 'ネクロマンサー（旧絵）', 'target': {'h': 37}, 'counts': (5, 6)},
            {'key': 'old:dragon_v2', 'name': '紫晶竜（小さい絵・大型ボスの絵に差し替え済み）', 'target': {'w': 240}, 'scale': 2.0, 'counts': (5, 6)},
        ],
    },
    # 1体1枚・2行のシート。各行をコマに分けてから、動作ごとにコマ番号で拾う。scale_rows：行ごとの大きさを待機にそろえる
    {
        'file': 'orc_chief_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'old:orc_chief_v2', 'name': 'オーク族長（旧絵）', 'target': {'h': 44},
            'rows': [11, 14],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9, 10]), 'walk': (1, [0, 1, 2, 3]),
                     'cast': (1, [4, 5, 6, 7, 8, 9]), 'hit': (1, [9, 10]), 'death': (1, [11, 12, 13])},
            'scale_rows': {1: 'walk'},
        }],
    },
    # 白い市松模様が描き込まれた原画は tools/sprites/remove_checker.py で背景を抜いてから使う（*_raw.png → *.png）
    {
        'file': 'goblin_bomber_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'old:goblin_bomber_prev', 'name': 'ゴブリン爆弾兵', 'target': {'h': 27},
            'rows': [11, 14],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9, 10]), 'walk': (1, [0, 1, 2, 3]),
                     'cast': (1, [4, 5, 6, 7, 8]), 'hit': (1, [9, 10]), 'death': (1, [11, 12, 13])},
        }],
    },
    {
        'file': 'goblin_shaman_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'old:goblin_shaman_v2', 'name': 'ゴブリン呪術師（旧絵）', 'target': {'h': 27},
            'rows': [14, 15],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9, 10]), 'walk': (1, [0, 1, 2, 3]),
                     'cast': (1, [4, 5, 6, 7, 8]), 'hit': (1, [9, 10]), 'death': (1, [11, 12, 13, 14])},
        }],
    },
    # 大型ボス（半透明の白いもやの背景を remove_checker.py で抜いてから使う）
    {
        'file': 'boss_dragon.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'old:dragon_boss1', 'name': '紫晶竜（旧絵）', 'target': {'w': 210}, 'scale': 1.0,
            'rows': [10, 14],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9]), 'walk': (1, [0, 1, 2, 3]), 'cast': (1, [4, 5, 6, 7, 8]), 'hit': (1, [9, 10]), 'death': (1, [11, 12, 13])},
            'scale_rows': {1: 'walk'},
        }],
    },
    {
        'file': 'boss_ogre.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'cyclops', 'name': '単眼の巨人（ボス）', 'target': {'h': 110}, 'scale': 1.0,
            'rows': [11, 14],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9, 10]), 'walk': (1, [0, 1, 2, 3]), 'cast': (1, [4, 5, 6, 7, 8]), 'hit': (1, [9, 10]), 'death': (1, [11, 12, 13])},
            'scale_rows': {1: 'walk'},
        }],
    },
    {
        'file': 'boss_golem.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'old:golem_boss1', 'name': '水晶ゴーレム（旧絵）', 'target': {'h': 100}, 'scale': 1.0,
            'rows': [12, 15],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9, 10, 11]), 'walk': (1, [0, 1, 2, 3]), 'cast': (1, [4, 5, 6, 7, 8, 9]), 'hit': (1, [10, 11]), 'death': (1, [12, 13, 14])},
            'scale_rows': {1: 'walk'},
        }],
    },
    {
        'file': 'boss_hydra.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'hydra', 'name': 'ヒュドラ（ボス）', 'target': {'w': 190}, 'scale': 1.0,
            'rows': [11, 16],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'attack': (0, [4, 5, 6, 7, 8, 9, 10]), 'walk': (1, [0, 1, 2, 3]), 'cast': (1, [4, 5, 6, 7, 8, 9, 10]), 'hit': (1, [11, 12]), 'death': (1, [13, 14, 15])},
            'scale_rows': {1: 'walk'},
        }],
    },
    # 統一版の敵（第5版）：6行（待機3｜移動6｜攻撃8｜特殊8｜被弾3｜撃破5）または 5行（待機4｜2行目4｜攻撃7｜特殊7｜被弾2＋撃破5）
    {
        'file': 'goblin_shaman_v5.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'goblin_shaman', 'name': 'ゴブリン呪術師', 'target': {'h': 27},
            'rows': [3, 6, 8, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6, 7]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'necromancer_v5.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'necromancer', 'name': 'ネクロマンサー', 'target': {'h': 37}, 'scale': 0.75,
            'rows': [3, 6, 8, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6, 7]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'orc_chief_v5.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'orc_chief', 'name': 'オーク族長', 'target': {'h': 44},
            'rows': [4, 4, 7, 7, 7],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 0, 1]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1]), 'death': (4, [2, 3, 4, 5, 6])},
        }],
    },
    {
        'file': 'golem_v5.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'golem', 'name': '水晶ゴーレム（ボス）', 'target': {'h': 100}, 'scale': 1.0,
            'rows': [4, 4, 7, 7, 7],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 0, 1]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1]), 'death': (4, [2, 3, 4, 5, 6])},
        }],
    },
    {
        'file': 'dragon_v5.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragon', 'name': '紫晶竜（ボス）', 'target': {'w': 210}, 'scale': 1.0,
            'rows': [4, 4, 7, 7, 7],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 0, 1]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1]), 'death': (4, [2, 3, 4, 5, 6])},
        }],
    },
    # 第6版：限定キャラ（1体1枚・6行＝待機3｜移動6｜構え4｜発動7｜被弾3〜4｜撃破6〜7）。背景のもやは remove_checker.py で抜く（*_v6_raw.png → *_v6.png）
    {
        # 作り直し（docs/ART_PROMPTS_REMAKE.md）。背景のもやは clean_alpha.py（しきい値200）で抜く（*_v7_raw.png → *_v7.png）
        'file': 'abyss_knight_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'abyss_knight', 'file': 'abyss_knight.png', 'name': '深淵の黒騎士', 'target': {'h': 35},
            'rows': [3, 6, 4, 8, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'hood_sword_v6.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'hood_sword', 'file': 'hood_sword.png', 'name': '紅頭巾の剣士', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'storm_dragoon_v7.png',  # 作り直し（docs/ART_PROMPTS_REMAKE.md）。もやは clean_alpha.py（200）で抜く
        'layout': 'indexed',
        'bands': [(0, 166), (167, 334), (334, 502), (502, 672), (672, 837), (837, 1012)],  # 1・2行目のすき間が狭いので行の範囲を指定
        'no_norm': True,
        'units': [{
            'key': 'storm_dragoon', 'file': 'storm_dragoon.png', 'name': '蒼雷の竜騎士', 'target': {'h': 35},
            'rows': [3, 6, 4, 8, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # 第7版：新キャラ9体（docs/ART_PROMPTS_NEW_CHARS.md。6行＝待機3｜移動6｜構え4｜発動7｜被弾3〜4｜撃破5〜6）。背景のもやは remove_checker.py で抜く
    {
        'file': 'moon_huntress_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'moon_huntress', 'file': 'moon_huntress.png', 'name': '月光の狩姫 ルナリア', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 3, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'powder_alchemist_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'erase': [(790, 545, 875, 640)],
        'units': [{
            'key': 'powder_alchemist', 'file': 'powder_alchemist.png', 'name': '火薬師 ボルカ', 'target': {'h': 36},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'time_alchemist_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'time_alchemist', 'file': 'time_alchemist.png', 'name': '時の錬金術師 クロノア', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'gold_alchemist_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'gold_alchemist', 'file': 'gold_alchemist.png', 'name': '黄金の錬成師 アウレリア', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'quick_gunner_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'quick_gunner', 'file': 'quick_gunner.png', 'name': '早撃ちの少女 リリィ', 'target': {'h': 34},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'magic_marksman_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'magic_marksman', 'file': 'magic_marksman.png', 'name': '魔弾の射手 ザミエル', 'target': {'h': 37},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'cannon_princess_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'cannon_princess', 'file': 'cannon_princess.png', 'name': '砲術姫 カノン', 'target': {'h': 33},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'acrobat_v8.png',  # 作り直し（docs/ART_PROMPTS_REMAKE.md）
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'acrobat', 'file': 'acrobat.png', 'name': '軽業師 ピコ', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'saint_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'saint', 'file': 'saint.png', 'name': '聖女 エルシア', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 5],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4])},
        }],
    },
    # アネモネ・ハルモニア（docs/ART_PROMPTS_ANEMONE_HARMONIA.md）。背景の半透明のもやは clean_alpha.py（しきい値200）で抜く
    {
        'file': 'anemone_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'anemone', 'file': 'anemone.png', 'name': 'からくり人形使い アネモネ', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'harmonia_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'harmonia', 'file': 'harmonia.png', 'name': '星詠みの歌姫 ハルモニア', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # からくり系（DECISIONS 264）。背景の白は remove_checker.py で抜く（元は *_v1_raw.png）
    {
        'file': 'marionetta_v3.png',  # 作り直し（DECISIONS 561）。7行目が号令（cast）
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'marionetta', 'file': 'marionetta.png', 'name': '人形劇の女王 マリオネッタ', 'target': {'h': 35}, 'crisp': True,
            'rows': [4, 6, 4, 7, 2, 5, 4],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (6, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'firework_maker_v1.png',  # ヒバナ専用（それまではカノンの絵を借りていた）。7行目が特殊（cast）
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'firework_maker', 'file': 'firework_maker.png', 'name': '花火職人 ヒバナ', 'target': {'h': 35}, 'palette': 'octree', 'crisp': True,  # 橙が多く、メディアンカットでは法被の紫が消える
            'rows': [4, 6, 4, 7, 2, 5, 4],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (6, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'clock_tinker_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'clock_tinker', 'file': 'clock_tinker.png', 'name': '見習いからくり技師 ネジ', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # ガチャのハズレ枠（R）4体（docs/CHARACTER_PLAN.md）
    {
        'file': 'rookie_guard_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'rookie_guard', 'file': 'rookie_guard.png', 'name': '見習い兵 トト', 'target': {'h': 33},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'gambler_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'gambler', 'file': 'gambler.png', 'name': '賭博師 ラッキ', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'apprentice_mage_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'apprentice_mage', 'file': 'apprentice_mage.png', 'name': '見習い魔法使い ポム', 'target': {'h': 32},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'porter_v7.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'porter', 'file': 'porter.png', 'name': '荷物持ち ゴンザ', 'target': {'h': 37},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # 第8版：抹消したキャラの描き直し（docs/ART_PROMPTS_REVIVE.md。6行＝待機3｜移動6｜構え4｜発動7｜被弾4｜撃破6）。背景の半透明のもやは clean_alpha.py で抜く（*_v8_raw.png → *_v8.png）
    {
        'file': 'frost_witch_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'frost_witch', 'file': 'frost_witch.png', 'name': '氷雪の魔女 フリージア', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'cat_blades_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'cat_blades', 'file': 'cat_blades.png', 'name': '猫耳の双剣士 ミャオ', 'target': {'h': 34},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'crimson_sword_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'crimson_sword', 'file': 'crimson_sword.png', 'name': '紅蓮の剣士 カイエン', 'target': {'h': 36},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'shadow_assassin_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'shadow_assassin', 'file': 'shadow_assassin.png', 'name': '影走りの暗殺者 シェイド', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'twilight_priest_v7.png',  # 作り直し（docs/ART_PROMPTS_REMAKE.md）。もやは clean_alpha.py（200）で抜く
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'twilight_priest', 'file': 'twilight_priest.png', 'name': '黄昏の司祭 エルド', 'target': {'h': 35}, 'palette': 'octree',  # 紫の衣が金と茶にのまれないように
            'rows': [3, 6, 4, 8, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        # ザカール（第三部の召喚士、男性）の絵に差し替え（DECISIONS 433）。攻撃の行は8コマ。原画のもやは clean_alpha.py で抜いた（*_v9_raw.png → *_v9.png）
        'file': 'abyss_summoner_v9.png',
        'layout': 'indexed',
        'no_norm': True,
        'bands': [(5, 166), (169, 335), (335, 510), (512, 677), (677, 848), (848, 1014)],  # 2・3行目のすき間が狭いので行の範囲を指定
        'units': [{
            'key': 'abyss_summoner', 'file': 'abyss_summoner.png', 'name': '冥府の召喚士', 'target': {'h': 36},
            'rows': [3, 6, 4, 8, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # （第8版の続き：2026-12-02 に届いた残り8体。ヴェスパーは背景のもやが濃いので clean_alpha のしきい値 200）
    {
        'file': 'elf_archer_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'elf_archer', 'file': 'elf_archer.png', 'name': '森の射手 リーフェ', 'target': {'h': 34},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'sakura_miko_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'sakura_miko', 'file': 'sakura_miko.png', 'name': '桜花の巫女 サクヤ', 'target': {'h': 34},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'dragonblood_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragonblood', 'file': 'dragonblood.png', 'name': '竜血の戦士 ガルド', 'target': {'h': 36},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # ストーリーの専用キャラの仲間版（DECISIONS 479）。ElevenLabs（gpt-image-2.5）で影盾の騎士・聖女のシートをお手本に作った。もやは clean_alpha.py で抜いた（*_v1_raw.png → *_v1.png）
    {
        'file': 'baldo_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'baldo', 'file': 'baldo.png', 'name': '門番の騎士 バルド', 'target': {'h': 36},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'olga_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'olga', 'file': 'olga.png', 'name': '門の研究者 オルガ', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 5],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4])},
        }],
    },
    {
        'file': 'shadow_guard_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'shadow_guard', 'file': 'shadow_guard.png', 'name': '影盾の騎士', 'target': {'h': 36},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        # 命燃やしの魔導士 イグニス（組み合わせの4人。DECISIONS 480）。ElevenLabs でヴェスパーのシートをお手本に作った（life_mage_v1_raw.png → clean_alpha.py → life_mage_v1.png）
        'file': 'life_mage_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'life_mage', 'file': 'life_mage.png', 'name': '命燃やしの魔導士 イグニス', 'target': {'h': 35},
            # 攻撃の行は原画が8コマ（最後の1コマは使わない）
            'rows': [3, 6, 4, 8, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        # 旗持ちの隊長 レオナ（組み合わせの4人。DECISIONS 480）。ElevenLabs で騎士のシートをお手本に、2頭身半を指定して作った（flag_captain_v1_raw.png → clean_alpha.py → flag_captain_v1.png）
        'file': 'flag_captain_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'bands': [(3, 161), (179, 334), (357, 505), (506, 669), (686, 843), (858, 1011)],  # 3・4行目のすき間が狭いので行の範囲を指定
        'units': [{
            'key': 'flag_captain', 'file': 'flag_captain.png', 'name': '旗持ちの隊長 レオナ', 'target': {'h': 38},
            'rows': [4, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        # 竜狩りのドラクス（第四部の敵。DECISIONS 459）。原画のもやは clean_alpha.py で抜いた（drax_v1_raw.png → drax_v1.png）
        'file': 'drax_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'drax', 'file': 'drax.png', 'name': '竜狩り ドラクス', 'target': {'h': 36},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # 第四部の新しい敵（DECISIONS 460）。原画のもやは clean_alpha.py で抜いた（*_v1_raw.png → *_v1.png）。竜狩りの射手だけ原画が右向き
    {
        'file': 'dragon_hunter_archer_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragon_hunter_archer', 'name': '竜狩りの射手', 'target': {'h': 36},
            'rows': [4, 6, 7, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dragonblood_shaman_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragonblood_shaman', 'flip': True, 'name': '竜血の呪術師', 'target': {'h': 30},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dragonbone_warrior_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragonbone_warrior', 'flip': True, 'name': '竜骨兵', 'target': {'h': 34},
            'rows': [3, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (2, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'earth_drake_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'earth_drake', 'flip': True, 'name': '地竜', 'target': {'h': 36}, 'scale': 0.6,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        # 冥竜（ザカールの冥竜の群れで空を横切る竜。DECISIONS 497）。雷の子竜のシートをお手本に作った（abyss_wyvern_v1_raw.png → clean_alpha.py → abyss_wyvern_v1.png）
        'file': 'abyss_wyvern_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'raid:abyss_wyvern', 'file': 'abyss_wyvern.png', 'flip': True, 'name': '冥竜', 'target': {'h': 32}, 'scale': 0.6,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'thunder_wyvern_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'thunder_wyvern', 'flip': True, 'name': '雷の子竜', 'target': {'h': 32}, 'scale': 0.6,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dragonblood_chief_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragonblood_chief', 'flip': True, 'name': '竜血の族長', 'target': {'h': 44},
            'rows': [4, 6, 7, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # 第四部の色違いだった3体の専用の絵（DECISIONS 482。ElevenLabs で元の魔物の絵をお手本に作った。原画は左向き）
    {
        'file': 'dragonblood_giant_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragonblood_giant', 'flip': True, 'name': '竜血の巨人', 'target': {'h': 110}, 'scale': 1.0,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dragonblood_hydra_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragonblood_hydra', 'flip': True, 'name': '竜血のヒュドラ', 'target': {'w': 190}, 'scale': 1.0,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dragon_soulfire_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dragon_soulfire', 'flip': True, 'name': '竜の魂火', 'target': {'h': 26}, 'scale': 0.65,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dragonblood_soldier_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'bands': [(11, 166), (173, 338), (338, 512), (528, 688), (704, 847), (865, 1005)],
        'units': [{
            'key': 'dragonblood_soldier', 'flip': True, 'name': '竜血兵', 'target': {'h': 40},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'shadow_hunter_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'shadow_hunter', 'file': 'shadow_hunter.png', 'name': '影弓の狩人 ノクト', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'dusk_mage_v9.png',  # 作り直し（docs/ART_PROMPTS_REMAKE.md）
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dusk_mage', 'file': 'dusk_mage.png', 'name': '宵闇の魔導士 ヴェスパー', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'smoke_alchemist_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'smoke_alchemist', 'file': 'smoke_alchemist.png', 'name': '毒煙の錬金術師 ミアズマ', 'target': {'h': 34},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'iron_gunner_v8.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'iron_gunner', 'file': 'iron_gunner.png', 'name': '黒鉄の銃士 グレイヴ', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 4, 6],
            'pick': {'idle': (0, [0, 1, 2, 1]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [1, 2]), 'death': (5, [1, 2, 3, 4, 5])},
        }],
    },
    # 統一版（第4版）の基本職：1体1枚・6行（待機4｜移動6｜構え4｜発動8｜被弾3｜撃破5）。docs/ART_PROMPTS_V4.md の指示文で作ったもの
    {
        'file': 'knight_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'guardian', 'file': 'knight.png', 'name': '騎士', 'target': {'h': 38},
            'rows': [4, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'archer_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'storm', 'file': 'archer.png', 'name': '弓使い', 'target': {'h': 35},
            'rows': [4, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'mage_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'vulcan', 'file': 'mage.png', 'name': '魔法使い', 'target': {'h': 38},
            'rows': [4, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'musketeer_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'phantom_mirage', 'file': 'musketeer.png', 'name': '銃士', 'target': {'h': 37},
            'rows': [4, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'thief_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'phantom', 'file': 'thief.png', 'name': '盗賊', 'target': {'h': 35},
            'rows': [4, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'alchemist_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'vulcan_titan', 'file': 'alchemist.png', 'name': '錬金術師', 'target': {'h': 35},
            'rows': [4, 6, 4, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]),
                     'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'seraph_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'seraph_knight', 'file': 'seraph_knight.png', 'name': '天翼の聖騎士', 'target': {'h': 37},
            'rows': [4, 6, 4, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'summoner_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'commander', 'file': 'summoner.png', 'name': '召喚士', 'target': {'h': 37},
            'rows': [7, 8, 7, 9, 3, 6],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5, 6, 7]), 'aim': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (2, [0, 1, 2, 3, 4, 5, 6]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7, 8]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4, 5])},
        }],
    },
    {
        'file': 'cleric_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'medic', 'file': 'cleric.png', 'name': '聖職者', 'target': {'h': 37},
            'rows': [3, 6, 4, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'star_princess_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'bands': [(12, 164), (177, 337), (351, 504), (505, 675), (682, 839), (860, 1012)],
        'units': [{
            'key': 'star_princess', 'name': '星詠みの皇女', 'target': {'h': 37},
            'rows': [3, 6, 4, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'moon_witch_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'moon_witch', 'name': '月影の魔女', 'target': {'h': 37},
            'rows': [3, 6, 4, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'flower_fairy_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'flower_fairy', 'name': '花舞の妖精姫', 'target': {'h': 35},
            'rows': [3, 6, 4, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # 統一版（第4版）の敵：6行（待機｜移動｜攻撃｜特殊｜被弾｜撃破）
    {
        'file': 'goblin_bomber_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'goblin_bomber', 'name': 'ゴブリン爆弾兵', 'target': {'h': 28},
            'rows': [4, 6, 7, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'goblin_archer_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'goblin_archer', 'name': 'ゴブリン弓兵', 'target': {'h': 28},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'orc_warrior_v4.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'orc_warrior', 'name': 'オーク戦士', 'target': {'h': 40},
            'rows': [3, 6, 8, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 6, 7]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # 新しい敵6種（DECISIONS 163・164）。原画は半透明のもやを tools/sprites/clean_alpha.py で抜いたもの。原画が左向きなので flip で反転（DECISIONS 179）
    {
        'file': 'skeleton_warrior_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'skeleton_warrior', 'flip': True, 'name': '骸骨戦士', 'target': {'h': 36},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'harpy_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'harpy', 'flip': True, 'name': 'ハーピー', 'target': {'h': 31}, 'scale': 0.6,
            'rows': [4, 6, 7, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'dark_elf_sniper_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'dark_elf_sniper', 'flip': True, 'name': '闇エルフの狙撃手', 'target': {'h': 37}, 'scale': 0.6,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'troll_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'bands': [(11, 160), (177, 326), (335, 528), (529, 705), (724, 857), (868, 1012)],
        'units': [{
            'key': 'troll', 'flip': True, 'name': 'トロル', 'target': {'h': 46}, 'scale': 0.6,
            'rows': [4, 6, 8, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6, 7]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'goblin_shield_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'goblin_shield', 'flip': True, 'name': 'ゴブリン盾兵', 'target': {'h': 29},
            'rows': [3, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'wisp_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'bands': [(11, 163), (188, 334), (354, 504), (505, 679), (708, 847), (875, 1010)],
        'units': [{
            'key': 'wisp', 'flip': True, 'name': '鬼火の精', 'target': {'h': 26}, 'scale': 0.65,
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # 群れの灰色狼（DECISIONS 343）。原画のもやは clean_alpha.py のしきい値 200 で抜いた（wolf_v1_raw.png → wolf_v1.png）
    {
        'file': 'wolf_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'wolf', 'flip': True, 'name': '灰色狼', 'target': {'h': 22},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # 群れのスライム（DECISIONS 348）。原画のもやは clean_alpha.py のしきい値 200 で抜いた（slime_v1_raw.png → slime_v1.png）。原画は左向き
    {
        'file': 'slime_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'slime', 'flip': True, 'name': 'スライム', 'target': {'h': 18},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # 群れのミミック（DECISIONS 350）。原画のもやは clean_alpha.py のしきい値 200 で抜いた（mimic_v1_raw.png → mimic_v1.png）。原画は左向き
    {
        'file': 'mimic_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'mimic', 'flip': True, 'name': 'ミミック', 'target': {'h': 20},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    # レア敵3体（DECISIONS 478）。ElevenLabs で作った専用のシート。原画のもやは clean_alpha.py のしきい値 200 で抜いた（*_v1_raw.png → *_v1.png）。原画は左向き
    {
        'file': 'gem_lizard_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'gem_lizard', 'flip': True, 'name': '宝晶トカゲ', 'target': {'w': 71},
            'rows': [4, 6, 7, 8, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6, 7]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'azure_lizard_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'azure_lizard', 'flip': True, 'name': '蒼晶トカゲ', 'target': {'w': 80},
            'rows': [4, 6, 7, 7, 3, 5],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4])},
        }],
    },
    {
        'file': 'crystal_king_v1.png',
        'layout': 'indexed',
        'no_norm': True,
        'units': [{
            'key': 'crystal_king', 'flip': True, 'name': '晶王竜', 'target': {'w': 135},
            'rows': [4, 6, 7, 7, 3, 6],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5]), 'attack': (2, [0, 1, 2, 3, 4, 5, 6]), 'cast': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4, 5])},
        }],
    },
    # ガチャ限定キャラの詳しいシート（1体1枚・6行：待機｜移動｜構え｜発動｜被弾｜撃破）。erase＝キャラのいないエフェクトだけのコマを消す範囲 (x0, y0, x1, y1)
    {
        'file': 'flower_fairy_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'erase': [(1095, 530, 1240, 680)],
        'units': [{
            'key': 'old:flower_fairy', 'name': '花舞の妖精姫（旧）', 'target': {'h': 35},
            'rows': [9, 8, 8, 9, 9, 9],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5, 6, 7]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3, 4, 5, 6, 7]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7, 8]), 'hit': (4, [1, 2, 3]), 'death': (5, [2, 3, 4, 5, 6, 7, 8])},
        }],
    },
    {
        'file': 'abyss_knight_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'erase': [],
        'units': [{
            'key': 'old:abyss_knight_v2', 'name': '深淵の黒騎士（旧絵）', 'target': {'h': 37},
            'rows': [11, 10, 10, 10, 10, 10],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [4, 5, 6, 7, 8, 9]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 'hit': (4, [1, 2, 3]), 'death': (5, [2, 3, 4, 5, 6, 7, 8, 9])},
        }],
    },
    {
        'file': 'moon_witch_v2.png',
        'layout': 'indexed',
        'no_norm': True,
        'erase': [(1360, 505, 1536, 665)],
        'units': [{
            'key': 'old:moon_witch', 'name': '月影の魔女（旧）', 'target': {'h': 35},
            'rows': [4, 7, 5, 7, 6, 6],
            'pick': {'idle': (0, [0, 1, 2, 3]), 'walk': (1, [0, 1, 2, 3, 4, 5, 6]), 'aim': (2, [0, 1, 2, 3]), 'cast': (2, [0, 1, 2, 3, 4]), 'attack': (3, [0, 1, 2, 3, 4, 5, 6]), 'hit': (4, [0, 1, 2]), 'death': (5, [0, 1, 2, 3, 4, 5])},
        }],
    },
    # 盗賊（仲間の職業だが、特殊＝跳躍の行があるのでモンスターと同じ形式で変換する）
    {
        'file': 'thief_v2.png',
        'no_norm': True,
        # （第8版で描き直したので、この前のシートは old: として残すだけ）
        'units': [{'key': 'old:shadow_assassin', 'name': '影走りの暗殺者（前の盗賊の専用シート・旧）', 'target': {'h': 35}}],
        'rows': [('idle', [4]), ('walk', [4]), ('attack', [6]), ('cast', [6]), ('hit', [3]), ('death', [4])],
    },
]

# ---------- PixelLab で動きを作り直したキャラ（DECISIONS 595・596） ----------
# art/source/pixellab/<キャラ>.json と <キャラ>.png（tools/sprites/pixellab_remake.py が作る）から読み込む。
# 元の待機絵（0コマ目）をそのまま使うドット絵なので、描き直さず倍率だけ指定する。同じキャラの古いシートは書き出さない（old: に替える）。
PIXELLAB_DIR = SRC / 'pixellab'


def pixellab_sheets() -> list[dict]:
    sheets = []
    for p in sorted(PIXELLAB_DIR.glob('*.json')):
        d = json.loads(p.read_text(encoding='utf-8'))
        sheets.append({
            'file': f"pixellab/{d['sheet']}",
            'layout': 'indexed',
            'cell': (d['cell'], d['gap']),
            'no_norm': True,
            'units': [{
                'key': d['key'], 'file': d['out'], 'name': d['name'], 'target': {'h': 35}, 'native': True,
                'native_scale': d.get('scale', 0.5), 'min_fw': d.get('min_fw', 0), 'pixellab': True,
                'anchor': d.get('anchor', 'feet'),
                'rows': d['rows'], 'pick': {a: [tuple(x) for x in v] for a, v in d['pick'].items()},
            }],
        })
    return sheets


_PL = pixellab_sheets()
_PL_KEYS = {sh['units'][0]['key'] for sh in _PL}
for _sh in MONSTER_SHEETS:
    for _u in _sh['units']:
        if _u['key'] in _PL_KEYS:
            _u['key'] = 'old:' + _u['key']
MONSTER_SHEETS += _PL

# モンスターのシートは「特殊（cast）」の行を7行目に持つ
# 回避・溜め・のけぞり・決めポーズ（DECISIONS 718）は作った英雄だけが持つ。無いキャラは manifest に書かない（ゲームが別の動作で代用する）
ACTION_ANIMS = ['dodge', 'charge', 'flinch', 'pose', 'skill1', 'skill2']  # skill1・2 は技ごとの動き（DECISIONS 721）
M_ANIMS = ['idle', 'walk', 'aim', 'attack', 'hit', 'death', 'cast'] + ACTION_ANIMS
M_FPS = {**DEFAULT_FPS, 'cast': 14, 'dodge': 18, 'charge': 12, 'flinch': 14, 'pose': 12, 'skill1': 14, 'skill2': 14}


def split_row(op: np.ndarray, total: int) -> list[np.ndarray]:
    """1行の帯（不透明マスク）を total コマに分け、各コマの持ち分のマスクを返す。
    1) 帯の下の方（足元）の絵のかたまりで、各ポーズの位置（足元の中心）を決める
    2) 離れた飾り（斧の軌跡・魔法の玉・「！」など）は、いちばん近い足元のポーズに付ける
    3) 2つのポーズにまたがってつながった部分は、足元どうしの中間で切る"""
    h, w = op.shape
    rows = np.where(op.any(1))[0]
    bottom = rows.max()
    foot = op[max(0, bottom - max(6, int(h * 0.18))) : bottom + 1].sum(0) > 0
    raw_clusters = [list(r) for r in runs(foot, 6)]
    content = np.where(op.any(0))[0]
    pitch = (content.max() - content.min() + 1) / total  # 1コマぶんの幅の目安
    # 左から順に、1体の幅（目安の0.75倍）に収まる足元のかたまり（前足・後ろ足など）をまとめる
    clusters: list[list[int]] = []
    for c in raw_clusters:
        if clusters and c[1] - clusters[-1][0] < pitch * 0.75:
            clusters[-1][1] = c[1]
        else:
            clusters.append(list(c))
    if len(clusters) == total:
        centers = np.array([(a + b) / 2 for a, b in clusters])
    else:  # うまく数がそろわないときは等間隔とみなす
        centers = content.min() + (np.arange(total) + 0.5) * pitch
    mids = (centers[:-1] + centers[1:]) / 2
    lab = components(op)
    owner = np.full(op.shape, -1, dtype=np.int32)
    cols_owner = np.searchsorted(mids, np.arange(w))  # 列ごとの持ち主（中間で切る）
    floor_y = bottom - max(6, int(h * 0.18))
    for c in range(1, lab.max() + 1):
        ys, xs = np.where(lab == c)
        # この塊が足元に持っているポーズの数（足元の中心が、塊の足元の範囲に入っている数）
        fx = xs[ys >= floor_y]
        standing = [i for i, cc in enumerate(centers) if len(fx) and fx.min() - 2 <= cc <= fx.max() + 2]
        if len(standing) > 1:
            owner[ys, xs] = cols_owner[xs]  # 2体以上の体がつながっている：中間で切る
        elif len(standing) == 1:
            owner[ys, xs] = standing[0]  # 1体の体（振り上げた武器が隣へはみ出していても切らない）
        else:
            owner[ys, xs] = int(np.argmin(np.abs(centers - xs.mean())))  # 離れた飾り：近いポーズへ
    return [owner == i for i in range(total)]


def convert_monsters(write: bool, only_unit: str | None = None) -> dict:
    report: dict = {'units': {}, 'warnings': []}
    manifest_path = OUT / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {}
    previews = []
    for sh in MONSTER_SHEETS:
        if only_unit and not any(u['key'] == only_unit for u in sh['units']):
            continue
        im = load(SRC / sh['file'])
        op = im[..., 3] >= ALPHA_CUT
        top, left = sh.get('skip_top', 0), sh.get('skip_left', 0)
        op[:top] = False
        op[:, :left] = False
        cols = sh.get('columns', [0, im.shape[1]])
        raw: list[dict[str, list[np.ndarray]]] = [dict() for _ in sh['units']]

        def cut(y0: int, y1: int, x0: int, x1: int, n: int) -> list[np.ndarray]:
            masks = split_row(op[y0:y1, x0:x1], n)
            out = []
            for mk in masks:
                xs = np.where(mk.any(0))[0]
                a0, a1 = xs.min(), xs.max() + 1
                crop = im[y0:y1, x0 + a0 : x0 + a1].copy()
                crop[~mk[:, a0:a1]] = 0
                out.append(crop)
            return out

        if sh.get('layout') == 'pairs':
            bands = [(a, b + 1) for a, b in runs(op.sum(1) > 0, 4) if b - a >= 15]
            if len(bands) != 2 * len(sh['units']):
                raise SystemExit(f"{sh['file']}: 行が {len(bands)} 本見つかりました（{2 * len(sh['units'])} 本のはず）")
            g = sh['groups']
            for ui, u in enumerate(sh['units']):
                (ya0, ya1), (yb0, yb1) = bands[2 * ui], bands[2 * ui + 1]
                atk_n, cast_n = u['counts']
                raw[ui]['idle'] = cut(ya0, ya1, g[0], g[1], 4)
                raw[ui]['walk'] = cut(yb0, yb1, g[0], g[1], 4)
                raw[ui]['attack'] = cut(ya0, ya1, g[1], g[2], atk_n)
                raw[ui]['cast'] = cut(yb0, yb1, g[1], g[2], cast_n)
                hd = cut(yb0, yb1, g[2], g[3], 5)
                raw[ui]['hit'], raw[ui]['death'] = hd[:2], hd[2:]
        for ex0, ey0, ex1, ey1 in sh.get('erase', []):
            im[ey0:ey1, ex0:ex1] = 0
            op[ey0:ey1, ex0:ex1] = False
        if sh.get('layout') == 'indexed':
            u = sh['units'][0]
            bands = sh.get('bands') or [(a, b + 1) for a, b in runs(op.sum(1) > 0, 6) if b - a >= 20]
            if len(bands) != len(u['rows']) and not sh.get('cell'):
                raise SystemExit(f"{sh['file']}: 行が {len(bands)} 本見つかりました（{len(u['rows'])} 本のはず）")
            if sh.get('cell'):
                # 決まった升目に1コマずつ並んだシート（PixelLab の書き出しを並べたもの）。離れた部品（投げた煙玉・斬撃）も同じコマに残す
                cw, gap = sh['cell']
                rows_frames = []
                for ri, n in enumerate(u['rows']):
                    y0 = ri * (cw + gap)
                    fs = []
                    for i in range(n):
                        x0 = i * (cw + gap)
                        fs.append(im[y0:y0 + cw, x0:x0 + cw].copy())  # 升目ごと切る（位置は原画でそろえてあるので、足元合わせは待機の1コマ目に固定する）
                    rows_frames.append(fs)
            else:
                rows_frames = [cut(y0, y1, 0, im.shape[1], n) for (y0, y1), n in zip(bands, u['rows'])]
            for anim, pk in u['pick'].items():
                # (行, [コマ…]) か、行をまたぐときは [(行, コマ), …]
                pairs = [(pk[0], i) for i in pk[1]] if isinstance(pk, tuple) else pk
                raw[0][anim] = [rows_frames[ri][i] for ri, i in pairs]
                if u.get('flip'):  # 原画が左向き：コマごとに左右反転して右向きにそろえる（ゲームは右向きの絵を前提に反転する）
                    raw[0][anim] = [f[:, ::-1].copy() for f in raw[0][anim]]
            # 行ごとに描かれた大きさが違う：その行の立ち姿（scale_rows の動作の1コマ目）の身長を待機にそろえる
            for ri, ref in u.get('scale_rows', {}).items():
                k = solid_height(raw[0]['idle'][0]) / solid_height(raw[0][ref][0])
                report['warnings'].append(f"{u['name']}：{ri + 1}行目を {k:.2f} 倍にそろえました")
                for anim, pk in u['pick'].items():
                    if isinstance(pk, tuple) and pk[0] == ri:
                        raw[0][anim] = [upscale(f, k) for f in raw[0][anim]]
        # 体ごとに縦の範囲を切り出してから、行（動作）とコマを探す（体ごとに行の高さがずれていてもよい）
        for ui, u in (enumerate(sh['units']) if sh.get('layout') not in ('pairs', 'indexed') else []):
            cx0, cx1 = cols[ui], cols[ui + 1]
            uop = op[:, cx0:cx1]
            bands = [(a, b + 1) for a, b in runs(uop.sum(1) > 0, 6)]
            if len(bands) != len(sh['rows']):
                raise SystemExit(f"{sh['file']} {u['name']}: 動作の行が {len(bands)} 本見つかりました（{len(sh['rows'])} 本のはず）")
            for (y0, y1), (anim, counts) in zip(bands, sh['rows']):
                n = counts[ui]
                masks = split_row(uop[y0:y1], n)
                frames = []
                for mk in masks:
                    xs = np.where(mk.any(0))[0]
                    x0, x1 = xs.min(), xs.max() + 1
                    crop = im[y0:y1, cx0 + x0 : cx0 + x1].copy()
                    crop[~mk[:, x0:x1]] = 0
                    frames.append(crop)
                raw[ui][anim] = frames
        for ui, u in enumerate(sh['units']):
            idle0 = raw[ui]['idle'][0]
            # 原画の行ごとに大きさが違うことがある（被弾の行だけ大きい等）。各行の1コマ目（立ち姿）の身長を待機にそろえる
            for anim, fs in (raw[ui].items() if not sh.get('no_norm') else []):
                if 'w' in u['target']:  # 横長の体（竜）は翼の上げ下げで高さが変わるので幅で比べる
                    wid = lambda f: int(np.ptp(np.where((f[..., 3] >= ALPHA_CUT).any(0))[0])) + 1
                    r = wid(idle0) / wid(fs[0])
                else:
                    r = solid_height(idle0) / solid_height(fs[0])
                if abs(r - 1) > 0.1:
                    raw[ui][anim] = [scale_to(fr, r) for fr in fs]
                    report['warnings'].append(f"{u['name']}・{anim}：原画の大きさが待機と違うため {r:.2f} 倍にそろえました")
            scale = u.get('scale', SCALE)
            t = u['target']
            if 'h' in t:
                f = (t['h'] / scale) / solid_height(idle0)
            else:
                xs = np.where((idle0[..., 3] > 0).any(0))[0]
                f = (t['w'] / scale) / (xs.max() - xs.min() + 1)
            if u.get('native'):
                # 元からドット絵（PixelLab）：描き直さずそのまま使い、表示倍率で身長を合わせる
                scale = u['native_scale'] if 'native_scale' in u else scale * f  # native_scale：元の待機絵と同じ表示倍率
                frames = {a: [clean(fr) for fr in fs] for a, fs in raw[ui].items()}
            elif PIXELIZE_IF <= f <= 1.0:
                # 原画が小さい（ぼやけている）：ドット絵として描き直す（1ドットを PIXELIZE_K 倍の大きさに）
                scale *= PIXELIZE_K
                f /= PIXELIZE_K
                pal, cols = unit_palette([fr for fs in raw[ui].values() for fr in fs])
                frames = {a: [clean(pixelize(fr, f, pal, cols)) for fr in fs] for a, fs in raw[ui].items()}
            else:
                scaled = {a: [upscale(fr, f) for fr in fs] for a, fs in raw[ui].items()}
                if u.get('crisp'):
                    scaled = {a: [sharpen(fr) for fr in fs] for a, fs in scaled.items()}
                pal = build_palette([fr for fs in scaled.values() for fr in fs], u.get('palette', 'median'))
                frames = {a: [clean(posterize(fr, pal)) for fr in fs] for a, fs in scaled.items()}
                if u.get('crisp'):
                    frames = {a: [rim(fr) for fr in fs] for a, fs in frames.items()}
            # コマの大きさ（この体の全コマが入る大きさ）と、足元合わせ
            # 升目のシート（cell）は全コマ同じ位置に描いてあるので、待機1コマ目の足元を全コマに使う（斬撃の弧などで足元がずれないように）
            fixed = feet(frames['idle'][0]) if sh.get('cell') and frames.get('idle') else None
            if fixed and u.get('anchor') == 'bbox':
                # 足を広げた大きな魔物（ボス）：足元の中心が体の端に寄るので、待機1コマ目の体の左右の真ん中を立ち位置にする
                # （当たり判定は立ち位置を中心に左右対称なので、絵の真ん中と合わせる。DECISIONS 605）
                _xs = np.where(frames['idle'][0][..., 3] > 0)[1]
                fixed = (fixed[0], (float(_xs.min()) + float(_xs.max()) + 1) / 2)
            foot = (lambda fr: fixed) if fixed else feet
            l = r = tp = 0
            for fs in frames.values():
                for fr in fs:
                    b, cx = foot(fr)
                    ys, xs2 = np.where(fr[..., 3] > 0)
                    l, r, tp = max(l, cx - xs2.min()), max(r, xs2.max() - cx), max(tp, b - ys.min())
            fw = max(int(np.ceil((2 * max(l, r) + 4) / 8) * 8), u.get('min_fw', 0))  # min_fw：がたつき取り（stabilize.py）で横へずらす余白
            fh = int(np.ceil((tp + 4) / 8) * 8)
            cols = max(len(fs) for fs in frames.values())
            # 横 4096px を超えるシート（17コマの章ボス）は、動きの途中で次の行へ折り返す（DECISIONS 660）。
            # ゲームは「row × 列数 + コマ」で数えるので、折り返しても読み方は変わらない
            cols = min(cols, max(1, 4096 // fw))
            span = {a: -(-len(frames[a]) // cols) if frames.get(a) else 0 for a in M_ANIMS}
            sheet = np.zeros((fh * max(1, sum(span.values())), fw * cols, 4), dtype=np.uint8)
            anim_defs = {}
            row = 0
            for a in M_ANIMS:
                fs = frames.get(a)
                if not fs:
                    if a not in ACTION_ANIMS:
                        anim_defs[a] = {'row': 0, 'frames': 1, 'fps': 1, 'loop': a in ('idle', 'walk')}
                    continue
                for i, fr in enumerate(fs):
                    b, cx = foot(fr)
                    gr = row + i // cols
                    ox = int(round(fw / 2 - cx)) + (i % cols) * fw
                    oy = fh - 2 - b + gr * fh
                    h, w = fr.shape[:2]
                    # 足元より下にはみ出した分（倒れた体・翼の先など）は次の行に入らないよう、この行の中で切る（611）
                    y0 = max(gr * fh, oy)
                    x0 = max((i % cols) * fw, ox)
                    region = sheet[y0 : min(oy + h, (gr + 1) * fh), x0 : min(ox + w, (i % cols + 1) * fw)]
                    src = fr[y0 - oy : y0 - oy + region.shape[0], x0 - ox : x0 - ox + region.shape[1]]
                    m = src[..., 3] > 0
                    region[m] = src[m]
                anim_defs[a] = {'row': row, 'frames': len(fs), 'fps': M_FPS[a] if len(fs) > 1 else 1, 'loop': a in ('idle', 'walk')}
                row += span[a]
            key = u['key']
            if key.startswith('old:'):
                continue  # 新しい絵に差し替え済み（旧絵の原画は残すが書き出さない）
            fname = u.get('file', key.split(':')[-1] + '.png')
            entry = {'file': fname, 'frameWidth': fw, 'frameHeight': fh, 'anchorY': round((fh - 2) / fh, 4), 'scale': scale, 'animations': anim_defs, 'missing': [a for a in M_ANIMS if not frames.get(a) and a not in ACTION_ANIMS]}
            report['units'][key] = {'name': u['name'], 'frame': [fw, fh], 'scale_from_source': round(f, 3), 'frames': {a: len(v) for a, v in frames.items()}}
            if write:
                Image.fromarray(sheet, 'RGBA').save(OUT / fname, optimize=True)
                if key.startswith('extra:'):
                    manifest.setdefault('unused', {})[key.split(':')[1]] = entry
                else:
                    manifest.setdefault('units', {})[key] = entry
                previews.append((u['name'], frames, fw, fh))
    if write:
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        z = 2
        lines = []
        for name, frames, fw, fh in previews:
            cells = [fr for a in M_ANIMS for fr in frames.get(a, [])]
            per = 8  # 1行に8コマまで（折り返す）
            nrow = (len(cells) + per - 1) // per
            line = Image.new('RGBA', (min(per, len(cells)) * (fw + 2), nrow * (fh + 2)), (30, 30, 30, 255))
            for i, fr in enumerate(cells):
                b, cx = feet(fr)
                bg = checker(fw, fh, 4)
                layer = Image.new('RGBA', (fw, fh))
                layer.paste(Image.fromarray(fr, 'RGBA'), (int(round(fw / 2 - cx)), fh - 2 - b))
                bg.alpha_composite(layer)
                arr = np.array(bg)
                arr[fh - 2, :, :3] = (255, 80, 80)
                line.paste(Image.fromarray(arr), ((i % per) * (fw + 2), (i // per) * (fh + 2)))
            lines.append(line.resize((line.width * z, line.height * z), Image.Resampling.NEAREST) if fw < 300 else line)
        W = max(l.width for l in lines)
        out = Image.new('RGBA', (W, sum(l.height + 10 for l in lines)), (30, 30, 30, 255))
        y = 0
        for l in lines:
            out.paste(l, (0, y))
            y += l.height + 10
        out.save(PREVIEW / (f'monsters_{only_unit}.png' if only_unit else 'monsters.png'))
    return report


# ---------- 着弾エフェクト（横一列8コマ） ----------
# ground=True は地面から立ち上がるもの（足元＝コマの下端を着弾点に置く）、False は着弾点を中心に広がるもの
EFFECTS = {
    'fire': {'file': 'fx_fire.png', 'ground': False, 'name': '炎の爆発'},
    'dirt': {'file': 'fx_dirt.png', 'ground': True, 'name': '土煙'},
    'magic': {'file': 'fx_magic.png', 'ground': False, 'name': '魔法'},
    'ice': {'file': 'fx_ice.png', 'ground': True, 'name': '氷の結晶'},
    'poison': {'file': 'fx_poison.png', 'ground': True, 'name': '毒'},
    'holy': {'file': 'fx_holy.png', 'ground': True, 'name': '聖なる光'},
    # 固有スキル（tools/sprites/import_fx_sheet.py で一覧シートから切り出したもの）
    'lightning': {'file': 'fx3/fx_lightning.png', 'ground': True, 'equal': True, 'name': '雷の連鎖'},
    'moon': {'file': 'fx3/fx_moon.png', 'ground': False, 'equal': True, 'name': '月の雷'},
    'frost': {'file': 'fx3/fx_frost.png', 'ground': True, 'equal': True, 'name': '氷結'},
    'gold': {'file': 'fx3/fx_gold.png', 'ground': True, 'equal': True, 'name': '黄金錬成'},
    'meteor': {'file': 'fx3/fx_meteor.png', 'ground': True, 'equal': True, 'name': '隕石の大爆発'},
    'keg': {'file': 'fx3/fx_keg.png', 'ground': True, 'equal': True, 'name': '爆薬樽の大爆発'},
    'cannon': {'file': 'fx2/fx_cannon.png', 'ground': True, 'name': '砲弾の爆発'},
    'spark': {'file': 'fx2/fx_spark.png', 'ground': True, 'name': '跳弾の火花'},
    'crack': {'file': 'fx2/fx_crack.png', 'ground': True, 'name': '大地割り'},
    'shadow_bind': {'file': 'fx2/fx_shadow_bind.png', 'ground': True, 'name': '影縫い'},
    'sleep': {'file': 'fx2/fx_sleep.png', 'ground': False, 'name': '眠りの花粉'},
    'sakura': {'file': 'fx2/fx_sakura.png', 'ground': True, 'name': '桜吹雪'},
    'time': {'file': 'fx2/fx_time.png', 'ground': False, 'name': '時の砂'},
    'revive': {'file': 'fx2/fx_revive.png', 'ground': True, 'name': '復活の光'},
    'ward': {'file': 'fx2/fx_ward.png', 'ground': False, 'name': '守りの羽'},
    'decoy': {'file': 'fx2/fx_decoy.png', 'ground': True, 'name': '影分身'},
    'burn': {'file': 'fx2/fx_burn.png', 'ground': True, 'name': '炎上'},
    'regen': {'file': 'fx2/fx_regen.png', 'ground': True, 'name': '花の再生'},
    'slash': {'file': 'fx2/fx_slash.png', 'ground': False, 'name': '紅の斬撃'},
    'dice': {'file': 'fx2/fx_dice.png', 'ground': True, 'name': 'サイコロ'},
    # 単体で届いた高解像度版（fx3。clean_fx.py でにじみを取ったもの）
    'chain': {'file': 'fx3/fx_chain.png', 'ground': True, 'equal': True, 'name': '雷の当たり'},
    'link': {'file': 'fx3/fx_link_split.png', 'ground': False, 'name': '連鎖'},  # split_fx_link.py で切り分け
}
FX_FRAMES = 8
FX_DOWNSCALE = 0.5  # 原画を半分にする（エフェクトはなめらかな縮小・半透明のままでよい）


def convert_effects(write: bool) -> dict:
    report: dict = {'effects': {}, 'warnings': []}
    manifest_path = OUT / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {}
    tiles = []
    for key, cfg in EFFECTS.items():
        im = load(SRC / cfg['file'])
        im[im[..., 3] < 24] = 0  # ごく薄いにじみを消す
        vis = im[..., 3] > 0
        # 列の投影でかたまりを探し、近いもの同士をまとめて8つにする
        blobs = [list(r) for r in runs(vis.sum(0) > 2, 6)]
        if cfg.get('equal'):
            # コマ同士がくっついている原画：最初と最後のコマの中心の間に、8つの中心を等間隔に置き、中間で切る
            c0 = (blobs[0][0] + blobs[0][1]) / 2
            c1 = (blobs[-1][0] + blobs[-1][1]) / 2
            cs = [c0 + (c1 - c0) * i / (FX_FRAMES - 1) for i in range(FX_FRAMES)]
            blobs = [[int(c) - 1, int(c) + 1] for c in cs]
        while len(blobs) > FX_FRAMES:
            gaps = [blobs[i + 1][0] - blobs[i][1] for i in range(len(blobs) - 1)]
            i = int(np.argmin(gaps))
            blobs[i : i + 2] = [[blobs[i][0], blobs[i + 1][1]]]
        if len(blobs) != FX_FRAMES:
            raise SystemExit(f"{cfg['file']}: コマが {len(blobs)} 個しか見つかりません（{FX_FRAMES} 個のはず）")
        # 境目は隣のかたまりとの中間
        bounds = [0] + [(blobs[i][1] + blobs[i + 1][0]) // 2 for i in range(FX_FRAMES - 1)] + [im.shape[1]]
        ys = np.where(vis.any(1))[0]
        y0, y1 = ys.min(), ys.max() + 1
        frames = []
        for i in range(FX_FRAMES):
            crop = im[y0:y1, bounds[i] : bounds[i + 1]].copy()
            if cfg.get('equal'):
                # 隣のコマとの境で切れた所は、なめらかに薄くする（切り口の縦線を出さない）
                fade = 14
                ramp = np.linspace(0, 1, fade)
                if i > 0:
                    crop[:, :fade, 3] = (crop[:, :fade, 3] * ramp[None, :]).astype(np.uint8)
                if i < FX_FRAMES - 1:
                    crop[:, -fade:, 3] = (crop[:, -fade:, 3] * ramp[::-1][None, :]).astype(np.uint8)
                # 端に入り込んだ隣のコマのかけら（すき間で離れていて、真ん中にかからない塊）を消す
                colv = (crop[..., 3] > 30).sum(0) > 1
                cw = crop.shape[1]
                for a0, a1 in runs(colv, 3):
                    if a1 < cw * 0.3 or a0 > cw * 0.7:
                        crop[:, a0 : a1 + 1, 3] = 0
            xs = np.where((crop[..., 3] > 0).any(0))[0]
            frames.append(crop[:, xs.min() : xs.max() + 1])
        fw = max(f.shape[1] for f in frames)
        fh = y1 - y0
        sheet = np.zeros((fh, fw * FX_FRAMES, 4), dtype=np.uint8)
        for i, f in enumerate(frames):
            # 横はかたまりの中心、縦は原画の位置のまま（原画で地面の高さ・中心がそろっている）
            ox = i * fw + (fw - f.shape[1]) // 2
            sheet[:, ox : ox + f.shape[1]] = f
        img = Image.fromarray(sheet, 'RGBA')
        img = img.resize((max(1, round(img.width * FX_DOWNSCALE / FX_FRAMES)) * FX_FRAMES, max(1, round(img.height * FX_DOWNSCALE))), Image.Resampling.LANCZOS)
        fw2, fh2 = img.width // FX_FRAMES, img.height
        # 最大のコマの絵の幅（ゲームで爆発の大きさに合わせる基準）
        arr = np.array(img)
        widths = []
        for i in range(FX_FRAMES):
            xs = np.where((arr[:, i * fw2 : (i + 1) * fw2, 3] > 40).any(0))[0]
            widths.append(int(xs.max() - xs.min() + 1) if len(xs) else 0)
        if cfg['ground']:
            rows = np.where((arr[..., 3] > 40).any(1))[0]
            anchor_y = round((rows.max() + 1) / fh2, 4)  # 絵の下端＝地面
        else:
            # 中心：最大のコマの絵の縦の中心
            k = int(np.argmax(widths))
            rows = np.where((arr[:, k * fw2 : (k + 1) * fw2, 3] > 40).any(1))[0]
            anchor_y = round(((rows.min() + rows.max()) / 2) / fh2, 4)
        entry = {'file': f'fx_{key}.png', 'frameWidth': fw2, 'frameHeight': fh2, 'frames': FX_FRAMES, 'fps': 18, 'anchorY': anchor_y, 'contentWidth': max(widths), 'ground': cfg['ground']}
        report['effects'][key] = {'name': cfg['name'], 'frame': [fw2, fh2], 'contentWidth': max(widths)}
        if write:
            img.save(OUT / f'fx_{key}.png', optimize=True)
            manifest.setdefault('effects', {})[key] = entry
            bg = checker(img.width, img.height, 6)
            bg.alpha_composite(img)
            tiles.append(bg)
    if write:
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        W = max(t.width for t in tiles)
        out = Image.new('RGBA', (W, sum(t.height + 6 for t in tiles)), (30, 30, 30, 255))
        y = 0
        for t in tiles:
            out.paste(t, (0, y))
            y += t.height + 6
        out.save(PREVIEW / 'effects.png')
    return report


# ---------- 弾（3×3に並んだ原画） ----------
# 並び（左上から横へ）と、戦闘座標での横幅。flip=True は原画が左向きなので反転して右向きにする。soft=True は半透明の光を残す
PROJECTILE_SHEET = 'projectiles.png'
PROJECTILES = [
    ('arrow', 18, False, False), ('bullet', 12, False, True), ('potion', 9, False, False),
    ('blade', 13, False, False), ('axe', 13, False, False), ('rock', 11, False, False),
    ('bomb', 10, False, True), ('feather', 14, True, False), ('orb', 14, False, True),
]


def convert_projectiles(write: bool) -> dict:
    im = load(SRC / PROJECTILE_SHEET)
    im[im[..., 3] < 24] = 0
    h, w = im.shape[:2]
    # 小さくしてから塊を探し（速さのため）、塊の中心がどのマスにあるかで振り分ける（マスの境目をまたぐ絵も切らない）
    k = 4
    small = im[::k, ::k, 3] > 0
    lab = components(small)
    cell_of = {}
    for c in range(1, lab.max() + 1):
        ys, xs = np.where(lab == c)
        cell_of[c] = int(min(2, ys.mean() * k * 3 // h) * 3 + min(2, xs.mean() * k * 3 // w))
    report: dict = {'projectiles': {}}
    manifest_path = OUT / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.exists() else {}
    tiles = []
    for idx, (style, world_w, flip, soft) in enumerate(PROJECTILES):
        ids = [c for c, cell in cell_of.items() if cell == idx]
        m = np.isin(lab, ids)
        mask = np.repeat(np.repeat(m, k, 0), k, 1)[:h, :w] & (im[..., 3] > 0)
        ys, xs = np.where(mask)
        crop = im[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy()
        crop[~mask[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]] = 0
        img = Image.fromarray(crop, 'RGBA')
        if flip:
            img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        tw = world_w * 2  # 表示倍率0.5
        th = max(2, round(img.height * tw / img.width))
        img = img.resize((tw, th), Image.Resampling.LANCZOS)
        arr = np.array(img)
        if not soft:  # ドット絵らしく：αを2値化
            arr[..., 3] = np.where(arr[..., 3] >= 110, 255, 0)
        else:
            arr[arr[..., 3] < 20] = 0
        out = Image.fromarray(arr, 'RGBA')
        report['projectiles'][style] = {'size': [out.width, out.height]}
        if write:
            out.save(OUT / f'proj_{style}.png', optimize=True)
            manifest.setdefault('projectiles', {})[style] = {'file': f'proj_{style}.png', 'scale': 0.5}
            bg = checker(out.width, out.height, 2)
            bg.alpha_composite(out)
            tiles.append(bg.resize((out.width * 6, out.height * 6), Image.Resampling.NEAREST))
    if write:
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        W = sum(t.width + 12 for t in tiles)
        H = max(t.height for t in tiles)
        sheet = Image.new('RGBA', (W, H), (30, 30, 30, 255))
        x = 0
        for t in tiles:
            sheet.paste(t, (x, (H - t.height) // 2))
            x += t.width + 12
        sheet.save(PREVIEW / 'projectiles.png')
    return report


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='書き出さずに検査だけ行う')
    ap.add_argument('--source', choices=['grid3', 'grid2', 'grid', 'single'], default='grid3', help='grid3=第3版の一覧シート（party_sheet_v3.png、既定）, grid2=第2版（party_sheet_v2.png）, grid=前の一覧シート（party_sheet.png）, single=1職業1枚の原画')
    ap.add_argument('--only', choices=['all', 'classes', 'monsters', 'effects', 'projectiles'], default='all', help='変換する対象')
    ap.add_argument('--unit', help='--only monsters と一緒に：この1体（manifest の ID）だけ書き出す（例：shino）')
    args = ap.parse_args()
    report = {}
    if args.only in ('all', 'classes'):
        report['classes'] = convert(write=not args.check, source=args.source)
    if args.only in ('all', 'monsters'):
        report['monsters'] = convert_monsters(write=not args.check, only_unit=args.unit)
    if args.only in ('all', 'effects'):
        report['effects'] = convert_effects(write=not args.check)
    if args.only in ('all', 'projectiles'):
        report['projectiles'] = convert_projectiles(write=not args.check)
    if not args.check and args.only in ('all', 'classes', 'monsters'):
        # 歩き・待機・被弾のコマのがたつきを取る（上半身の位置を揃える）
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from stabilize import stabilize

        report['stabilized'] = stabilize(write=True)
    json.dump(report, sys.stdout, ensure_ascii=False, indent=2)
    print()


if __name__ == '__main__':
    main()
