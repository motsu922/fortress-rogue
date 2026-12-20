import { describe, expect, it } from 'vitest';
import { ASTRAL, impactArt, waveWidth } from '../src/effects/astralFx';
import { MELEE } from '../src/meta/melee';
import { TEAM_MARK } from '../src/rendering/teamMark';

describe('戦闘の表示', () => {
  it('8×8のシートで5種類を12コマずつ、最後の4コマを彗星に使う', () => {
    expect(Object.values(ASTRAL)).toEqual([0, 12, 24, 36, 48, 60]);
    expect(ASTRAL.comet + 4).toBe(8 * 8);
  });

  it('直撃演出はわざの属性を優先し、範囲と子弾の大きさを制限する', () => {
    expect(impactArt('regen', 'flame')).toBe('wings');
    expect(impactArt('meteor')).toBe('blast');
    expect(impactArt('frost')).toBe('star');
    expect(impactArt('magic', 'flame')).toBe('blast');
    expect(impactArt('bow')).toBeNull();
    expect(waveWidth(200, false)).toBe(238);
    expect(waveWidth(20, true)).toBe(60);
    expect(waveWidth(200, true)).toBe(78);
    expect(waveWidth(0, false)).toBe(88);
  });

  it('4組すべてに別の色と印を割り当てる', () => {
    expect(new Set(TEAM_MARK).size).toBe(4);
    expect(new Set(MELEE.colors).size).toBe(4);
    expect(TEAM_MARK).toHaveLength(MELEE.colors.length);
  });
});
