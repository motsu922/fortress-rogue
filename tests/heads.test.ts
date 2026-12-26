import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { UNIT_LIST } from '../src/data/tanks';
import { HEAD_FIT } from '../src/data/heads';

/** 頭の当たり（クリティカル）を絵に合わせた（DECISIONS 474） */
describe('頭の当たり（クリティカル）', () => {
  const sprites = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf-8')).units as Record<string, unknown>;

  it('絵のあるキャラは、ボス以外すべて頭の範囲を絵に合わせてある', () => {
    for (const d of UNIT_LIST) {
      if (!sprites[d.id] || d.boss) continue;
      expect(HEAD_FIT[d.id], d.id).toBeTruthy();
      expect(d.weakPoints, d.id).toEqual(HEAD_FIT[d.id]);
    }
  });

  it('どのキャラにも頭があり、体の当たり判定の中に収まっている（頭だけに当たる弾が素通りしない）', () => {
    for (const d of UNIT_LIST) {
      expect(d.weakPoints.length, d.id).toBeGreaterThan(0);
      for (const w of d.weakPoints) {
        expect(w.x >= -d.hitbox.w / 2 - 0.5 && w.x + w.w <= d.hitbox.w / 2 + 1, `${d.id} x`).toBe(true);
        expect(w.y >= -d.hitbox.h - 1 && w.y + w.h <= 0, `${d.id} y`).toBe(true);
      }
    }
  });
});
