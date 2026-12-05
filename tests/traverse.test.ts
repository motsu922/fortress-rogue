import { describe, expect, it } from 'vitest';
import { AutoTraverse } from '../src/ai/traverse';
import { Battle } from '../src/core/battle';
import { FIXED_DT } from '../src/data/balance';

/** 平らな地面に、操作キャラの右に壁を立てる */
function setup(wallH: number) {
  const b = new Battle({
    seed: 2,
    stageId: 'meadow',
    mode: 'vsAi',
    realtime: true,
    units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
      { tankId: 'storm', team: 1, controller: 'dummy', name: 'E' },
    ],
  });
  const tr = b.terrain;
  const g = 420;
  for (let x = 0; x < tr.width; x++) for (let y = 0; y < tr.height; y++) tr.set(x, y, y >= g ? 1 : 0);
  for (let x = 300; x < 330; x++) for (let y = g - wallH; y < g; y++) tr.set(x, y, 1);
  const t = b.tanks[0];
  t.x = 240;
  t.y = g;
  t.vx = 0;
  t.vy = 0;
  t.grounded = true;
  b.tanks[1].x = tr.width - 60;
  b.tanks[1].y = g;
  return b;
}

function walk(b: Battle, sec: number, assist: boolean) {
  const at = new AutoTraverse();
  b.apply({ type: 'move', dir: 1 }, 0);
  const acts: string[] = [];
  for (let i = 0; i < Math.round(sec / FIXED_DT); i++) {
    b.step();
    b.drainEvents();
    if (assist) {
      const r = at.update(b, 0, 1, FIXED_DT, true, (b.tanks[0].hookCd ?? 0) <= 0);
      if (r) acts.push(r);
    }
  }
  return acts;
}

describe('段差の自動越え（DECISIONS 221）', () => {
  it('低い段差：歩いたまま止まると自動で跳んで越える', () => {
    const b = setup(28);
    expect(walk(b, 3, false).length).toBe(0);
    expect(b.tanks[0].x).toBeLessThan(300);
    const b2 = setup(28);
    const acts = walk(b2, 3, true);
    expect(acts).toContain('jump');
    expect(b2.tanks[0].x).toBeGreaterThan(330);
  });

  it('跳んでも越えられない高い壁：フックで登る', () => {
    const b = setup(90);
    const acts = walk(b, 5, true);
    expect(acts).toContain('hook');
    expect(b.tanks[0].x).toBeGreaterThan(300);
  });
});
