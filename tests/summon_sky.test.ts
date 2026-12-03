import { describe, expect, it } from 'vitest';
import { SUMMON_DAY_SKIES, summonSky } from '../src/data/summon';
import { Rng } from '../src/core/rng';

describe('召喚の空', () => {
  it('星空は SSR 確定のときだけ。夕焼けは SSR が期待できる（SSR がいなくても少しだけ出る）。ふつうは明るい昼', () => {
    const rng = new Rng(7);
    const r = () => rng.next();
    const count = (ssr: boolean) => {
      const c: Record<string, number> = {};
      for (let i = 0; i < 4000; i++) {
        const s = summonSky(ssr, r);
        c[s] = (c[s] ?? 0) + 1;
      }
      return c;
    };
    const no = count(false);
    expect(no.starryNight ?? 0).toBe(0);
    expect(no.goldenSunset / 4000).toBeGreaterThan(0.08);
    expect(no.goldenSunset / 4000).toBeLessThan(0.16);
    for (const d of SUMMON_DAY_SKIES) expect(no[d] / 4000, d).toBeGreaterThan(0.25); // 昼の3種がまんべんなく
    const yes = count(true);
    expect(Object.keys(yes).sort()).toEqual(['goldenSunset', 'starryNight']);
    expect(yes.starryNight).toBeGreaterThan(yes.goldenSunset);
  });
});
