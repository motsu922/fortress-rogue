/**
 * ストーリーの「攻略のかぎ」（DECISIONS 426）と編成の照らし合わせ。編成画面で、かぎに合う仲間の印と、
 * 今の3人でかぎがそろっているかの印を出すのに使う（純粋関数。描画は SelectScene）。
 * 「必須」のステージは、かぎのどれか1つを使える仲間がいればよい（tests/storyDesign.test.ts と同じ考え）。
 */
import { STORY_KEYS } from '../data/storyDesign';
import type { StageDesign, StoryKey } from '../data/storyDesign';
import type { TankId } from '../data/tanks';

/** その英雄が使える、このステージのかぎ（ステージに書いた順） */
export function heroStoryKeys(tank: TankId, keys: readonly StoryKey[]): StoryKey[] {
  return keys.filter((k) => STORY_KEYS[k].heroes.includes(tank));
}

export interface StoryKeyCheck {
  keys: StoryKey[];
  must: boolean;
  /** 編成の誰かが使えるかぎ */
  covered: StoryKey[];
  /** 必須のステージでかぎが1つもそろっていなければ false（必須でなければいつも true） */
  ok: boolean;
}

/** かぎの無いステージ・ストーリー以外は null */
export function storyKeyCheck(design: Pick<StageDesign, 'keys' | 'must'> | undefined, team: readonly TankId[]): StoryKeyCheck | null {
  if (!design || design.keys.length === 0) return null;
  const keys = [...design.keys];
  const covered = keys.filter((k) => team.some((t) => STORY_KEYS[k].heroes.includes(t)));
  const must = !!design.must;
  return { keys, must, covered, ok: !must || covered.length > 0 };
}
