import { describe, expect, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { BattleSetup, UnitSetup } from '../src/core/types';

// 4陣営の混戦（DECISIONS 495）
const IDS = ['storm', 'vulcan', 'medic', 'guardian', 'phantom', 'storm'] as const;
function ffaSetup(seed: number, stageId = 'highland'): BattleSetup {
  const units: UnitSetup[] = [];
  for (let team = 0; team < 4; team++) for (let i = 0; i < 3; i++) units.push({ tankId: IDS[(team + i) % IDS.length], team, controller: 'ai', difficulty: 'normal', name: `T${team}${i}` });
  return { seed, stageId, mode: 'vsAi', units, stageScale: 1, ffa: true };
}

function run(b: Battle, seed: number) {
  const rng = new Rng(seed);
  let guard = 0;
  while (b.phase !== 'over' && guard++ < 400) {
    while (b.phase !== 'aiming' && (b.phase as string) !== 'over') b.step();
    if ((b.phase as string) === 'over') break;
    const p = planAiAction(b, b.activeId, 'hard', rng, false);
    if (p.shot) {
      b.apply({ type: 'weapon', weaponId: p.shot.weaponId });
      b.apply({ type: 'face', facing: p.shot.facing });
      b.apply({ type: 'aim', angle: p.shot.angle });
      b.apply({ type: 'power', power: p.shot.power });
      b.apply({ type: 'fire' });
    } else b.apply({ type: 'endTurn' });
    b.step();
  }
}

describe('4-team melee (ffa)', () => {
  it('spawns four groups apart, and which team gets which zone is shuffled per battle', () => {
    const zoneOfPlayer = new Set<number>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const b = new Battle(ffaSetup(seed));
      for (const t of b.tanks) expect(t.grounded).toBe(true);
      const avg = (team: number) => b.tanks.filter((t) => t.team === team).reduce((s, t) => s + t.x, 0) / 3;
      const order = [0, 1, 2, 3].sort((p, q) => avg(p) - avg(q));
      for (let i = 1; i < 4; i++) expect(avg(order[i]) - avg(order[i - 1])).toBeGreaterThan(100);
      zoneOfPlayer.add(order.indexOf(0));
    }
    // 自分がいつも端（有利な位置）にはならない
    expect(zoneOfPlayer.size).toBeGreaterThan(1);
  }, 60000);

  it('places teams in the order they are wiped out and ends when the player team is placed', () => {
    const b = new Battle(ffaSetup(7));
    const checkEnd = () => (b as unknown as { checkEnd(): boolean }).checkEnd();
    // 2陣営をまとめて全滅させても、残り2陣営があれば続く（3位タイ）
    for (const t of b.tanks) if (t.team === 2 || t.team === 3) (t.alive = false), (t.hp = 0);
    expect(checkEnd()).toBe(false);
    expect(b.phase).not.toBe('over');
    expect(b.placements).toEqual({ 2: 3, 3: 3 });
    // 自分の陣営が全滅：2位で終わる
    for (const t of b.tanks) if (t.team === 0) (t.alive = false), (t.hp = 0);
    expect(checkEnd()).toBe(true);
    expect(b.phase).toBe('over');
    expect(b.result).toBe('defeat');
    expect(b.placements[0]).toBe(2);
    expect(b.placements[1]).toBe(1);
  });

  it('at the turn cap, the teams still standing are placed by remaining HP ratio', () => {
    const b = new Battle({ ...ffaSetup(9), ffaTurns: 50 });
    const checkEnd = () => (b as unknown as { checkEnd(): boolean }).checkEnd();
    for (const t of b.tanks) if (t.team === 3) (t.alive = false), (t.hp = 0);
    // HP の割合：陣営1 > 自分 > 陣営2
    for (const t of b.tanks) if (t.team === 0) t.hp = Math.round(t.maxHp * 0.6);
    for (const t of b.tanks) if (t.team === 2) t.hp = Math.round(t.maxHp * 0.3);
    b.turn = 49;
    expect(checkEnd()).toBe(false);
    expect(b.placements).toEqual({ 3: 4 });
    b.turn = 50;
    expect(checkEnd()).toBe(true);
    expect(b.placements).toEqual({ 1: 1, 0: 2, 2: 3, 3: 4 });
    expect(b.result).toBe('defeat');
  });

  it('a short AI-only melee with a turn cap ends with every team placed', () => {
    const b = new Battle({ ...ffaSetup(11, 'canyon'), ffaTurns: 14 });
    run(b, 5);
    expect(b.phase).toBe('over');
    expect(Object.keys(b.placements).sort()).toEqual(['0', '1', '2', '3']);
    expect(b.result === 'victory').toBe(b.placements[0] === 1);
  }, 240000);
});
