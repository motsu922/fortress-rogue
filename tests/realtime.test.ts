import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { HOOK } from '../src/data/realtime';
import { WEAPONS } from '../src/data/weapons';

const setup = (over: Partial<BattleSetup> = {}): BattleSetup => ({
  seed: 3,
  stageId: 'highland',
  mode: 'vsAi',
  realtime: true,
  units: [
    { tankId: 'storm', team: 0, controller: 'human', name: 'P1' },
    { tankId: 'vulcan', team: 0, controller: 'ai', name: 'P2' },
    { tankId: 'storm', team: 1, controller: 'ai', name: 'E1' },
  ],
  ...over,
});
const run = (b: Battle, sec: number) => {
  for (let i = 0; i < Math.round(sec / FIXED_DT) && b.phase !== 'over'; i++) b.step();
};

describe('realtime battle', () => {
  it('everyone acts at once: two units fire in the same tick, each weapon has its own cooldown', () => {
    const b = new Battle(setup());
    run(b, 0.5);
    expect(b.phase).toBe('live');
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    expect(b.apply({ type: 'fire' }, 2)).toBe(true); // 敵も同時に撃てる
    expect(b.projectiles.length).toBeGreaterThanOrEqual(2);
    // 同じわざはクールタイム中は撃てない・別のわざは撃てる
    expect(b.apply({ type: 'fire' }, 0)).toBe(false);
    const cd = b.weaponCooldown(b.tanks[0], WEAPONS.normal);
    expect(b.cooldownLeft(b.tanks[0], 'normal')).toBeCloseTo(cd, 5);
    b.apply({ type: 'weapon', weaponId: 'split' }, 0);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    run(b, cd + 0.05);
    b.apply({ type: 'weapon', weaponId: 'normal' }, 0);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
  });

  it('cooldown = wait-time value / 100 seconds, scaled by the class', () => {
    const b = new Battle(setup());
    const mage = b.tanks[1];
    const d = b.defOf(mage);
    expect(b.weaponCooldown(mage, WEAPONS.howitzer)).toBeCloseTo((b.delays.howitzerShot * (d.weaponDelayMult ?? 1) * d.delayMult) / 100, 5);
  });

  it('units walk while held, and focus switches only who the player drives', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    const x0 = b.tanks[2].x;
    b.apply({ type: 'move', dir: -1 }, 2);
    run(b, 1);
    expect(b.tanks[2].x).toBeLessThan(x0 - 5);
    expect(b.setFocus(1)).toBe(true);
    expect(b.activeId).toBe(1);
  });

  it('aims down to -45 degrees and a downward shot goes down', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    b.apply({ type: 'aim', angle: -80 }, 0);
    expect(b.tanks[0].angle).toBe(-45);
    b.apply({ type: 'fire' }, 0);
    expect(b.projectiles[0].vy).toBeGreaterThan(0);
  });

  it('the grappling hook pulls the unit up onto a higher ledge', () => {
    const b = new Battle(setup({ stageId: 'fortress', seed: 11 }));
    run(b, 0.5);
    const me = b.tanks[0];
    // 自分の上にある足場（左上の浮島など）へ：真上〜斜め上で最初に地形に当たる方向を探す
    let target: { x: number; y: number } | null = null;
    for (let ang = 30; ang <= 150 && !target; ang += 5) {
      const dx = Math.cos((ang * Math.PI) / 180);
      const dy = -Math.sin((ang * Math.PI) / 180);
      for (let d = 10; d < HOOK.RANGE; d++) {
        if (b.terrain.isSolid(Math.floor(me.x + dx * d), Math.floor(me.y - 14 + dy * d))) {
          target = { x: me.x + dx * HOOK.RANGE, y: me.y - 14 + dy * HOOK.RANGE };
          break;
        }
      }
    }
    if (!target) {
      // 足場が無いステージなら、真上に岩の天井を作る
      for (let x = Math.floor(me.x) - 30; x < me.x + 30; x++) for (let y = Math.floor(me.y) - 90; y < me.y - 80; y++) b.terrain.set(x, y, 3);
      target = { x: me.x, y: me.y - 160 };
    }
    const y0 = me.y;
    expect(b.apply({ type: 'hook', x: target.x, y: target.y }, 0)).toBe(true);
    expect(b.eventLog.some((e) => e.type === 'hook' && e.hit)).toBe(true);
    expect(b.apply({ type: 'hook', x: target.x, y: target.y }, 0)).toBe(false); // クールタイム
    run(b, 1.2);
    expect(me.y).toBeLessThan(y0 - 20);
    run(b, 2);
    expect(me.alive).toBe(true);
  });

  it('battle ends when one side is wiped out, and replays deterministically', () => {
    const b = new Battle(setup());
    run(b, 0.3);
    for (let i = 0; i < 3; i++) {
      b.apply({ type: 'aim', angle: 40 + i }, 2);
      b.apply({ type: 'fire' }, 2);
      run(b, 2.5);
    }
    const r = Battle.replay(setup(), b.commandLog, b.tick);
    expect(r.stateHash()).toBe(b.stateHash());
    for (const t of b.tanks) if (t.team === 1) t.hp = 0;
    (b as unknown as { destroy: (t: unknown, c: string) => void }).destroy(b.tanks[2], 'hp');
    b.step();
    expect(b.phase).toBe('over');
    expect(b.result).toBe('victory');
  });
});
