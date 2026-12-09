import { describe, expect, it } from 'vitest';
import { GEAR_MAIN, GEAR_OPT } from '../src/data/gear';
import { effectAmount, gearBonuses, mainStep, mainValue, optStep, optValue, baseBonus } from '../src/meta/gear';

describe('装備の強化は +1 ごとに決まった量を足す（絶対値。DECISIONS 331）', () => {
  it('主効果・オプション・基礎性能は強化値に比例して足され、個体差・装備レベルによらない', () => {
    expect(mainStep('w_sword')).toBeCloseTo(0.02, 9); // 攻撃力 +2%／強化
    expect(mainStep('hal')).toBeCloseTo(0.05, 9); // 移動 +5%／強化
    expect(optStep('atk')).toBeCloseTo(0.01, 9); // オプションの攻撃力 +1%／強化
    expect(optStep('c_thief')).toBe(4);
    for (const lv of [1, 5]) {
      for (const q of [0, 1]) {
        const g = { uid: 'g', id: 'w_sword' as const, lv, q, opts: [{ k: 'hp' as const, q }] };
        expect(mainValue(g, 10) - mainValue(g, 0)).toBeCloseTo(0.2, 9);
        expect(optValue(g.opts[0], lv, 10) - optValue(g.opts[0], lv, 0)).toBeCloseTo(0.125, 9); // HP の主効果（+2.5%）の半分
        expect(baseBonus(g, 10)!.v - baseBonus(g, 0)!.v).toBeCloseTo(0.1, 9);
      }
    }
    const o = { k: 'atk' as const, q: 0.5 };
    const g = { uid: 'g', id: 'hal' as const, lv: 1, q: 0.5, opts: [o] };
    expect(gearBonuses({ ...g, plus: 5 }).atk! - gearBonuses(g).atk!).toBeCloseTo(0.05, 9);
  });
  it('オプションは主効果のちょうど半分（幅も強化の量も。DECISIONS 332）', () => {
    for (const [id, m] of Object.entries(GEAR_MAIN)) {
      const o = GEAR_OPT[m.key as keyof typeof GEAR_OPT];
      if (!o) continue;
      expect(o.min, m.key).toBeCloseTo(m.min / 2, 9);
      expect(o.max, m.key).toBeCloseTo(m.max / 2, 9);
      expect(optStep(m.key as keyof typeof GEAR_OPT), m.key).toBeCloseTo(mainStep(id as keyof typeof GEAR_MAIN) / 2, 9);
    }
  });
  it('伝説の固有効果は強化で伸びない', () => {
    expect(mainStep('l_scythe')).toBe(0);
  });
  it('10% 未満は小数1けたまで出す（少しの伸びも見える）', () => {
    expect(effectAmount('atk', 0.041)).toBe('+4.1%');
    expect(effectAmount('atk', 0.05)).toBe('+5%');
    expect(effectAmount('far', 0.174)).toBe('+17%');
  });
});
