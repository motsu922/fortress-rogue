import { describe, expect, it } from 'vitest';
import { STORY } from '../src/data/story';
import { newSave } from '../src/meta/collection';
import { recordStory, storyOpenChapter } from '../src/meta/story';

describe('ストーリー画面で開く章（DECISIONS 498）', () => {
  it('リセット後（何もクリアしていない）に前の第3章を頼まれても第1章を開く', () => {
    const s = newSave();
    expect(storyOpenChapter(s, 3)).toBe(1);
    expect(storyOpenChapter(s, undefined)).toBe(1);
    expect(storyOpenChapter(s, 999)).toBe(1);
  });
  it('解放された章はそのまま開き、何も頼まれなければ次に遊ぶステージの章', () => {
    const s = newSave();
    for (const c of STORY.slice(0, 2)) for (const st of c.stages) recordStory(s, st.id, 1);
    expect(storyOpenChapter(s, 1)).toBe(1);
    expect(storyOpenChapter(s, 3)).toBe(3);
    expect(storyOpenChapter(s, undefined)).toBe(3);
    expect(storyOpenChapter(s, 4)).toBe(3);
  });
});
