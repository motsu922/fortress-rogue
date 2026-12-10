import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { FIXED_DT } from '../src/data/balance';
import { REALTIME } from '../src/data/realtime';

function mk(realtime: boolean) {
  return new Battle({
    seed: 4,
    stageId: 'meadow',
    mode: 'vsAi',
    realtime,
    units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
      { tankId: 'storm', team: 0, controller: 'ai', name: 'P2' },
      { tankId: 'storm', team: 1, controller: 'dummy', name: 'E' },
    ],
  });
}

/** 足元の地面をくり抜いて、戦場の外へ落とす */
function dropOut(b: Battle, id: number) {
  const t = b.tanks[id];
  for (let x = Math.floor(t.x) - 30; x < t.x + 30; x++) for (let y = 0; y < b.terrain.height; y++) b.terrain.set(x, y, 0);
  t.grounded = false;
}

describe('落下からの復帰（DECISIONS 226）', () => {
  it('リアルタイム：落ちても HP はそのまま、8 秒後に出撃位置の近くへ戻る', () => {
    const b = mk(true);
    const t = b.tanks[0];
    t.hp = 321;
    const home = t.homeX!;
    dropOut(b, 0);
    let fellAt = -1;
    let backAt = -1;
    for (let i = 0; i < Math.round(14 / FIXED_DT); i++) {
      b.step();
      for (const e of b.drainEvents()) {
        if (e.type === 'destroyed' && e.unitId === 0) fellAt = i;
        if (e.type === 'revive' && e.unitId === 0) backAt = i;
      }
      if (backAt >= 0) break;
    }
    expect(fellAt).toBeGreaterThanOrEqual(0);
    expect(b.phase).not.toBe('over');
    expect(backAt).toBeGreaterThan(fellAt);
    expect((backAt - fellAt) * FIXED_DT).toBeCloseTo(REALTIME.FALL_RESPAWN_SECONDS, 0);
    expect(t.alive).toBe(true);
    expect(t.hp).toBe(321);
    expect(t.grounded).toBe(true);
    // 出撃位置の下はくり抜いたので、近くの地面へ
    expect(Math.abs(t.x - home)).toBeLessThan(60);
  });

  // DECISIONS 379：立っている者がいなければ、戻ってくるのを待たずに決着（以前は終わらなかった）
  it('最後の1体が落ちたら、戻ってくるのを待たずに決着する', () => {
    const b = mk(true);
    b.tanks[1].alive = false;
    b.tanks[1].hp = 0;
    dropOut(b, 0);
    for (let i = 0; i < Math.round(3 / FIXED_DT); i++) {
      b.step();
      b.drainEvents();
    }
    expect(b.tanks[0].alive).toBe(false);
    expect(b.phase).toBe('over');
  });
});
