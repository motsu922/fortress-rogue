import { describe, expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { pairHint, partnersOf, partyHints } from '../src/meta/synergy';

describe('編成と測定条件', () => {
  it('既存の技の相性だけで全英雄に異なる相手が5人以上いる', () => {
    for (const hero of HERO_LIST) {
      const partners = partnersOf(hero.id);
      const ids = new Set(partners.map(p => p.id));
      expect(ids.has(hero.id)).toBe(false);
      expect(ids.size).toBe(partners.length);
      expect(ids.size, hero.name).toBeGreaterThanOrEqual(5);
      for (const { id, title, text } of partners) {
        expect(pairHint(id, hero.id)).toEqual({ title, text });
      }
    }
    expect(pairHint('dragonblood', 'firework_maker')?.title).toBe('壁越し');
    expect(pairHint('guardian', 'iron_gunner')?.title).toBe('護衛');
    expect(pairHint('clock_tinker', 'smoke_alchemist')).toBeUndefined();
  });

  it('仲間2人の順序によらず候補を出す', () => {
    expect(pairHint('flower_fairy', 'smoke_alchemist')?.title).toBe('毒の雲');
    expect(pairHint('frost_witch', 'flower_fairy')?.title).toBe('凍結');
    expect(pairHint('shadow_hunter', 'flower_fairy')?.title).toBe('足止め');
    expect(partyHints(['shino', 'phantom', 'cat_blades'])).toHaveLength(3);
    expect(pairHint('shino', 'shino')).toBeUndefined();
  });
});
