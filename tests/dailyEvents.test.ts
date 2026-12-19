import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { DAILY_EVENT, DAILY_EVENTS, DAILY_EVENT_KINDS, DAILY_EVENT_TIERS } from '../src/data/dailyEvents';
import { MOBS } from '../src/data/swarm';
import { TANKS } from '../src/data/tanks';
import { addDailyEventAd, dailyEventAdLeft, dailyEventEnemies, dailyEventKills, dailyEventKinds, dailyEventLeft, dailyEventPayout, recordDailyEvent, sanitizeDailyEvent, spendDailyEvent } from '../src/meta/dailyEvents';
import { newSave, sanitizeSave } from '../src/meta/collection';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

describe('日替わりの収集イベント（DECISIONS 470）', () => {
  it('平日は曜日ごとに1つ、土日は5つ全部', () => {
    // 2026-12-14 は月曜
    expect(dailyEventKinds(day(2026, 12, 14))).toEqual(['gold']);
    expect(dailyEventKinds(day(2026, 12, 15))).toEqual(['stone']);
    expect(dailyEventKinds(day(2026, 12, 16))).toEqual(['book']);
    expect(dailyEventKinds(day(2026, 12, 17))).toEqual(['gear']);
    expect(dailyEventKinds(day(2026, 12, 18))).toEqual(['gem']);
    expect(dailyEventKinds(day(2026, 12, 19))).toEqual([...DAILY_EVENT_KINDS]);
    expect(dailyEventKinds(day(2026, 12, 20))).toEqual([...DAILY_EVENT_KINDS]);
  });

  it('1日2回まで。広告1回で+1回、2回まで足せる。日が変わると戻る', () => {
    const s = newSave();
    const d1 = '2026-12-17';
    expect(dailyEventLeft(s, d1)).toBe(2);
    expect(spendDailyEvent(s, d1)).toBe(true);
    expect(spendDailyEvent(s, d1)).toBe(true);
    expect(spendDailyEvent(s, d1)).toBe(false);
    expect(dailyEventLeft(s, d1)).toBe(0);
    expect(addDailyEventAd(s, d1)).toBe(true);
    expect(dailyEventLeft(s, d1)).toBe(1);
    expect(addDailyEventAd(s, d1)).toBe(true);
    expect(addDailyEventAd(s, d1)).toBe(false);
    expect(dailyEventAdLeft(s, d1)).toBe(0);
    expect(dailyEventLeft(s, d1)).toBe(2);
    expect(spendDailyEvent(s, d1)).toBe(true);
    expect(spendDailyEvent(s, d1)).toBe(true);
    expect(spendDailyEvent(s, d1)).toBe(false);
    // 翌日
    expect(dailyEventLeft(s, '2026-12-18')).toBe(DAILY_EVENT.perDay);
    expect(dailyEventAdLeft(s, '2026-12-18')).toBe(DAILY_EVENT.adPerDay);
  });

  it('広告は先に見ておいてもよい（回数は 2＋広告 まで）', () => {
    const s = newSave();
    const d = '2026-12-19';
    addDailyEventAd(s, d);
    addDailyEventAd(s, d);
    expect(dailyEventLeft(s, d)).toBe(4);
  });

  it('保存データの読み直し：おかしな値は直し、記録が無ければそのまま', () => {
    expect(sanitizeDailyEvent(undefined)).toBeUndefined();
    expect(sanitizeDailyEvent({ day: 'x', used: -3, ads: 99 })).toEqual({ day: '', used: 0, ads: DAILY_EVENT.adPerDay });
    const s = newSave();
    spendDailyEvent(s, '2026-12-17');
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.dailyEvent).toEqual({ day: '2026-12-17', used: 1, ads: 0 });
  });

  it('敵の並び：3つの波、最後の波が1体多い。見た目は群れの表から', () => {
    for (const kind of DAILY_EVENT_KINDS) {
      DAILY_EVENT_TIERS.forEach((t, tier) => {
        const es = dailyEventEnemies(kind, tier);
        const main = es.filter((e) => e.splitFrom === undefined && e.mob !== 'mimic');
        // 宝晶の大発生（DECISIONS 478）：強い段は最後の波に晶王竜と子分が足される
        const kingFrom = DAILY_EVENTS[kind].kingFrom;
        const extra = kingFrom !== undefined && tier >= kingFrom ? 1 + (MOBS.crystal_king.rare?.calls?.count ?? 0) : 0;
        expect(main.length).toBe(t.perWave * DAILY_EVENT.waves + 1 + extra);
        for (let w = 0; w < DAILY_EVENT.waves; w++) {
          const n = main.filter((e) => e.wave === w).length;
          expect(n).toBe(t.perWave + (w === DAILY_EVENT.waves - 1 ? 1 + extra : 0));
        }
        for (const e of es) {
          expect(TANKS[e.tankId], `${kind} ${e.mob}`).toBeDefined();
          expect(e.tankId).toBe(MOBS[e.mob].look);
          expect(e.mobScale).toBe(t.mobScale);
        }
        // 分かれる子は親（キングスライム）のすぐ後ろ
        es.forEach((e, i) => {
          if (e.splitFrom !== undefined) expect(es[i + e.splitFrom].mob).toBe('king_slime');
        });
      });
    }
  });

  it('装備の日：宝箱（ミミック）が段ごとに 2・3・4 個、波に分けて置かれる', () => {
    [2, 3, 4].forEach((n, tier) => {
      const m = dailyEventEnemies('gear', tier).filter((e) => e.mob === 'mimic');
      expect(m.length).toBe(n);
      expect(new Set(m.map((e) => e.wave)).size).toBe(Math.min(n, DAILY_EVENT.waves));
    });
    expect(dailyEventEnemies('gold', 2).some((e) => e.mob === 'mimic')).toBe(false);
  });

  it('報酬：勝てば満額、負けたら倒した割合（切り捨て）', () => {
    expect(dailyEventPayout('gold', 0, true, 3, 13)).toEqual(DAILY_EVENTS.gold.reward[0]);
    expect(dailyEventPayout('gold', 0, false, 0, 13)).toEqual({});
    expect(dailyEventPayout('gold', 1, false, 8, 16)).toEqual({ coins: 3000 });
    expect(dailyEventPayout('stone', 2, false, 10, 19)).toEqual({ stone: 14, gem: 1 });
    expect(dailyEventPayout('book', 2, false, 0, 0)).toEqual({});
    const s = newSave();
    const before = s.coins;
    recordDailyEvent(s, 'gold', 2, true, 19, 19);
    expect(s.coins - before).toBe(10000);
  });

  it('倒した数：宝箱と分かれて出てくる子は数えない。まだ出ていない波は倒していない', () => {
    const t = (o: object) => ({ team: 1, alive: true, ...o });
    const r = dailyEventKills([
      { team: 0, alive: false },
      t({ alive: false }),
      t({ alive: false, dormant: true }),
      t({ alive: true }),
      t({ alive: false, mob: { kind: 'mimic' as const } }),
      t({ alive: false, splitParent: 1, mob: { kind: 'slime' as const } }),
    ]);
    expect(r).toEqual({ killed: 1, total: 3 });
  });

  it('戦闘として組める：群れの波で始まり、2波目以降はまだ出ていない', () => {
    const allies: UnitSetup[] = [0, 1, 2].map((i) => ({ tankId: 'guardian', team: 0, controller: 'human', name: `A${i}` }));
    for (const kind of DAILY_EVENT_KINDS) {
      const es = dailyEventEnemies(kind, 2);
      const units: UnitSetup[] = [...allies, ...es.map((e, i) => ({ tankId: e.tankId, team: 1, controller: 'ai' as const, name: `E${i}`, mob: e.mob, ...(e.wave ? { wave: e.wave } : {}), mobScale: e.mobScale, ...(e.splitFrom ? { splitFrom: e.splitFrom } : {}) }))];
      const b = new Battle({ seed: 7, stageId: DAILY_EVENTS[kind].stageId, mode: 'vsAi', units, atb: true });
      expect(b.swarm).toBe(true);
      expect(b.waves).toBe(DAILY_EVENT.waves);
      const enemies = b.tanks.filter((x) => x.team !== 0);
      expect(enemies.filter((x) => x.alive).every((x) => (x.wave ?? 0) === 0)).toBe(true);
      expect(dailyEventKills(b.tanks).killed).toBe(0);
      // 雑魚だけが動いても固まらずに進む
      for (let i = 0; i < 3000 && b.phase !== 'over'; i++) {
        if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
        b.step();
      }
    }
  });
});
