import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/data/stages';
import { generateTerrain } from '../src/terrain/generate';
import { Material, Terrain } from '../src/terrain/terrain';

describe('Terrain', () => {
  it('generates deterministically from the same seed', () => {
    const a = generateTerrain(STAGES[0], 99);
    const b = generateTerrain(STAGES[0], 99);
    const c = generateTerrain(STAGES[0], 100);
    expect(a.hash()).toBe(b.hash());
    expect(a.hash()).not.toBe(c.hash());
    expect(a.countSolid()).toBeGreaterThan(10000);
  });

  it('leaves gaps empty so tanks can fall out of the stage', () => {
    const t = generateTerrain(STAGES[0]);
    const gap = STAGES[0].gaps[0];
    const x = gap.x + Math.floor(gap.w / 2);
    // 橋（木）の下は奈落
    for (let y = 300; y < t.height; y++) expect(t.isSolid(x, y)).toBe(false);
    expect(t.get(x, 289)).toBe(Material.Wood);
  });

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

  it('serializes and deserializes losslessly', () => {
    const t = generateTerrain(STAGES[1], 5);
    t.carve(300, 250, 30, 'drill', 1);
    const s = t.serialize();
    const back = Terrain.deserialize(s);
    expect(back.hash()).toBe(t.hash());
    expect(s.data.length).toBeLessThan(t.cells.length / 4);
  });
});
