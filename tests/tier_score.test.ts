import { describe, expect, it } from 'vitest';
import { tierScore } from './tierScore';

/** tier の総合点（DECISIONS 291）：勝ち・残りHP・決着の速さ */
describe('tier の総合点', () => {
  it('全勝・満タン・5手番で100点、全敗で0点', () => {
    expect(tierScore(1, 1, 5)).toBeCloseTo(100);
    expect(tierScore(0, 0, 0)).toBe(0);
  });
  it('同じ勝率なら、早く勝つほど高い（チーム与ダメと逆にならない）', () => {
    expect(tierScore(0.8, 0.7, 6)).toBeGreaterThan(tierScore(0.8, 0.7, 12));
  });
  it('速さは 5手番以下で満点・15手番以上で0（それ以上は伸びない・下がらない）', () => {
    expect(tierScore(0.5, 0.5, 3)).toBeCloseTo(tierScore(0.5, 0.5, 5));
    expect(tierScore(0.5, 0.5, 20)).toBeCloseTo(tierScore(0.5, 0.5, 15));
  });
  it('勝ちがいちばん効く：1勝の差（21戦中）は残りHP 1割の差より大きい', () => {
    expect(tierScore(16 / 21, 0.6, 10) - tierScore(15 / 21, 0.6, 10)).toBeGreaterThan(tierScore(0.7, 0.7, 10) - tierScore(0.7, 0.6, 10));
  });
});
