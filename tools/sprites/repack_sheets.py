#!/usr/bin/env python3
"""
キャラ・魔物のスプライトシートの空きマスを詰める（DECISIONS 682）。

これまでのシートは「動作ごとに新しい行から始める」並びで、行の右側が空いたままだった
（例：chapter_boss_5 は 4032×2976 のうち 168 マス中 91 マスしか使っていない）。
iPhone では PNG を読み込むと 幅×高さ×4 バイトの画像のメモリを使うので、空きマスもメモリを食う。

このツールは manifest.json の units / skins が指す PNG ごとに、
  1. その PNG を使う全部の項目（スライムとキングスライムのように1枚を共有するものも）の動作が使うマスを集め、
  2. 使うマスだけを元の通し番号の順に前から詰め（同じ動作のコマは必ず続き番号のまま）、
  3. 横のマス数を、幅・高さとも 4096px 以下で面積が最小になるように選び直し、
  4. 各動作に `start`（詰めたシートでの1コマ目の通し番号）を書き足す。
ゲームは `start` があればそれを使い、無ければ今までどおり `row × 横のマス数` を使う（spriteSheets.ts の animStart）。

書き出す前に、詰めたシートのすべてのコマが元のシートの同じコマとピクセル単位で同じことを確かめる。
一致しなければ何も書かない。

絵を取り込み直した（convert_sprites.py などで row だけの manifest に戻った）ときは、もう一度これを流す。
すでに詰めてあるシート（start がある）は読み直して詰め直すだけなので、何度流しても同じ結果になる。

  python3 tools/sprites/repack_sheets.py          # 詰めて書き出す
  python3 tools/sprites/repack_sheets.py --check  # 書き出さずに、減る量だけ表示
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / 'public' / 'sprites'
MANIFEST = SPRITES / 'manifest.json'
MAX_SIDE = 4096  # 端末の画像の大きさの上限（tests/assets.test.ts と同じ）

# 回避・溜め・のけぞり・決めポーズ（DECISIONS 718）は manifest に書いてあるキャラだけが持つ（既定値は無い）
ACTION_ANIMS = ['dodge', 'charge', 'flinch', 'pose', 'skill1', 'skill2']  # skill1・2 は技ごとの動き（DECISIONS 721）
ANIM_NAMES = ['idle', 'walk', 'aim', 'attack', 'hit', 'death', 'cast'] + ACTION_ANIMS
# spriteSheets.ts の DEFAULT_ANIMS と同じ
DEFAULT_ANIMS = {
    'idle': {'row': 0, 'frames': 4, 'fps': 6, 'loop': True},
    'walk': {'row': 1, 'frames': 4, 'fps': 10, 'loop': True},
    'aim': {'row': 2, 'frames': 4, 'fps': 10, 'loop': False},
    'attack': {'row': 3, 'frames': 8, 'fps': 18, 'loop': False},
    'hit': {'row': 4, 'frames': 3, 'fps': 12, 'loop': False},
    'death': {'row': 5, 'frames': 4, 'fps': 8, 'loop': False},
    'cast': {'row': 6, 'frames': 0, 'fps': 14, 'loop': False},
}


def anim_start(a: dict, cols: int) -> int:
    """spriteSheets.ts の animStart と同じ：1コマ目の通し番号"""
    return a['start'] if 'start' in a else a['row'] * cols


def effective_anims(d: dict) -> dict:
    """registerSheet と同じ合わせ方（manifest に無い動作は既定値、ある動作は既定値に上書き）"""
    out = {}
    for n in ANIM_NAMES:
        if n in ACTION_ANIMS:
            if n in (d.get('animations') or {}):
                out[n] = dict(d['animations'][n])
            continue
        a = dict(DEFAULT_ANIMS[n])
        a.update((d.get('animations') or {}).get(n) or {})
        out[n] = a
    return out


def cell_box(i: int, cols: int, fw: int, fh: int):
    return ((i % cols) * fw, (i // cols) * fh, (i % cols + 1) * fw, (i // cols + 1) * fh)


def best_cols(n: int, fw: int, fh: int, old_cols: int) -> int | None:
    """n マスが入る横のマス数のうち、幅・高さが MAX_SIDE 以下で面積が最小のもの（同じなら元の横幅に近いもの）"""
    best = None
    for c in range(1, max(1, MAX_SIDE // fw) + 1):
        rows = math.ceil(n / c)
        if c * fw > MAX_SIDE or rows * fh > MAX_SIDE:
            continue
        key = (c * rows, abs(c - old_cols), c)
        if best is None or key < best[0]:
            best = (key, c)
    return best[1] if best else None


def plan_file(file: str, entries: list[tuple[str, dict]], warn) -> dict | None:
    """1枚の PNG を詰める計画。詰めても減らないときは None"""
    fw, fh = entries[0][1]['frameWidth'], entries[0][1]['frameHeight']
    for name, d in entries:
        if (d['frameWidth'], d['frameHeight']) != (fw, fh):
            warn(f'{file}: {name} のコマの大きさが共有相手と違うので詰めない')
            return None
    im = Image.open(SPRITES / file)
    W, H = im.size
    if W % fw or H % fh:
        warn(f'{file}: 画像の大きさがコマの倍数でないので詰めない')
        return None
    cols, rows = W // fw, H // fh
    total = cols * rows
    # 使うマス（元の通し番号）。コマが1枚以下の動作も、ゲームはその1マスを表示する（frameAt）
    used: set[int] = set()
    for name, d in entries:
        for n, a in effective_anims(d).items():
            s = anim_start(a, cols)
            k = max(1, a['frames'])
            if s + k > total:
                if a['frames'] > 0:
                    warn(f'{file}: {name}.{n} がシートの外を指している（{s}+{k} > {total}）ので詰めない')
                    return None
                continue  # コマ0の特殊（cast）など、使われない既定値
            used.update(range(s, s + k))
    order = sorted(used)
    new_index = {o: i for i, o in enumerate(order)}
    n = len(order)
    c = best_cols(n, fw, fh, cols)
    if c is None:
        warn(f'{file}: 4096px に入らないので詰めない')
        return None
    new_rows = math.ceil(n / c)
    if c * new_rows >= total:
        return None
    # 各項目の新しい animations（全部の動作に start を書く。使わない既定値は書かない）
    new_anims = {}
    for name, d in entries:
        eff = effective_anims(d)
        out = {}
        for nm in [n for n in ANIM_NAMES if n in eff]:
            a = eff[nm]
            s = anim_start(a, cols)
            k = max(1, a['frames'])
            if s + k > total:
                # シートに無い既定値（コマ0）。manifest に書いてあればそのまま残す（start は待機に向ける）
                if nm in (d.get('animations') or {}):
                    o = dict(d['animations'][nm])
                    o.pop('start', None)
                    o['start'] = new_index[anim_start(eff['idle'], cols)]
                    o['row'] = o['start'] // c
                    out[nm] = o
                continue
            ns = new_index[s]
            assert all(new_index[s + j] == ns + j for j in range(k)), (file, name, nm)
            o = dict((d.get('animations') or {}).get(nm) or DEFAULT_ANIMS[nm])
            o.pop('start', None)
            o['row'] = ns // c  # 参考（詰めたシートで1コマ目がある行）。ゲームは start を使う
            o['start'] = ns
            out[nm] = o
        new_anims[name] = out
    return {'file': file, 'fw': fw, 'fh': fh, 'old': (W, H, cols), 'new': (c * fw, new_rows * fh, c), 'order': order, 'anims': new_anims, 'used': n, 'total': total}


def build(plan: dict, im: Image.Image) -> Image.Image:
    fw, fh = plan['fw'], plan['fh']
    old_cols = plan['old'][2]
    nw, nh, nc = plan['new']
    out = Image.new(im.mode, (nw, nh), (0, 0, 0, 0) if im.mode == 'RGBA' else 0)
    if im.mode == 'P':
        out.putpalette(im.getpalette())
        if 'transparency' in im.info:
            out.info['transparency'] = im.info['transparency']
    for i, o in enumerate(plan['order']):
        out.paste(im.crop(cell_box(o, old_cols, fw, fh)), cell_box(i, nc, fw, fh)[:2])
    return out


def verify(plan: dict, old: Image.Image, new: Image.Image, entries: list[tuple[str, dict]]) -> None:
    """すべての項目・動作・コマについて、元のシートと詰めたシートの同じコマがピクセル単位で同じか"""
    fw, fh = plan['fw'], plan['fh']
    oc, nc = plan['old'][2], plan['new'][2]
    a_old, a_new = old.convert('RGBA'), new.convert('RGBA')
    total = plan['total']
    for name, d in entries:
        eff = effective_anims(d)
        for nm in [n for n in ANIM_NAMES if n in eff]:
            a = eff[nm]
            s = anim_start(a, oc)
            k = max(1, a['frames'])
            if s + k > total:
                continue
            ns = plan['anims'][name][nm]['start']
            for j in range(k):
                if a_old.crop(cell_box(s + j, oc, fw, fh)).tobytes() != a_new.crop(cell_box(ns + j, nc, fw, fh)).tobytes():
                    raise SystemExit(f'不一致: {plan["file"]} {name}.{nm} コマ{j}')


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='書き出さずに、減る量だけ表示')
    args = ap.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    by_file: dict[str, list[tuple[str, dict]]] = {}
    for unit, d in (manifest.get('units') or {}).items():
        by_file.setdefault(d['file'], []).append((f'units.{unit}', d))
    for unit, skins in (manifest.get('skins') or {}).items():
        for skin, d in (skins or {}).items():
            by_file.setdefault(d['file'], []).append((f'skins.{unit}@{skin}', d))
    # unused・使い魔など、ほかの所が同じ PNG を使っていたら詰めない（行で読むので）
    others = {d['file'] for d in (manifest.get('unused') or {}).values()}
    others |= {d['file'] for d in (manifest.get('familiars') or {}).values()}
    others |= {d['file'] for d in (manifest.get('effects') or {}).values()}
    warns: list[str] = []
    before = after = 0
    plans = []
    for file, entries in sorted(by_file.items()):
        W, H = Image.open(SPRITES / file).size
        before += W * H * 4
        if file in others:
            warns.append(f'{file}: unused・使い魔・エフェクトと共有なので詰めない')
            after += W * H * 4
            continue
        p = plan_file(file, entries, warns.append)
        if p is None:
            after += W * H * 4
            continue
        after += p['new'][0] * p['new'][1] * 4
        plans.append((p, entries))
    for p, _ in sorted(plans, key=lambda x: -(x[0]['old'][0] * x[0]['old'][1] - x[0]['new'][0] * x[0]['new'][1]))[:15]:
        (W, H, _), (nw, nh, _) = p['old'], p['new']
        print(f"{p['file']:36s} {W}x{H} -> {nw}x{nh}  {p['used']}/{p['total']} マス  {W*H*4/2**20:6.1f} -> {nw*nh*4/2**20:6.1f} MB")
    for w in warns:
        print('注意:', w)
    print(f'シート {len(by_file)} 枚・詰める {len(plans)} 枚：展開後 {before/2**20:.1f} MB -> {after/2**20:.1f} MB')
    if args.check:
        return 0
    # 先に全部を作って確かめてから書く（途中で止まっても何も変わらない）
    out = []
    for p, entries in plans:
        src = Image.open(SPRITES / p['file'])
        src.load()
        img = build(p, src)
        verify(p, src, img, entries)
        out.append((p, entries, img))
    for p, entries, img in out:
        img.save(SPRITES / p['file'], optimize=True)
        for name, d in entries:
            d['animations'] = p['anims'][name]
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(out)} 枚を書き出した（全コマ一致を確認済み）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
