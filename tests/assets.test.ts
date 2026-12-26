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
      // 章ボス専用のシート（chapter_boss_N。DECISIONS 660）は魔物の名前ではなく章の番号
      // 見下ろしの本編だけの雑魚（mob_*。DECISIONS 711）と中ボス（mid_*。730）も魔物の一覧には入れない
      if (!id.includes(':') && !/^chapter_boss_([1-9]|1[0-2])$/.test(id) && !/^(mob|mid)_[a-z]+$/.test(id)) expect(TANKS[id as TankId], id).toBeDefined();
      const { w, h } = pngSize(`public/sprites/${d.file}`);
      expect(w % d.frameWidth, id).toBe(0);
      expect(h % d.frameHeight, id).toBe(0);
      expect(w, id).toBeLessThanOrEqual(4096); // 端末の画像の大きさの上限。長い動きは次の行へ折り返す
      const cols = w / d.frameWidth;
      for (const a of Object.values<any>(d.animations ?? {})) {
        // 1コマ目は start（空きマスを詰めたシート。DECISIONS 682）、無ければ row の頭。最後のコマまでシートの中
        const first = a.start ?? a.row * cols;
        expect(first + Math.max(1, a.frames) <= cols * (h / d.frameHeight), id).toBe(true);
      }
    }
  });

  it('every hero uses its own per-character sheet (the old party-sheet art is gone: all 14 redrawn, DECISIONS 152)', () => {
    // 一覧シート（古いタッチ）から作ったキャラは、描き直しで全員1体1枚のシートになった。どのキャラも「特殊」の行を持つ
    const heroes = Object.values(TANKS).filter((t) => !t.monster && !t.retired);
    expect(heroes.length).toBeGreaterThan(30);
    for (const t of heroes) {
      const d = manifest.units?.[t.id];
      expect(d, t.id).toBeDefined();
      expect(d.animations?.cast, t.id).toBeDefined();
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

  it('familiar sheets (cannon, soldier, knight) and the familiar shot match their manifest sizes (DECISIONS 265)', () => {
    for (const kind of ['cannon', 'soldier', 'knight']) {
      const d = manifest.familiars?.[kind];
      expect(d, kind).toBeDefined();
      const { w, h } = pngSize(`public/sprites/${d.file}`);
      const rows = Object.values<{ row: number; frames: number }>(d.animations);
      expect(rows.length).toBe(6);
      expect(h).toBe(d.frameHeight * rows.length);
      expect(w).toBe(d.frameWidth * Math.max(...rows.map((r) => r.frames)));
    }
    const s = manifest.familiarShot;
    const { w, h } = pngSize(`public/sprites/${s.file}`);
    expect([w, h]).toEqual([s.frameWidth * s.frames, s.frameHeight]);
  });
});
