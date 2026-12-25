/**
 * ストーリーの進み具合：ステージごとの★（0〜3）。順に解放し、初めてのクリア・初めての★3でダイヤ。DECISIONS 176。
 */
import { STORY, STORY_REWARD, STORY_STAGES, chapterOf, storyStage } from '../data/story';
import type { TankId } from '../data/tanks';
import { storyTurnGoal } from '../data/swarm';
import { addUnit } from './collection';
import type { SaveData } from './collection';

export interface StoryProgress {
  /** ステージID → 取った★の数（1〜3。クリアしていなければ無し） */
  stars: Record<string, number>;
}

export function sanitizeStory(raw: unknown): StoryProgress {
  const out: StoryProgress = { stars: {} };
  const st = raw && typeof raw === 'object' ? (raw as { stars?: unknown }).stars : null;
  if (st && typeof st === 'object') {
    for (const [k, v] of Object.entries(st as Record<string, unknown>)) {
      if (storyStage(k) && typeof v === 'number' && v >= 1) out.stars[k] = Math.min(3, Math.floor(v));
    }
  }
  return out;
}

export function storyStars(save: SaveData, id: string): number {
  return save.story?.stars[id] ?? 0;
}
/** 遊べるか：最初のステージ、または1つ前をクリアしている */
export function storyUnlocked(save: SaveData, id: string): boolean {
  const i = STORY_STAGES.findIndex((s) => s.id === id);
  if (i < 0) return false;
  return i === 0 || storyStars(save, STORY_STAGES[i - 1].id) > 0;
}
/** 次に遊ぶステージ（全部クリアなら最後） */
export function nextStoryStage(save: SaveData): string {
  return (STORY_STAGES.find((s) => storyStars(save, s.id) === 0) ?? STORY_STAGES[STORY_STAGES.length - 1]).id;
}

/**
 * ストーリー画面で開く章（DECISIONS 498）。頼まれた章がまだ解放されていなければ（データをリセットした後など）、
 * 次に遊ぶステージの章を開く。Phaser はデータ無しで開き直すと前のデータ（前に見ていた章）を使い回すため、ここで確かめる。
 */
export function storyOpenChapter(save: SaveData, want?: number): number {
  const ch = want !== undefined ? STORY.find((c) => c.id === want) : undefined;
  if (ch && storyUnlocked(save, ch.stages[0].id)) return ch.id;
  return chapterOf(nextStoryStage(save))?.id ?? STORY[0].id;
}

/** 戦闘の結果の★：勝利で★1、仲間が誰も倒れなければ★2、目標ターン数（見下ろしは秒）以内でさらに★1 */
export function judgeStars(id: string, r: { win: boolean; allAlive: boolean; turns: number; valley?: { seconds: number; goal: number } }): { stars: number; checks: [boolean, boolean, boolean] } {
  const s = storyStage(id);
  const checks: [boolean, boolean, boolean] = [r.win, r.win && r.allAlive, r.win && !!s && (r.valley ? r.valley.seconds <= r.valley.goal + 1e-6 : r.turns <= storyTurnGoal(s.id, s.turnGoal, s.enemies))];
  return { stars: checks.filter(Boolean).length, checks };
}

/** 結果を記録してダイヤを渡す（初めてのクリア・初めての★3は1回だけ） */
export function recordStory(save: SaveData, id: string, stars: number): { gems: number; firstClear: boolean; firstThree: boolean; joined?: TankId; soul?: TankId } {
  const s = storyStage(id);
  if (!s || stars <= 0) return { gems: 0, firstClear: false, firstThree: false };
  save.story ??= { stars: {} };
  const prev = storyStars(save, id);
  const firstClear = prev === 0;
  const firstThree = stars >= 3 && prev < 3;
  const gems = (firstClear ? (s.boss ? STORY_REWARD.firstClearBoss : STORY_REWARD.firstClear) : 0) + (firstThree ? STORY_REWARD.threeStars : 0);
  save.story.stars[id] = Math.max(prev, stars);
  save.gems += gems;
  // 初クリアで加わる英雄がすでにいれば、その英雄の魂を1個だけ受け取る。
  const reward = firstClear ? s.joins : undefined;
  const soul = reward && save.tanks[reward] ? reward : undefined;
  const joined = !soul ? reward : undefined;
  if (reward) addUnit(save, reward);
  return { gems, firstClear, firstThree, joined, soul };
}
