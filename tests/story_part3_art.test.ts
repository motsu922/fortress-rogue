import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STORY_FACES, storyFaceUrl } from '../src/data/portraits';
import { STORY } from '../src/data/story';

describe('第三部の絵（DECISIONS 432）', () => {
  it('7〜9章に扉絵があり、出来事の絵が話に入っている', () => {
    const p3 = STORY.filter((c) => c.part === 3);
    expect(p3.map((c) => c.art)).toEqual(['ch7', 'ch8', 'ch9']);
    const cgs = p3.flatMap((c) => c.stages.flatMap((s) => [...s.before, ...s.after].map((l) => l.cg))).filter(Boolean);
    for (const id of ['ch7', 'ch8', 'ch9', 'ev_gate', 'ev_flowers', 'ev_ending3']) expect(cgs, id).toContain(id);
  });
  it('敬礼の絵は門を閉じた数日後に表示する', () => {
    const after = STORY.flatMap(c => c.stages).find(s => s.id === '9-6')!.after;
    expect(after.find(l => l.cg === 'ev_ending3')?.text).toContain('村の教会の鐘');
  });
  it('バルド・オルガ・ザカールの立ち絵があり、話で使われている', () => {
    for (const f of STORY_FACES) expect(existsSync(`public/${storyFaceUrl(f)}`), f).toBe(true);
    const lines = STORY.flatMap((c) => c.stages.flatMap((s) => [...s.before, ...s.after]));
    for (const f of STORY_FACES) expect(lines.some((l) => l.face === f), f).toBe(true);
    // 名前つきの語りのバルド・オルガには必ず立ち絵（声だけの行は除く）
    for (const l of lines) if (l.who === 'narr' && (l.name === 'バルド' || l.name === 'オルガ')) expect(l.face, l.text).toBeTruthy();
  });
});
