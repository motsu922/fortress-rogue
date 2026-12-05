import { describe, expect, it } from 'vitest';
import { simulateShot } from '../src/combat/shot';
import { WEAPONS } from '../src/data/weapons';
import { launchVelocity } from '../src/physics/projectile';
import type { HitboxView, Projectile } from '../src/physics/projectile';
import { Material, Terrain } from '../src/terrain/terrain';

// エイムアシスト（DECISIONS 237）：人が撃った弾だけ、敵の近くで少し敵へ曲がる
function flat(w = 2400, h = 400, top = 300): Terrain {
  const t = new Terrain(w, h);
  for (let y = top; y < h; y++) for (let x = 0; x < w; x++) t.set(x, y, Material.Dirt);
  return t;
}
function shell(angle: number, power: number): Projectile {
  const w = WEAPONS.normal;
  const v = launchVelocity(w, angle, power, 1);
  return { id: 1, ownerId: 0, weaponId: w.id, generation: 0, x: 100, y: 270, vx: v.vx, vy: v.vy, t: 0, prevVy: v.vy, warhead: w.warhead, alive: true };
}
const unit = (id: number, x: number, team: number, assist?: boolean): HitboxView => ({ id, x, y: 300, w: 30, h: 40, alive: true, team, assist });

describe('aim assist', () => {
  const terrain = flat();
  // 敵のいない所で落ちる位置を測り、その少し先に敵を置く（素の弾は外れる）
  const land = simulateShot({ terrain, tanks: [], wind: 0 }, shell(45, 70)).impacts[0].x;
  const foeX = land + 70;
  const run = (assist: boolean) => simulateShot({ terrain, tanks: [unit(0, 100, 0, assist), unit(1, foeX, 1)], wind: 0 }, shell(45, 70)).impacts[0];

  it('a near miss by a human shot bends toward the foe', () => {
    const plain = run(false);
    const helped = run(true);
    expect(Math.abs(plain.x - foeX)).toBeGreaterThan(40);
    expect(Math.abs(helped.x - foeX)).toBeLessThan(Math.abs(plain.x - foeX) - 15);
  });

  it('a far miss is not corrected (gentle, not a lock-on)', () => {
    const farX = land + 400;
    const tanks = (a: boolean) => [unit(0, 100, 0, a), unit(1, farX, 1)];
    const p = simulateShot({ terrain, tanks: tanks(false), wind: 0 }, shell(45, 70)).impacts[0].x;
    const h = simulateShot({ terrain, tanks: tanks(true), wind: 0 }, shell(45, 70)).impacts[0].x;
    expect(h).toBeCloseTo(p, 5);
  });
});
