/** レア敵（DECISIONS 478） */
import { describe, expect, it } from 'vitest';
import { dailyEventEnemies } from '../src/meta/dailyEvents';

describe('レア敵', () => {

  it('宝晶の大発生：トカゲが混ざり、上級の最後の波に晶王竜（子分つき）', () => {
    const low = dailyEventEnemies('rare', 0);
    const high = dailyEventEnemies('rare', 2);
    expect(low.some((e) => e.mob === 'gem_lizard')).toBe(true);
    expect(low.some((e) => e.mob === 'crystal_king')).toBe(false);
    const king = high.filter((e) => e.mob === 'crystal_king');
    expect(king.length).toBe(1);
    expect(king[0].wave).toBe(2);
  });
});
