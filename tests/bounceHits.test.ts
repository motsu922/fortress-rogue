import { describe, expect, it } from 'vitest';
import { advanceProjectiles } from '../src/combat/shot';
import { WEAPONS } from '../src/data/weapons';
import { BOUNCE_HOP_RANGE, enclosed } from '../src/physics/projectile';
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
const unit = (id: number, x: number, team: number, w = 20, h = 40): HitboxView => ({ id, x, y: 300, w, h, alive: true, team });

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

describe('固まっている敵には跳ね移る（DECISIONS 301）', () => {
  const flat = () => room(1190);
  // 真ん中の敵の上へ落とす（いろいろな横の速さ・位置で）
  const drop = (gap: number) => {
    let multi = 0;
    let shots = 0;
    for (let dx = -8; dx <= 8; dx += 4)
      for (const vx of [-200, 0, 200]) {
        const tanks = [unit(0, 100, 0), unit(1, 700, 1, 12, 23), unit(2, 700 + gap, 1, 12, 23), unit(3, 700 + 2 * gap, 1, 12, 23)];
        const { hits } = fire('bouncer', { terrain: flat(), tanks, wind: 0 }, 700 + gap + dx, 150, vx, 300);
        const foes = new Set(hits.filter((h) => h > 0));
        if (foes.size) shots++;
        if (foes.size >= 3) multi++;
      }
    return { multi, shots };
  };

  it('味方どうしがくっついていると、1発で3人に当たる', () => {
    const r = drop(16);
    expect(r.shots).toBeGreaterThan(0);
    expect(r.multi).toBe(r.shots);
  });

  it('離れていれば（跳ね移りの距離の外）、ほかの人には跳ね移らない', () => {
    const r = drop(BOUNCE_HOP_RANGE + 40);
    expect(r.shots).toBeGreaterThan(0);
    expect(r.multi).toBe(0);
  });
});


describe('地形を壊した穴（クレーター）の中の敵には何度も当たる（DECISIONS 302）', () => {
  const ground = (crater: number) => {
    const t = new Terrain(1600, 500);
    for (let y = 300; y < 500; y++) for (let x = 0; x < 1600; x++) t.set(x, y, Material.Dirt);
    if (crater) t.carve(900, 300, crater);
    return t;
  };
  const hitsOn = (crater: number, vx = 0) => {
    const t = ground(crater);
    let gy = 300;
    while (!t.isSolid(900, gy)) gy++;
    const tanks: HitboxView[] = [{ id: 0, x: 100, y: 300, w: 12, h: 23, alive: true, team: 0 }, { id: 1, x: 900, y: gy, w: 12, h: 23, alive: true, team: 1 }];
    return fire('bouncer', { terrain: t, tanks, wind: 0 }, 906, gy - 120, vx, 100).hits.filter((h) => h === 1).length;
  };

  it('平らな所では、跳ねて離れていく（1回だけ）', () => {
    expect(hitsOn(0, 60)).toBeLessThanOrEqual(1);
  });

  it('穴の中では、穴の床・壁と敵の間で跳ねて3回当たる', () => {
    expect(hitsOn(60)).toBeGreaterThanOrEqual(3);
    expect(hitsOn(60, 60)).toBeGreaterThanOrEqual(2);
  });

  it('ゆるい坂は穴と見なさない', () => {
    const t = new Terrain(1600, 500);
    // 右へ 1/4 の傾きで上がる坂
    for (let x = 0; x < 1600; x++) for (let y = Math.round(300 - Math.max(0, x - 900) / 4); y < 500; y++) t.set(x, y, Material.Dirt);
    expect(enclosed(t, { id: 1, x: 900, y: 300, w: 12, h: 23, alive: true, team: 1 })).toBe(false);
  });
});
