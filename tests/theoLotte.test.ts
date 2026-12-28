import { describe, expect, it } from 'vitest';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

describe('テオ：弾の改造', () => {
  it('生活専任になり、過去の記録用に改造薬の定義を残す', () => {
    expect(HERO_LIST.some((d) => d.id === 'vulcan_titan')).toBe(false);
    expect(TANKS.vulcan_titan.weapons).toEqual(['normal', 'mod_scatter', 'mod_homing']);
    expect(TANKS.vulcan_titan.markOnHit).toBeUndefined();
  });
});

describe('ロッテ：決闘', () => {
  it('召喚に戻っていて、決闘の一弾を持つ', () => {
    expect(HERO_LIST.some((d) => d.id === 'phantom_mirage')).toBe(true);
    expect(TANKS.phantom_mirage.weapons).toContain('duel_shot');
    expect(WEAPONS.duel_shot.warhead.duel).toBeTruthy();
  });
});
