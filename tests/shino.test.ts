import { describe, expect, it } from 'vitest';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { weaponIcon } from '../src/data/icons';
import { existsSync } from 'node:fs';

describe('シノ', () => {
  it('召喚に参加し、3つのわざの絵と立ち絵、戦闘の絵が揃う', () => {
    const d = TANKS.shino;
    expect(HERO_LIST).toContain(d);
    expect(d.rarity).toBe('SSR');
    expect(existsSync('public/sprites/shino.png')).toBe(true);
    expect(existsSync('public/portraits/shino.webp')).toBe(true);
    for (const w of d.weapons) expect(existsSync('public/sprites/icons/' + weaponIcon(d, w) + '.webp')).toBe(true);
  });
});
