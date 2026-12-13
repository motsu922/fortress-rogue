import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { WEAPONS } from '../src/data/weapons';
import { simulateShot } from '../src/combat/shot';
import { aiShotOk } from '../src/ai/ai';

const mk = () =>
  new Battle({ seed: 3, stageId: 'canyon', mode: 'vsAi', units: [
    { tankId: 'vulcan', team: 0, controller: 'human', name: 'P' },
    { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
  ] });

describe('使い魔の弾は置いた本人をすり抜ける（DECISIONS 449）', () => {
  const through = (familiar: boolean) => {
    const b = mk();
    const env = { ...b.env(), wind: 0 };
    const me = env.tanks[0];
    // 本人の真上から落ちてくる弾（撃ってから時間がたち、自爆の判定が入っている）
    const p = { id: 1, ownerId: 0, weaponId: 'normal' as const, generation: 1, x: me.x, y: me.y - me.h - 60, vx: 0, vy: 300, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true, familiar };
    return simulateShot(env, p).impacts[0]?.tankId === me.id;
  };
  it('ふつうの弾は本人に当たり、使い魔の弾は当たらない', () => {
    expect(through(false)).toBe(true);
    expect(through(true)).toBe(false);
  });
  it('使い魔の弾の爆風でも本人は傷つかない', () => {
    const b = mk();
    const me = b.tanks[0];
    expect(b.hitFor(me, me, me.x, me.y - 10, me.id, WEAPONS.normal.warhead, 'normal', { familiar: true })).toBeNull();
    expect(b.hitFor(me, me, me.x, me.y - 10, me.id, WEAPONS.normal.warhead, 'normal')).not.toBeNull();
  });
});

describe('コンピューターは真上に全力で撃たない（DECISIONS 451）', () => {
  it('80度より上と、70度より上の強さ85超えは選ばない。山なりは残す', () => {
    expect(aiShotOk(88, 100)).toBe(false);
    expect(aiShotOk(82, 50)).toBe(false);
    expect(aiShotOk(75, 95)).toBe(false);
    expect(aiShotOk(75, 70)).toBe(true);
    expect(aiShotOk(60, 100)).toBe(true);
  });
});
