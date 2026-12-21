import { describe, expect, it } from 'vitest';
import { Battle, NIGHT } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { dropToGround } from '../src/physics/tankBody';

function setup(caster: TankId) {
  const units = [
    { tankId: caster, team: 0, controller: 'human' as const, name: 'C' },
    { tankId: 'guardian' as TankId, team: 0, controller: 'human' as const, name: 'A' },
    { tankId: 'orc_warrior' as TankId, team: 1, controller: 'dummy' as const, name: 'E1' },
    { tankId: 'goblin_archer' as TankId, team: 1, controller: 'dummy' as const, name: 'E2' },
  ];
  const b = new Battle({ seed: 5, stageId: 'meadow', mode: 'vsAi', units });
  [70, 110, 330, 380].forEach((x, i) => {
    b.tanks[i].x = x;
    b.tanks[i].y = 0;
    dropToGround(b.tanks[i], b.terrain);
  });
  b.activeId = 0;
  b.phase = 'aiming';
  return b;
}
const cast = (b: Battle, wid: 'moon_night' | 'storm_cloud' | 'sanctuary') => {
  readySkill(b.tanks[0], wid);
  expect(b.apply({ type: 'weapon', weaponId: wid })).toBe(true);
  expect(b.apply({ type: 'fire' })).toBe(true);
};

describe('押すだけの固有スキル（2ターン続く場。DECISIONS 161）', () => {
  it('月影の魔女・蒼雷の竜騎士・天翼の聖騎士が持つ。狙わない（弾を撃たない）', () => {
    expect(TANKS.moon_witch.weapons).toContain('moon_night');
    expect(TANKS.storm_dragoon.weapons).toContain('storm_cloud');
    expect(TANKS.seraph_knight.weapons).toContain('sanctuary');
    for (const w of ['moon_night', 'storm_cloud', 'sanctuary'] as const) expect(WEAPONS[w].instant?.turns).toBe(2);
  });

  it('雷雲：押すとすぐ敵2体に雷が落ち、場が置かれる。弾は飛ばず、手番が終わる。クールダウンが付く', () => {
    const b = setup('storm_dragoon');
    cast(b, 'storm_cloud');
    expect(b.projectiles.length).toBe(0);
    expect(b.fields.map((f) => f.kind)).toEqual(['storm']);
    const hurt = [2, 3].filter((i) => b.tanks[i].hp < b.tanks[i].maxHp);
    expect(hurt.length).toBe(2);
    expect(b.turnCdLeft(b.tanks[0], 'storm_cloud')).toBeGreaterThan(0);
    expect(b.phase).toBe('settling');
  });

  it('場は置いた本人の手番2回で消え、そのたびに効く（雷雲）', () => {
    const b = setup('storm_dragoon');
    cast(b, 'storm_cloud');
    const hp0 = b.tanks[2].hp + b.tanks[3].hp;
    // 本人の手番の始め（pulseEffects）を2回呼ぶ
    const pulse = (b as unknown as { pulseEffects(t: unknown): void }).pulseEffects.bind(b);
    pulse(b.tanks[0]);
    expect(b.fields.length).toBe(1);
    pulse(b.tanks[0]);
    expect(b.fields.length).toBe(0);
    expect(b.tanks[2].hp + b.tanks[3].hp).toBeLessThan(hp0);
    expect(b.eventLog.filter((e) => e.type === 'field' && e.state === 'gone').length).toBe(1);
  });

  it('聖域：中の仲間が受けるダメージは 25% 減る', () => {
    const b = setup('seraph_knight');
    const enemy = b.tanks[2];
    const before = b.incomingMult(enemy, b.tanks[1]);
    cast(b, 'sanctuary');
    expect(b.incomingMult(enemy, b.tanks[1])).toBeCloseTo(before * 0.75);
  });

  it('聖域：中にいる敵は聖なる光に焼かれる（外の敵は焼かれない。DECISIONS 294）', () => {
    const b = setup('seraph_knight');
    const [me, , near, far] = b.tanks;
    near.x = me.x + 60;
    near.y = 0;
    dropToGround(near, b.terrain);
    cast(b, 'sanctuary');
    const f = b.fields.find((q) => q.kind === 'sanctuary')!;
    const hp0 = near.hp;
    const hpFar = far.hp;
    (b as unknown as { fieldPulse: (o: unknown, f: unknown) => void }).fieldPulse(me, f);
    expect(near.hp).toBeLessThan(hp0);
    expect(far.hp).toBe(hpFar);
  });

  it('不死の聖域：中の仲間は1戦に1回、倒れる一撃をHP1で耐え、周りの敵を光の羽で焼く（DECISIONS 480）', () => {
    const b = setup('seraph_knight');
    const [, ally, near] = b.tanks;
    near.x = ally.x + 40;
    near.y = 0;
    dropToGround(near, b.terrain);
    cast(b, 'sanctuary');
    const hp0 = near.hp;
    const destroy = (b as unknown as { destroy: (t: unknown, c: 'hp' | 'fall') => void }).destroy.bind(b);
    ally.hp = 0;
    destroy(ally, 'hp');
    expect(ally.alive).toBe(true);
    expect(ally.hp).toBe(1);
    expect(near.hp).toBeLessThan(hp0);
    ally.hp = 0;
    destroy(ally, 'hp');
    expect(ally.alive).toBe(false);
  });

  it('不死の加護：張ったとき中にいた仲間は、聖域が消えたあとも倒れる一撃を1回耐える（DECISIONS 480）', () => {
    const b = setup('seraph_knight');
    const [, ally] = b.tanks;
    cast(b, 'sanctuary');
    expect(ally.undyingBy).toBe(0);
    b.fields = [];
    const destroy = (b as unknown as { destroy: (t: unknown, c: 'hp' | 'fall') => void }).destroy.bind(b);
    ally.hp = 0;
    destroy(ally, 'hp');
    expect(ally.alive).toBe(true);
    expect(ally.undyingBy).toBeUndefined();
  });

  it('月夜：仲間の陣営に月夜がかかる（仲間の弾 +15%・連鎖の乗った弾 +40%）', () => {
    const b = setup('moon_witch');
    expect(b.nightFor(0)).toBe(false);
    cast(b, 'moon_night');
    expect(b.nightFor(0)).toBe(true);
    expect(b.nightFor(1)).toBe(false);
    expect(NIGHT).toEqual({ all: 1.15, linked: 1.4 });
  });
});
