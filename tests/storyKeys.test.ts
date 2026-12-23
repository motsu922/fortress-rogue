import { describe, expect, it } from 'vitest';
import { STAGE_DESIGN, STORY_KEYS } from '../src/data/storyDesign';
import { heroStoryKeys, storyKeyCheck } from '../src/meta/storyKeys';

describe('攻略のかぎと編成（編成画面の印）', () => {
  it('かぎの無いステージは何も出さない', () => {
    expect(storyKeyCheck(undefined, ['storm'])).toBeNull();
    expect(storyKeyCheck(STAGE_DESIGN['1-1'], ['storm'])).toBeNull();
  });

  it('必須のかぎ：合う仲間がいなければ ok=false、入れれば ok=true', () => {
    const d = STAGE_DESIGN['1-3']; // 地形を壊す（必須）
    expect(d.must).toBe(true);
    const off = storyKeyCheck(d, ['storm', 'guardian', 'medic'])!;
    expect(off).toMatchObject({ must: true, covered: [], ok: false });
    const on = storyKeyCheck(d, ['storm', 'vulcan', 'medic'])!;
    expect(on).toMatchObject({ covered: ['break'], ok: true });
  });

  it('必須でかぎが2つ：どちらか1つで足りる', () => {
    const d = Object.values(STAGE_DESIGN).find((s) => s.must && s.keys.length === 2 && s.keys[0] === 'straight' && s.keys[1] === 'pierce')!;
    expect(d).toBeDefined();
    const c = storyKeyCheck({ keys: ['straight', 'pierce'], must: true }, ['iron_gunner'])!;
    expect(c.covered).toEqual(['straight', 'pierce']);
    const one = storyKeyCheck(d, ['gambler'])!;
    expect(one.covered).toEqual(['straight']);
    expect(one.ok).toBe(true);
  });

  it('必須でないかぎは、そろわなくても ok（すすめるだけ）', () => {
    const c = storyKeyCheck({ keys: ['leap', 'above'] }, ['medic'])!;
    expect(c).toMatchObject({ must: false, covered: [], ok: true });
  });

  it('英雄ごとのかぎ：ステージのかぎのうち、その英雄が使えるものだけ', () => {
    expect(heroStoryKeys('vulcan', ['break', 'above', 'guard'])).toEqual(['break', 'above']);
    expect(heroStoryKeys('medic', ['break', 'above'])).toEqual([]);
    for (const k of Object.keys(STORY_KEYS) as (keyof typeof STORY_KEYS)[]) {
      for (const h of STORY_KEYS[k].heroes) expect(heroStoryKeys(h, [k])).toEqual([k]);
    }
  });

  it('必須のステージは、すべてどこかの英雄で印が出る（印の出ない必須は無い）', () => {
    for (const [id, d] of Object.entries(STAGE_DESIGN)) {
      if (!d.must) continue;
      const all = [...new Set(d.keys.flatMap((k) => STORY_KEYS[k].heroes))];
      expect(storyKeyCheck(d, all)?.ok, id).toBe(true);
    }
  });
});
