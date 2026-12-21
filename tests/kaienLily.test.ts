import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';

// カイエンの背水・リリィの二度撃ち（DECISIONS 388）
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
const place = (b: Battle, id: number, x: number) => {
  const t = b.tanks[id];
  t.x = x;
  t.y = b.terrain.firstSolidBelow(Math.floor(x), 0);
};
type Priv = { destroy: (t: unknown, c: 'hp' | 'fall') => void; startTurn: (f: boolean) => void; activeId: number };

describe('カイエン：背水', () => {
  it('召喚に戻っている', () => {
    expect(TANKS.crimson_sword.shelved).toBeFalsy();
    expect(TANKS.crimson_sword.lastStand).toBeTruthy();
  });
  it('HPが減るほど攻撃と素早さが上がる', () => {
    const b = new Battle(setup(['crimson_sword'], ['orc_warrior']));
    const k = b.tanks[0];
    const fp = b.firepowerOf(k), sp = b.speedOf(k);
    k.hp = Math.round(k.maxHp / 2);
    expect(b.firepowerOf(k) / fp).toBeCloseTo(1.15, 2);
    expect(b.speedOf(k)).toBeGreaterThan(sp);
    k.hp = 1;
    expect(b.firepowerOf(k) / fp).toBeGreaterThan(1.29);
    expect(b.speedOf(k) / sp).toBeGreaterThan(1.25);
  });
  it('1戦に1回、倒れる一撃をHP1で耐える（2回目は倒れる・落下は耐えない）', () => {
    const b = new Battle(setup(['crimson_sword'], ['orc_warrior']));
    const k = b.tanks[0];
    const p = b as unknown as Priv;
    k.hp = 0;
    p.destroy(k, 'hp');
    expect(k.alive).toBe(true);
    expect(k.hp).toBe(1);
    k.hp = 0;
    p.destroy(k, 'hp');
    expect(k.alive).toBe(false);
    const b2 = new Battle(setup(['crimson_sword'], ['orc_warrior']));
    (b2 as unknown as Priv).destroy(b2.tanks[0], 'fall');
    expect(b2.tanks[0].alive).toBe(false);
  });
  it('ほかの騎士は耐えない', () => {
    const b = new Battle(setup(['guardian'], ['orc_warrior']));
    b.tanks[0].hp = 0;
    (b as unknown as Priv).destroy(b.tanks[0], 'hp');
    expect(b.tanks[0].alive).toBe(false);
  });
});

describe('リリィ：二度撃ち', () => {
  const begin = (id: TankId) => {
    const b = new Battle(setup([id], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 300); place(b, 1, 1100);
    for (const o of b.tanks) o.nextTime = o.id === me.id ? -1000 : 10_000;
    const p = b as unknown as Priv;
    p.activeId = -1;
    p.startTurn(false);
    return { b, me };
  };
  const shoot = (b: Battle) => {
    b.apply({ type: 'face', facing: 1 });
    b.apply({ type: 'aim', angle: 30 });
    b.apply({ type: 'power', power: 60 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    for (let i = 0; i < 1500 && b.phase === 'flight'; i++) b.step();
  };
  it('1発目のあと同じ手番で狙いに戻り、2発目は必ず撃つ。2発目のあとは手番が終わる', () => {
    const { b, me } = begin('quick_gunner');
    const turn0 = b.turn;
    shoot(b);
    expect(b.phase).toBe('aiming');
    expect(b.activeId).toBe(me.id);
    expect(b.turn).toBe(turn0);
    expect(b.mustShoot).toBe(true);
    shoot(b);
    expect(b.phase).not.toBe('aiming');
  });
  it('ほかの銃士は1発で手番が終わる', () => {
    const { b } = begin('gambler');
    readySkill(b.tanks[0], 'bouncer');
    expect(b.apply({ type: 'weapon', weaponId: 'bouncer' })).toBe(true);
    shoot(b);
    expect(b.phase).not.toBe('aiming');
  });
});
