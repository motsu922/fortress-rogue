"""
アイコンの一覧シート（黒い背景に枠つきのアイコンが格子状に並んだ画像）を、1つずつの透明PNGに切り分ける。
背景の黒は、画像の端から続いている暗い所だけを透明にする（アイコンの中の黒は残す）。

使い方: python3 tools/sprites/convert_icons.py
  SHEETS に「元画像 → 並び順のID」を書く。出力は public/sprites/icons/icon_{ID}.png（192×192）
"""
from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'art' / 'icons_cut'  # このあと pack_skill_icons.py で1枚にまとめる
SIZE = 192

# 左上から右へ、段ごとに
SHEETS: dict[str, list[str]] = {
    'art/source/icons/icons_sheet1.png': ['jump', 'hook', 'fire', 'end', 'swap', 'normal_archer', 'normal_mage', 'normal_alchemist'],
    'art/source/icons/icons_sheet2.png': ['normal_gunner', 'normal_spear', 'normal_blade', 'double', 'split', 'rail', 'howitzer', 'meteor'],
    'art/source/icons/icons_sheet3.png': ['airstrike', 'quake', 'terrain', 'piercer', 'bullet', 'bullet_pierce', 'island', 'rally'],
    'art/source/icons/icons_sheet4.png': ['repair', 'holy', 'poison', 'snare', 'bulwark', 'guard', 'leap', 'stab'],
    'art/source/icons/icons_sheet5.png': ['normal_cleric', 'thunder', 'ambush'],
    # 固有スキル（docs/ART_PROMPTS_SKILL_ICONS.md）
    'art/source/icons/icons_sheet6.png': ['dragon_leap', 'seraph_leap', 'root_arrow', 'thunder_spear', 'frost_bolt', 'moon_thunder', 'decoy', 'crimson_dash'],
    'art/source/icons/icons_sheet7.png': ['sakura_bless', 'sleep_pollen', 'moon_triple', 'powder_keg', 'time_sand', 'gold_flask', 'triple_shot', 'ricochet'],
    'art/source/icons/icons_sheet8.png': ['cannon', 'revive', 'dice_shot', 'ally_throw'],
    'art/source/icons/icons_sheet9.png': ['bouncer', 'flash_bomb', 'hex_bullet', 'wind_arrow', 'flame_wave', 'dark_vortex', 'swap_blade', 'shadow_step'],
    'art/source/icons/icons_sheet10.png': ['counter_stance', 'gold_shield', 'fire_field', 'sakura_field', 'blizzard', 'life_drain'],
    # 作り直したキャラのわざ（docs/ART_PROMPTS_REMAKE_ICONS.md）
    'art/source/icons/icons_sheet11.png': ['bloom', 'purge_return', 'frozen_ground', 'miasma_cloud', 'drill_shot'],
    'art/source/icons/icons_sheet12.png': ['abyss_call', 'knock_strike', 'wrath_burst', 'soul_chain', 'wing_rescue', 'crimson_slash'],
    # 操り糸（マリオネッタ・DECISIONS 385）・星門（アストレア・DECISIONS 380）
    'art/source/icons/icons_sheet13.png': ['puppet_thread', 'star_gate'],
    # 蔓の矢（リーフェ・DECISIONS 391・393）
    'art/source/icons/icons_sheet14.png': ['vine_wall', 'vine_bridge'],
    # 連鎖の効果（docs/ART_PROMPTS_LINK.md の3）
    'art/source/icons/link_icons_sheet.png': ['link_power', 'link_blast', 'link_poison', 'link_snare', 'link_vuln', 'link_knockback', 'link_drain', 'link_fire', 'link_frost', 'link_chain', 'link_heal', 'link_pull'],
    # 弾を変える連鎖の効果（docs/ART_PROMPTS_LINK.md の4。DECISIONS 389 の仮の絵を差し替え）
    'art/source/icons/link_icons_sheet2.png': ['link_size', 'link_homing', 'link_scatter', 'link_pierce'],
    # 借り物だったわざのアイコンと連鎖の仮の絵の作り直し（DECISIONS 482。枠は tools/sprites/reframe_icons.py で今までの枠にそろえる）
    'art/source/icons/icons_sheet16.png': ['tin_soldier', 'puppet_knight', 'grand_finale', 'tune_up', 'mod_scatter', 'mod_homing', 'duel_shot', 'oath_shield'],
    # 組み合わせの4人・ストーリーの専用キャラのわざ（DECISIONS 497。枠は reframe_icons.py でそろえる）
    'art/source/icons/icons_sheet17.png': ['flame_bolt', 'life_flame', 'magnet_shot', 'big_magnet', 'magnet_crush', 'firework', 'starmine', 'flag_throw', 'banner_call'],
    'art/source/icons/icons_sheet18.png': ['sun_banner', 'zakar_gate', 'zakar_dragons', 'drax_net', 'drax_wall', 'baldo_repulse', 'baldo_gate_shield', 'olga_thunder', 'olga_teaching'],
    # 再燃（イグニスの3つ目のわざ。DECISIONS 506。お手本なしで生成・枠は reframe_icons.py でそろえる）
    'art/source/icons/icons_sheet19.png': ['rekindle'],
    'art/source/icons/icons_sheet15.png': ['puppet_guard'],  # 2〜5個目の連鎖の絵は使わない（連鎖の4つは link_icons_sheet2 で本番の絵になっていた）
}


