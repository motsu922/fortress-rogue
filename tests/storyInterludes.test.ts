import { describe, expect, it } from 'vitest';
import { STORY, STORY_STAGES } from '../src/data/story';
import { STORY_INTERLUDES } from '../src/data/storyInterludes';
import { TANKS } from '../src/data/tanks';

describe('章の合間の会話（仲間4人の物語）', () => {
  it('各章に2本ずつ、全部で12本', () => {
    expect(Object.keys(STORY_INTERLUDES)).toHaveLength(12);
    // 第一部・第二部（1〜6章）に2本ずつ。第三部は本編の会話に入っている
    for (const c of STORY.filter((c) => c.id <= 6)) expect(c.stages.filter((s) => STORY_INTERLUDES[s.id]).length).toBe(2);
  });
  it('どれも実在のステージで、初めて挑むときの会話の頭に入っている', () => {
    for (const [id, lines] of Object.entries(STORY_INTERLUDES)) {
      const st = STORY_STAGES.find((s) => s.id === id);
      expect(st, id).toBeDefined();
      expect(st!.before.slice(0, lines.length)).toEqual(lines);
      expect(st!.before.length).toBeGreaterThan(lines.length); // もとの会話も残っている
    }
  });
  it('話し手は語りかキャラ、語りで始まり語りで終わる', () => {
    const ids = new Set<string>(Object.keys(TANKS));
    for (const lines of Object.values(STORY_INTERLUDES)) {
      expect(lines[0].who).toBe('narr');
      expect(lines[lines.length - 1].who).toBe('narr');
      for (const l of lines) {
        if (l.who !== 'narr') expect(ids.has(l.who)).toBe(true);
        expect(l.text.length).toBeLessThanOrEqual(50);
      }
    }
  });
  it('1-2 で加わるルミナは、それより前の会話に出ない', () => {
    expect(Object.keys(STORY_INTERLUDES)).not.toContain('1-1');
    expect(Object.keys(STORY_INTERLUDES)).not.toContain('1-2');
  });
});
