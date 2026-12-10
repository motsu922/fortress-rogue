import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { TankState } from '../src/core/types';
import { ATB, ATB_RATE } from '../src/data/atb';

/** 転落して戻ってくる途中の敵だけが残ったら、その時点で決着（DECISIONS 379） */
function make() {
  return new Battle({ seed: 3, stageId: 'highland', mode: 'vsAi', atb: true, units: [
    { tankId: 'guardian', team: 0, controller: 'human', name: 'P' },
    { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E1' },
  ] });
}
const kill = (b: Battle, t: TankState, cause: 'hp' | 'fall') => (b as unknown as { destroy: (t: TankState, c: string) => void; checkEnd: () => boolean }).destroy(t, cause);
const check = (b: Battle) => (b as unknown as { checkEnd: () => boolean }).checkEnd();
function run(b: Battle, steps = 2000) {
  for (let i = 0; i < steps && b.phase !== 'over'; i++) {
    if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
    b.step();
  }
}

describe('転落した敵が残っても決着する（DECISIONS 379）', () => {
  it('1体が転落中に、もう1体を倒すと勝ち', () => {
    const b = make();
    kill(b, b.tanks[1], 'fall');
    expect(b.tanks[1].respawnIn).toBeGreaterThan(0);
    kill(b, b.tanks[2], 'hp');
    run(b, 50);
    expect(b.phase).toBe('over');
    expect(b.result).toBe('victory');
  });

  it('先に1体を倒し、最後の1体が転落しても勝ち', () => {
    const b = make();
    kill(b, b.tanks[2], 'hp');
    kill(b, b.tanks[1], 'fall');
    run(b, 50);
    expect(b.phase).toBe('over');
    expect(b.result).toBe('victory');
  });

  it('仲間が立っている間は、転落したキャラは戻ってくる', () => {
    const b = make();
    kill(b, b.tanks[1], 'fall');
    expect(check(b)).toBe(false);
    run(b, 4000);
    expect(b.tanks[1].alive).toBe(true);
  });

  it('ATB：落ちたキャラは、自分の手番2回ぶんの時間で戻る（DECISIONS 381）', () => {
    const b = make();
    const t = b.tanks[1];
    kill(b, t, 'fall');
    const per = b.delayFor(t, true) / ATB_RATE;
    expect(t.respawnTurnSec).toBeCloseTo(per);
    expect(t.respawnIn).toBeCloseTo(per * ATB.FALL_RESPAWN_TURNS);
    expect(ATB.FALL_RESPAWN_TURNS).toBe(2);
  });
});
