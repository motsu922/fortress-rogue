"""ウィンクロ専用の軌跡をAssetStudioでコンパイルし、ゲーム用の数値だけを書き出す。

python tools/art/assetstudio_impacts.py /path/to/AssetStudio
検証版 https://github.com/ling-kong-ran/AssetStudio/tree/d8ac3b4156aa1acfc694970660915b3126ee3cf1
Python 3.11 + numpy Pillow cryptography fastapi httpx。外部サービス、画像、音は使わない。
"""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(sys.argv[1]).resolve()))
from core_daemon.vfx.compile import compile_design
from core_daemon.vfx.curves import rotate

OUT = Path(__file__).resolve().parents[2] / 'src/scroll/impactTrails.json'
DURATION = 24
WHITE = '#ffffff'


def layer(name, kind, y):
    return dict(id=name, name=name, kind=kind, phase='hit', marker=None, start=0, length=DURATION,
                position=[0, y, 0], look=dict(blend='add', color=[[0, WHITE], [1, '#78deff']],
                colorBy='life', glow=3, opacity=[[0, 1], [1, 0]], mask=dict(type='full')))


def ribbon(name, r, start, sweep, tilt, rise, y, width, shrink=0):
    path = dict(type='arc', radius=r, start=start, sweep=sweep, rise=rise, shrink=shrink)
    if name == 'bolt':
        path = dict(type='bolt', end=[0, -y, 0], branches=3, jitter=.23, hold=DURATION)
    return dict(**layer(name, 'ribbon', y), rotation=[0, 0, tilt], path=path, facing='camera',
                width=[[0, .015], [.39, width], [.82, width*.48], [1, .006]])


def sparks(name, area, speed, gravity, spread, y, direction='axis'):
    p = layer(name, 'particles', y)
    p.update(count=15, length=4, release=[0, .7], area=area, speed=speed, life=[.48, .7],
             direction=direction, spread=spread, gravity=gravity, drag=.8, size=[.025, .075],
             grow=[[0, .6], [.2, 1], [1, 0]], draw=dict(type='sprite', turn=80), attached=False)
    return p


# 実寸は受け手の足元を原点としたメートル。Y上、Z手前。
layers = [
    ribbon('slice', 1.52, -110, 215, 28, .08, .61, .29),
    ribbon('hook', 1.29, 115, -197, -24, .23, .46, .18),
    ribbon('wave', 1.33, -180, 360, 0, 0, .05, .19),
    ribbon('vine', .92, -110, 453, 0, 1.76, .02, .14, .48),
    ribbon('coil', 1.33, 20, 410, 0, -.96, 1.14, .23, .86),
    ribbon('wing', 1.1, -100, 207, 62, .5, .88, .14),
    ribbon('bolt', 0, 0, 0, 0, 0, 3.8, .14),
    sparks('embers', dict(type='sphere', radius=.17, shell=False), [2.3, 4.9], 9, 64, .14),
    sparks('prisms', dict(type='disc', radius=1.1, inner=.48), [1.6, 3.8], 4.8, 12, .04),
    sparks('stars', dict(type='disc', radius=1.04, inner=.19), [1.1, 2.8], 0, 12, .02),
    sparks('rays', dict(type='sphere', radius=.21, shell=True), [1.4, 3.2], 1.6, 12, .55, 'outward'),
]
graph = dict(version=2, design=dict(color='#78deff', radius=5, seed=775, markers={},
    phases=[dict(id='hit', frames=DURATION, loop=False, repeats=1, fade=0, travel=[0, 0, 0])]), layers=layers)
compiled = compile_design(graph)
assert compiled.header['version'] == 3 and compiled.header['fps'] == 30
data = np.frombuffer(compiled.data, dtype='<f4')


def quantize(a):
    assert np.isfinite(a).all()
    return np.rint(a * 1000).astype(int).ravel().tolist()


tables = {}
for d in compiled.header['phases'][0]['draws']:
    name = d['layer']
    offset = d['rows'] * 4
    rows = data[offset:offset + d['frames'] * d['count'] * 12].reshape(d['frames'], d['count'], 12)
    if d['type'] == 'strips':
        assert d['sets'] == 1 and d['texels'] == 2 and d['count'] == 1
        p = d['lines'] * 4
        strips = data[p:p + d['strips']*d['points']*8].reshape(d['strips'], d['points'], 8)
        tr = rows[0, 0]
        tables[name] = []
        for s in strips:
            if name != 'bolt':
                s = s[np.linspace(0, len(s)-1, 25).round().astype(int)]
            xyz = rotate(np.tile(tr[4:8], (len(s), 1)), s[:, :3] * tr[8]) + tr[:3]
            tables[name].append(quantize(np.column_stack((xyz, s[:, 3]))))
    else:
        assert d['type'] == 'instances'
        # 生きている区間を先頭に保存。軌跡は6区間に縮め、描画時に補間する。
        tables[name] = []
        for track in rows.transpose(1, 0, 2):
            live = np.flatnonzero((track[:, 3]>=0) & (track[:, 3]<=1))
            if len(live) < 2:
                continue
            idx = np.linspace(live[0], live[-1], 7).round().astype(int)
            tables[name].append([int(live[0]), int(live[-1])] + quantize(track[idx][:, [0, 1, 2, 8]]))
assert set(tables) == {l['id'] for l in layers}
OUT.write_text(json.dumps(tables, separators=(',', ':'))+'\n', encoding='utf8')
print(OUT.name, OUT.stat().st_size, 'bytes', {k:len(v) for k,v in tables.items()})
