import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

/** ガルド：逆鱗（DECISIONS 366） */
function setup(mine: TankId[]): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    ],
  };
}
type Internal = { chargeContact: (t: TankState) => void; resolveImpact: (p: object, c: object) => void };
const I = (b: Battle) => b as unknown as Internal;
/** 敵の通常弾を target に当てる */
function shoot(b: Battle, owner: TankState, target: TankState) {
  I(b).resolveImpact({ id: 999, ownerId: owner.id, weaponId: 'normal', generation: 0, x: target.x, y: target.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true },
    { kind: 'tank', x: target.x, y: target.y - 10, tankId: target.id });
}
function leapInto(b: Battle, me: TankState, foe: TankState) {
  me.x = foe.x; me.y = foe.y; me.grounded = false;
  me.charging = []; me.chargeWeapon = 'dragon_leap';
  const before = foe.hp;
  I(b).chargeContact(me);
  return before - foe.hp;
}

describe('ガルドの逆鱗', () => {
  it('受けたダメージの30%を溜め、次に当てた一撃に上乗せして使い切る', () => {
    const b = new Battle(setup(['dragonblood']));
    const [me, foe] = b.tanks;
    const hp0 = me.hp;
    shoot(b, foe, me);
    const taken = hp0 - me.hp;
    expect(taken).toBeGreaterThan(0);
    expect(me.wrath).toBeCloseTo(taken * 0.3, 0);
    const stored = Math.round(me.wrath!);
    const withWrath = leapInto(b, me, foe);
    expect(me.wrath).toBe(0);
    foe.hp = foe.maxHp;
    const plain = leapInto(b, me, foe);
    expect(withWrath - plain).toBe(stored);
    expect(b.eventLog.some((e) => e.type === 'status' && e.kind === 'wrath' && e.value === stored)).toBe(true);
  });
  it('溜まりは最大HPの50%まで', () => {
    const b = new Battle(setup(['dragonblood']));
    const [me, foe] = b.tanks;
    for (let i = 0; i < 30; i++) { me.hp = me.maxHp; shoot(b, foe, me); }
    expect(me.wrath).toBeCloseTo(me.maxHp * 0.5, 5);
  });
  it('構えている間は2倍溜まり、肩代わりの範囲が1.5倍', () => {
    const b = new Battle(setup(['dragonblood', 'storm']));
    const [me, ally, foe] = b.tanks;
    me.guarding = 1;
    const hp0 = me.hp;
    shoot(b, foe, me);
    expect(me.wrath).toBeCloseTo((hp0 - me.hp) * 0.6, 0);
    // 基本の肩代わり 100 → 150
    ally.x = me.x + 140; ally.y = me.y;
    expect(b.interceptorFor(ally)?.id).toBe(me.id);
    ally.x = me.x + 160;
    expect(b.interceptorFor(ally)).toBeNull();
  });
  it('ほかのキャラは溜めない', () => {
    const b = new Battle(setup(['guardian']));
    const [me, foe] = b.tanks;
    shoot(b, foe, me);
    expect(me.wrath).toBeUndefined();
  });
});
