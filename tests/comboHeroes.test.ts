import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { poolOf } from '../src/meta/gacha';

describe('組み合わせの4人：召喚と性能', () => {
  it('召喚に出る（イグニス・ヒバナは SSR、レオナは SSR（DECISIONS 497）、マグナは SR）', () => {
    const pool = poolOf('tank');
    expect(pool.find((p) => p.id === 'life_mage')?.rarity).toBe('SSR');
    expect(pool.find((p) => p.id === 'firework_maker')?.rarity).toBe('SSR');
    expect(pool.find((p) => p.id === 'magnet_tinker')?.rarity).toBe('SR');
    expect(pool.find((p) => p.id === 'flag_captain')?.rarity).toBe('SSR');
    expect(TANKS.life_mage.twinTurn?.self).toBe(0.05);
  });
});

describe('イグニスの3つ目のわざ「再燃」（DECISIONS 506）', () => {
  it('イグニスのわざは3つ', () => {
    expect(TANKS.life_mage.weapons).toEqual(['flame_bolt', 'life_flame', 'rekindle']);
  });
});
