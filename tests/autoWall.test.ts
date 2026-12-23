import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { planSwordStep } from '../src/ai/swordAi';
import { AiController } from '../src/ui/aiController';
import { FIXED_DT } from '../src/data/balance';

/** オートの剣士が越えられない壁へ歩き続けない（DECISIONS 673） */
function setup() {
  const b = new Battle({ mode: 'vsAi', stageId: 'highland', seed: 13, playerFirst: true, units: [
    { tankId: 'guardian', team: 0, controller: 'ai', difficulty: 'normal', name: 'アルト' },
    { tankId: 'storm', team: 1, controller: 'human', name: '敵' },
  ] });
  const [me, foe] = b.tanks;
  foe.x = me.x - 300;
  return { b, me, foe };
}

describe('auto wall', () => {
  it('越えられなかった向きへは、歩きも跳びもしない', () => {
    const { b } = setup();
    const free = planSwordStep(b, 0, 'normal', b.aiRng);
    expect(free).toMatchObject({ kind: 'move', dir: -1 });
    for (let i = 0; i < 20; i++) {
      const s = planSwordStep(b, 0, 'normal', b.aiRng, { blocked: -1, hooked: true });
      expect(s.kind === 'move' || s.kind === 'jump' ? s.dir : 0).not.toBe(-1);
    }
  });

  it('壁の前で手番を使い切るまで跳び続けない', () => {
    const { b, me } = setup();
    // 目の前（左）に、跳んでも越えられない高い壁を立てる（直す前は1手番に12回跳んで約14秒押し続けた）
    const wx = Math.round(me.x - 38);
    for (let x = wx; x < wx + 24; x++) for (let y = 0; y < Math.round(me.y) + 4; y++) b.terrain.set(x, y, 1);
    const ai = new AiController(b);
    let jumps = 0;
    let pushing = 0;
    for (const e of b.drainEvents()) void e;
    ai.begin(0);
    for (let i = 0; i < 20 * 120 && b.phase === 'aiming' && b.activeId === 0; i++) {
      ai.update(FIXED_DT);
      const x0 = me.x;
      const inp = b.moveInput;
      b.step();
      for (const e of b.drainEvents()) if (e.type === 'jump' && e.unitId === 0) jumps++;
      if (inp !== 0 && me.grounded && Math.abs(me.x - x0) < 0.02) pushing += FIXED_DT;
    }
    expect(jumps).toBeLessThanOrEqual(1);
    expect(pushing).toBeLessThan(0.6);
  });
});
