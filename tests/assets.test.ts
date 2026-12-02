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
    // 盗賊は専用のシート（特殊＝跳躍の行つき・大きくくっきりした原画）から変換するので、コマの大きさ・表示倍率が別
    // 専用シート（盗賊・詳しいシートのガチャ限定キャラ）は「特殊」の行を持ち、コマの大きさが別。一覧シートから作ったものだけを比べる
    // 一覧シートから作ったキャラはイラストが古いため抹消した（DECISIONS 145）が、絵は残しているので抹消したキャラも含めて確かめる
    const defs = Object.values(TANKS).filter((t) => !t.monster).map((t) => manifest.units?.[t.id]).filter((d) => d && !d.animations?.cast);
    expect(defs.length).toBeGreaterThan(0);
    for (const d of defs) {
      expect([d.frameWidth, d.frameHeight, d.anchorY, d.scale]).toEqual([defs[0].frameWidth, defs[0].frameHeight, defs[0].anchorY, defs[0].scale]);
    }
  });

  it('monster sheets cover the goblins, orcs and the dragon boss, with a special (cast) row', () => {
    for (const id of ['goblin_archer', 'goblin_bomber', 'goblin_shaman', 'orc_warrior', 'orc_chief', 'necromancer', 'dragon']) {
      expect(manifest.units[id], id).toBeDefined();
      expect(manifest.units[id].animations.cast.frames, id).toBeGreaterThan(1);
    }
    expect(manifest.infantry).toBeUndefined(); // 歩兵は廃止
  });

  it('every class and monster that can appear in battle has artwork (units without art were removed)', () => {
    for (const d of [...TANK_LIST, ...MONSTER_LIST]) expect(manifest.units?.[d.id], d.id).toBeDefined();
  });
});
