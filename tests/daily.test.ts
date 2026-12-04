import { describe, expect, it } from 'vitest';
import { LOGIN_REWARDS, MISSIONS, MISSION_ALL_BONUS } from '../src/data/daily';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { allBonusStatus, claimAllBonus, claimLogin, claimMission, dailyOf, dailyReadyCount, loginToday, missionStatus, noteDaily, sanitizeDaily } from '../src/meta/daily';
import { pull } from '../src/meta/gacha';
import { Rng } from '../src/core/rng';

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

describe('ログインボーナスとミッション（DECISIONS 184）', () => {
  it('ログインボーナスは1日1回。来た日ごとに進み、7日目の次は1日目', () => {
    const s = newSave();
    const g0 = s.gems;
    expect(loginToday(s, day(1))).toEqual({ index: 0, ready: true });
    expect(claimLogin(s, day(1))?.index).toBe(0);
    expect(s.gems).toBe(g0 + LOGIN_REWARDS[0].gems!);
    expect(claimLogin(s, day(1))).toBeNull();
    expect(loginToday(s, day(1))).toEqual({ index: 0, ready: false });
    // 間があいても次の日のぶん
    expect(claimLogin(s, day(5))?.index).toBe(1);
    for (let d = 6; d <= 10; d++) claimLogin(s, day(d));
    expect(dailyOf(s, day(10)).loginDays).toBe(7);
    expect(claimLogin(s, day(11))?.index).toBe(0);
  });

  it('ミッション：数えて達成→受け取り1回。日が変わると戻る（ログインは自動で達成）', () => {
    const s = newSave();
    const login = MISSIONS.find((m) => m.kind === 'login')!;
    const win3 = MISSIONS.find((m) => m.id === 'm_win3')!;
    expect(missionStatus(s, login, day(1))).toBe('ready');
    expect(missionStatus(s, win3, day(1))).toBe('doing');
    noteDaily(s, 'win', 1, day(1));
    noteDaily(s, 'win', 2, day(1));
    expect(missionStatus(s, win3, day(1))).toBe('ready');
    const g0 = s.gems;
    expect(claimMission(s, win3.id, day(1))).toEqual(win3.reward);
    expect(s.gems).toBe(g0 + win3.reward.gems!);
    expect(claimMission(s, win3.id, day(1))).toBeNull();
    expect(missionStatus(s, win3, day(2))).toBe('doing');
  });

  it('全部受け取るとさらにごほうび', () => {
    const s = newSave();
    for (const k of ['win', 'pull', 'enhance', 'ad'] as const) noteDaily(s, k, 3, day(1));
    expect(allBonusStatus(s, day(1))).toBe('doing');
    for (const m of MISSIONS) expect(claimMission(s, m.id, day(1))).not.toBeNull();
    expect(allBonusStatus(s, day(1))).toBe('ready');
    const g0 = s.gems;
    expect(claimAllBonus(s, day(1))).toEqual(MISSION_ALL_BONUS);
    expect(s.gems).toBe(g0 + MISSION_ALL_BONUS.gems!);
    expect(claimAllBonus(s, day(1))).toBeNull();
  });

  it('召喚は回数を数える', () => {
    const s = newSave();
    s.gems = 1000;
    pull(s, 'tank', 1, new Rng(1));
    expect(dailyOf(s).counts.pull).toBe(1);
  });

  it('受け取れる数（タイトルの印）', () => {
    const s = newSave();
    expect(dailyReadyCount(s, day(1))).toBe(2); // ログインボーナス＋ログインのミッション
    claimLogin(s, day(1));
    expect(dailyReadyCount(s, day(1))).toBe(1);
  });

  it('読み戻し：壊れた値を捨て、セーブに残る', () => {
    expect(sanitizeDaily(5)).toBeUndefined();
    const d = sanitizeDaily({ day: 'x', counts: { win: 2, zzz: 9, pull: -1 }, claimed: ['m_win1', 'nope', 'all', 'all'], loginDays: 3.7, loginLast: day(1) })!;
    expect(d).toEqual({ day: '', counts: { win: 2 }, claimed: ['m_win1', 'all'], loginDays: 3, loginLast: day(1) });
    const s = newSave();
    claimLogin(s, day(1));
    expect(sanitizeSave(JSON.parse(JSON.stringify(s))).daily?.loginDays).toBe(1);
  });
});
