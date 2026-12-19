import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, UnitSetup } from '../src/core/types';
import { CONQUEST } from '../src/data/conquest';

// 混戦の陣取り（拠点の奪い合い。DECISIONS 496）
const IDS = ['storm', 'vulcan', 'medic', 'guardian', 'phantom', 'storm'] as const;
function setup(seed: number, turns = 50): BattleSetup {
  const units: UnitSetup[] = [];
  for (let team = 0; team < 4; team++) for (let i = 0; i < 3; i++) units.push({ tankId: IDS[(team + i) % IDS.length], team, controller: 'ai', difficulty: 'normal', name: `T${team}${i}` });
  return { seed, stageId: 'highland', mode: 'vsAi', units, stageScale: 1, ffa: true, conquest: true, ffaTurns: turns };
}
type Priv = { conquestTick(): void; checkEnd(): boolean; destroy(t: unknown, c: 'hp' | 'fall'): void };
const priv = (b: Battle) => b as unknown as Priv;
/** 拠点 i の上に、その組のキャラを1人立たせる（ほかの組のキャラは拠点から遠ざける） */
function stand(b: Battle, base: number, team: number, k = 0) {
  const t = b.tanks.filter((u) => u.team === team)[k];
  t.x = b.bases[base].x;
  t.y = b.bases[base].y;
  return t;
}
function clearBases(b: Battle) {
  for (const t of b.tanks) if (b.bases.some((q) => Math.abs(t.x - q.x) <= CONQUEST.radius + 5)) t.x = 5;
}

describe('陣取り', () => {
  it('拠点は3つ、地面の上。最初は誰のものでもなく、点は全組0', () => {
    const b = new Battle(setup(3));
    expect(b.bases).toHaveLength(3);
    for (const q of b.bases) {
      expect(q.owner).toBeNull();
      expect(b.terrain.firstSolidBelow(q.x, 0)).toBeGreaterThanOrEqual(0);
    }
    expect(b.scores).toEqual({ 0: 0, 1: 0, 2: 0, 3: 0 });
  });

  it('1組だけが近くにいれば占領、2組いれば持ち主は変わらない。持っている拠点ごとに1点', () => {
    const b = new Battle(setup(4));
    clearBases(b);
    stand(b, 0, 2);
    priv(b).conquestTick();
    expect(b.bases[0].owner).toBe(2);
    expect(b.scores[2]).toBe(1);
    // 別の組が来て2組になっても、持ち主は変わらない（点は入り続ける）
    stand(b, 0, 1);
    priv(b).conquestTick();
    expect(b.bases[0].owner).toBe(2);
    expect(b.scores[2]).toBe(2);
    // 組2が離れると、組1のものに
    for (const t of b.tanks) if (t.team === 2) t.x = 5;
    priv(b).conquestTick();
    expect(b.bases[0].owner).toBe(1);
    expect(b.scores[1]).toBe(1);
    expect(b.scores[2]).toBe(2);
  });

  it('近くの人数が多い組が占領する（同じ人数なら変わらない）', () => {
    const b = new Battle(setup(7));
    clearBases(b);
    stand(b, 1, 3);
    stand(b, 1, 1, 0);
    stand(b, 1, 1, 1);
    priv(b).conquestTick();
    expect(b.bases[1].owner).toBe(1);
    stand(b, 1, 3, 1);
    priv(b).conquestTick();
    expect(b.bases[1].owner).toBe(1);
    stand(b, 1, 3, 2);
    priv(b).conquestTick();
    expect(b.bases[1].owner).toBe(3);
  });

  it('倒れても決まった手番のあと、出撃位置へHP満タンで戻る', () => {
    const b = new Battle(setup(5));
    const t = b.tanks.find((u) => u.team === 3)!;
    const home = t.homeX!;
    t.x = home + 200;
    priv(b).destroy(t, 'hp');
    expect(t.alive).toBe(false);
    expect(t.backTurn).toBe(b.turn + CONQUEST.respawnTurns);
    b.turn = t.backTurn! - 1;
    priv(b).conquestTick();
    expect(t.alive).toBe(false);
    b.turn = t.backTurn!;
    priv(b).conquestTick();
    expect(t.alive).toBe(true);
    expect(t.hp).toBe(t.maxHp);
    expect(Math.abs(t.x - home)).toBeLessThan(40);
    // 全滅しても戦闘は終わらない（戻ってくる）
    for (const u of b.tanks) if (u.team === 0) priv(b).destroy(u, 'hp');
    expect(priv(b).checkEnd()).toBe(false);
  });

  it('手番の上限で点の多い順に1〜4位。同点は残りHPの割合', () => {
    const b = new Battle(setup(6, 40));
    b.scores = { 0: 20, 1: 35, 2: 20, 3: 5 };
    for (const t of b.tanks) if (t.team === 2) t.hp = Math.round(t.maxHp / 2);
    b.turn = 39;
    expect(priv(b).checkEnd()).toBe(false);
    b.turn = 40;
    expect(priv(b).checkEnd()).toBe(true);
    expect(b.placements).toEqual({ 1: 1, 0: 2, 2: 3, 3: 4 });
    expect(b.result).toBe('defeat');
  });
});
