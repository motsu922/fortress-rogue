import { describe, expect, it } from 'vitest';
import { getStage, BOSS_STAGE, STAGES } from '../src/data/stages';
import { STORY, STORY_REWARD, STORY_STAGES } from '../src/data/story';
import { TANKS } from '../src/data/tanks';
import { ARENA, arenaOpponents, nextRank, rankIndex, recordArena, rerollArena, sanitizeArena } from '../src/meta/arena';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { judgeStars, nextStoryStage, recordStory, sanitizeStory, storyUnlocked } from '../src/meta/story';

describe('ストーリーのデータ', () => {
  it('4部×3章・各6ステージ（各章の最後はボス）。敵・戦場・話し手はすべて実在する', () => {
    expect(STORY).toHaveLength(12);
    for (const c of STORY) {
      expect(c.stages).toHaveLength(6);
      expect(c.stages[5].boss).toBe(true);
      expect(c.part).toBe(Math.ceil(c.id / 3));
    }
    const stageIds = new Set([...STAGES.map((s) => s.id), BOSS_STAGE.id]);
    for (const s of STORY_STAGES) {
      expect(stageIds.has(s.stageId)).toBe(true);
      expect(getStage(s.stageId).id).toBe(s.stageId);
      expect(s.enemies.length).toBeGreaterThan(0);
      for (const e of s.enemies) expect(TANKS[e.id], `${s.id} ${e.id}`).toBeDefined();
      for (const l of [...s.before, ...s.after]) if (l.who !== 'narr') expect(TANKS[l.who], `${s.id} ${l.who}`).toBeDefined();
      expect(s.before.length + s.after.length).toBeGreaterThan(2);
    }
    expect(new Set(STORY_STAGES.map((s) => s.id)).size).toBe(STORY_STAGES.length);
    // 各章の最後はボス
    for (const c of STORY) expect(c.stages[c.stages.length - 1].boss).toBe(true);
  });
});

describe('ストーリーの進行', () => {
  it('順に解放され、★は条件の数。ダイヤは初回クリアと初めての★3だけ', () => {
    const s = newSave();
    const gems0 = s.gems;
    expect(nextStoryStage(s)).toBe('1-1');
    expect(storyUnlocked(s, '1-1')).toBe(true);
    expect(storyUnlocked(s, '1-2')).toBe(false);
    expect(judgeStars('1-1', { win: false, allAlive: true, valley: { seconds: 1, goal: 20 } }).stars).toBe(0);
    expect(judgeStars('1-1', { win: true, allAlive: false, valley: { seconds: 99, goal: 20 } }).stars).toBe(1);
    expect(judgeStars('1-1', { win: true, allAlive: true, valley: { seconds: 99, goal: 20 } }).stars).toBe(2);
    expect(judgeStars('1-1', { win: true, allAlive: true, valley: { seconds: 20, goal: 20 } }).stars).toBe(3);
    const a = recordStory(s, '1-1', 2);
    expect(a.gems).toBe(STORY_REWARD.firstClear);
    expect(storyUnlocked(s, '1-2')).toBe(true);
    expect(nextStoryStage(s)).toBe('1-2');
    expect(recordStory(s, '1-1', 2).gems).toBe(0);
    expect(recordStory(s, '1-1', 3).gems).toBe(STORY_REWARD.threeStars);
    expect(recordStory(s, '1-1', 3).gems).toBe(0);
    expect(recordStory(s, '1-1', 1).gems).toBe(0);
    expect(s.story!.stars['1-1']).toBe(3);
    expect(s.gems).toBe(gems0 + STORY_REWARD.firstClear + STORY_REWARD.threeStars);
    expect(recordStory(s, '1-6', 1).gems).toBe(STORY_REWARD.firstClearBoss);
  });
  it('はじめの一行は弓使い・騎士・聖職者。魔法使いは 1-2 を初めてクリアすると仲間に加わる（DECISIONS 244）', () => {
    const s = newSave();
    expect(s.team.map((t) => t.tank)).toEqual(['storm', 'guardian', 'medic']);
    expect(s.units.some((u) => u.tank === 'vulcan')).toBe(false);
    expect(recordStory(s, '1-1', 3).joined).toBeUndefined();
    expect(recordStory(s, '1-2', 1).joined).toBe('vulcan');
    expect(s.units.filter((u) => u.tank === 'vulcan').length).toBe(1);
    expect(recordStory(s, '1-2', 3).joined).toBeUndefined();
    expect(s.souls?.vulcan).toBeUndefined();
    const owned = newSave();
    owned.units.push({ uid: 'u4', tank: 'vulcan', stars: 3, skills: {}, xp: 0 });
    owned.tanks.vulcan = 1;
    expect(recordStory(owned, '1-2', 1).soul).toBe('vulcan');
    expect(recordStory(owned, '1-2', 3).soul).toBeUndefined();
    expect(owned.souls?.vulcan).toBe(1);
    expect(s.units.filter((u) => u.tank === 'vulcan').length).toBe(1);
  });
  it('読み戻し：知らないステージ・壊れた値は捨てる', () => {
    expect(sanitizeStory({ stars: { '1-1': 5, 'x-9': 2, '1-2': 'a', '1-3': 0 } })).toEqual({ stars: { '1-1': 3 } });
    const s = sanitizeSave({ coins: 1, gems: 1, story: { stars: { '2-1': 2 } } });
    expect(s.story!.stars['2-1']).toBe(2);
  });
});

