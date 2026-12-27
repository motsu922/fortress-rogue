import { describe, expect, it } from 'vitest';
import { damageStyleOf } from '../src/data/control';
import { HERO_LIST } from '../src/data/tanks';

describe('準備が整ったときのコントロール系の火力', () => {
  it('英雄の役割とは別に、主なダメージ源で分類する', () => {
    expect(HERO_LIST.filter(h => damageStyleOf(h.id) === 'control').map(h => h.id).sort()).toEqual([
      'abyss_knight', 'anemone', 'dragonblood', 'flower_fairy', 'magnet_tinker', 'marionetta', 'powder_alchemist',
    ]);
    expect(damageStyleOf('shino')).toBe('aggro');
  });
});
