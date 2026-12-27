import { describe, expect, it } from 'vitest';
import { poolOf } from '../src/meta/gacha';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { hasPortrait } from '../src/data/portraits';
import { existsSync, readFileSync } from 'node:fs';

describe('ストーリーの専用キャラが仲間になる（DECISIONS 479）', () => {
  it('ザカール（SSR）・ドラクス（SR）は召喚に出て、敵の冥府の召喚士・ドラクスは敵専用のまま', () => {
    const pool = poolOf('tank');
    expect(pool.find((p) => p.id === 'zakar')?.rarity).toBe('SSR');
    expect(pool.find((p) => p.id === 'drax_hunter')?.rarity).toBe('SR');
    expect(HERO_LIST.some((t) => t.id === 'abyss_summoner' || t.id === 'drax')).toBe(false);
    // 敵のわざ・強さは変わらない
    expect(TANKS.abyss_summoner.weapons).toEqual(['normal', 'airstrike', 'meteor']);
    expect(TANKS.drax.weapons).toEqual(['normal', 'bulwark', 'terrain']);
    expect(TANKS.drax.weaponNames?.terrain).toBe('大地割り');
  });
  it('絵：戦闘の姿は敵と同じ絵、一枚絵もある', () => {
    const m = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf-8'));
    // 描き直し後は同じ戦闘絵を別名でも書き出す。画像とコマの定義を両方照合する。
    for (const [id, enemy] of [['zakar', 'abyss_summoner'], ['drax_hunter', 'drax']] as const) {
      const { file, ...sheet } = m.units[id];
      const { file: enemyFile, ...enemySheet } = m.units[enemy];
      expect(enemyFile).toBe(`${enemy}.png`);
      expect(sheet).toEqual(enemySheet);
      const image = readFileSync(`public/sprites/${file}`);
      expect(image.equals(readFileSync(`public/sprites/${enemyFile}`))).toBe(true);
      expect(hasPortrait(id)).toBe(true);
      expect(existsSync(`public/portraits/${id}.webp`)).toBe(true);
    }
  });
});

describe('バルド・オルガ（DECISIONS 479）', () => {
  it('召喚に出て、絵がある', () => {
    const pool = poolOf('tank');
    expect(pool.find((p) => p.id === 'baldo')?.rarity).toBe('SR');
    expect(pool.find((p) => p.id === 'olga')?.rarity).toBe('SSR');
    const m = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf-8'));
    for (const id of ['baldo', 'olga'] as TankId[]) {
      expect(existsSync(`public/sprites/${m.units[id].file}`)).toBe(true);
      expect(hasPortrait(id)).toBe(true);
    }
  });
});
