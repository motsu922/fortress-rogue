import { describe, expect, it } from 'vitest';
import { edgeMarker } from '../src/ui/edgeMarker';

describe('画面外の距離表示', () => {
  it('同じ高さの敵が9人いても、地図と操作欄を避け、矢印を含めて2列に収まる', () => {
    const markers: { x: number; y: number }[] = [];
    for (let n = 0; n < 9; n++) {
      const p = edgeMarker(1060, 262, 1, 262, 550, markers, n);
      expect(p.y).toBeGreaterThanOrEqual(262);
      expect(p.y).toBeLessThanOrEqual(550);
      for (const other of markers) expect(Math.abs(other.x - p.x) >= 68 || Math.abs(other.y - p.y) >= 44).toBe(true);
      markers.push(p);
    }
    expect(markers[0]).toEqual({ x: 1060, y: 262 });
    expect(markers[8].x).toBe(992);
  });

  it('前のフレームの札を無視し、上に消えた弾は横にずらす', () => {
    const markers = [{ x: 40, y: 140 }, { x: 84, y: 140 }];
    expect(edgeMarker(40, 140, 0, 40, 1066, markers, 1)).toEqual({ x: 84, y: 140 });
    expect(edgeMarker(40, 140, 0, 40, 1066, markers, 0)).toEqual(markers[0]);
  });

  it('左端で上下の間隔が不揃いでも空きを探す', () => {
    expect(edgeMarker(46, 550, -1, 140, 550, [{ x: 46, y: 530 }], 1)).toEqual({ x: 46, y: 462 });
  });
});
