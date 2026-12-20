import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COMMON_SFX_IDS, SFX_IDS, sfxUrl, shotSfx } from '../src/data/sfx';
import { TANKS } from '../src/data/tanks';

describe('効果音の音源', () => {
  it('すべての効果音に、小さめの音源ファイルがある', () => {
    let total = 0;
    for (const id of SFX_IDS) {
      const f = join(__dirname, '..', 'public', sfxUrl(id));
      expect(existsSync(f), f).toBe(true);
      const size = statSync(f).size;
      expect(size).toBeGreaterThan(1000);
      // 画面で読み込む先バレだけは提供された4秒のステレオMP3を再圧縮しない。
      expect(size).toBeLessThan(id === 'summon_alert' ? 100_000 : 60_000);
      total += size;
    }
    expect(total).toBeLessThan(800_000);
    expect(COMMON_SFX_IDS).not.toContain('summon_alert');
  });

  it('撃つ音は弾の見た目（職業）で分かれる', () => {
    expect(shotSfx('arrow', 'storm')).toBe('bow');
    expect(shotSfx('bullet', 'phantom_mirage')).toBe('gun');
    expect(shotSfx('potion', 'vulcan_titan')).toBe('throw');
    expect(shotSfx('orb', 'vulcan')).toBe('magic_cast');
    expect(shotSfx('orb', 'medic')).toBe('holy_cast');
    for (const d of Object.values(TANKS)) expect(SFX_IDS).toContain(shotSfx(d.projectile, d.chassis));
  });
});
