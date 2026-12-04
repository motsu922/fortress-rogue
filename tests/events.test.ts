import { describe, expect, it } from 'vitest';
import { EVENTS, EVENT_ALL_BONUS, EVENT_TIERS } from '../src/data/events';
import { STAGES, BOSS_STAGE } from '../src/data/stages';
import { STORY_ART } from '../src/data/story';
import { TANKS } from '../src/data/tanks';
import { eventDaysLeft, eventLeft, eventOf, recordEvent, sanitizeEvent, weekIndex } from '../src/meta/events';
import { newSave, sanitizeSave } from '../src/meta/collection';

describe('週替わりイベント（DECISIONS 193）', () => {
  it('データ：3段・敵と戦場と絵は実在。ボスは先頭だけ', () => {
    const stageIds = new Set([...STAGES.map((s) => s.id), BOSS_STAGE.id]);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) {
      expect(stageIds.has(e.stageId), e.id).toBe(true);
      expect(STORY_ART).toContain(e.art);
      expect(e.tiers).toHaveLength(3);
      for (const t of e.tiers) {
        expect(t.enemies.length).toBeGreaterThan(0);
        t.enemies.forEach((x, k) => {
          expect(TANKS[x.id], `${e.id} ${x.id}`).toBeDefined();
          if (k > 0) expect(TANKS[x.id].boss, `${e.id} ${x.id}`).toBeFalsy();
          if (!TANKS[x.id].monster) expect(x.level, `${e.id} ${x.id}`).toBeGreaterThan(0);
        });
      }
    }
  });
  it('週は月曜はじまり。週ごとに入れ替わり、ひと回りで戻る', () => {
    const mon = new Date(2026, 10, 30); // 月曜
    const sun = new Date(2026, 11, 6);
    const nextMon = new Date(2026, 11, 7);
    expect(weekIndex(mon)).toBe(weekIndex(sun));
    expect(weekIndex(nextMon)).toBe(weekIndex(mon) + 1);
    expect(eventOf(weekIndex(mon)).id).not.toBe(eventOf(weekIndex(nextMon)).id);
    expect(eventOf(10).id).toBe(eventOf(10 + EVENTS.length).id);
    expect(eventDaysLeft(mon)).toBe(7);
    expect(eventDaysLeft(sun)).toBe(1);
  });
  it('報酬は段ごとに週1回。3段でボーナス。週が変わると最初から', () => {
    const s = newSave();
    const g0 = s.gems;
    expect(recordEvent(s, 100, 0, false, 100).reward).toBeNull();
    expect(recordEvent(s, 100, 0, true, 100).reward).toEqual(EVENT_TIERS[0].reward);
    expect(recordEvent(s, 100, 0, true, 100).reward).toBeNull();
    expect(eventLeft(s, 100)).toBe(2);
    recordEvent(s, 100, 2, true, 100);
    const last = recordEvent(s, 100, 1, true, 100);
    expect(last.bonus).toEqual(EVENT_ALL_BONUS);
    expect(s.gems).toBe(g0 + EVENT_TIERS.reduce((a, t) => a + (t.reward.gems ?? 0), 0) + (EVENT_ALL_BONUS.gems ?? 0));
    expect(eventLeft(s, 100)).toBe(0);
    // 戦っている間に週が変わった：渡さない
    expect(recordEvent(s, 100, 0, true, 101).reward).toBeNull();
    expect(eventLeft(s, 101)).toBe(3);
    expect(recordEvent(s, 101, 0, true, 101).reward).toEqual(EVENT_TIERS[0].reward);
  });
  it('読み戻し', () => {
    expect(sanitizeEvent({ week: 5, cleared: [2, 0, 0, 7, 'x'], bonus: 1 })).toEqual({ week: 5, cleared: [0, 2], bonus: false });
    expect(sanitizeEvent({ cleared: [] })).toBeUndefined();
    expect(sanitizeSave({ coins: 0, gems: 0, event: { week: 3, cleared: [1], bonus: false } }).event).toEqual({ week: 3, cleared: [1], bonus: false });
  });
});
