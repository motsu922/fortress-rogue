import { describe, expect, it } from 'vitest';
import { Battle, barrelGeometry, hitboxOf } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { simulateShot, spawnShot } from '../src/combat/shot';
import type { PhysicsEnv } from '../src/physics/projectile';
import { WEAPONS } from '../src/data/weapons';

/** ノクト：獲物の印（DECISIONS 371） */
function setup(): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'shadow_hunter', team: 0, controller: 'ai', difficulty: 'normal', name: 'P0' },
      { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
      { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E1' },
    ],
  };
}
const env = (b: Battle): PhysicsEnv => ({ terrain: b.terrain, tanks: b.tanks.map((t) => hitboxOf(t, b.defOf(t))), wind: b.wind });
/** 獲物と反対へ、地面すれすれに撃つ */
function shootAway(b: Battle, me: TankState, foe: TankState, weaponId: 'normal' | 'root_arrow' = 'normal') {
  const facing: 1 | -1 = foe.x > me.x ? -1 : 1;
  const g = barrelGeometry({ ...me, angle: 30, facing });
  let id = 1;
  const shots = spawnShot(b.weaponFor(me, weaponId), g.muzzleX, g.muzzleY, 30, 40, facing, me.id, 1, () => id++);
  return simulateShot(env(b), shots);
}
/** 獲物の方へ撃つ */
function shootToward(b: Battle, me: TankState, foe: TankState, angle: number, power: number, scatter = 0) {
  const facing: 1 | -1 = foe.x > me.x ? 1 : -1;
  const g = barrelGeometry({ ...me, angle, facing });
  let id = 1;
  const shots = spawnShot(b.weaponFor(me, 'normal'), g.muzzleX, g.muzzleY, angle, power, facing, me.id, 1, () => id++);
  if (scatter) shots[0].scatterPending = scatter;
  return simulateShot(env(b), shots);
}
type Internal = { resolveImpact: (p: object, c: object) => void };

describe('ノクトの獲物の印', () => {
  it('当てた敵が獲物になる。新しく当てた敵に移る', () => {
    const b = new Battle(setup());
    const [me, a, c] = b.tanks;
    const hit = (t: TankState) => (b as unknown as Internal).resolveImpact({ id: 9, ownerId: me.id, weaponId: 'normal', generation: 0, x: t.x, y: t.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true }, { kind: 'tank', x: t.x, y: t.y - 10, tankId: t.id });
    hit(a);
    expect(me.preyId).toBe(a.id);
    hit(c);
    expect(me.preyId).toBe(c.id);
  });
  it('獲物がいても、反対へ撃った影矢は引き返さない（追尾は弾道に沿って少し寄るだけ・DECISIONS 453）', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    me.preyId = foe.id;
    const r = shootAway(b, me, foe);
    expect(r.impacts.some((i) => i.kind === 'tank' && i.tankId === foe.id)).toBe(false);
  });
  it('獲物がいれば、地形に当たるはずの影矢も地形を抜けて獲物に当たる', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    const before = shootToward(b, me, foe, 30, 90);
    expect(before.impacts[0].kind).toBe('terrain');
    me.preyId = foe.id;
    const after = shootToward(b, me, foe, 30, 90);
    expect(after.impacts[0].kind).toBe('tank');
    expect(after.impacts[0].tankId).toBe(foe.id);
  });
  it('連鎖で散弾に分かれた矢も獲物の印を受け継ぎ、地形を抜ける', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    me.preyId = foe.id;
    const r = shootToward(b, me, foe, 20, 90, 3);
    expect(r.impacts.length).toBe(3);
    expect(r.impacts.some((i) => i.kind === 'terrain')).toBe(false);
    expect(r.impacts.some((i) => i.kind === 'tank' && i.tankId === foe.id)).toBe(true);
  });
  it('影縫いの矢など、ほかのわざは曲がらない', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    me.preyId = foe.id;
    const r = shootAway(b, me, foe, 'root_arrow');
    expect(r.impacts.some((i) => i.kind === 'tank' && i.tankId === foe.id)).toBe(false);
  });
  it('獲物への矢は威力 ×0.8・頭に当てても一撃必殺にならない', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    const head = { x: foe.x, y: foe.y - b.defOf(foe).hitbox.h + 2 };
    const normal = b.hitFor(me, foe, head.x, head.y, foe.id, WEAPONS.normal.warhead, 'normal', {});
    expect(normal?.damage).toBe(foe.hp); // 弓使いは頭で一撃
    const body = { x: foe.x, y: foe.y - 6 };
    const plain = b.hitFor(me, foe, body.x, body.y, foe.id, WEAPONS.normal.warhead, 'normal', {})!.damage;
    const prey = b.hitFor(me, foe, body.x, body.y, foe.id, WEAPONS.normal.warhead, 'normal', { prey: true })!.damage;
    expect(prey / plain).toBeCloseTo(0.8, 1);
    const preyHead = b.hitFor(me, foe, head.x, head.y, foe.id, WEAPONS.normal.warhead, 'normal', { prey: true });
    expect(preyHead!.damage).toBeLessThan(foe.hp);
  });
});
