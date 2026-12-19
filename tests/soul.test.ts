import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponDef, WeaponId } from '../src/data/weapons';
import { castValue } from '../src/ai/ai';

/** ヴァルゼス：魂の刻印・影の兵・深淵の号令（DECISIONS 377） */
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Internal = {
  resolveImpact: (p: object, c: object) => void;
  chargeContact: (t: TankState) => void;
  castSkill: (t: TankState, w: WeaponDef) => boolean;
  destroy: (t: TankState, cause: 'hp' | 'fall') => void;
  turretsAtTurnEnd: (t: TankState) => void;
  pulseEffects: (t: TankState) => void;
};
const I = (b: Battle) => b as unknown as Internal;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number, tankId?: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    tankId !== undefined ? { kind: 'tank', x, y, tankId } : { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
/** 特攻を敵に当てる */
function chargeInto(b: Battle, me: TankState, foe: TankState) {
  me.x = foe.x; me.y = foe.y; me.grounded = false;
  me.charging = []; me.chargeWeapon = 'leap';
  I(b).chargeContact(me);
}

describe('ヴァルゼス（魂喰らい）', () => {
  it('特攻が当たった敵に魂の刻印。刻んだ本人の手番2回で消える', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    chargeInto(b, me, foe);
    expect(foe.soulMark).toEqual({ sourceId: me.id, turnsLeft: 2 });
    I(b).pulseEffects(me);
    expect(foe.soulMark?.turnsLeft).toBe(1);
    I(b).pulseEffects(me);
    expect(foe.soulMark).toBeUndefined();
  });

  it('刻印のある敵が倒れると影の兵が立つ（最大HPの30%・味方の陣営）。仲間が倒しても立つ', () => {
    const b = new Battle(setup(['abyss_knight', 'guardian'], ['orc_warrior', 'orc_warrior']));
    const [me, ally, foe] = b.tanks;
    chargeInto(b, me, foe);
    foe.hp = 5;
    detonate(b, ally.id, 'normal', foe.x, foe.y - 10, foe.id);
    expect(foe.alive).toBe(false);
    const sh = b.turrets.filter((q) => q.kind === 'shadow');
    expect(sh).toHaveLength(1);
    expect(sh[0].ownerId).toBe(me.id);
    expect(sh[0].team).toBe(me.team);
    expect(sh[0].maxHp).toBe(Math.round(foe.maxHp * 0.3));
    expect(sh[0].src).toBe('orc_warrior');
  });

  it('落ちて倒れた敵・刻印の無い敵・ボスは影にならない', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior', 'orc_warrior']));
    const [me, a, c] = b.tanks;
    chargeInto(b, me, a);
    I(b).destroy(a, 'fall');
    c.hp = 5;
    detonate(b, me.id, 'normal', c.x, c.y - 10, c.id);
    expect(b.turrets).toHaveLength(0);
    const b2 = new Battle(setup(['abyss_knight'], ['dragon']));
    const [m2, boss] = b2.tanks;
    chargeInto(b2, m2, boss);
    expect(boss.soulMark).toBeUndefined();
  });

  it('影は同時に2体まで（3体目で古い影が消える）。自分の手番の終わりにだけ撃ち、4回で消える（DECISIONS 480）', () => {
    const b = new Battle(setup(['abyss_knight', 'guardian'], ['orc_warrior', 'orc_warrior', 'orc_warrior', 'orc_warrior']));
    const [me, ally, ...foes] = b.tanks;
    for (const f of foes.slice(0, 3)) {
      chargeInto(b, me, f);
      f.hp = 1;
      detonate(b, me.id, 'normal', f.x, f.y - 10, f.id);
    }
    const sh = b.turrets.filter((q) => q.kind === 'shadow');
    expect(sh).toHaveLength(2);
    const last = foes[3];
    last.x = sh[0].x + 100;
    const hp0 = last.hp;
    I(b).turretsAtTurnEnd(ally);
    expect(last.hp).toBe(hp0);
    I(b).turretsAtTurnEnd(me);
    expect(last.hp).toBeLessThan(hp0);
    for (let k = 0; k < 2; k++) I(b).turretsAtTurnEnd(me);
    expect(b.turrets.filter((q) => q.kind === 'shadow')).toHaveLength(2);
    I(b).turretsAtTurnEnd(me);
    expect(b.turrets).toHaveLength(0);
  });

  it('深淵の号令：影が撃ってから爆ぜ、周りの敵に闇のダメージ。影がいないと使えない', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior', 'orc_warrior']));
    const [me, a, c] = b.tanks;
    const w = b.weaponFor(me, 'abyss_call');
    expect(I(b).castSkill(me, w)).toBe(false);
    expect(castValue(b, me, 'abyss')).toBe(0);
    chargeInto(b, me, a);
    a.hp = 1;
    detonate(b, me.id, 'normal', a.x, a.y - 10, a.id);
    const q = b.turrets[0];
    c.x = q.x + 30; c.y = q.y; c.alive = true;
    const hp0 = c.hp;
    expect(castValue(b, me, 'abyss')).toBeGreaterThan(0);
    expect(I(b).castSkill(me, w)).toBe(true);
    expect(b.turrets).toHaveLength(0);
    expect(hp0 - c.hp).toBeGreaterThan(q.damage);
  });
});
