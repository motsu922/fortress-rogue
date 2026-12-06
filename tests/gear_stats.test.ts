import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { effectiveTankDef } from '../src/combat/loadout';
import { GEAR_STAT_COUNT } from '../src/data/gear';
import { gearMods, gearRarity, rollGear, sanitizeGear, statValue } from '../src/meta/gear';
import { speedOf } from '../src/data/turns';
import type { Rarity } from '../src/data/tanks';

describe('装備品の基礎ステータス（DECISIONS 258）', () => {
  it('どの装備にも1種類以上つき、数はレアリティで決まる（R1・SR2・SSR3、種類は重ならない）', () => {
    const rng = new Rng(7);
    for (const want of ['R', 'SR', 'SSR'] as Rarity[]) {
      for (let i = 0; i < 40; i++) {
        const g = rollGear('hal', rng, `t${want}${i}`, want);
        const n = GEAR_STAT_COUNT[gearRarity(g)];
        expect(g.stats!.length).toBe(n);
        expect(n).toBeGreaterThanOrEqual(1);
        expect(new Set(g.stats!.map((s) => s.k)).size).toBe(n);
      }
    }
  });

  it('レアリティが高いほど量が大きい（同じ q でも SSR > SR > R）', () => {
    const mk = (rar: Rarity) => {
      const rng = new Rng(3);
      for (let i = 0; i < 400; i++) {
        const g = rollGear('mina', rng, `x${i}`, rar);
        if (gearRarity(g) === rar) return g;
      }
      throw new Error('no gear');
    };
    const v = (rar: Rarity) => {
      const g = mk(rar);
      return statValue(g, { k: 'atk', q: 0.5 }, 0);
    };
    expect(v('SSR')).toBeGreaterThan(v('SR'));
    expect(v('SR')).toBeGreaterThan(v('R'));
  });

  it('防御力は受けるダメージを減らし、素早さは手番を早める（戦闘の性能に効く）', () => {
    const g = sanitizeGear({ uid: 'g1', id: 'hal', q: 0.5, subs: [], stats: [{ k: 'def', q: 1 }, { k: 'spd', q: 1 }] })!;
    const base = effectiveTankDef('storm');
    const eq = effectiveTankDef('storm', 'hal', 0, 0, gearMods(g));
    expect(eq.armor).toBeLessThan(base.armor);
    expect(speedOf(eq)).toBeGreaterThan(speedOf(base));
  });

  it('基礎ステータスの無い古い装備は、読み込み時に uid から決まるものが付く（毎回同じ）', () => {
    const a = sanitizeGear({ uid: 'g9', id: 'gou', q: 0.3, subs: [] })!;
    const b = sanitizeGear({ uid: 'g9', id: 'gou', q: 0.3, subs: [] })!;
    expect(a.stats!.length).toBe(GEAR_STAT_COUNT[gearRarity(a)]);
    expect(a.stats).toEqual(b.stats);
  });
});
