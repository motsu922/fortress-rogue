import { describe, expect, it } from 'vitest';
import { RANGE_BONUS, rangeBonusFor } from '../src/data/balance';

describe('距離ボーナス（DECISIONS 215）', () => {
  it('近いと ×1、遠いほど上がり最大 ×1.5', () => {
    expect(rangeBonusFor(0)).toBe(1);
    expect(rangeBonusFor(RANGE_BONUS.NEAR)).toBe(1);
    expect(rangeBonusFor((RANGE_BONUS.NEAR + RANGE_BONUS.FAR) / 2)).toBeCloseTo(1.25, 2);
    expect(rangeBonusFor(RANGE_BONUS.FAR)).toBe(1.5);
    expect(rangeBonusFor(5000)).toBe(1.5);
  });
});
