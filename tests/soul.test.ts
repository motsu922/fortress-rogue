import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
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
  it('特攻が当たった敵に魂の刻印。刻んだ本人の手番3回で消える（DECISIONS 480）', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    chargeInto(b, me, foe);
    expect(foe.soulMark).toEqual({ sourceId: me.id, turnsLeft: 3 });
    I(b).pulseEffects(me);
    I(b).pulseEffects(me);
    expect(foe.soulMark?.turnsLeft).toBe(1);
    I(b).pulseEffects(me);
    expect(foe.soulMark).toBeUndefined();
  });

  it('刻印のある敵が倒れると影の兵が立つ（最大HPの60%・味方の陣営）。仲間が倒しても立つ', () => {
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
    expect(sh[0].maxHp).toBe(Math.round(foe.maxHp * 0.6));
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

  it('影は同時に3体まで（4体目で古い影が消える）。自分の手番の終わりにだけ撃ち、回数では消えない（DECISIONS 480）', () => {
    const b = new Battle(setup(['abyss_knight', 'guardian'], ['orc_warrior', 'orc_warrior', 'orc_warrior', 'orc_warrior', 'orc_warrior']));
    const [me, ally, ...foes] = b.tanks;
    for (const f of foes.slice(0, 4)) {
      chargeInto(b, me, f);
      f.hp = 1;
      detonate(b, me.id, 'normal', f.x, f.y - 10, f.id);
    }
    const sh = b.turrets.filter((q) => q.kind === 'shadow');
    expect(sh).toHaveLength(3);
    const last = foes[4];
    last.x = sh[0].x + 100;
    const hp0 = last.hp;
    I(b).turretsAtTurnEnd(ally);
    expect(last.hp).toBe(hp0);
    expect(b.projectiles).toHaveLength(0);
    I(b).turretsAtTurnEnd(me);
    // 必中で当たる。元の敵の攻撃のわざとして当たる（DECISIONS 480）
    expect(last.hp).toBeLessThan(hp0);
    expect(sh[0].srcWeapon).toBe(b.shadowWeapon(TANKS.orc_warrior));
    for (let k = 0; k < 20; k++) I(b).turretsAtTurnEnd(me);
    expect(b.turrets.filter((q) => q.kind === 'shadow')).toHaveLength(3);
  });

  it('深淵の軍勢：影がいないときの号令は、そばに影の騎士を2体呼ぶ（DECISIONS 480）', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior']));
    const [me] = b.tanks;
    const w = b.weaponFor(me, 'abyss_call');
    expect(castValue(b, me, 'abyss')).toBeGreaterThan(0);
    expect(I(b).castSkill(me, w)).toBe(true);
    const sh = b.turrets.filter((q) => q.kind === 'shadow');
    expect(sh).toHaveLength(2);
    expect(sh.every((q) => q.src === 'shadow_guard' && q.ownerId === me.id && q.team === me.team)).toBe(true);
    expect(sh[0].maxHp).toBe(Math.round(me.maxHp * 0.3));
    expect(sh[0].turnsLeft).toBe(Infinity);
  });

  it('深淵の号令：影が撃ってから爆ぜ、周りの敵に闇のダメージ', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior', 'orc_warrior']));
    const [me, a, c] = b.tanks;
    const w = b.weaponFor(me, 'abyss_call');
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

  it('深淵の軍勢：号令の爆発で倒れた敵も影の兵になる（DECISIONS 480）', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior', 'orc_warrior']));
    const [me, a, c] = b.tanks;
    const w = b.weaponFor(me, 'abyss_call');
    chargeInto(b, me, a);
    a.hp = 1;
    detonate(b, me.id, 'normal', a.x, a.y - 10, a.id);
    const q = b.turrets[0];
    c.x = q.x + 20; c.y = q.y; c.alive = true; c.soulMark = undefined;
    c.hp = 1;
    expect(I(b).castSkill(me, w)).toBe(true);
    expect(c.alive).toBe(false);
    const sh = b.turrets.filter((x) => x.kind === 'shadow');
    expect(sh).toHaveLength(1);
    expect(sh[0].src).toBe('orc_warrior');
  });
});
