import { expect, it } from 'vitest';
import { hitsOf, splitHits } from '../src/data/multiHit';
import { makeValleyHero } from '../src/data/valleyKit';
import { HERO_LIST } from '../src/data/tanks';
import { skillText } from '../src/data/skillText';

it('多段ヒット：分けても合計は変わらず、最後が重い。少ないダメージは発数を減らす', () => {
  for (const total of [1, 2, 3, 7, 40, 999]) for (const hits of [1, 3, 6]) {
    const parts = splitHits(total, hits);
    expect(parts.reduce((a, b) => a + b)).toBe(total);
    expect(parts.length).toBe(Math.min(hits, total));
    expect(parts.every(n => n > 0)).toBe(true);
    expect(parts.at(-1)).toBe(Math.max(...parts));
  }
});

it('多段の技はどれも実在して説明に発数が出る', () => {
  const multi = HERO_LIST.flatMap(t => makeValleyHero(t).kit!.moves.filter(m => hitsOf(t.id, m.w.id) > 1).map(m => [t.id, m.w.id]));
  expect(new Set(multi.map(String)).size).toBe(17);
  for (const [hero, weapon] of multi) expect(skillText(hero, weapon)).toContain(hitsOf(hero, weapon) + '連続');
});
