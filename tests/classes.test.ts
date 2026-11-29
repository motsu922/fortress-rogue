import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { newSave } from '../src/meta/collection';
import { battleXp, canRaise, giveXp, heroLevel, raiseSkill, resetSkills, skillPointsLeft, xpForLevel } from '../src/meta/progression';

const run = (b: Battle, sec: number) => {
  for (let i = 0; i < sec / FIXED_DT; i++) b.step();
};
const setup = (units: BattleSetup['units'], realtime = false): BattleSetup => ({ seed: 5, stageId: 'fortress', mode: 'practice', realtime, units });
const flat = (b: Battle, x0: number, x1: number, y: number) => {
  for (let x = x0; x < x1; x++) {
    for (let yy = y; yy < y + 30; yy++) b.terrain.set(x, yy, 2);
    for (let yy = 0; yy < y; yy++) b.terrain.set(x, yy, 0);
  }
};
const stand = (b: Battle, id: number, x: number, y: number) => {
  const t = b.tanks[id];
  t.x = x;
  t.y = y;
  t.grounded = true;
  t.vy = 0;
  t.vx = 0;
};

describe('職業の個性', () => {
  it('魔法使い：火力と地形破壊が高く、歩ける距離は短い。固有スキルは隕石', () => {
    const m = TANKS.vulcan;
    expect(m.firepower).toBeGreaterThan(1.1);
    expect(m.craterMult).toBeGreaterThan(1.3);
    expect(m.moveRange).toBeLessThan(TANKS.storm.moveRange / 2);
    expect(m.signature).toBe('meteor');
  });

  it('銃士：銃弾はほぼ真っ直ぐ飛び、風の影響を受けない', () => {
    const b = new Battle(setup([{ tankId: 'phantom_mirage', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    const env = (wind: number) => ({ terrain: b.terrain, tanks: [], wind });
    const shot = () => {
      let n = 1;
      return spawnShot(WEAPONS.bullet, 100, 100, 0, 100, 1, 0, 1, () => n++);
    };
    const calm = simulateShot(env(0), shot(), true).paths[0];
    const windy = simulateShot(env(10), shot(), true).paths[0];
    expect(calm).toEqual(windy);
    // 400px 進んでも落ちるのはわずか
    const at = calm.find((p) => p.x >= 500)!;
    expect(Math.abs(at.y - 100)).toBeLessThan(12);
    expect(TANKS.phantom_mirage.weapons).toEqual(['bullet', 'bullet_pierce', 'rail']);
  });

  it('弓使い：拡散矢は大きな的に何本も当たる（多段ヒット）。歩ける距離が長い', () => {
    expect(TANKS.storm.signature).toBe('split');
    expect(TANKS.storm.moveRange).toBeGreaterThanOrEqual(150);
    expect(WEAPONS.split.split!.count).toBeGreaterThanOrEqual(5);
  });

  it('錬金術師：浮島生成の瓶は放物線の頂点で弾け、空中に足場ができる', () => {
    const b = new Battle(setup([{ tankId: 'vulcan_titan', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    for (let i = 0; i < 2000 && b.activeId !== 0; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    const me = b.tanks[0];
    b.apply({ type: 'weapon', weaponId: 'island' });
    b.apply({ type: 'aim', angle: 60 });
    b.apply({ type: 'power', power: 60 });
    b.apply({ type: 'fire' });
    run(b, 6);
    const ev = b.eventLog.find((e) => e.type === 'island');
    expect(ev).toBeDefined();
    if (ev?.type !== 'island') return;
    expect(ev.cells).toBeGreaterThan(50);
    expect(ev.y).toBeLessThan(me.y - 40); // 空中
    expect(b.terrain.isSolid(Math.round(ev.x), Math.round(ev.y) + 1)).toBe(true);
    // 足場の下は空いている
    expect(b.terrain.isSolid(Math.round(ev.x), Math.round(ev.y) + 30)).toBe(false);
  });

  it('騎士：盾を構えている間、近くの仲間への攻撃を肩代わりする', () => {
    const b = new Battle(setup([
      { tankId: 'guardian', team: 0, controller: 'human', name: 'K' },
      { tankId: 'storm', team: 0, controller: 'human', name: 'A' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
    ]));
    flat(b, 200, 700, 300);
    stand(b, 0, 300, 300);
    stand(b, 1, 360, 300);
    stand(b, 2, 600, 300);
    const [k, ally, foe] = b.tanks;
    k.guarding = 1;
    const hpK = k.hp;
    const hpA = ally.hp;
    (b as unknown as { resolveImpact(p: unknown, c: unknown): void }).resolveImpact(
      { id: 1, ownerId: foe.id, weaponId: 'normal', generation: 0, warhead: WEAPONS.normal.warhead, x: ally.x, y: ally.y - 10 },
      { kind: 'tank', x: ally.x, y: ally.y - 10, tankId: ally.id },
    );
    expect(ally.hp).toBe(hpA);
    expect(k.hp).toBeLessThan(hpK);
    expect(b.eventLog.some((e) => e.type === 'intercept')).toBe(true);
  });

  it('盗賊：闇討ちは特攻と同じく体当たりし、着地すると次の自分の手番まで攻撃を受けない', () => {
    const b = new Battle(setup([{ tankId: 'phantom', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    for (let i = 0; i < 2000 && b.activeId !== 0; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    flat(b, 200, 800, 300);
    stand(b, 0, 300, 300);
    stand(b, 1, 370, 300);
    const [me, foe] = b.tanks;
    me.facing = 1;
    const hp0 = foe.hp;
    b.apply({ type: 'weapon', weaponId: 'ambush' });
    b.apply({ type: 'aim', angle: 20 });
    b.apply({ type: 'power', power: 60 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    run(b, 3);
    expect(foe.hp).toBeLessThan(hp0);
    expect(me.hidden).toBe(1);
    expect(b.hitFor(foe, me, me.x, me.y - 10, me.id, WEAPONS.normal.warhead)).toBeNull();
    // 闇討ちは1手番に1回。隠れている間に刺すと姿を現す
    b.apply({ type: 'weapon', weaponId: 'ambush' });
    expect(b.apply({ type: 'fire' })).toBe(false);
    b.apply({ type: 'weapon', weaponId: 'stab' });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(me.hidden).toBe(0);
    expect(b.eventLog.some((e) => e.type === 'hide' && e.reveal)).toBe(true);
  });

  it('聖職者：回復と、中くらいの威力の広い範囲攻撃（聖光）', () => {
    expect(TANKS.medic.weapons).toEqual(['normal', 'repair', 'holy']);
    const h = WEAPONS.holy.warhead;
    expect(h.blastRadius).toBeGreaterThan(WEAPONS.normal.warhead.blastRadius * 1.8);
    expect(h.damage).toBeLessThan(WEAPONS.normal.warhead.damage);
  });

  it('スキルレベルで威力が上がる', () => {
    const mk = (lv: number) =>
      new Battle(setup([{ tankId: 'vulcan', team: 0, controller: 'human', name: 'P', skillLevels: { normal: lv } }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    const a = mk(1);
    const c = mk(5);
    const hit = (b: Battle) => b.hitFor(b.tanks[0], b.tanks[1], b.tanks[1].x, b.tanks[1].y - 10, 1, WEAPONS.normal.warhead, 'normal')!.damage;
    expect(hit(c)).toBeGreaterThan(hit(a) * 1.25);
  });
});

describe('成長（レベル・覚醒・スキルポイント）', () => {
  it('経験値でレベルが上がり、レベルと覚醒でスキルポイントを得て、好きなわざに振れる', () => {
    const s = newSave();
    s.tanks.vulcan = 1;
    expect(heroLevel(s, 'vulcan')).toBe(1);
    expect(skillPointsLeft(s, 'vulcan')).toBe(0);
    expect(canRaise(s, 'vulcan', 'meteor')).toBe(false);
    const up = giveXp(s, 'vulcan', xpForLevel(4));
    expect(up).toEqual({ from: 1, to: 4 });
    expect(skillPointsLeft(s, 'vulcan')).toBe(3);
    s.tanks.vulcan = 3; // 覚醒2段（限界突破+2）
    expect(skillPointsLeft(s, 'vulcan')).toBe(3 + 4);
    for (let i = 0; i < 4; i++) expect(raiseSkill(s, 'vulcan', 'meteor')).toBe(true);
    expect(raiseSkill(s, 'vulcan', 'meteor')).toBe(false); // 上限5
    expect(s.heroes?.vulcan?.skills.meteor).toBe(5);
    expect(raiseSkill(s, 'vulcan', 'storm' as never)).toBe(false); // 持っていないわざ
    resetSkills(s, 'vulcan');
    expect(skillPointsLeft(s, 'vulcan')).toBe(7);
    expect(battleXp(true, 2)).toBeGreaterThan(battleXp(false, 0));
  });
});
