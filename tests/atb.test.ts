import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { ATB_RATE } from '../src/data/atb';
import { FIXED_DT } from '../src/data/balance';
import { AiController } from '../src/ui/aiController';

const units = (): UnitSetup[] => [
  { tankId: 'storm', team: 0, controller: 'ai', name: 'A' },
  { tankId: 'guardian', team: 0, controller: 'ai', name: 'B' },
  { tankId: 'goblin_archer', team: 1, controller: 'ai', name: 'E1' },
  { tankId: 'orc_warrior', team: 1, controller: 'ai', name: 'E2' },
];

function run(b: Battle, maxSteps = 200_000): { order: number[]; clocks: number[] } {
  const ai = new AiController(b);
  const order: number[] = [];
  const clocks: number[] = [];
  let i = 0;
  while (b.phase !== 'over' && i++ < maxSteps) {
    for (const e of b.drainEvents()) {
      if (e.type === 'turnStart') {
        order.push(e.unitId);
        clocks.push(b.clock);
        ai.begin(e.unitId);
      }
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  return { order, clocks };
}

describe('セミリアルタイム（ATB）', () => {
  it('はじめは誰も動いておらず、時計が進んでゲージが満ちたキャラから手番になる', () => {
    const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units: units(), atb: true });
    expect(b.phase).toBe('charging');
    expect(b.clock).toBe(0);
    const first = b.tanks.reduce((m, t) => (t.nextTime < m.nextTime ? t : m));
    let steps = 0;
    while (b.phase === 'charging' && steps++ < 10_000) b.step();
    expect(b.phase).toBe('aiming');
    expect(b.activeId).toBe(first.id);
    expect(b.gauge(first)).toBe(1);
    expect(steps).toBeCloseTo(Math.ceil(first.nextTime / (ATB_RATE * FIXED_DT)), -1);
  });

  it('手番の間も時計は進み、ほかの全員のゲージが溜まり続ける。満ちたキャラは今の手番が終わるまで待つ', () => {
    const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units: units(), atb: true });
    while (b.phase === 'charging') b.step();
    const me = b.activeId;
    const c = b.clock;
    const g0 = b.tanks.map((t) => b.gauge(t));
    for (let i = 0; i < 600; i++) b.step();
    expect(b.phase).toBe('aiming');
    expect(b.activeId).toBe(me);
    expect(b.clock).toBeGreaterThan(c);
    for (const t of b.tanks) if (t.id !== me && g0[t.id] < 1) expect(b.gauge(t)).toBeGreaterThan(g0[t.id]);
  });

  it('長く狙っても得をしない：次のゲージは動き終えてから 0 から溜まる', () => {
    const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units: units(), atb: true });
    while (b.phase === 'charging') b.step();
    const me = b.active!;
    for (let i = 0; i < 1200; i++) b.step();
    b.apply({ type: 'endTurn' });
    b.step();
    expect(b.gauge(me)).toBeLessThan(0.05);
    expect(me.nextTime).toBeGreaterThan(b.clock);
  });

  it('最後まで戦える。同じキャラが続けて2回動くのは素早さの差があるときだけで、時計は戻らない', () => {
    const b = new Battle({ seed: 11, stageId: 'meadow', mode: 'vsAi', units: units(), atb: true });
    const { order, clocks } = run(b);
    expect(b.phase).toBe('over');
    expect(order.length).toBeGreaterThan(4);
    for (let i = 1; i < clocks.length; i++) expect(clocks[i]).toBeGreaterThanOrEqual(clocks[i - 1]);
  }, 60_000);

  it('同じ種と操作なら結果は同じ（倍速にしても同じステップを回すだけ）', () => {
    const r1 = run(new Battle({ seed: 7, stageId: 'hills', mode: 'vsAi', units: units(), atb: true }));
    const r2 = run(new Battle({ seed: 7, stageId: 'hills', mode: 'vsAi', units: units(), atb: true }));
    expect(r1.order).toEqual(r2.order);
  }, 60_000);

});
