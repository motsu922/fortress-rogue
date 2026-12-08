import { describe, expect, it } from 'vitest';
import { GEAR_ENHANCE } from '../src/data/materials';
import { effectAmount, gearBonuses, optValue } from '../src/meta/gear';

describe('装備の強化でオプションも伸びる（DECISIONS 325）', () => {
  it('オプションは主効果と同じく +1 ごとに 6% 伸び、+10 で 1.6 倍', () => {
    expect(GEAR_ENHANCE.subPerPlus).toBe(GEAR_ENHANCE.mainPerPlus);
    const o = { k: 'atk' as const, q: 0.5 };
    expect(optValue(o, 1, 10) / optValue(o, 1, 0)).toBeCloseTo(1.6, 6);
    const g = { uid: 'g', id: 'hal' as const, lv: 1, q: 0.5, opts: [o] };
    expect(gearBonuses({ ...g, plus: 5 }).atk! / gearBonuses(g).atk!).toBeCloseTo(1.3, 6);
  });
  it('10% 未満は小数1けたまで出す（少しの伸びも見える）', () => {
    expect(effectAmount('atk', 0.041)).toBe('+4.1%');
    expect(effectAmount('atk', 0.05)).toBe('+5%');
    expect(effectAmount('far', 0.174)).toBe('+17%');
  });
});
