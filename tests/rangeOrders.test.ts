import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { FIXED_DT, RANGE_BONUS, rangeBonusFor } from '../src/data/balance';
import { RealtimeAi } from '../src/ui/realtimeAi';

describe('距離ボーナス（DECISIONS 215）', () => {
  it('近いと ×1、遠いほど上がり最大 ×1.5', () => {
    expect(rangeBonusFor(0)).toBe(1);
    expect(rangeBonusFor(RANGE_BONUS.NEAR)).toBe(1);
    expect(rangeBonusFor((RANGE_BONUS.NEAR + RANGE_BONUS.FAR) / 2)).toBeCloseTo(1.25, 2);
    expect(rangeBonusFor(RANGE_BONUS.FAR)).toBe(1.5);
    expect(rangeBonusFor(5000)).toBe(1.5);
  });

  it('撃った位置が弾に残り、遠くの敵への命中は倍率が付く', () => {
    const b = new Battle({
      seed: 4,
      stageId: 'highland',
      mode: 'vsAi',
      units: [
        { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
        { tankId: 'storm', team: 1, controller: 'ai', name: 'E' },
      ],
    });
    const p = { ox: 100, oy: 300 } as never;
    expect(b.rangeBonusOf(p, 100 + RANGE_BONUS.FAR, 300)).toBe(1.5);
    expect(b.rangeBonusOf({} as never, 900, 300)).toBe(1);
  });
});

describe('仲間への指示（DECISIONS 216）', () => {
  const mk = () =>
    new Battle({
      seed: 3,
      stageId: 'highland',
      mode: 'vsAi',
      realtime: true,
      units: [
        { tankId: 'guardian', team: 0, controller: 'human', name: 'P1' },
        { tankId: 'vulcan', team: 0, controller: 'ai', name: 'P2' },
        { tankId: 'storm', team: 1, controller: 'ai', name: 'E1' },
      ],
    });
  const run = (b: Battle, ai: RealtimeAi, sec: number) => {
    for (let i = 0; i < Math.round(sec / FIXED_DT) && b.phase === 'live'; i++) {
      ai.update(FIXED_DT, 0);
      b.step();
    }
  };

  it('隠れろ：敵から離れ、敵を撃たない', () => {
    const b = mk();
    const ai = new RealtimeAi(b);
    run(b, ai, 0.2);
    const m = b.tanks[1];
    const e = b.tanks[2];
    const d0 = Math.abs(e.x - m.x);
    ai.setOrder(1, 'hide');
    let shots = 0;
    const orig = b.apply.bind(b);
    b.apply = (c, id) => {
      const ok = orig(c, id);
      if (ok && id === 1 && c.type === 'fire') shots++;
      return ok;
    };
    run(b, ai, 8);
    expect(Math.abs(e.x - m.x)).toBeGreaterThan(Math.min(d0 + 40, 500));
    expect(shots).toBe(0);
  });

  it('守れ：操作中のキャラのそばへ戻る', () => {
    const b = mk();
    const ai = new RealtimeAi(b);
    run(b, ai, 0.2);
    const lead = b.tanks[0];
    const m = b.tanks[1];
    m.x = lead.x > b.terrain.width / 2 ? lead.x - 400 : lead.x + 400;
    m.y = 0;
    m.grounded = false;
    ai.setOrder(1, 'defend');
    run(b, ai, 8);
    expect(Math.abs(b.tanks[1].x - b.tanks[0].x), JSON.stringify([b.tanks.map((t) => [Math.round(t.x), Math.round(t.y), t.alive]), b.terrain.width])).toBeLessThan(260);
  });
});
