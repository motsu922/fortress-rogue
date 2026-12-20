import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SUMMON_FILMS, summonTier } from '../src/data/summon';

describe('星の召喚動画', () => {
  it.each(['R', 'SR', 'SSR'] as const)('単発 %s の動画はアプリに同梱できる H.264 MP4', rarity => {
    const tier = summonTier([{ rarity }]);
    expect(tier).toBe(rarity);
    const data = readFileSync('public/' + SUMMON_FILMS[tier].src);
    expect(data.toString('ascii', 4, 8)).toBe('ftyp');
    expect(data.includes('avc1')).toBe(true);
    expect(data.indexOf('moov')).toBeLessThan(data.indexOf('mdat'));
  });

  it('10連は最高レア度を採用し、順番も重複も変更しない', () => {
    const results = Array.from({length: 10}, (_, i) => ({ id: i, rarity: i === 5 ? 'SR' as const : 'R' as const }));
    expect(summonTier(results)).toBe('SR');
    const ssr = { id: 3, rarity: 'SSR' as const };
    const mixed = Object.freeze([results[0], ssr, ...results.slice(2, 9), ssr]);
    expect(summonTier(mixed)).toBe('SSR');
    expect(mixed[1]).toBe(mixed[9]);
    expect(new Set(Object.values(SUMMON_FILMS).map(f => f.src)).size).toBe(3);
  });
});
