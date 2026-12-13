import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { MOBS, STORY_SWARM, type MobKind, stageMobs, storySwarmEnemies, storyTurnGoal } from '../src/data/swarm';
import { WEAPONS } from '../src/data/weapons';

const hero = (name: string): UnitSetup => ({ tankId: 'guardian', team: 0, controller: 'human', name });
const mob = (kind: MobKind, extra: Partial<UnitSetup> = {}): UnitSetup => ({ tankId: MOBS[kind].look, team: 1, controller: 'ai', name: 'm', mob: kind, ...extra });
const kill = (b: Battle, t: unknown, cause: 'hp' | 'fall' = 'hp') => {
  const bb = b as unknown as { destroy(t: unknown, c: string): void; checkEnd(): boolean };
  (t as { hp: number }).hp = 0;
  bb.destroy(t, cause);
  bb.checkEnd();
};

function idle(b: Battle, steps: number): void {
  for (let i = 0; i < steps && b.phase !== 'over'; i++) {
    if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
    b.step();
  }
}

describe('新しい雑魚（DECISIONS 349）', () => {
  it('盾ゴブリン：正面の低い所への直撃は盾で減る。後ろ・上からは減らない', () => {
    const b = new Battle({ seed: 1, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('shield')], atb: true });
    const [a, m] = b.tanks;
    const wh = WEAPONS.normal.warhead;
    const h = b.defOf(m).hitbox.h;
    const front = b.hitFor(a, m, m.x + m.facing * 6, m.y - h * 0.3, m.id, wh)!;
    const back = b.hitFor(a, m, m.x - m.facing * 6, m.y - h * 0.3, m.id, wh)!;
    const top = b.hitFor(a, m, m.x, m.y - h + 1, m.id, wh)!;
    expect(front.shielded).toBe(true);
    expect(back.shielded).toBeFalsy();
    expect(top.shielded).toBeFalsy();
    expect(front.damage).toBeLessThan(back.damage * 0.4);
  });

  it('ゴブリン弓兵：離れた所で止まって矢を射る', () => {
    const b = new Battle({ seed: 2, stageId: 'canyon', mode: 'vsAi', units: [hero('A'), mob('archer')], atb: true });
    const [a, m] = b.tanks;
    let shotAt = -1;
    for (let i = 0; i < 80_000 && b.phase !== 'over' && shotAt < 0; i++) {
      for (const e of b.drainEvents()) if (e.type === 'mobShot') shotAt = Math.abs(m.x - a.x);
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(shotAt).toBeGreaterThan(60);
    expect(shotAt).toBeLessThanOrEqual(MOBS.archer.ranged! + 1);
    expect(a.hp).toBeLessThan(a.maxHp);
  });

  it('キングスライム：HPで倒れると小さなスライム2匹に分かれる。落ちたら分かれない', () => {
    const units = [hero('A'), mob('king_slime'), mob('slime', { splitFrom: -1 }), mob('slime', { splitFrom: -2 })];
    const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units, atb: true });
    expect(b.tanks[2].dormant).toBe(true);
    expect(b.tanks[2].alive).toBe(false);
    kill(b, b.tanks[1]);
    expect(b.tanks[2].alive && b.tanks[3].alive).toBe(true);
    expect(Math.abs(b.tanks[2].x - b.tanks[1].x)).toBeLessThan(20);
    idle(b, 5);
    expect(b.phase).not.toBe('over');

    const b2 = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units, atb: true });
    kill(b2, b2.tanks[1], 'fall');
    expect(b2.tanks[2].alive || b2.tanks[2].dormant).toBe(false);
    idle(b2, 5);
    expect(b2.result).toBe('victory');
  });

  it('分かれる子は波が来ても先に出てこない', () => {
    const units = [hero('A'), mob('goblin'), mob('king_slime', { wave: 1 }), mob('slime', { wave: 1, splitFrom: -1 })];
    const b = new Battle({ seed: 4, stageId: 'meadow', mode: 'vsAi', units, atb: true });
    kill(b, b.tanks[1]);
    idle(b, 5);
    expect(b.tanks[2].alive).toBe(true);
    expect(b.tanks[3].alive).toBe(false);
    expect(b.tanks[3].dormant).toBe(true);
  });

  it('ミミック：動かず殴らない。残っていても勝ちになり、次の波も出る', () => {
    const b = new Battle({ seed: 5, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('mimic'), mob('goblin'), mob('goblin', { wave: 1 })], atb: true });
    const mm = b.tanks[1];
    const x0 = mm.x;
    expect(b.isTreasure(mm)).toBe(true);
    kill(b, b.tanks[2]);
    idle(b, 5);
    expect(b.tanks[3].alive).toBe(true);
    kill(b, b.tanks[3]);
    idle(b, 5);
    expect(b.result).toBe('victory');
    expect(mm.alive).toBe(true);
    expect(mm.x).toBeCloseTo(x0, 0);
  });

  it('ストーリー：キングスライムの後ろに子が並ぶ。ミミックは一部のステージだけで、目標ターンに数えない', () => {
    // 群れはストーリーで使わなくなった（DECISIONS 426）。作り方そのものは残っているので、ここだけ有効にして確かめる
    STORY_SWARM.enabled = true;
    try {
    const list = storySwarmEnemies('1-6', [{ id: 'goblin_shaman' }]);
    list.forEach((e, i) => {
      if (e.splitFrom) expect(list[i + e.splitFrom].mob).toBe('king_slime');
    });
    expect(list.some((e) => e.mob === 'king_slime')).toBe(true);
    const withMimic = ['1-2', '1-5', '2-1', '2-4', '3-3', '3-6', '4-2', '4-5', '5-1', '5-4', '6-3', '6-6'];
    for (const id of withMimic) expect(storySwarmEnemies(id, [{ id: 'orc_warrior' }]).filter((e) => e.mob === 'mimic').length, id).toBe(1);
    expect(storySwarmEnemies('1-3', [{ id: 'orc_warrior' }]).some((e) => e.mob === 'mimic')).toBe(false);
    // ミミックの有無で目標ターンは変わらない（雑魚の数に入れない）
    const n = storySwarmEnemies('2-1', [{ id: 'orc_warrior' }]).filter((e) => e.mob && e.mob !== 'mimic').length;
    expect(storyTurnGoal('2-1', 10, [{ id: 'orc_warrior' }])).toBe(10 + Math.ceil(n / 2.5));
    } finally {
      STORY_SWARM.enabled = false;
    }
  });

  it('盾ゴブリン・弓兵はゴブリンの多い所に出る', () => {
    const all = ['2-1', '2-5', '3-3', '4-1', '5-1', '5-2', '5-4', '6-4'].flatMap((id) => stageMobs(id));
    expect(all).toContain('shield');
    expect(all).toContain('archer');
  });
});
