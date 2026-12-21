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
  it('グレン・セツナは並べたときにシノと同じ身長。変身後は一回り大きく、大技の素材には倍率をかけない', () => {
    // 変身後の大きさは立ち絵の縦（グレンの竜人）か、四つ足なら体長（セツナの狼）で比べる（611）
    for (const [id, key, height] of [['glen', 'form:glen_drake', 77], ['setsuna', 'form:setsuna_wolf', 81]] as const) {
      const h = heightNorm(id) * 69;
      expect(Math.abs(h - heightNorm('shino') * 70)).toBeLessThan(2);
      expect(heightNorm(key) * height).toBeGreaterThan(h);
      expect(heightNorm(key + '_roar')).toBe(1);
    }
  });
  it('シノの補正はスキンにも適用し、移動距離は6体分のまま', () => {
    expect(heightNorm('shino')).toBeCloseTo(12 / 11, 3);
    expect(heightNorm('shino@skin')).toBe(heightNorm('shino'));
    expect(WEAPONS.iai.iaiBodies).toBe(6);
  });
});
