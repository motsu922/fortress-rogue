import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { heightNorm } from '../src/rendering/spriteSheets';
import { UNIT_SCALE_NORM } from '../src/rendering/unitHeights';

describe('英雄の表示サイズ（DECISIONS 558）', () => {
  it('入手可能な英雄を再計測しても表から抜けない', () => {
    const ids = new Set(readFileSync('tools/sprites/hero_ids.txt', 'utf8').trim().split(/\s+/));
    for (const { id } of HERO_LIST) {
      expect(ids.has(id), id).toBe(true);
      expect(UNIT_SCALE_NORM[id], id).toBeGreaterThan(0);
    }
  });
  it('シノの補正はスキンにも適用し、移動距離は6体分のまま', () => {
    expect(heightNorm('shino')).toBeCloseTo(12 / 11, 3);
    expect(heightNorm('shino@skin')).toBe(heightNorm('shino'));
    expect(WEAPONS.iai.iaiBodies).toBe(6);
  });
});
