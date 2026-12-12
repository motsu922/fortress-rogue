import { staminaToPx } from '../src/combat/stamina';
import { STAMINA } from '../src/data/turns';
import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { FIXED_DT, JUMP_COST_PX, JUMP_VX, JUMP_VY } from '../src/data/balance';
import { TANKS } from '../src/data/tanks';
import { dropToGround, moveStep, settleStep, startJump } from '../src/physics/tankBody';
import type { TankBody } from '../src/physics/tankBody';
import { Material, Terrain } from '../src/terrain/terrain';

/** 平地(y=300)の x>=230 に高さ22pxの段差 */
function ledge(): Terrain {
  const t = new Terrain(600, 400);
  for (let x = 0; x < 600; x++) {
    const top = x >= 230 ? 278 : 300;
    for (let y = top; y < 400; y++) t.set(x, y, Material.Dirt);
  }
  return t;
}
const body = (x: number): TankBody => ({ x, y: 0, vy: 0, grounded: false, slope: 0, halfSpan: 10, fellOut: false, bodyH: 16 });
const run = (b: TankBody, t: Terrain, ticks = 240) => {
  for (let i = 0; i < ticks; i++) settleStep(b, t, FIXED_DT);
};

describe('jump', () => {
  it('clears a ledge that cannot be climbed by driving', () => {
    const t = ledge();
    const walker = body(205);
    dropToGround(walker, t);
    for (let i = 0; i < 600; i++) moveStep(walker, t, 1, { speed: 48, climbMaxDeg: 50 }, FIXED_DT);
    expect(walker.y).toBe(300); // 登れない
    const jumper = body(205);
    dropToGround(jumper, t);
    startJump(jumper, 1, JUMP_VY, JUMP_VX);
    run(jumper, t);
    expect(jumper.grounded).toBe(true);
    expect(jumper.y).toBe(278);
    expect(jumper.x).toBeGreaterThan(230);
  });

  it('stops rising at a ceiling', () => {
    const t = new Terrain(400, 400);
    for (let x = 0; x < 400; x++) for (let y = 300; y < 400; y++) t.set(x, y, Material.Dirt);
    for (let x = 150; x < 250; x++) for (let y = 270; y < 276; y++) t.set(x, y, Material.Rock); // 屋根（足元から24px上）
    const b = body(200);
    b.y = 300; // 屋根の下の床に置く
    run(b, t, 2);
    expect(b.grounded).toBe(true);
    let minY = b.y;
    startJump(b, 1, JUMP_VY, 0);
    for (let i = 0; i < 240; i++) {
      settleStep(b, t, FIXED_DT);
      minY = Math.min(minY, b.y);
    }
    expect(300 - minY).toBeLessThanOrEqual(300 - 276 - 16 + 1); // 胴体が屋根にめり込まない
    expect(b.grounded).toBe(true);
  });

  it('costs movement budget, adds delay, is recorded and replays identically', () => {
    const setup = {
      seed: 21,
      stageId: 'highland',
      mode: 'vsAi' as const,
      units: [
        { tankId: 'storm' as const, team: 0, controller: 'human' as const, name: 'P' },
        { tankId: 'vulcan' as const, team: 1, controller: 'ai' as const, name: 'E' },
      ],
    };
    const b = new Battle(setup);
    const me = b.active!;
    const def = b.defOf(me);
    // スタミナ制（DECISIONS 407）：跳ぶのもスタミナを使う。満タンで跳べる回数
    const jumps = Math.floor(staminaToPx(STAMINA.max, def) / JUMP_COST_PX);
    let ok = 0;
    for (let k = 0; k < jumps + 2; k++) {
      if (b.apply({ type: 'jump' })) ok++;
      for (let i = 0; i < 240; i++) b.step();
    }
    expect(ok).toBe(jumps); // スタミナが尽きたら跳べない
    expect(me.moveUsed).toBe(jumps * JUMP_COST_PX);
    expect(b.eventLog.filter((e) => e.type === 'jump')).toHaveLength(jumps);
    expect(b.eventLog.some((e) => e.type === 'land')).toBe(true);
    const r = Battle.replay(setup, b.commandLog, b.tick);
    expect(r.stateHash()).toBe(b.stateHash());
  });

  it('light tanks jump higher than heavy ones', () => {
    const apex = (mult: number) => {
      const t = new Terrain(400, 400);
      for (let x = 0; x < 400; x++) for (let y = 300; y < 400; y++) t.set(x, y, Material.Dirt);
      const b = body(200);
      dropToGround(b, t);
      startJump(b, 1, JUMP_VY * mult, 0);
      let minY = b.y;
      for (let i = 0; i < 240; i++) {
        settleStep(b, t, FIXED_DT);
        minY = Math.min(minY, b.y);
      }
      return 300 - minY;
    };
    expect(apex(TANKS.phantom.jumpMult ?? 1)).toBeGreaterThan(apex(1));
    expect(apex(TANKS.vulcan.jumpMult ?? 1)).toBeLessThan(apex(1));
    expect(apex(1)).toBeGreaterThan(30);
  });
});

describe('ジャンプの向きと強さ（右のパッド）', () => {
  it('jumpScale：指定なしは全力、弱くても0.55倍', async () => {
    const { jumpScale } = await import('../src/core/battle');
    expect(jumpScale()).toBe(1);
    expect(jumpScale(100)).toBe(1);
    expect(jumpScale(0)).toBeCloseTo(0.55);
    expect(jumpScale(50)).toBeGreaterThan(jumpScale(20));
  });
});
