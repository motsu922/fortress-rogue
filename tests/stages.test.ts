import { describe, expect, it } from 'vitest';
import { EASY_STAGES, NORMAL_STAGES, STAGES } from '../src/data/stages';
import { stageFor } from '../src/meta/expedition';

describe('ステージ', () => {
  it('はじめ向けが3つ以上、全部で9つ以上ある', () => {
    expect(EASY_STAGES.length).toBeGreaterThanOrEqual(3);
    expect(STAGES.length).toBeGreaterThanOrEqual(9);
    expect(new Set(STAGES.map((s) => s.id)).size).toBe(STAGES.length);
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
