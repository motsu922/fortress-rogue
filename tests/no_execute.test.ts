import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { WEAPONS } from '../src/data/weapons';

/** 頭の真ん中を撃ったときの1発のダメージ（ストーリーの敵は一撃必殺にしない。DECISIONS 346） */
function headHit(noExecute: boolean): { damage: number; hp: number; type: string } {
  const b = new Battle({
    seed: 1, stageId: 'meadow', mode: 'vsAi', atb: true,
    units: [
      { tankId: 'guardian', team: 0, controller: 'human', name: 'P' },
      { tankId: 'storm_dragoon', team: 1, controller: 'ai', name: 'E', ...(noExecute ? { noExecute: true } : {}) },
    ],
  });
  const [p, e] = b.tanks;
  const wp = b.defOf(p).weakPoints[0];
  const x = p.x + (wp.x + wp.w / 2) * p.facing;
  const y = p.y + wp.y + wp.h / 2;
  const r = b.hitFor(e, p, x, y, p.id, WEAPONS.normal.warhead)!;
  return { damage: r.damage, hp: p.hp, type: r.hitType };
}

describe('ストーリーの敵は頭に当てても一撃必殺にしない（DECISIONS 346）', () => {
  it('ふつうは一撃必殺、noExecute なら頭のダメージだけ', () => {
    const kill = headHit(false);
    expect(kill.type).toBe('weak');
    expect(kill.damage).toBe(kill.hp);
    const soft = headHit(true);
    expect(soft.type).toBe('weak');
    expect(soft.damage).toBeGreaterThan(0);
    expect(soft.damage).toBeLessThan(soft.hp);
  });
});
