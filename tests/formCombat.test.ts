import { describe, it, expect } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import { HAIL, WEAPONS } from '../src/data/weapons';
import { FIXED_DT } from '../src/data/balance';
import { planSwordStep, isSwordUnit } from '../src/ai/swordAi';
import { castValue, ShotSearch } from '../src/ai/ai';

function floor(hero: 'setsuna' | 'glen', stars = 0) {
  const b = new Battle({ mode: 'vsAi', stageId: 'highland', seed: 13, playerFirst: true, units: [
    { tankId: hero, team: 0, controller: 'human', name: hero, stars },
    { tankId: 'storm', team: 1, controller: 'human', name: '味方' },
    { tankId: 'storm', team: 1, controller: 'human', name: '左' },
    { tankId: 'storm', team: 1, controller: 'human', name: '右' },
    { tankId: 'storm', team: 1, controller: 'human', name: '外' },
  ] });
  expect(b.activeId).toBe(0);
  // 初手を検証対象に固定してから、射線上の1人を味方にする。
  b.tanks[1].team = 0;
  b.terrain.cells.fill(0);
  b.terrain.cells.fill(1, 330 * b.terrain.width);
  b.tanks.forEach((t, i) => Object.assign(t, { x: [420, 452, 320, 514, 740][i], y: 330, slope: 0, grounded: true }));
  b.apply({ type: 'weapon', weaponId: 'normal' });
  b.apply({ type: 'face', facing: 1 });
  return b;
}
function transform(b: Battle) {
  const t = b.tanks[0], form = b.defOf(t).fieldForm!;
  b.zones.push({ kind: form.element, ownerId: 0, id: 300, team: 0, x: t.x, y: t.y - 8, radius: 42, turnsLeft: 3, amount: 0 });
}

describe('変身技の足元判定', () => {
  for (const hero of ['glen', 'setsuna'] as const) it(hero + 'は場の中でだけ選択・発動できる', () => {
    const b = floor(hero), me = b.tanks[0], id = b.defOf(me).weapons[2];
    readySkill(me, id);
    expect(b.usable(me, id)).toBe(false);
    expect(b.apply({ type: 'weapon', weaponId: id })).toBe(false);
    const search = new ShotSearch(b, me.id, 'hard', b.aiRng, [id]);
    search.run(100);
    expect(search.result).toBeFalsy();
    transform(b);
    const zone = b.zones[0];
    zone.team = 1;
    if (hero === 'setsuna') zone.kind = 'frost';
    expect(b.usable(me, id)).toBe(true);
    expect(b.apply({ type: 'weapon', weaponId: id })).toBe(true);
    me.x += zone.radius + 1;
    expect(b.apply({ type: 'fire' })).toBe(false);
    expect(b.turnCdLeft(me, id)).toBe(0);
    expect(b.actionUsed(me)).toBe(false);
    me.x = zone.x;
    zone.turnsLeft = 0;
    expect(b.apply({ type: 'fire' })).toBe(false);
    zone.turnsLeft = 1;
    expect(b.apply({ type: 'fire' })).toBe(true);
  });
});