describe('対戦（ランク戦）', () => {
  it('相手は3組（挑戦しやすい・互角・格上）、英雄3人ずつ。種で決まり、入れ替えで変わる', () => {
    const s = newSave();
    const a = arenaOpponents(s);
    expect(a).toHaveLength(3);
    expect(a.map((o) => o.tier)).toEqual([0, 1, 2]);
    for (const o of a) {
      expect(o.heroes).toHaveLength(3);
      expect(new Set(o.heroes.map((h) => h.tankId)).size).toBe(3);
      for (const h of o.heroes) expect(TANKS[h.tankId].monster).toBeFalsy();
    }
    expect(arenaOpponents(s)).toEqual(a);
    expect(a[2].heroes[0].level).toBeGreaterThanOrEqual(a[0].heroes[0].level);
    rerollArena(s);
    expect(arenaOpponents(s)).not.toEqual(a);
  });
  it('無料の入れ替え回数は保存され、広告完了か翌日まで増えない', () => {
    const s = newSave();
    expect(rerollArena(s, false, '2026-12-22')).toBe(true);
    s.arena = sanitizeArena(s.arena);
    const seed = s.arena!.seed;
    expect(rerollArena(s, false, '2026-12-22')).toBe(false);
    expect(s.arena!.seed).toBe(seed);
    expect(rerollArena(s, true, '2026-12-22')).toBe(true);
    expect(rerollArena(s, false, '2026-12-22')).toBe(false);
    expect(rerollArena(s, false, '2026-12-23')).toBe(true);
    expect(s.arena!.seed).toBe(seed + 2);
  });
  it('勝つとポイントとダイヤ、負けると減る（0未満にはならない）。ランクが上がる', () => {
    const s = newSave();
    const g0 = s.gems;
    const w = recordArena(s, 2, true);
    expect(w.delta).toBe(ARENA.tiers[2].win);
    expect(w.gems).toBe(300);
    expect(s.gems).toBe(g0 + ARENA.gems.base);
    const l = recordArena(s, 1, false);
    expect(l.delta).toBe(ARENA.tiers[1].lose);
    expect(l.gems).toBe(0);
    const big = recordArena(s, 0, false);
    expect(s.arena!.points).toBeGreaterThanOrEqual(0);
    expect(big.points).toBe(s.arena!.points);
    s.arena!.points = 95;
    // 次のランクには昇格戦に勝って上がる（DECISIONS 464）：手前で止まる
    expect(recordArena(s, 1, true).rankUp).toBe(false);
    expect(s.arena!.points).toBe(99);
    expect(rankIndex(s.arena!.points)).toBe(0);
    expect(nextRank(0)!.need).toBe(100);
    expect(nextRank(5000)).toBeNull();
    expect(sanitizeArena({ points: -3, best: 'x' })).toEqual({ points: 0, best: 0, wins: 0, losses: 0, seed: 0 });
  });
});

describe('ストーリーの一枚絵', () => {
  it('会話の cg はどれも決まった絵で、絵のファイルがある', async () => {
    const { STORY_ART, STORY_STAGES } = await import('../src/data/story');
    const { existsSync } = await import('fs');
    const used = STORY_STAGES.flatMap((s) => [...s.before, ...s.after]).map((l) => l.cg).filter((c): c is NonNullable<typeof c> => !!c && c !== 'none');
    expect(used.length).toBeGreaterThan(0);
    for (const c of used) expect(STORY_ART).toContain(c);
    for (const a of STORY_ART) expect(existsSync(`public/story/${a}.webp`)).toBe(true);
    expect(existsSync('public/sprites/ui/shard.png')).toBe(true);
  });
});
