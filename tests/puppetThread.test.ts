import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Battle, TURRET_SHOT } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';

// マリオネッタの操り糸（DECISIONS 385）：当たった敵へ、本人のからくり騎士が追撃する
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Priv = { resolveImpact: (p: unknown, c: unknown) => void; placeTurret: (o: unknown, x: number, y: number, d: unknown, w: string) => void };
// 騎士の追撃は飛んでいく弾（DECISIONS 441）。決まった結果を見るため、狙いのぶれを無くして着くまで進める
const ERR = { a: TURRET_SHOT.errAngle, p: TURRET_SHOT.errPower };
beforeAll(() => { TURRET_SHOT.errAngle = 0; TURRET_SHOT.errPower = 0; });
afterAll(() => { TURRET_SHOT.errAngle = ERR.a; TURRET_SHOT.errPower = ERR.p; });
type Fly = { phase: string; projectiles: unknown[] };
const flyOut = (b: Battle) => {
  const f = b as unknown as Fly;
  if (f.projectiles.length === 0) return;
  f.phase = 'flight';
  for (let i = 0; i < 20_000 && f.projectiles.length > 0; i++) b.step();
};
const hitWith = (b: Battle, ownerId: number, targetId: number) => {
  const t = b.tanks[targetId];
  const w = b.weaponFor(b.tanks[ownerId], 'puppet_thread');
  (b as unknown as Priv).resolveImpact(
    { id: 1, ownerId, weaponId: 'puppet_thread', generation: 0, x: t.x, y: t.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: w.warhead, alive: false },
    { kind: 'tank', x: t.x, y: t.y - 10, tankId: targetId },
  );
  flyOut(b);
};

describe('操り糸', () => {
  it('マリオネッタが持っている', () => {
    const b = new Battle(setup(['marionetta'], ['orc_warrior']));
    expect(b.defOf(b.tanks[0]).weapons).toContain('puppet_thread');
  });

  it('当たった敵へ、からくり騎士が追撃する（騎士がいないと糸だけ）', () => {
    const b1 = new Battle(setup(['marionetta'], ['orc_warrior']));
    b1.turrets.length = 0;
    const hp0 = b1.tanks[1].hp;
    hitWith(b1, 0, 1);
    const plain = hp0 - b1.tanks[1].hp;
    expect(plain).toBeGreaterThan(0);

    const b2 = new Battle(setup(['marionetta'], ['orc_warrior']));
    expect(b2.turrets.some((q) => q.ownerId === 0 && q.kind === 'knight')).toBe(true);
    const k = b2.turrets.find((q) => q.kind === 'knight')!;
    b2.drainEvents();
    const hp1 = b2.tanks[1].hp;
    hitWith(b2, 0, 1);
    const withKnight = hp1 - b2.tanks[1].hp;
    expect(withKnight).toBeGreaterThan(plain + k.damage);
    const shots = b2.drainEvents().filter((e) => e.type === 'turret' && e.state === 'shot');
    expect(shots).toHaveLength(1);
  });

  it('ほかの人の使い魔は追撃しない', () => {
    const b = new Battle(setup(['marionetta', 'clock_tinker'], ['orc_warrior']));
    const n = b.tanks[1];
    (b as unknown as Priv).placeTurret(n, n.x + 20, n.y, { hp: 600, turns: 3, damage: 90, range: 4000, kind: 'knight' }, 'tin_soldier');
    expect(b.turrets.filter((q) => q.kind === 'knight')).toHaveLength(2);
    b.drainEvents();
    hitWith(b, 0, 2);
    const shots = b.drainEvents().filter((e) => e.type === 'turret' && e.state === 'shot');
    expect(shots).toHaveLength(1);
    expect(shots.every((e) => e.type === 'turret' && e.ownerId === 0)).toBe(true);
  });
});