describe('変身時の1枠目', () => {
  it('場を出入りすると通常攻撃だけが切り替わる。赤星は移動技の進化になる', () => {
    for (const hero of ['glen', 'setsuna'] as const) {
      const b = floor(hero, 8), me = b.tanks[0];
      const before = b.weaponOf(me), field = b.weaponFor(me, b.defOf(me).weapons[1]);
      expect(isSwordUnit(b, me)).toBe(false);
      transform(b);
      expect(isSwordUnit(b, me)).toBe(true);
      const alt = b.weaponOf(me);
      expect(alt.id).toBe('normal');
      if (hero === 'glen') expect(alt.leap?.ward).toBe(.6);
      else expect(alt.melee!.damage).toBeGreaterThan(WEAPONS.iai.melee!.damage);
      expect(b.weaponFor(me, field.id)).toBe(field);
      b.zones.length = 0;
      expect(b.weaponOf(me)).toBe(before);
    }
  });
  it('白狼は6体分を斬り抜ける。氷を出た先の敵にも変身倍率。仲間と後ろは無傷', () => {
    const b = floor('setsuna'), [me, friend, left, right, far] = b.tanks;
    transform(b);
    const dist = 6 * b.defOf(me).hitbox.h;
    right.x = me.x + dist * .65;
    far.x = me.x + dist;
    left.x = me.x - 350;
    me.turnCd = { blizzard: 1 };
    expect(planSwordStep(b, 0, 'hard', b.aiRng)).toMatchObject({ kind: 'leap', weaponId: 'normal', facing: 1 });
    const dmg = Math.round(b.firepowerOf(me) * WEAPONS.iai.melee!.damage * b.defOf(right).armor);
    b.apply({ type: 'aim', angle: 0 });
    b.apply({ type: 'power', power: 5 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(me.x).toBeCloseTo(420 + dist);
    expect(b.fieldFormOf(me)).toBeUndefined();
    expect(right.maxHp - right.hp).toBe(dmg);
    expect(far.maxHp - far.hp).toBe(dmg);
    expect(left.hp).toBe(left.maxHp);
    expect(friend.hp).toBe(friend.maxHp);
    expect(b.projectiles).toHaveLength(0);
    expect(b.weaponFor(me, 'normal').iaiBodies).toBeUndefined();
  });
  it('火竜はガルドの跳躍で体当たりし、場外に着地しても地面を割る', () => {
    const b = floor('glen'), [me, , , right] = b.tanks;
    transform(b);
    expect(b.weaponOf(me).leap).toEqual(WEAPONS.dragon_leap.leap);
    expect(planSwordStep(b, 0, 'hard', b.aiRng)).toMatchObject({ kind: 'leap', weaponId: 'normal' });
    b.apply({ type: 'aim', angle: 14 });
    b.apply({ type: 'power', power: 100 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    b.zones.length = 0;
    expect(b.fieldFormOf(me)?.element).toBe('fire');
    for (let i = 0; i < 400 && me.charging; i++) b.step();
    expect(right.hp).toBeLessThan(right.maxHp);
    expect(b.terrain.destroyedTotal).toBeGreaterThan(0);
    expect(b.fieldFormOf(me)).toBeUndefined();
    expect(b.weaponFor(me, 'normal').leap).toBeUndefined();
  });
});

describe('セツナの雪嵐の遠吠え', () => {
  it('自分の周囲だけに3波。範囲の外と味方は無傷で、吹雪を1つ残す', () => {
    const b = floor('setsuna'), [me, friend, left, right, far] = b.tanks;
    const radius = Math.round(HAIL.radius * 1.25);
    expect(b.weaponFor(me, 'blizzard').warhead.zone?.radius).toBe(radius);
    left.x = me.x - radius;
    far.x = me.x + radius + 1;
    expect(b.hailTargets(me)).toEqual([left, right]);
    expect(castValue(b, me, 'hail')).toBe(0);
    transform(b);
    expect(castValue(b, me, 'hail')).toBeGreaterThan(0);
    readySkill(me, 'blizzard');
    const search = new ShotSearch(b, me.id, 'hard', b.aiRng, ['blizzard']);
    search.run(100);
    expect(search.result?.weaponId).toBe('blizzard');
    b.apply({ type: 'weapon', weaponId: 'blizzard' });
    b.apply({ type: 'aim', angle: 89 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.projectiles).toHaveLength(0);
    const interval = Math.round(HAIL.interval / FIXED_DT);
    for (let k = 0; k < HAIL.waves; k++) {
      const hp = right.hp;
      for (let i = 1; i < interval; i++) b.step();
      expect(right.hp).toBe(hp);
      expect(b.zones).toHaveLength(1);
      b.step();
      expect(right.hp).toBeLessThan(hp);
    }
    expect(b.hailSeconds).toBeNull();
    expect(b.eventLog.filter(e => e.type === 'damage').map(e => e.unitId)).toEqual([2, 3, 2, 3, 2, 3]);
    for (const o of [me, friend, far]) expect(o.hp).toBe(o.maxHp);
    expect(b.zones).toHaveLength(2);
    expect(b.zones[1]).toMatchObject({ x: me.x, y: me.y - 8, kind: 'frost', radius, turnsLeft: 2 });
    expect(b.fieldFormOf(me)?.element).toBe('ice');
  });
  it('赤星の吹雪の拡大・延長を引き継ぎ、同時行動でも再生できる', () => {
    const initial = { ...floor('setsuna', 12).record().setup, realtime: true };
    const b = new Battle(initial);
    expect(b.apply({ type: 'weapon', weaponId: 'frozen_ground' }, 0)).toBe(true);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    expect(b.apply({ type: 'weapon', weaponId: 'blizzard' }, 0)).toBe(true);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    for (let i = 0; i < 200 && b.hailSeconds !== null; i++) b.step();
    const frost = b.zones.find(z => z.kind === 'frost')!;
    expect(frost.radius).toBeGreaterThan(HAIL.radius);
    expect(frost.turnsLeft).toBe(3);
    const replay = Battle.replay(initial, b.commandLog, b.tick);
    expect(replay.stateHash()).toBe(b.stateHash());
    expect(replay.zones).toEqual(b.zones);
  });
});
