import { describe, expect, it } from 'vitest';
import { ARENA, arenaOf, ensureSeason, rankIndex, recordArena, recordGate, sanitizeArena, seasonDaysLeft, seasonKey, seasonName } from '../src/meta/arena';
import { newSave, sanitizeSave } from '../src/meta/collection';

describe('対戦のシーズン（DECISIONS 192）', () => {
  it('シーズンは暦の月。名前と残り日数', () => {
    expect(seasonKey(new Date(2026, 11, 4))).toBe('2026-12');
    expect(seasonName('2026-12')).toBe('12月シーズン');
    expect(seasonDaysLeft(new Date(2026, 11, 4))).toBe(28);
    expect(seasonDaysLeft(new Date(2026, 11, 31))).toBe(1);
  });
  it('初めては始めるだけ。月が変わると最高ランクの報酬を渡し、ポイントは半分', () => {
    const s = newSave();
    expect(ensureSeason(s, '2026-12')).toBeNull();
    const st = arenaOf(s);
    st.points = 480; // プラチナ
    st.seasonBest = 520;
    const gems0 = s.gems;
    expect(ensureSeason(s, '2026-12')).toBeNull();
    const r = ensureSeason(s, '2027-01')!;
    expect(r.rank).toBe(rankIndex(520));
    expect(s.gems).toBe(gems0 + (ARENA.seasonRewards[3].gems ?? 0));
    expect(st.points).toBe(240);
    expect(st.season).toBe('2027-01');
    expect(st.seasonBest).toBe(240);
    expect(st.last?.season).toBe('2026-12');
    expect(ensureSeason(s, '2027-01')).toBeNull();
  });
  it('シーズン中に初めて上がったランクの報酬（2段飛びは両方）。同じシーズンでは2度目は無い', () => {
    const s = newSave();
    ensureSeason(s, '2026-12');
    const st = arenaOf(s);
    st.points = 240;
    expect(recordArena(s, 2, true, '2026-12').rankUp).toBe(false); // 249 で止まり、昇格戦の待ち（DECISIONS 464）
    st.gate = 2;
    st.points = 249;
    st.rankClaim = 0;
    const a = recordGate(s, true, '2026-12'); // 昇格戦に勝って → ゴールド
    expect(a.rankUp).toBe(true);
    expect(a.rankReward).toEqual({ gems: 150 + 240, stone: 10 }); // ダイヤは3倍（DECISIONS 419）
    st.points = 249;
    st.gate = 2;
    expect(recordGate(s, true, '2026-12').rankReward).toBeNull();
  });
  it('読み戻し：壊れた値は捨てる', () => {
    const a = sanitizeArena({ points: 10, season: 'xx', last: { season: '2026-11', rank: 99, reward: { gems: 'a', stone: 5 } } });
    expect(a.season).toBeUndefined();
    expect(a.last).toEqual({ season: '2026-11', rank: ARENA.ranks.length - 1, reward: { stone: 5 } });
    const s = sanitizeSave({ coins: 0, gems: 0, arena: { points: 5, season: '2026-12', seasonBest: 9, rankClaim: 1 } });
    expect(s.arena).toMatchObject({ season: '2026-12', seasonBest: 9, rankClaim: 1 });
  });
});
