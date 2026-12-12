import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { isMeleeDef, staminaLeft } from '../src/combat/stamina';

describe('スタミナ：歩き（DECISIONS 417）', () => {
  it('近接職は歩き切っても 30 しか減らず、遠距離は 60 減る', () => {
    const walk = (id: keyof typeof TANKS) => staminaLeft({ moveUsed: TANKS[id].moveRange, actSpent: 0 }, TANKS[id]);
    expect(isMeleeDef(TANKS.guardian)).toBe(true);
    expect(walk('guardian')).toBe(70);
    expect(walk('crimson_sword')).toBe(70);
    expect(isMeleeDef(TANKS.storm)).toBe(false);
    expect(walk('storm')).toBe(40);
  });
});
