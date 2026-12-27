import { describe, expect, it } from 'vitest';
import { PART_NAME, STORY, partOf } from '../src/data/story';
import { TANKS } from '../src/data/tanks';

describe('第三部「冥府の門」（7〜9章）', () => {
  const part3 = STORY.filter((c) => partOf(c) === 3);
  it('7〜9章が6ステージずつ、最後はボス', () => {
    expect(part3.map((c) => c.id)).toEqual([7, 8, 9]);
    for (const c of part3) {
      expect(c.stages.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `${c.id}-${n}`));
      expect(c.stages[5].boss).toBe(true);
    }
    expect(PART_NAME[3].title).toBe('第三部');
  });
  it('どのステージにも戦闘の前と後の会話がある', () => {
    for (const s of part3.flatMap((c) => c.stages)) {
      expect(s.before.length, s.id).toBeGreaterThan(0);
      expect(s.after.length, s.id).toBeGreaterThan(0);
    }
  });
  it('話し手は実在のキャラか語り。名前つきの語りは一枚絵の無い人だけ', () => {
    const ids = new Set<string>(Object.keys(TANKS));
    const noArt = new Set(['バルド', 'バルド（声）', 'オルガ', 'リナ（声）', '？？？']);
    for (const s of part3.flatMap((c) => c.stages)) {
      for (const e of s.enemies) expect(ids.has(e.id), `${s.id} ${e.id}`).toBe(true);
      for (const l of [...s.before, ...s.after]) {
        if (l.who === 'narr') {
          if (l.name) expect(noArt.has(l.name), l.name).toBe(true);
        } else expect(ids.has(l.who), l.who).toBe(true);
        expect(l.text.length, l.text).toBeLessThanOrEqual(50);
      }
    }
  });
  it('第三部で終わる', () => {
    const last = part3[2].stages[5].after;
    expect(last[last.length - 1].text).toBe('ウィンクルクロニクル 第三部 完。');
  });
});
