import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

describe('押すだけの固有スキル（2ターン続く場。DECISIONS 161）', () => {
  it('月影の魔女・蒼雷の竜騎士・天翼の聖騎士が持つ。狙わない（弾を撃たない）', () => {
    expect(TANKS.moon_witch.weapons).toContain('moon_night');
    expect(TANKS.storm_dragoon.weapons).toContain('storm_cloud');
    expect(TANKS.seraph_knight.weapons).toContain('sanctuary');
    for (const w of ['moon_night', 'storm_cloud', 'sanctuary'] as const) expect(WEAPONS[w].instant?.turns).toBe(2);
  });
});
