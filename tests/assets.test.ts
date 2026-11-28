import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

/** PNG の幅・高さ（IHDR） */
function pngSize(path: string) {
  const b = readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const manifest = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf8'));

describe('imported sprite sheets', () => {
  it('every registered sheet exists, is a whole grid of frames, and names a real class', () => {
    for (const [id, d] of Object.entries<any>(manifest.units ?? {})) {
      expect(TANKS[id as TankId], id).toBeDefined();
      const { w, h } = pngSize(`public/sprites/${d.file}`);
      expect(w % d.frameWidth, id).toBe(0);
      expect(h % d.frameHeight, id).toBe(0);
      for (const a of Object.values<any>(d.animations ?? {})) {
        expect(a.row * d.frameHeight < h, id).toBe(true);
        expect(a.frames * d.frameWidth <= w, id).toBe(true);
      }
    }
  });

  it('all imported classes share one frame size and scale (unified size and foot line)', () => {
    const defs = Object.values<any>(manifest.units ?? {});
    expect(defs.length).toBeGreaterThan(0);
    for (const d of defs) {
      expect([d.frameWidth, d.frameHeight, d.anchorY, d.scale]).toEqual([defs[0].frameWidth, defs[0].frameHeight, defs[0].anchorY, defs[0].scale]);
    }
  });
});
