import { describe, expect, it } from 'vitest';
import { enclosed } from '../src/physics/projectile';
import { Material, Terrain } from '../src/terrain/terrain';


describe('地形を壊した穴（クレーター）の中の敵には何度も当たる（DECISIONS 302）', () => {

  it('ゆるい坂は穴と見なさない', () => {
    const t = new Terrain(1600, 500);
    // 右へ 1/4 の傾きで上がる坂
    for (let x = 0; x < 1600; x++) for (let y = Math.round(300 - Math.max(0, x - 900) / 4); y < 500; y++) t.set(x, y, Material.Dirt);
    expect(enclosed(t, { id: 1, x: 900, y: 300, w: 12, h: 23, alive: true, team: 1 })).toBe(false);
  });
});
