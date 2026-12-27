import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/data/balance';
import { WEAPONS } from '../src/data/weapons';
import { launchVelocity, stepProjectile } from '../src/physics/projectile';
import type { HitboxView, Projectile } from '../src/physics/projectile';
import { Material, Terrain } from '../src/terrain/terrain';

function shell(angle: number, power: number, x = 100, y = 299, weapon = WEAPONS.normal): Projectile {
  const v = launchVelocity(weapon, angle, power, 1);
  return { id: 1, ownerId: 99, weaponId: weapon.id, generation: 0, x, y, vx: v.vx, vy: v.vy, t: 0, prevVy: v.vy, warhead: weapon.warhead, alive: true };
}

describe('projectile physics', () => {

  it('does not tunnel through a 1px wall even at very high speed', () => {
    const terrain = new Terrain(1000, 400);
    for (let y = 0; y < 400; y++) terrain.set(500, y, Material.Rock);
    const p = shell(0, 100, 100, 200);
    p.vx = 20000; // 1ステップで約166px進む速度
    const w = WEAPONS.normal;
    let col = null;
    for (let i = 0; i < 10 && !col; i++) col = stepProjectile(p, w, { terrain, tanks: [], wind: 0 }, FIXED_DT);
    expect(col?.kind).toBe('terrain');
    expect(Math.floor(col!.x)).toBe(500);
  });

  it('does not tunnel through a tank hitbox', () => {
    const terrain = new Terrain(2000, 400);
    const tank: HitboxView = { id: 5, x: 600, y: 210, w: 4, h: 20, alive: true };
    const p = shell(0, 100, 100, 200);
    p.vx = 30000;
    let col = null;
    for (let i = 0; i < 10 && !col; i++) col = stepProjectile(p, WEAPONS.normal, { terrain, tanks: [tank], wind: 0 }, FIXED_DT);
    expect(col?.kind).toBe('tank');
  });
});

/** まっすぐ飛ぶ弾は、戦場の端を出た所ですぐ消える（DECISIONS 430） */
describe('straight shots vanish at the field edge', () => {
  it('a bullet leaving the right edge is gone right at the edge', () => {
    const terrain = new Terrain(800, 400);
    const p = shell(0, 100, 700, 200, WEAPONS.bullet);
    let col = null;
    for (let i = 0; i < 200 && !col; i++) col = stepProjectile(p, WEAPONS.bullet, { terrain, tanks: [], wind: 0 }, FIXED_DT);
    expect(col?.kind).toBe('out');
    expect(col!.x).toBeLessThan(800 + 30);
  });
  it('an arcing shell may still fly past the edge before it is gone', () => {
    const terrain = new Terrain(800, 400);
    const p = shell(0, 100, 700, 200);
    let col = null;
    for (let i = 0; i < 400 && !col; i++) col = stepProjectile(p, WEAPONS.normal, { terrain, tanks: [], wind: 0 }, FIXED_DT);
    expect(col?.kind).toBe('out');
    expect(col!.x).toBeGreaterThan(800 + 30);
  });
});
