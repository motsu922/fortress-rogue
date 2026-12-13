import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { isMeleeDef, staminaLeft } from '../src/combat/stamina';

describe('スタミナ：歩き（DECISIONS 417）', () => {
  it('近接職は歩き切っても 50 しか減らず（2倍歩ける）、遠距離は 100 減る（DECISIONS 427）', () => {
    const walk = (id: keyof typeof TANKS) => staminaLeft({ moveUsed: TANKS[id].moveRange, actSpent: 0 }, TANKS[id]);
    expect(isMeleeDef(TANKS.guardian)).toBe(true);
    expect(walk('guardian')).toBe(50);
    expect(walk('crimson_sword')).toBe(50);
    expect(isMeleeDef(TANKS.storm)).toBe(false);
    expect(walk('storm')).toBe(0);
  });
});

describe('近接職は前寄りに立つ（DECISIONS 418）', () => {
  it('同じステージ・同じ種なら、騎士は弓使いより敵側に立つ', async () => {
    const { Battle } = await import('../src/core/battle');
    const at = (id: 'guardian' | 'storm') => {
      const b = new Battle({ seed: 7, stageId: 'canyon', mode: 'vsAi', units: [
        { tankId: id, team: 0, controller: 'ai', name: 'A' },
        { tankId: 'storm', team: 1, controller: 'ai', name: 'B' },
      ] });
      const [me, foe] = b.tanks;
      return Math.abs(foe.x - me.x);
    };
    expect(at('guardian')).toBeLessThan(at('storm') - 60);
  });
});
