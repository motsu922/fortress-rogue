import { describe, expect, it } from 'vitest';
import { AI_AIM_NOISE, AI_PROFILES, aiAimWithError, aiPickPool } from '../src/ai/ai';
import { Rng } from '../src/core/rng';

/** 敵が明後日の方向に撃たない（DECISIONS 674） */
describe('AI の狙いのぶれ', () => {
  it('ぶれは標準偏差の maxSigma 倍までで切る（やさしい）', () => {
    const p = AI_PROFILES.easy;
    const rng = new Rng(1);
    let maxA = 0;
    let maxP = 0;
    let missed = 0;
    for (let i = 0; i < 20000; i++) {
      const r = aiAimWithError(40, 60, p, rng);
      maxA = Math.max(maxA, Math.abs(r.angle - 40));
      maxP = Math.max(maxP, Math.abs(r.power - 60));
      if (Math.abs(r.angle - 40) > 3) missed++;
    }
    expect(maxA).toBeLessThanOrEqual(p.aimErrorAngle * AI_AIM_NOISE.maxSigma + 0.05);
    expect(maxP).toBeLessThanOrEqual(p.aimErrorPower * AI_AIM_NOISE.maxSigma + 0.05);
    expect(missed).toBeGreaterThan(20000 * 0.4); // ぶれ自体は残る
  });
  it('上向きに狙った手は目の前の地面へ向けない', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 5000; i++) expect(aiAimWithError(2, 60, AI_PROFILES.easy, rng).angle).toBeGreaterThanOrEqual(AI_AIM_NOISE.groundGuard);
  });
  it('見込みの無い手（点が 0 以下・いちばん良い手より大きく劣る手）は選ばない', () => {
    const shots = [{ score: 100 }, { score: 60 }, { score: 30 }, { score: -2 }, { score: -5 }, { score: -9 }];
    expect(aiPickPool(shots, 6).map((s) => s.score)).toEqual([100, 60]);
    expect(aiPickPool([{ score: -3 }, { score: -4 }], 6).map((s) => s.score)).toEqual([-3]);
    expect(aiPickPool(shots, 1).map((s) => s.score)).toEqual([100]);
  });
});
