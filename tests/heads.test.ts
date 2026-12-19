import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { UNIT_LIST, TANKS } from '../src/data/tanks';
import { HEAD_FIT } from '../src/data/heads';
import { computeHit } from '../src/combat/damage';
import { DEFAULT_HIT } from '../src/data/hit';
import { WEAPONS } from '../src/data/weapons';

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

  it('英雄は顔（頭の範囲の中ほど）に当てるとクリティカル、胸に当てるとふつうの命中', () => {
    const wh = WEAPONS.normal.warhead;
    for (const id of ['storm', 'guardian', 'dusk_mage'] as const) {
      const def = TANKS[id];
      const head = def.weakPoints[0];
      const target = { id: 1, x: 100, y: 200, facing: 1 as const, def };
      const face = computeHit(target, { x: 100 + head.x + head.w / 2, y: 200 + head.y + head.h / 2, directTankId: 1 }, wh, 1, DEFAULT_HIT);
      expect(face?.hitType, id).toBe('weak');
      const chest = computeHit(target, { x: 100, y: 200 - 8, directTankId: 1 }, wh, 1, DEFAULT_HIT);
      expect(chest?.hitType, id).toBe('direct');
    }
  });
});
