import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill, waitForSkill } from './skillSetup';
import { FIXED_DT, POWER_MAX, POWER_MIN } from '../src/data/balance';
import { scaleWeaponArea } from '../src/data/weapons';
import { breathCone, breathContact, breathFront } from '../src/physics/breath';
import { simulateShot, spawnShot } from '../src/combat/shot';

function setup() {
  return new Battle({
    mode: 'vsAi', stageId: 'highland', seed: 13, playerFirst: true, units: [
      { tankId: 'glen', team: 0, controller: 'human', name: 'グレン' },
      { tankId: 'crimson_sword', team: 0, controller: 'human', name: '味方' },
      { tankId: 'storm', team: 1, controller: 'human', name: '奥' },
      { tankId: 'storm', team: 1, controller: 'human', name: '手前' },
      { tankId: 'storm', team: 1, controller: 'human', name: '背後' },
    ],
  });
}

describe('グレンの竜炎の咆哮', () => {
  it('カイエンの衝撃波は従来どおり。グレンの範囲強化は扇の角度を広げる', () => {
    const b = setup();
    const w = b.weaponFor(b.tanks[0], 'flame_wave');
    const other = b.weaponFor(b.tanks[1], 'flame_wave');
    expect(other.breath).toBeUndefined();
    expect(other.warhead.blastRadius).toBeGreaterThan(0);
    expect(w.warhead.blastRadius).toBe(0);
    expect(scaleWeaponArea(w, 1.25, 1).breath!.halfDeg).toBeCloseTo(18.75);
  });

  it('上辺・下辺に体の一部だけが触れる敵、先端の円弧、背後と射程外を区別する', () => {
    const b = setup(), spec = b.weaponFor(b.tanks[0], 'flame_wave').breath!;
    const c = breathCone(spec, 0, 0, 0, POWER_MAX, 1);
    const hit = (x: number, y: number) => breathContact(c, { x, y, w: 20, h: 10 });
    expect(c.half).toBeCloseTo(Math.PI / 12);
    expect(c.reach).toBe(450);
    expect(spec.minRange).toBe(110);
    expect(hit(100, -29)).toBeDefined();
    expect(hit(100, 39)).toBeDefined();
    expect(hit(100, -30)).toBeUndefined();
    expect(hit(100, 40)).toBeUndefined();
    expect(hit(460, 0)).toBeDefined();
    expect(hit(460, -1)).toBeUndefined();
    expect(hit(490, 0)).toBeUndefined(); // 旧最大射程では届いた敵
    expect(hit(-11, 0)).toBeUndefined();
    expect(breathFront(c, spec.duration * .5)).toBeCloseTo(c.reach / 2);
    expect(breathCone(spec, 0, 0, 0, POWER_MIN, 1).reach).toBe(spec.minRange);
  });

  it('左斜め上と右斜め下でも、風や地形で曲がらず引いた長さで届く敵が変わる', () => {
    const b = setup(), w = b.weaponFor(b.tanks[0], 'flame_wave');
    const env = b.env();
    env.wind = 9;
    env.terrain.cells.fill(1);
    const [me, ally, far, close, behind] = env.tanks;
    Object.assign(me, { x: 500, y: 300 });
    Object.assign(ally, { x: 452, y: 265 });
    Object.assign(close, { x: 430, y: 240 });
    Object.assign(far, { x: 300, y: 100 });
    Object.assign(behind, { x: 680, y: 480 });
    const targets = (angle: number, power: number, facing: -1 | 1) =>
      simulateShot(env, spawnShot(w, 500, 300, angle, power, facing, 0, 1, () => 1)).impacts.map(h => h.tankId);
    expect(targets(45, POWER_MAX, -1)).toEqual([close.id, far.id]);
    expect(targets(45, POWER_MIN, -1)).toEqual([close.id]);
    expect(targets(-45, POWER_MAX, 1)).toEqual([behind.id]);
    expect(targets(90, POWER_MAX, -1)).toEqual([]);
  });

  it('実際の戦闘でも、手前から奥に各1回ずつ予測と同じ時刻に当たる。味方と背後は無傷', () => {
    const b = setup(), y = 330;
    b.terrain.cells.fill(0);
    b.terrain.cells.fill(1, y * b.terrain.width);
    b.tanks.forEach((t, i) => Object.assign(t, { x: [200, 280, 620, 360, 90][i], y, slope: 0, grounded: true }));
    b.zones.push({ kind: 'fire', ownerId: 0, id: 300, team: 0, x: 200, y, radius: 40, turnsLeft: 3, amount: 0 });
    readySkill(b.tanks[0], 'flame_wave');
    expect(b.apply({ type: 'weapon', weaponId: 'flame_wave' })).toBe(true);
    b.apply({ type: 'aim', angle: 0 });
    b.apply({ type: 'face', facing: 1 });
    b.apply({ type: 'power', power: 100 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    const trace = simulateShot(b.env(), b.projectiles);
    expect(trace.impacts.map(i => i.tankId)).toEqual([3, 2]);
    const start = b.tick;
    for (let i = 0; i < 200 && b.projectiles.length; i++) b.step();
    const damage = b.eventLog.filter(e => e.type === 'damage');
    expect(damage.map(e => e.unitId)).toEqual([3, 2]);
    damage.forEach((e, i) => {
      expect(e.hitType).toBe('direct');
      expect(Math.abs((e.tick - start) * FIXED_DT - trace.impacts[i].time)).toBeLessThanOrEqual(FIXED_DT + 1e-8);
    });
    expect(b.terrain.destroyedTotal).toBe(0);
    expect(b.projectiles).toHaveLength(0);
  });

  it('通常戦闘でも同時行動でも、同じ入力で再現できる', () => {
    for (const realtime of [false, true]) {
      const initial = { ...setup().record().setup, realtime };
      const b = new Battle(initial);
      waitForSkill(b, 'fire_field', 0);
      expect(b.apply({ type: 'weapon', weaponId: 'fire_field' }, 0)).toBe(true);
      expect(b.apply({ type: 'fire' }, 0)).toBe(true);
      for (let i = 0; i < 500 && b.projectiles.length; i++) b.step();
      waitForSkill(b, 'flame_wave', 0);
      expect(b.apply({ type: 'weapon', weaponId: 'flame_wave' }, 0)).toBe(true);
      b.apply({ type: 'aim', angle: 10 }, 0);
      expect(b.apply({ type: 'fire' }, 0)).toBe(true);
      expect(b.projectiles[0].breath).toBeDefined();
      for (let i = 0; i < 100 && b.projectiles.length; i++) b.step();
      const replay = Battle.replay(initial, b.commandLog, b.tick);
      expect(replay.stateHash()).toBe(b.stateHash());
      expect(replay.eventLog).toEqual(b.eventLog);
    }
  });
});
