import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';

/** 速い敵（ゴブリンの弓）と遅い味方（騎士） */
const units = (): UnitSetup[] => [
  { tankId: 'guardian', team: 0, controller: 'ai', name: 'A' },
  { tankId: 'guardian', team: 0, controller: 'ai', name: 'B' },
  { tankId: 'goblin_archer', team: 1, controller: 'ai', name: 'E1' },
  { tankId: 'storm', team: 1, controller: 'ai', name: 'E2' },
];

function firstActor(seed: number, playerFirst: boolean, atb: boolean): number {
  const b = new Battle({ seed, stageId: 'meadow', mode: 'vsAi', units: units(), atb, playerFirst });
  for (let i = 0; i < 20_000; i++) {
    for (const e of b.drainEvents()) if (e.type === 'turnStart') return b.tanks[e.unitId].team;
    b.step();
  }
  return -1;
}

describe('ストーリーは必ず味方から（DECISIONS 324）', () => {
  it('playerFirst なら、どの種でも最初の手番は味方（ATB・ターン制）', () => {
    for (const atb of [true, false]) for (let seed = 1; seed <= 30; seed++) expect(firstActor(seed, true, atb)).toBe(0);
  });
  it('playerFirst なしでは敵が先に動く種もある（比べるため）', () => {
    const teams = Array.from({ length: 30 }, (_, i) => firstActor(i + 1, false, true));
    expect(teams).toContain(1);
  });
});
