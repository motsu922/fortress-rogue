import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { portraitCrop, PORTRAIT_FOCUS, STORY_FACE_FOCUS } from '../src/data/portraitFocus';
import { hasPortrait, portraitUrl, PORTRAITS, PORTRAIT_H, PORTRAIT_W, STORY_FACES, storyFaceUrl, talkFit } from '../src/data/portraits';
import { STORY, STORY_ART } from '../src/data/story';

const lines = STORY.flatMap((chapter) => chapter.stages.flatMap((stage) => [...stage.before, ...stage.after]));

describe('ストーリーと立ち絵の画角（DECISIONS 613）', () => {
  it('すべての章と出来事の絵が会話で使われ、声だけの語りを除いて話者に立ち絵がある', () => {
    const scenes = new Set(lines.flatMap((line) => line.cg && line.cg !== 'none' ? [line.cg] : []));
    expect(scenes).toEqual(new Set(STORY_ART));
    for (const id of scenes) expect(existsSync(`public/story/${id}.webp`), id).toBe(true);
    for (const line of lines) {
      if (line.who !== 'narr' && !line.face) expect(hasPortrait(line.who), line.text).toBe(true);
      if (line.face) expect(existsSync('public/' + storyFaceUrl(line.face)), line.face).toBe(true);
      if (line.who === 'narr' && line.name?.includes('（声）')) expect(line.face).toBeUndefined();
    }
  });

  it('紫晶竜と影の紫晶竜を別の絵にする', () => {
    const dragons = lines.filter((l) => l.who === 'dragon');
    expect(dragons.find((l) => l.name === '紫晶竜')?.face).toBe('dragon');
    expect(dragons.find((l) => l.name === '影の紫晶竜')?.face).toBe('shadow_dragon');
  });

  it('どの立ち絵も視線の基準があり、横長の帯、召喚の札、拡大表示で目が枠に入る', () => {
    const images = [
      ...PORTRAITS.map((id) => [portraitUrl(id), PORTRAIT_FOCUS[id]] as const),
      ...STORY_FACES.map((id) => [storyFaceUrl(id), STORY_FACE_FOCUS[id]] as const),
    ];
    for (const [id, eyes] of images) {
      expect(eyes, id).toBeDefined();
      if (!eyes) continue;
      const [x, y] = eyes;
      expect(x, id).toBeGreaterThan(0);
      expect(y, id).toBeGreaterThan(0);
      expect(x, id).toBeLessThan(PORTRAIT_W);
      expect(y, id).toBeLessThan(PORTRAIT_H);
    }
    for (const id of PORTRAITS) {
      const [x, y] = PORTRAIT_FOCUS[id]!;
      for (const [w, h] of [[480, 160], [258, 278], [180, 190], [420, 310]]) {
        const crop = portraitCrop(id, w, h);
        expect(x - crop.x, id).toBeGreaterThan(24);
        expect(crop.x + w - x, id).toBeGreaterThan(24);
        expect(y - crop.y, id).toBeGreaterThan(16);
        expect(crop.y + h - y, id).toBeGreaterThan(16);
      }
    }
  });

  it('同じ人物でも会話用の別姿は独立した絵と視線を持つ', () => {
    for (const id of ['baldo', 'olga', 'zakar', 'drax'] as const) {
      const normal = readFileSync('public/' + portraitUrl(id));
      const alternate = readFileSync('public/' + storyFaceUrl(id));
      expect(normal.equals(alternate), id).toBe(false);
      expect(STORY_FACE_FOCUS[id], id).not.toEqual(PORTRAIT_FOCUS[id]);
    }
  });

  it('会話の左右で頭飾りの高さが違っても視線がそろう', () => {
    const box = { top: 12, bottom: 628, left: 8, right: 472, cx: 310 };
    for (const eyeY of [140, 190]) {
      const fit = talkFit(box, false, eyeY);
      expect(fit.footY - (box.bottom - eyeY) * fit.scale).toBeCloseTo(264);
      expect((fit.originX * PORTRAIT_W - box.left) * fit.scale).toBeLessThanOrEqual(250.001);
      expect(talkFit(box, true, eyeY).originX).toBeCloseTo(1 - fit.originX);
    }
  });
});
