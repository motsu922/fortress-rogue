import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { WEAPONS } from '../src/data/weapons';
import type { Projectile } from '../src/physics/projectile';

/** グレイヴ：掘削弾（DECISIONS 373） */
function setup(): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'iron_gunner', team: 0, controller: 'human', name: 'P0' },
      { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    ],
  };
}

describe('グレイヴの掘削弾', () => {
  it('地面を真下へ掘り進んでトンネルを残し、150ほど掘った所で炸裂する', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    // 誰もいない所の地面
    let x = Math.round((me.x + foe.x) / 2);
    const top = b.terrain.firstSolidBelow(x, 0);
    expect(top).toBeGreaterThan(0);
    // 地面の下まで詰まった厚い地面にする（このステージは場所によって薄い）
    for (let xx = x - 30; xx <= x + 30; xx++) for (let y = top; y < b.terrain.height; y++) b.terrain.set(xx, y, 1);
    const p: Projectile = { id: 77, ownerId: me.id, weaponId: 'drill_shot', generation: 0, x, y: top - 4, vx: 0, vy: 1000, t: 1, prevVy: 1000, warhead: WEAPONS.drill_shot.warhead, alive: true, pierceLeft: WEAPONS.drill_shot.pierce };
    const B = b as unknown as { projectiles: Projectile[]; phase: string };
    B.projectiles.push(p);
    B.phase = 'flight';
    const solidBefore = [40, 100].map((d) => b.terrain.isSolid(x, top + d));
    for (let i = 0; i < 120 && B.projectiles.length; i++) b.step();
    expect(solidBefore).toEqual([true, true]);
    expect(b.terrain.isSolid(x, top + 40)).toBe(false);
    expect(b.terrain.isSolid(x, top + 100)).toBe(false);
    const ex = b.eventLog.find((e) => e.type === 'explosion' && e.weaponId === 'drill_shot');
    expect(ex).toBeDefined();
    if (ex?.type === 'explosion') expect(Math.abs(ex.y - (top + 150))).toBeLessThan(30);
  });
  it('薄い地面なら掘り抜けて、その先へ飛び続ける', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    const x = Math.round((me.x + foe.x) / 2);
    const top = b.terrain.firstSolidBelow(x, 0);
    // 厚さ40の板だけにする
    for (let xx = x - 30; xx <= x + 30; xx++) for (let y = top; y < b.terrain.height; y++) b.terrain.set(xx, y, y < top + 40 ? 1 : 0);
    const p: Projectile = { id: 78, ownerId: me.id, weaponId: 'drill_shot', generation: 0, x, y: top - 4, vx: 0, vy: 1000, t: 1, prevVy: 1000, warhead: WEAPONS.drill_shot.warhead, alive: true, pierceLeft: WEAPONS.drill_shot.pierce };
    const B = b as unknown as { projectiles: Projectile[]; phase: string };
    B.projectiles.push(p);
    B.phase = 'flight';
    for (let i = 0; i < 120 && B.projectiles.length; i++) b.step();
    expect(b.terrain.isSolid(x, top + 20)).toBe(false);
    expect(b.eventLog.some((e) => e.type === 'projectileLost' && e.projId === 78)).toBe(true);
  });
});
