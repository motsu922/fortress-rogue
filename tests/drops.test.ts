import { describe, expect, it } from 'vitest';
import { newSave } from '../src/meta/collection';
import { claimDrops, GEAR_DROP, rollDrop } from '../src/meta/drops';
import { gearRarity } from '../src/meta/gear';

/** 装備は敵のドロップで手に入る（DECISIONS 130） */
describe('装備のドロップ', () => {
  it('同じ戦闘・同じ敵なら同じ物が落ちる（決定論的）', () => {
    for (let s = 0; s < 50; s++) expect(rollDrop(s, 3, 'normal', false, 10, 20)).toEqual(rollDrop(s, 3, 'normal', false, 10, 20));
  });

  it('落ちる確率とレアリティは難易度の設定どおり（おおよそ）', () => {
    const N = 6000;
    let n = 0;
    const by = { R: 0, SR: 0, SSR: 0 };
    for (let s = 0; s < N; s++) {
      const d = rollDrop(s * 31 + 7, s % 5, 'hard', false, 0, 0);
      if (!d) continue;
      n++;
      by[d.rarity]++;
    }
    expect(n / N).toBeGreaterThan(GEAR_DROP.chance.hard - 0.03);
    expect(n / N).toBeLessThan(GEAR_DROP.chance.hard + 0.03);
    expect(by.SSR / n).toBeGreaterThan(GEAR_DROP.rates.hard.SSR - 0.025);
    expect(by.SSR / n).toBeLessThan(GEAR_DROP.rates.hard.SSR + 0.025);
    expect(by.SR / n).toBeGreaterThan(GEAR_DROP.rates.hard.SR - 0.04);
    expect(by.R).toBeGreaterThan(by.SR);
  });

  it('ボスは必ず落とし、SR以上', () => {
    for (let s = 0; s < 200; s++) {
      const d = rollDrop(s, 0, 'easy', true, 0, 0);
      expect(d).not.toBeNull();
      expect(d!.rarity).not.toBe('R');
    }
  });

  it('拾うと所持品に加わり、強さはそのレアリティの幅に入る', () => {
    const save = newSave();
    const before = save.gear.length;
    const drops = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ ...rollDrop(99, i, 'hard', true, 0, 0)! }));
    const items = claimDrops(save, 99, drops);
    expect(save.gear.length).toBe(before + drops.length);
    items.forEach((g, i) => {
      expect(g.id).toBe(drops[i].id);
      expect(gearRarity(g)).toBe(drops[i].rarity);
    });
  });
});
