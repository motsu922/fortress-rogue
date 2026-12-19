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

/** 頭は体の箱の内側にあるので、弾の進む向きで頭を見る（DECISIONS 508） */
describe('弾の向きで見る頭の判定', () => {
  const wh = WEAPONS.normal.warhead;
  const def = TANKS.storm;
  const hb = def.hitbox;
  const head = def.weakPoints[0];
  const target = { id: 1, x: 100, y: 200, facing: 1 as const, def };
  const hit = (x: number, y: number, dir?: { x: number; y: number }) => computeHit(target, { x, y, directTankId: 1, dir }, wh, 1, DEFAULT_HIT)?.hitType;
  const top = 200 - hb.h;
  const faceY = 200 + head.y + head.h / 2;
  it('上から落ちてきた弾が頭の真上の縁に当たる → クリティカル（向きを見ないと体の命中だった）', () => {
    expect(hit(100, top + 0.5)).toBe('direct');
    expect(hit(100, top + 0.5, { x: 40, y: 300 })).toBe('weak');
  });
  it('横から顔の高さで当たる → クリティカル。前からも後ろからも', () => {
    expect(hit(100 + hb.w / 2 - 0.5, faceY, { x: -400, y: 0 })).toBe('weak');
    expect(hit(100 - hb.w / 2 + 0.5, faceY, { x: 400, y: 0 })).toBe('weak');
  });
  it('胸の高さ・肩の外側は頭まで届かない → ふつうの命中', () => {
    expect(hit(100 + hb.w / 2 - 0.5, 200 - 10, { x: -400, y: 0 })).toBe('direct');
    expect(hit(100 + hb.w / 2 - 0.5, top + 0.5, { x: 0, y: 300 })).toBe('direct');
  });
});

/** 雷と使い魔の攻撃は、頭に当たってもクリティカルにしない（DECISIONS 509） */
describe('雷・使い魔はクリティカルにならない', async () => {
  const { Battle } = await import('../src/core/battle');
  const b = new Battle({
    seed: 1, stageId: 'canyon', mode: 'vsAi',
    units: [
      { tankId: 'vulcan', team: 0, controller: 'ai', difficulty: 'hard', name: 'A' },
      { tankId: 'guardian', team: 1, controller: 'ai', difficulty: 'hard', name: 'B' },
    ],
  });
  const [a, t] = b.tanks;
  const head = b.defOf(t).weakPoints[0];
  const hx = t.x + head.x * t.facing + (head.w / 2) * t.facing;
  const hy = t.y + head.y + head.h / 2;
  const down = { x: 0, y: 300 };
  it('ふつうの弾は頭でクリティカル', () => {
    expect(b.hitFor(a, t, hx, hy, t.id, WEAPONS.normal.warhead, 'normal', { dir: down })?.hitType).toBe('weak');
  });
  it('雷のわざ（雷撃・雷槍・月雷）の直撃はふつうの命中', () => {
    for (const id of ['thunder', 'thunder_spear', 'moon_thunder'] as const) expect(b.hitFor(a, t, hx, hy, t.id, WEAPONS[id].warhead, id, { dir: down })?.hitType, id).toBe('direct');
  });
  it('使い魔の弾はふつうの命中', () => {
    expect(b.hitFor(a, t, hx, hy, t.id, WEAPONS.normal.warhead, 'normal', { dir: down, familiar: true })?.hitType).toBe('direct');
  });
});
