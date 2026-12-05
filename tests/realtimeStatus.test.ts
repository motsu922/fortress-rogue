import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { REALTIME } from '../src/data/realtime';
import { rtText } from '../src/data/realtimeText';
import { WEAPONS } from '../src/data/weapons';

const setup = (over: Partial<BattleSetup> = {}): BattleSetup => ({
  seed: 3,
  stageId: 'highland',
  mode: 'vsAi',
  realtime: true,
  units: [
    { tankId: 'guardian', team: 0, controller: 'human', name: 'P1' },
    { tankId: 'storm', team: 0, controller: 'ai', name: 'P2' },
    { tankId: 'storm', team: 1, controller: 'ai', name: 'E1' },
  ],
  ...over,
});
const run = (b: Battle, sec: number) => {
  for (let i = 0; i < Math.round(sec / FIXED_DT) && b.phase !== 'over'; i++) b.step();
};

describe('リアルタイム：手番で数える効果を秒に（DECISIONS 211）', () => {
  it('構えは押している間だけ。離すと解け、構えていた長さに応じたクールタイム', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    const k = b.tanks[0];
    b.apply({ type: 'weapon', weaponId: 'guard' }, 0);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    expect(k.guardHold).toBeTruthy();
    expect(k.guarding).toBeGreaterThan(0);
    run(b, 2);
    expect(k.guarding).toBeGreaterThan(0); // まだ押している
    expect(b.cooldownLeft(k, 'guard')).toBe(0);
    expect(b.apply({ type: 'release' }, 0)).toBe(true);
    expect(k.guarding).toBe(0);
    expect(k.guardHold).toBeNull();
    expect(b.cooldownLeft(k, 'guard')).toBeCloseTo(2 * REALTIME.GUARD_CD_PER_SEC, 1);
  });

  it('構えは押しっぱなしでも、いちばん長い秒数で自然に解ける', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    const k = b.tanks[0];
    b.apply({ type: 'weapon', weaponId: 'guard' }, 0);
    b.apply({ type: 'fire' }, 0);
    run(b, WEAPONS.guard.guard!.seconds + 0.2);
    expect(k.guardHold).toBeNull();
    expect(k.guarding).toBe(0);
    expect(b.cooldownLeft(k, 'guard')).toBeGreaterThan(0);
  });

  it('移動封じ・眠りは決まった秒数で解け、その間は歩けない', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    const e = b.tanks[2];
    e.rooted = true;
    const x0 = e.x;
    b.apply({ type: 'move', dir: -1 }, 2);
    run(b, 1);
    expect(e.x).toBe(x0);
    expect(b.apply({ type: 'jump' }, 2)).toBe(false);
    run(b, REALTIME.DISABLE_SECONDS);
    expect(e.rooted).toBe(false);
    e.asleep = true;
    expect(b.apply({ type: 'fire' }, 2)).toBe(false);
    run(b, REALTIME.DISABLE_SECONDS + 0.1);
    expect(e.asleep).toBe(false);
  });

  it('「次の一撃まで」の状態（脆弱・守りの羽・盾）は当たらなくても秒数で消える', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    const e = b.tanks[2];
    e.vuln = 0.3;
    e.ward = 0.7;
    e.shield = 300;
    run(b, Math.max(REALTIME.ONE_HIT_SECONDS, REALTIME.SHIELD_SECONDS) + 0.1);
    expect(e.vuln).toBeUndefined();
    expect(e.ward).toBeUndefined();
    expect(e.shield).toBeUndefined();
  });

  it('説明文：ターン・手番の言い方を秒に読み替える', () => {
    expect(rtText(WEAPONS.guard.description, true)).toContain('押している間');
    expect(rtText(WEAPONS.guard.description, true)).not.toMatch(/手番|ターン/);
    expect(rtText('2ターン、戦場を月夜にする', true)).toBe(`${2 * REALTIME.TURN_SECONDS}秒、戦場を月夜にする`);
    expect(rtText(WEAPONS.guard.description, false)).toBe(WEAPONS.guard.description);
  });
});
