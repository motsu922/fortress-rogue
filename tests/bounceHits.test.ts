import { describe, expect, it } from 'vitest';
import { advanceProjectiles } from '../src/combat/shot';
import { WEAPONS } from '../src/data/weapons';
import type { HitboxView, PhysicsEnv, Projectile } from '../src/physics/projectile';
import { Material, Terrain } from '../src/terrain/terrain';

// 跳ねる弾（DECISIONS 300）：敵の体でも跳ね返り、壁際では壁と敵の間で何度も当たる
function room(wallX: number, leftWallX?: number): Terrain {
  const t = new Terrain(1200, 400);
  for (let y = 300; y < 400; y++) for (let x = 0; x < 1200; x++) t.set(x, y, Material.Dirt);
  for (let y = 0; y < 300; y++) for (let x = wallX; x < wallX + 40; x++) t.set(x, y, Material.Rock);
  if (leftWallX !== undefined) for (let y = 120; y < 300; y++) for (let x = leftWallX - 40; x < leftWallX; x++) t.set(x, y, Material.Rock);
  return t;
}
const unit = (id: number, x: number, team: number): HitboxView => ({ id, x, y: 300, w: 20, h: 40, alive: true, team });

function fire(weaponId: 'ricochet' | 'bouncer', env: PhysicsEnv, x: number, y: number, vx: number, vy: number) {
  const w = WEAPONS[weaponId];
  const p: Projectile = { id: 1, ownerId: 0, weaponId, generation: 0, x, y, vx, vy, t: 1, prevVy: vy, warhead: w.warhead, alive: true, bouncesLeft: w.bounce?.count };
  const list = [p];
  const hits: number[] = [];
  let impacts = 0;
  let id = 10;
  for (let i = 0; i < 2000 && list.length; i++) {
    const r = advanceProjectiles(list, env, () => id++);
    for (const ps of r.passes) hits.push(ps.tankId);
    for (const im of r.impacts) if (im.collision.kind === 'tank') hits.push(im.collision.tankId);
    impacts += r.impacts.length;
  }
  return { hits, impacts };
}

describe('跳ねる弾が敵に当たると跳ね返る（DECISIONS 300）', () => {
  it('狭い所（両側が壁）の敵には、壁との間で跳ねて何度も当たる', () => {
    const env: PhysicsEnv = { terrain: room(700, 600), tanks: [unit(0, 100, 0), unit(1, 650, 1)], wind: 0 };
    const { hits } = fire('ricochet', env, 610, 280, 900, 0);
    expect(hits.filter((h) => h === 1).length).toBeGreaterThanOrEqual(2);
  });

  it('開けた所の敵には1回当たって跳ね返る（同じ敵に続けては当たらない）', () => {
    const env: PhysicsEnv = { terrain: room(1150), tanks: [unit(0, 100, 0), unit(1, 500, 1)], wind: 0 };
    const { hits } = fire('ricochet', env, 300, 280, 900, 0);
    expect(hits.filter((h) => h === 1).length).toBe(1);
  });

  it('跳ね返りを使い切ると、ふつうに炸裂する', () => {
    const env: PhysicsEnv = { terrain: room(700), tanks: [unit(0, 100, 0), unit(1, 670, 1)], wind: 0 };
    const { impacts } = fire('bouncer', env, 300, 280, 500, -50);
    expect(impacts).toBe(1);
  });
});
