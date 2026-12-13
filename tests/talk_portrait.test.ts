import { describe, expect, it } from 'vitest';
import { TALK_FIG_H, TALK_FIG_W, TALK_FLOOR, TALK_TOP, talkFit } from '../src/data/portraits';

/** 会話の立ち絵をそろえる（DECISIONS 430） */
describe('talkFit', () => {
  it('立っている絵は高さがそろい、頭が同じ高さに来る', () => {
    for (const b of [{ top: 74, bottom: 614, left: 19, right: 461, cx: 257 }, { top: 210, bottom: 614, left: 120, right: 360, cx: 242 }]) {
      const f = talkFit(b, false);
      const h = (b.bottom - b.top) * f.scale;
      if ((b.right - b.left) * f.scale < TALK_FIG_W - 0.01) expect(h).toBeCloseTo(TALK_FIG_H);
      expect(f.footY - h).toBeCloseTo(TALK_TOP);
    }
  });
  it('横に広い低い絵は幅で抑え、せりふの枠より上に浮かない', () => {
    const f = talkFit({ top: 330, bottom: 614, left: 19, right: 461, cx: 233 }, false);
    expect((461 - 19) * f.scale).toBeCloseTo(TALK_FIG_W);
    expect(f.footY).toBe(TALK_FLOOR);
  });
  it('右に立つ人は反転するので、横の中心も反転する', () => {
    const b = { top: 100, bottom: 614, left: 19, right: 461, cx: 200 };
    expect(talkFit(b, true).originX).toBeCloseTo(1 - talkFit(b, false).originX);
  });
});