def runs(a: np.ndarray, min_len: int = 50) -> list[tuple[int, int]]:
    out, s = [], None
    for i, v in enumerate(a):
        if v and s is None:
            s = i
        if not v and s is not None:
            out.append((s, i))
            s = None
    if s is not None:
        out.append((s, len(a)))
    return [r for r in out if r[1] - r[0] >= min_len]


def clear_background(im: np.ndarray, thr: int = 38) -> np.ndarray:
    """端から続く暗い画素を透明に"""
    h, w = im.shape[:2]
    dark = (im[..., :3].max(axis=2) <= thr) | (im[..., 3] <= 40)
    seen = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if dark[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if dark[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and dark[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    out = im.copy()
    out[seen, 3] = 0
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    import sys
    only = sys.argv[1:]
    for src, ids in SHEETS.items():
        if only and not any(o in src for o in only):
            continue
        im = np.array(Image.open(ROOT / src).convert('RGBA'))
        lit = (im[..., :3].max(axis=2) > 40) & (im[..., 3] > 40)
        cols = runs(lit.any(axis=0))
        rows = runs(lit.any(axis=1))
        # 段の飾りがつながって1つに見えるときは、明るい画素のいちばん少ない行で分ける
        need = -(-len(ids) // len(cols))
        while len(rows) < need:
            k = max(range(len(rows)), key=lambda i: rows[i][1] - rows[i][0])
            r0, r1 = rows[k]
            prof = lit[r0:r1].sum(axis=1)
            third = (r1 - r0) // 3
            cut = r0 + third + int(np.argmin(prof[third : 2 * third]))
            rows[k : k + 1] = [(r0, cut), (cut + 1, r1)]
        cells = [(r, c) for r in rows for c in cols]
        for (r, c), icon_id in zip(cells, ids):
            cell = im[r[0] : r[1], c[0] : c[1]]
            cell = clear_background(cell)
            ys, xs = np.where(cell[..., 3] > 0)
            cell = cell[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
            h, w = cell.shape[:2]
            side = max(h, w)
            sq = np.zeros((side, side, 4), np.uint8)
            sq[(side - h) // 2 : (side - h) // 2 + h, (side - w) // 2 : (side - w) // 2 + w] = cell
            Image.fromarray(sq, 'RGBA').resize((SIZE, SIZE), Image.LANCZOS).save(OUT / f'icon_{icon_id}.png', optimize=True)
            print(icon_id, (w, h))


if __name__ == '__main__':
    main()
