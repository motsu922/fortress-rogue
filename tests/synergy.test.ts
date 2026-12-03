import { describe, expect, it } from 'vitest';
import { shooterFactor, teamSynergy } from '../src/meta/synergy';
import { TANKS } from '../src/data/tanks';

describe('連鎖の相性（編成の表示）', () => {
  it('まっすぐ撃つ銃士は味方を通しやすく、剣だけのキャラは撃たない', () => {
    expect(shooterFactor(TANKS.phantom_mirage)).toBe(1);
    expect(shooterFactor(TANKS.storm)).toBeLessThan(1);
    expect(shooterFactor(TANKS.phantom_mirage)).toBeGreaterThan(shooterFactor(TANKS.guardian));
  });
  it('SSR を通す編成ほど相性が高い（星1〜5）。いちばん良い組み合わせが先頭', () => {
    const weak = teamSynergy(['guardian', 'phantom', 'medic']);
    const strong = teamSynergy(['phantom_mirage', 'star_princess', 'magic_marksman']);
    expect(strong.stars).toBeGreaterThan(weak.stars);
    expect(strong.stars).toBeLessThanOrEqual(5);
    expect(weak.stars).toBeGreaterThanOrEqual(1);
    expect(strong.pairs[0].tier).toBe('SSR');
    expect(strong.pairs[0].text).toContain('覚醒');
  });
});
