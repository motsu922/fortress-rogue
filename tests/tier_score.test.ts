import { describe, expect, it } from 'vitest';
import { partyTier, partyTierScore, tierScore } from './tierScore';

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

describe('編成込みの点と共通のランク', () => {
  it('共通5割、得意3割、チームの貢献度2割。全滅で0点', () => {
    const lost = { win: false, hp: 0, turns: 20, share: 0 };
    const won = { win: true, hp: 1, turns: 4, share: 1 };
    expect(partyTierScore([lost], [lost]).score).toBe(0);
    expect(partyTierScore([won], [lost]).score).toBe(50 + 0.2 * 87.5);
    expect(partyTierScore([lost], [won]).score).toBe(30 + 0.2 * 87.5);
    expect(partyTierScore([won], [won]).score).toBe(100);
    expect(() => partyTierScore([won], [])).toThrow();
  });
  it('表示の丸めで境界を超えない', () => {
    expect([75, 64, 60, 59.99, 53, 46, 45].map(partyTier)).toEqual(['SS', 'S', 'A', 'B', 'B', 'C', 'D']);
  });
});
