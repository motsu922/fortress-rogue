import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { TANKS } from '../src/data/tanks';

/** ミャオの後衛狩りは手番の最初の跳び掛かりだけ・グレイヴの狙撃は頭の倍率に上乗せ（DECISIONS 687） */
function setup(foe: 'storm' | 'guardian'): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'cat_blades', team: 0, controller: 'human', name: 'P0' },
      { tankId: foe, team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    ],
  };
}
const I = (b: Battle) => b as unknown as { chargeContact: (t: TankState) => void };
function pounce(foeId: 'storm' | 'guardian', leaps: number): number {
  const b = new Battle(setup(foeId));
  const [me, foe] = b.tanks;
  foe.facing = -1;
  me.facing = -1;
  me.x = foe.x; me.y = foe.y; me.grounded = false;
  me.leapFromY = foe.y;
  me.charging = []; me.chargeWeapon = 'stab';
  me.leapsThisTurn = leaps;
  const before = foe.hp;
  I(b).chargeContact(me);
  return before - foe.hp;
}

describe('ミャオの後衛狩り（手番の最初だけ）', () => {
  it('最初の跳び掛かりは後衛に1.8倍、2回目からは上乗せなし', () => {
    const first = pounce('storm', 1);
    const second = pounce('storm', 2);
    expect(second).toBeGreaterThan(0);
    expect(first / second).toBeCloseTo(1.8, 1);
  });
  it('近接の敵には1回目から上乗せなし', () => {
    expect(pounce('guardian', 1)).toBe(pounce('guardian', 2));
  });
});

describe('グレイヴの狙撃の頭', () => {
  it('狙撃だけ頭の倍率に0.5を足す（ほかのわざ・ほかのキャラは足さない）', () => {
    expect(TANKS.iron_gunner.weaponHeadAdd).toEqual({ rail: 0.5 });
    const b = new Battle({ seed: 1, stageId: 'highland', mode: 'vsAi', units: [
      { tankId: 'iron_gunner', team: 0, controller: 'human', name: 'P0' },
      { tankId: 'storm', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    ] });
    const [g, s] = b.tanks;
    const base = b.hitTableFor(g).weakPoint;
    expect(b.hitTableFor(g, 'rail').weakPoint).toBeCloseTo(base + 0.5);
    expect(b.hitTableFor(g, 'bullet_pierce').weakPoint).toBeCloseTo(base);
    expect(b.hitTableFor(s, 'rail').weakPoint).toBeCloseTo(b.hitTableFor(s).weakPoint);
  });
});
