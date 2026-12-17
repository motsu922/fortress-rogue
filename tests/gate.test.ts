/** 対戦の昇格戦（DECISIONS 464） */
import { describe, expect, it } from 'vitest';
import { ARENA, arenaOf, ensureSeason, gateOpponent, gateReady, rankIndex, recordArena, recordGate, sanitizeArena } from '../src/meta/arena';
import { applyDefenseLogs } from '../src/meta/pvp';
import { newSave } from '../src/meta/collection';
import { TANKS } from '../src/data/tanks';

describe('昇格戦', () => {
  it('次のランクに届くと手前で止まり、昇格戦の待ちになる。ふだんの勝ちではそれ以上増えない', () => {
    const s = newSave();
    ensureSeason(s, '2026-12');
    const st = arenaOf(s);
    st.points = 90;
    const r = recordArena(s, 2, true, '2026-12');
    expect(r.delta).toBe(9);
    expect(st.points).toBe(99);
    expect(gateReady(s)).toBe(1);
    const g0 = s.gems;
    const r2 = recordArena(s, 1, true, '2026-12');
    expect(r2.delta).toBe(0);
    expect(s.gems).toBeGreaterThan(g0); // ダイヤはもらえる
    expect(gateReady(s)).toBe(1);
  });
  it('待ちのあいだに負けてポイントが下がると、待ちは消える', () => {
    const s = newSave();
    ensureSeason(s, '2026-12');
    const st = arenaOf(s);
    st.points = 99;
    st.gate = 1;
    recordArena(s, 1, false, '2026-12');
    expect(st.points).toBe(89);
    expect(gateReady(s)).toBeNull();
  });
  it('昇格戦に勝つとランクが上がり、ダイヤは倍。負けてもポイントは減らない', () => {
    const s = newSave();
    ensureSeason(s, '2026-12');
    const st = arenaOf(s);
    st.points = 99;
    st.gate = 1;
    const lose = recordGate(s, false, '2026-12');
    expect(lose.delta).toBe(0);
    expect(st.points).toBe(99);
    expect(gateReady(s)).toBe(1);
    const g0 = s.gems;
    const win = recordGate(s, true, '2026-12');
    expect(win.rankUp).toBe(true);
    expect(st.points).toBe(ARENA.ranks[1].min);
    expect(rankIndex(st.points)).toBe(1);
    expect(win.gems).toBe(ARENA.gems.base * ARENA.gateGemsMult);
    expect(s.gems).toBe(g0 + win.gems + (win.rankReward?.gems ?? 0));
    expect(gateReady(s)).toBeNull();
  });
  it('待っていないときの昇格戦の勝ちは、何も起こらない', () => {
    const s = newSave();
    ensureSeason(s, '2026-12');
    arenaOf(s).points = 50;
    expect(recordGate(s, true, '2026-12').rankUp).toBe(false);
    expect(arenaOf(s).points).toBe(50);
  });
  it('門番：5つ、顔ぶれは決まっていて、強さは格上と同じ', () => {
    for (let k = 1; k < ARENA.ranks.length; k++) {
      const g = ARENA.gates[k]!;
      expect(g.heroes).toHaveLength(3);
      for (const id of g.heroes) expect(TANKS[id]).toBeTruthy();
      const s = newSave();
      const o = gateOpponent(s, k);
      expect(o.heroes.map((h) => h.tankId)).toEqual(g.heroes);
      expect(gateOpponent(s, k)).toEqual(o);
      expect(o.heroes.every((h) => (h.gear?.length ?? 0) === 3)).toBe(true);
    }
    expect(ARENA.gates[0]).toBeNull();
  });
  it('シーズンが変わると待ちは消える・壊れた待ちは読み戻しで捨てる', () => {
    const s = newSave();
    ensureSeason(s, '2026-12');
    const st = arenaOf(s);
    st.points = 249;
    st.gate = 2;
    ensureSeason(s, '2027-01');
    expect(st.gate).toBeUndefined();
    expect(sanitizeArena({ points: 249, gate: 2 }).gate).toBe(2);
    expect(sanitizeArena({ points: 200, gate: 2 }).gate).toBeUndefined();
    expect(sanitizeArena({ points: 99, gate: 3 }).gate).toBeUndefined();
  });
  it('守りの記録でポイントが増えても、手前で止まる', () => {
    const s = newSave();
    arenaOf(s).points = 97;
    applyDefenseLogs(s, [{ id: 'a', attackerName: '蒼き旅団', attackerWon: false, at: 1 }]);
    expect(arenaOf(s).points).toBe(99);
    expect(gateReady(s)).toBe(1);
  });
});
