import { describe, expect, it } from 'vitest';
import { Battle, GATE } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';
import { GATE_METEOR, passGate } from '../src/physics/projectile';
import type { Projectile } from '../src/physics/projectile';

/** アストレア：星門（DECISIONS 380） */
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
function place(b: Battle, id: number, x: number) {
  const t = b.tanks[id];
  t.x = x;
  let y = b.terrain.firstSolidBelow(x, 0);
  while (y >= 0) {
    let thick = 0;
    while (thick < 24 && b.terrain.isSolid(x, y + thick)) thick++;
    if (thick >= 24) break;
    y = b.terrain.firstSolidBelow(x, y + thick);
  }
  t.y = y;
  t.grounded = true;
}
type Internal = { resolveImpact: (p: object, c: object) => void; pulseEffects: (t: TankState) => void };
const I = (b: Battle) => b as unknown as Internal;
let pid = 1;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number) {
  I(b).resolveImpact({ id: pid++, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
const proj = (ownerId: number, x: number, y: number): Projectile => ({ id: 1, ownerId, weaponId: 'normal', generation: 0, x, y, vx: 300, vy: -50, t: 0.5, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true });
/** 門を2つ開いて組にする */
function openPair(b: Battle, me: TankState, ax: number, bx: number) {
  const ay = b.terrain.firstSolidBelow(ax, 0);
  detonate(b, me.id, 'star_gate', ax, ay);
  const by = b.terrain.firstSolidBelow(bx, 0);
  detonate(b, me.id, 'normal', bx, by);
  return b.gates.find((g) => g.ownerId === me.id)!;
}

describe('アストレア：星門（DECISIONS 380）', () => {
  it('キット：星弾・星門・流星群', () => {
    expect(TANKS.star_princess.weapons).toEqual(['normal', 'star_gate', 'airstrike']);
  });

  it('星門の弾が着いた所に1つ目、次の弾が着いた所に2つ目が開いて組になる', () => {
    const b = new Battle(setup(['star_princess'], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 200); place(b, 1, 1100);
    detonate(b, me.id, 'star_gate', 500, b.terrain.firstSolidBelow(500, 0));
    expect(b.gates).toHaveLength(1);
    expect(me.gatePending).toBe(b.gates[0].id);
    expect(b.gateViews()).toHaveLength(0); // まだ組になっていない
    detonate(b, me.id, 'normal', 800, b.terrain.firstSolidBelow(800, 0));
    expect(me.gatePending).toBeUndefined();
    expect(b.gateViews()).toHaveLength(1);
    expect(b.gates[0].bx).toBeCloseTo(800, 0);
    expect(b.eventLog.some((e) => e.type === 'gate' && e.state === 'linked')).toBe(true);
  });

  it('門に入った弾は、もう一方の門から同じ向き・速さで出る。本人の弾は流星になる', () => {
    const gates = [{ id: 7, ownerId: 0, ax: 100, ay: 100, bx: 600, by: 50, r: GATE.radius }];
    const p = proj(0, 105, 102);
    expect(passGate(p, gates, 105, 102)).toBe(true);
    expect(p.x).toBeCloseTo(605);
    expect(p.y).toBeCloseTo(52);
    expect(p.vx).toBe(300);
    expect(p.vy).toBe(-50);
    expect(p.meteorized).toBe(true);
    expect(p.warhead.damage).toBe(Math.round(WEAPONS.normal.warhead.damage * GATE_METEOR.damage));
    // 出た門の中では入り直さない
    expect(passGate(p, gates, 606, 52)).toBe(false);
    // 敵の弾も通れるが、流星にはならない
    const e = proj(1, 100, 100);
    expect(passGate(e, gates, 100, 100)).toBe(true);
    expect(e.meteorized).toBeFalsy();
    expect(e.warhead.damage).toBe(WEAPONS.normal.warhead.damage);
  });

  it('門に入ったユニット（敵も）は、もう一方の門から出る。ボスは通れない', () => {
    const b = new Battle(setup(['star_princess'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    place(b, 0, 200); place(b, 1, 1100);
    const g = openPair(b, me, 500, 900);
    const h = b.defOf(foe).hitbox.h;
    foe.x = g.ax;
    foe.y = g.ay + h / 2;
    foe.grounded = false;
    b.step();
    expect(Math.abs(foe.x - g.bx!)).toBeLessThan(GATE.radius);
    expect(b.eventLog.some((e) => e.type === 'gate' && e.state === 'pass' && e.unitId === foe.id)).toBe(true);
    // ボス
    const b2 = new Battle(setup(['star_princess'], ['golem']));
    expect(b2.defOf(b2.tanks[1]).boss).toBeTruthy();
    const g2 = openPair(b2, b2.tanks[0], 500, 900);
    const boss = b2.tanks[1];
    boss.x = g2.ax;
    boss.y = g2.ay + b2.defOf(boss).hitbox.h / 2;
    b2.step();
    expect(Math.abs(boss.x - g2.ax)).toBeLessThan(GATE.radius);
  });

  it('門は開いた本人の手番3回で閉じる。新しく開くと前の組は閉じる（1組だけ）', () => {
    const b = new Battle(setup(['star_princess'], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 200); place(b, 1, 1100);
    const g = openPair(b, me, 500, 900);
    for (let i = 0; i < GATE.turns - 1; i++) I(b).pulseEffects(me);
    expect(b.gates).toContain(g);
    I(b).pulseEffects(b.tanks[1]); // 敵の手番では減らない
    expect(b.gates).toContain(g);
    I(b).pulseEffects(me);
    expect(b.gates).toHaveLength(0);
    openPair(b, me, 500, 900);
    detonate(b, me.id, 'star_gate', 300, b.terrain.firstSolidBelow(300, 0));
    expect(b.gates).toHaveLength(1);
    expect(b.gates[0].bx).toBeUndefined();
  });

  it('1ターンでつながる：星門の弾が着いたら手番は終わらず、同じ手番の次の弾で2つ目が開く（DECISIONS 382）', () => {
    const b = new Battle(setup(['star_princess'], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 300); place(b, 1, 1100);
    for (const o of b.tanks) o.nextTime = o.id === me.id ? -1000 : 10_000;
    (b as unknown as { activeId: number; startTurn: (f: boolean) => void }).activeId = -1;
    (b as unknown as { startTurn: (f: boolean) => void }).startTurn(false);
    expect(b.activeId).toBe(me.id);
    readySkill(me, 'star_gate');
    const shoot = (w: WeaponId, angle: number, power: number) => {
      b.apply({ type: 'weapon', weaponId: w });
      b.apply({ type: 'face', facing: 1 });
      b.apply({ type: 'aim', angle });
      b.apply({ type: 'power', power });
      expect(b.apply({ type: 'fire' })).toBe(true);
      for (let i = 0; i < 1200 && b.phase === 'flight'; i++) b.step();
    };
    const turn0 = b.turn;
    const seq0 = b.resumeSeq;
    shoot('star_gate', 45, 35);
    expect(b.gates).toHaveLength(1);
    expect(b.phase).toBe('aiming');
    expect(b.activeId).toBe(me.id);
    expect(b.turn).toBe(turn0);
    expect(b.resumeSeq).toBe(seq0 + 1);
    shoot('normal', 45, 75);
    expect(b.gateViews()).toHaveLength(1);
    // 2発目のあとは手番が終わる
    expect(b.phase).not.toBe('aiming');
  });

  it('2発目は必ず撃つ：手番を終える命令はいまの狙いで撃つ（DECISIONS 383）', () => {
    const b = new Battle(setup(['star_princess'], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 300); place(b, 1, 1100);
    for (const o of b.tanks) o.nextTime = o.id === me.id ? -1000 : 10_000;
    (b as unknown as { activeId: number }).activeId = -1;
    (b as unknown as { startTurn: (f: boolean) => void }).startTurn(false);
    readySkill(me, 'star_gate');
    expect(b.apply({ type: 'weapon', weaponId: 'star_gate' })).toBe(true);
    b.apply({ type: 'face', facing: 1 });
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 35 });
    b.apply({ type: 'fire' });
    for (let i = 0; i < 1200 && b.phase === 'flight'; i++) b.step();
    expect(b.phase).toBe('aiming');
    expect(b.mustShoot).toBe(true);
    // 門の弾は選べない（クールダウン中）。撃てる弾に持ち替わっている
    expect(me.weaponId).not.toBe('star_gate');
    expect(b.apply({ type: 'weapon', weaponId: 'star_gate' })).toBe(false);
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 75 });
    expect(b.apply({ type: 'endTurn' })).toBe(true);
    expect(b.phase).toBe('flight');
    expect(b.mustShoot).toBe(false);
    for (let i = 0; i < 1200 && b.phase === 'flight'; i++) b.step();
    expect(b.gateViews()).toHaveLength(1);
  });

  it('本人が倒れると門は閉じる', () => {
    const b = new Battle(setup(['star_princess'], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 200); place(b, 1, 1100);
    openPair(b, me, 500, 900);
    (b as unknown as { destroy: (t: TankState, c: string) => void }).destroy(me, 'hp');
    expect(b.gates).toHaveLength(0);
  });
});
