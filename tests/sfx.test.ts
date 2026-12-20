import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COMMON_SFX_IDS, IMPACT_SFX, SFX_BASS, SFX_IDS, launchSfx, sfxUrl, shotSfx } from '../src/data/sfx';
import { HERO_SHOTS } from '../src/data/heroShots';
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

  it('全音源に短い低音が付き、先バレの余韻は次のポキューンと重ならない', () => {
    for (const id of SFX_IDS) {
      const [from, to, sec, level, tail] = SFX_BASS[id];
      for (const hz of [from, to, tail ?? to]) {
        expect(hz, id).toBeGreaterThanOrEqual(50);
        expect(hz, id).toBeLessThanOrEqual(235);
      }
      expect(sec, id).toBeGreaterThan(.04);
      expect(sec, id).toBeLessThan(.5);
      expect(level, id).toBeGreaterThan(0);
      expect(level, id).toBeLessThan(.2);
    }
    expect(SFX_BASS.summon_alert[2]).toBeLessThan(.2);
    expect(SFX_BASS.summon_alert[4]).toBeUndefined();
  });

  it('撃つ音は弾の見た目（職業）で分かれる', () => {
    expect(shotSfx('arrow', 'storm')).toBe('bow');
    expect(shotSfx('bullet', 'phantom_mirage')).toBe('gun');
    expect(shotSfx('potion', 'vulcan_titan')).toBe('throw');
    expect(shotSfx('orb', 'vulcan')).toBe('magic_cast');
    expect(shotSfx('orb', 'medic')).toBe('holy_cast');
    for (const d of Object.values(TANKS)) expect(SFX_IDS).toContain(shotSfx(d.projectile, d.chassis));
  });

  it('英雄の投げる物に合った撃つ音・着弾に重ねる音がある（DECISIONS 579）', () => {
    expect(launchSfx('frost_witch', 'orb', 'frost_witch')).toBe('shot_icicle');
    expect(launchSfx('glen', 'orb', undefined)).toBe('shot_fireball');
    expect(launchSfx('setsuna', 'orb', undefined)).toBe('shot_icicle');
    expect(launchSfx('gambler', 'blade', 'gambler')).toBe('shot_card');
    expect(launchSfx('medic', 'orb', 'medic')).toBe('holy_cast');
    for (const d of Object.values(TANKS)) expect(SFX_IDS).toContain(launchSfx(d.id, d.projectile, d.chassis));
    for (const hs of Object.values(HERO_SHOTS)) expect(SFX_IDS).toContain(IMPACT_SFX[hs!.fx]);
  });
});
