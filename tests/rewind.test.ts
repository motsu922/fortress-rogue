import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { WEAPONS, type WeaponDef } from '../src/data/weapons';

/** クロノア：巻き戻しの砂・時の澱み・時の薬瓶（DECISIONS 375） */
function setup(extra: Partial<BattleSetup> = {}): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'time_alchemist', team: 0, controller: 'human', name: 'P0' },
      { tankId: 'dragonblood', team: 0, controller: 'human', name: 'P1' },
      { tankId: 'orc_warrior', team: 1, controller: 'human', name: 'E0' },
      { tankId: 'orc_chief', team: 1, controller: 'human', name: 'E1' },
    ],
    ...extra,
  };
}
type Internal = { resolveImpact: (p: object, c: object) => void; startTurn: (f: boolean) => void; castSkill: (t: TankState, w: WeaponDef) => boolean; activeId: number };
const I = (b: Battle) => b as unknown as Internal;
const turnOf = (b: Battle, t: TankState) => {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
};
const rewind = (b: Battle, me: TankState) => I(b).castSkill(me, WEAPONS.rewind_sand);
function hitAt(b: Battle, me: TankState, weaponId: 'time_mire' | 'normal', x: number, y: number) {
  I(b).resolveImpact({ id: 999, ownerId: me.id, weaponId, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...WEAPONS[weaponId].warhead }, alive: true },
    { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}

describe('クロノアの巻き戻しの砂', () => {
  it('仲間を前の手番の始めの位置・HP・悪い状態に戻す。仲間が与えたダメージは残る', () => {
    const b = new Battle(setup());
    const [me, ally, foe] = b.tanks;
    turnOf(b, ally);
    const x0 = ally.x;
    const y0 = ally.y;
    const hp0 = ally.hp;
    // 突っ込んで殴り、殴り返されて毒を受けた
    ally.x = foe.x - 20;
    foe.hp -= 300;
    ally.hp -= 500;
    ally.poison = { turns: 3, damage: 40, sourceId: foe.id };
    turnOf(b, me);
    expect(rewind(b, me)).toBe(true);
    expect(ally.x).toBeCloseTo(x0, 0);
    expect(Math.abs(ally.y - y0)).toBeLessThan(3);
    expect(ally.hp).toBe(hp0);
    expect(ally.poison).toBeUndefined();
    expect(foe.hp).toBe(foe.maxHp - 300);
  });
  it('倒れた仲間（落ちて倒れた仲間も）を戻せる', () => {
    const b = new Battle(setup());
    const [me, ally] = b.tanks;
    turnOf(b, ally);
    const hp0 = ally.hp;
    ally.alive = false;
    ally.deathCause = 'fall';
    ally.hp = 0;
    turnOf(b, me);
    expect(b.rewindTarget(me)?.id).toBe(ally.id);
    expect(rewind(b, me)).toBe(true);
    expect(ally.alive).toBe(true);
    expect(ally.hp).toBe(hp0);
    expect(b.eventLog.some((e) => e.type === 'revive' && e.unitId === ally.id)).toBe(true);
  });
  it('前の手番から何も変わっていなければ使えない（自分は戻せない）', () => {
    const b = new Battle(setup());
    const [me, ally] = b.tanks;
    turnOf(b, ally);
    turnOf(b, me);
    me.hp -= 400;
    expect(b.rewindTarget(me)).toBeNull();
    expect(rewind(b, me)).toBe(false);
  });
  it('リアルタイムでは3秒前に戻す', () => {
    const b = new Battle(setup({ realtime: true }));
    const [me, ally] = b.tanks;
    for (let i = 0; i < Math.round(1 / FIXED_DT); i++) b.step();
    const x0 = ally.x;
    const hp0 = ally.hp;
    ally.x += 140;
    ally.hp -= 400;
    for (let i = 0; i < Math.round(3.1 / FIXED_DT); i++) b.step();
    expect(rewind(b, me)).toBe(true);
    expect(Math.abs(ally.x - x0)).toBeLessThan(2);
    expect(ally.hp).toBe(hp0);
  });
});

describe('時の澱み・時の薬瓶', () => {
  it('時の澱みは範囲の敵の手番を 120 戻す（ボスでなければ）。時の薬瓶は 40', () => {
    const b = new Battle(setup());
    const [me, , foe] = b.tanks;
    turnOf(b, me);
    for (const o of b.tanks) if (o.id !== me.id) o.nextTime = 1000;
    hitAt(b, me, 'time_mire', foe.x, foe.y - 6);
    expect(foe.nextTime).toBe(1120);
    foe.nextTime = 1000;
    hitAt(b, me, 'normal', foe.x, foe.y - 6);
    expect(foe.nextTime).toBe(1040);
  });
});
