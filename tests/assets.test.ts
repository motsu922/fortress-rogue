import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MONSTER_LIST, TANK_LIST, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

/** PNG の幅・高さ（IHDR） */
function pngSize(path: string) {
  const b = readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const manifest = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf8'));

describe('imported sprite sheets', () => {
  it('every registered sheet exists, is a whole grid of frames, and names a real unit', () => {
    const all: [string, any][] = [...Object.entries<any>(manifest.units ?? {}), ...Object.entries<any>(manifest.unused ?? {}).map(([k, d]): [string, any] => [`unused:${k}`, d])];
    for (const [id, d] of all) {
      if (!id.includes(':')) expect(TANKS[id as TankId], id).toBeDefined();
      const { w, h } = pngSize(`public/sprites/${d.file}`);
      expect(w % d.frameWidth, id).toBe(0);
      expect(h % d.frameHeight, id).toBe(0);
      for (const a of Object.values<any>(d.animations ?? {})) {
        expect(a.row * d.frameHeight < h, id).toBe(true);
        expect(a.frames * d.frameWidth <= w, id).toBe(true);
      }
    }
  });

  it('hero classes from the party sheet share one frame size and scale (unified size and foot line)', () => {
    // 盗賊は専用のシート（特殊＝跳躍の行つき）から変換するので別の大きさ。表示倍率・足元の高さはそろえる
    const defs = TANK_LIST.filter((t) => t.id !== 'phantom').map((t) => manifest.units?.[t.id]).filter(Boolean);
    expect(defs.length).toBeGreaterThan(0);
    expect(manifest.units.phantom.scale).toBe(defs[0].scale);
    for (const d of defs) {
      expect([d.frameWidth, d.frameHeight, d.anchorY, d.scale]).toEqual([defs[0].frameWidth, defs[0].frameHeight, defs[0].anchorY, defs[0].scale]);
    }
  });

  it('monster sheets cover the goblins, orcs and the dragon boss, with a special (cast) row', () => {
    for (const id of ['goblin_archer', 'goblin_bomber', 'goblin_shaman', 'orc_warrior', 'orc_chief', 'necromancer', 'dragon', 'phantom']) {
      expect(manifest.units[id], id).toBeDefined();
      expect(manifest.units[id].animations.cast.frames, id).toBeGreaterThan(1);
    }
    expect(manifest.infantry).toBeUndefined(); // 歩兵は廃止
  });

  it('every class and monster that can appear in battle has artwork (units without art were removed)', () => {
    for (const d of [...TANK_LIST, ...MONSTER_LIST]) expect(manifest.units?.[d.id], d.id).toBeDefined();
  });
});
