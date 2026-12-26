import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import manifest from '../public/sprites/manifest.json';
import { MOBS } from '../src/data/swarm';

const NEW = ['skeleton_warrior', 'harpy', 'dark_elf_sniper', 'troll', 'goblin_shield', 'wisp'] as const;

describe('new monsters (DECISIONS 163)', () => {
  it('are defined with real weapons and have a sprite (temporary tint until art arrives)', () => {
    for (const id of NEW) {
      const d = TANKS[id];
      expect(d.monster).toBe(true);
      for (const w of d.weapons) expect(WEAPONS[w]).toBeTruthy();
      expect((manifest.units as Record<string, unknown>)[id]).toBeTruthy();
    }
  });

  it('起き上がる敵はいない：魔物と群れの雑魚に不死（reviveOnce）を持つものはない（DECISIONS 670）', () => {
    for (const d of Object.values(TANKS)) expect(d.reviveOnce, d.id).toBeUndefined();
    for (const m of Object.values(MOBS)) expect(m.reviveOnce, m.kind).toBeUndefined();
  });
});
