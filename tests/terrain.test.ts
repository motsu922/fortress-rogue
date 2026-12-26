import { describe, expect, it } from 'vitest';
import { Material, Terrain } from '../src/terrain/terrain';

describe('Terrain', () => {

  it('carves a wide, gentle bowl and the collision mask matches the carved shape', () => {
    const t = new Terrain(100, 100);
    t.cells.fill(Material.Dirt);
    const r = t.carve(50, 50, 10, 'circle', 1);
    expect(r.removed).toBeGreaterThan(250);
    expect(t.isSolid(50, 50)).toBe(false);
    expect(t.isSolid(50, 40.6)).toBe(false); // 上半分は半径rの楕円
    expect(t.isSolid(50, 55)).toBe(false); // 下は深さ 0.62r
    expect(t.isSolid(50, 58)).toBe(true);
    expect(t.isSolid(61, 49)).toBe(false); // 横に 1.3r 広い
    expect(t.isSolid(65, 52)).toBe(true);
    expect(t.destroyedTotal).toBe(r.removed);
    expect(t.dirty).not.toBeNull();
  });

  it('drill shape digs deeper than it is wide', () => {
    const t = new Terrain(200, 200);
    t.cells.fill(Material.Dirt);
    t.carve(100, 100, 20, 'drill', 1);
    expect(t.isSolid(100, 125)).toBe(false);
    expect(t.isSolid(125, 100)).toBe(true);
  });

  it('rock resists weak warheads', () => {
    const t = new Terrain(100, 100);
    t.cells.fill(Material.Rock);
    const weak = t.carve(50, 50, 10, 'circle', 0.3).removed;
    const t2 = new Terrain(100, 100);
    t2.cells.fill(Material.Rock);
    const strong = t2.carve(50, 50, 10, 'circle', 1).removed;
    expect(weak).toBeLessThan(strong / 4);
  });
});
