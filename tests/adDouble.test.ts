import { describe, expect, it } from 'vitest';
import { AD_DOUBLE } from '../src/data/shop';
import { adDoubleLeft, claimAdDouble, sanitizeShop } from '../src/meta/shop';
import { newSave } from '../src/meta/collection';

describe('勝ったあとの広告で報酬2倍（DECISIONS 416）', () => {
  it('金貨と素材をもう一度もらえる', () => {
    const s = newSave();
    const coins = s.coins;
    expect(claimAdDouble(s, '2026-12-12', 120, { book_s: 2 })).toBe(true);
    expect(s.coins).toBe(coins + 120);
    expect(s.materials.book_s ?? 0).toBeGreaterThanOrEqual(2);
  });
  it('1日の回数を使い切ると受け取れず、日が変わると戻る', () => {
    const s = newSave();
    for (let i = 0; i < AD_DOUBLE.perDay; i++) expect(claimAdDouble(s, '2026-12-12', 10, {})).toBe(true);
    expect(adDoubleLeft(s, '2026-12-12')).toBe(0);
    const coins = s.coins;
    expect(claimAdDouble(s, '2026-12-12', 10, {})).toBe(false);
    expect(s.coins).toBe(coins);
    expect(adDoubleLeft(s, '2026-12-13')).toBe(AD_DOUBLE.perDay);
  });
  it('セーブの読み込みで回数が範囲に収まる', () => {
    const r = sanitizeShop({ day: '2026-12-12', adGems: 0, adDouble: 99, grade: 0, bought: [], packs: {} });
    expect(r?.adDouble).toBe(AD_DOUBLE.perDay);
  });
  it('回数は1日5回', () => expect(AD_DOUBLE.perDay).toBe(5));
});
