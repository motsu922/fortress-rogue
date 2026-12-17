import { describe, expect, it } from 'vitest';
import { applyBattleResult, newRun, reachable } from '../src/meta/expedition';

const team = [
  { tankId: 'guardian' as const, pilotId: null },
  { tankId: 'storm' as const, pilotId: null },
  { tankId: 'medic' as const, pilotId: null },
];
const full = [0, 1, 2].map((member) => ({ member, ratio: 1 }));

// 前の遠征の戦闘結果が新しい遠征に入っても止まらない（DECISIONS 467）
describe('戦闘結果を地図へ戻す', () => {
  it('前の遠征のボス戦の結果が、次の深度の新しい遠征に入っても投げずに無視する', () => {
    const prev = newRun(11, team, 1);
    const bossId = prev.nodes.find((n) => n.kind === 'boss')!.id;
    const next = newRun(12, team, 2);
    expect(() => applyBattleResult(next, { nodeId: bossId, win: true, hp: full })).not.toThrow();
    const r = applyBattleResult(next, { nodeId: bossId, win: true, hp: full });
    expect(r).toBe(next);
    expect(r.over).toBeNull();
    expect(r.depth).toBe(2);
  });
  it('進めないマス・済んだマス・戦闘でないマスの結果は何もしない', () => {
    const run = newRun(5, team, 2);
    const far = run.nodes.find((n) => n.floor === 3)!.id;
    expect(applyBattleResult(run, { nodeId: far, win: false, hp: full })).toBe(run);
    expect(applyBattleResult(run, { nodeId: 9999, win: true, hp: full })).toBe(run);
  });
  it('今進めるマスの結果はふつうに反映する（勝てば祝福、負ければ終わり）', () => {
    const run = newRun(7, team, 2);
    const id = reachable(run).find((i) => run.nodes[i].kind === 'battle')!;
    const won = applyBattleResult(run, { nodeId: id, win: true, hp: full });
    expect(won.visited).toContain(id);
    expect(won.pending?.choices.length).toBe(3);
    // 同じ結果がもう一度来ても二重に反映しない
    expect(applyBattleResult(won, { nodeId: id, win: true, hp: full })).toBe(won);
    const lost = applyBattleResult(run, { nodeId: id, win: false, hp: full });
    expect(lost.over).toBe('defeat');
  });
});
