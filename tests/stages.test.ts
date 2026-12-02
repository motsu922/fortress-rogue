import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { EASY_STAGES, NORMAL_STAGES, STAGES } from '../src/data/stages';
import { stageFor } from '../src/meta/expedition';
import { generateTerrain } from '../src/terrain/generate';

/** 地表の高さの差（橋・小島・岩柱は除いて、地面が続く所だけ見る） */
function surfaceSpan(stageId: string) {
  const st = STAGES.find((s) => s.id === stageId)!;
  const t = generateTerrain(st, 7);
  const ys: number[] = [];
  for (let x = 40; x < st.width - 40; x += 10) {
    if (st.gaps.some((g) => x >= g.x - 4 && x <= g.x + g.w + 4)) continue;
    if (st.pillars?.some((p) => Math.abs(x - p.x) < p.w + 6)) continue; // 岩柱は地表に数えない
    // 小島・板を飛ばすため、下から上へたどって地面の上端を探す
    let y = t.height - 1;
    while (y > 0 && !t.isSolid(x, y)) y--;
    while (y > 0 && t.isSolid(x, y - 1)) y--;
    ys.push(y);
  }
  return Math.max(...ys) - Math.min(...ys);
}

describe('ステージ', () => {
  it('はじめ向けが3つ以上、全部で9つ以上ある', () => {
    expect(EASY_STAGES.length).toBeGreaterThanOrEqual(3);
    expect(STAGES.length).toBeGreaterThanOrEqual(9);
    expect(new Set(STAGES.map((s) => s.id)).size).toBe(STAGES.length);
  });

  it('はじめ向けのステージは高低差が少ない（地表の高さの差が60未満）。通常のステージはもっと大きい', () => {
    for (const s of EASY_STAGES) expect(surfaceSpan(s.id), s.id).toBeLessThan(60);
    // 通常のステージ（新しく足した段々・つり橋も含む）はおおむね高低差がある
    expect(surfaceSpan('terraces')).toBeGreaterThan(150);
  });

  it('どのステージでも戦闘を始められ、全員が地面の上に立つ', () => {
    for (const s of STAGES) {
      const b = new Battle({
        seed: 3,
        stageId: s.id,
        mode: 'vsAi',
        units: [
          { tankId: 'storm', team: 0, controller: 'ai', difficulty: 'normal', name: 'P' },
          { tankId: 'vulcan', team: 1, controller: 'ai', difficulty: 'normal', name: 'E1' },
          { tankId: 'medic', team: 1, controller: 'ai', difficulty: 'normal', name: 'E2' },
        ],
      });
      for (let i = 0; i < 600 && b.phase === 'settling'; i++) b.step();
      for (const t of b.tanks) {
        expect(t.alive, `${s.id} ${t.name}`).toBe(true);
        expect(t.y, `${s.id} ${t.name}`).toBeLessThan(s.height - 20);
      }
    }
  });

  it('遠征：はじめての遠征の最初の2階は、はじめ向けのステージ。深い遠征や先の階は通常のステージ', () => {
    const easy = new Set(EASY_STAGES.map((s) => s.id));
    const normal = new Set(NORMAL_STAGES.map((s) => s.id));
    for (let seed = 0; seed < 40; seed++) {
      expect(easy.has(stageFor({ depth: 1 }, 0, seed))).toBe(true);
      expect(easy.has(stageFor({ depth: 1 }, 1, seed))).toBe(true);
      expect(normal.has(stageFor({ depth: 1 }, 4, seed))).toBe(true);
      expect(normal.has(stageFor({ depth: 2 }, 0, seed))).toBe(true);
    }
    // 3階目は混ざる
    const third = new Set(Array.from({ length: 40 }, (_, seed) => easy.has(stageFor({ depth: 1 }, 2, seed))));
    expect(third.size).toBe(2);
  });
});
