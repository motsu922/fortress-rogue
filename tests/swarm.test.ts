import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { MOBS } from '../src/data/swarm';

const hero = (name: string): UnitSetup => ({ tankId: 'guardian', team: 0, controller: 'human', name });
const mob = (kind: 'goblin' | 'bomber' | 'orc' | 'skeleton', wave = 0): UnitSetup => ({ tankId: 'goblin_shield', team: 1, controller: 'ai', name: 'm', mob: kind, wave });

/** 味方の手番が来たら何もせずに終える（雑魚だけが動く） */
function idle(b: Battle, steps: number): void {
  for (let i = 0; i < steps && b.phase !== 'over'; i++) {
    if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
    b.step();
  }
}

describe('群れの雑魚（DECISIONS 337）', () => {
  it('雑魚は手番を持たず、行動順にも出ない', () => {
    const b = new Battle({ seed: 1, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('goblin'), mob('goblin')], atb: true });
    const turns: number[] = [];
    for (let i = 0; i < 20_000 && b.phase !== 'over'; i++) {
      for (const e of b.drainEvents()) if (e.type === 'turnStart') turns.push(e.unitId);
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(turns.length).toBeGreaterThan(0);
    expect(turns.every((id) => id === 0)).toBe(true);
    expect(b.forecast(5).every((f) => !b.tanks[f.unitId].mob)).toBe(true);
  });

  it('雑魚の体力・見た目は群れの表から（魔物の固有の仕組みは持たない）', () => {
    const b = new Battle({ seed: 1, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('goblin')], atb: true });
    const m = b.tanks[1];
    expect(m.maxHp).toBe(MOBS.goblin.maxHp);
    expect(b.defOf(m).intercept).toBeUndefined();
    expect(b.defOf(m).auraGuard).toBeUndefined();
    expect(m.controller).toBe('dummy');
  });

  it('雑魚は味方へ歩いて来て殴る', () => {
    const b = new Battle({ seed: 2, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('goblin')], atb: true });
    const x0 = b.tanks[1].x;
    let hits = 0;
    for (let i = 0; i < 60_000 && b.phase !== 'over' && hits === 0; i++) {
      for (const e of b.drainEvents()) if (e.type === 'mobHit') hits++;
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(Math.abs(b.tanks[1].x - b.tanks[0].x)).toBeLessThan(Math.abs(x0 - b.tanks[0].x));
    expect(hits).toBeGreaterThan(0);
    expect(b.tanks[0].hp).toBeLessThan(b.tanks[0].maxHp);
  });

  it('前の波が全滅すると次の波が出る。全部倒すまで勝ちにならない', () => {
    const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('goblin', 0), mob('goblin', 1), mob('orc', 1)], atb: true });
    expect(b.tanks[2].alive).toBe(false);
    expect(b.tanks[2].dormant).toBe(true);
    // 1波目を倒す
    b.tanks[1].hp = 0;
    b.tanks[1].alive = false;
    idle(b, 5);
    const ev = b.drainEvents();
    expect(ev.some((e) => e.type === 'wave' && e.wave === 2 && e.waves === 2)).toBe(true);
    expect(b.tanks[2].alive && b.tanks[3].alive).toBe(true);
    expect(b.phase).not.toBe('over');
  });

  it('骸骨兵は倒れてもすぐには起きず、3ターンたってから起き上がる（DECISIONS 340）', () => {
    const b = new Battle({ seed: 6, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), hero('B'), mob('skeleton'), mob('goblin')], atb: true });
    const sk = b.tanks[2];
    // 倒す
    (b as unknown as { destroy(t: unknown, c: string): void }).destroy(sk, 'hp');
    expect(sk.alive).toBe(false);
    expect(sk.reviveTurn).toBe(b.turn + 3);
    const due = sk.reviveTurn!;
    let revivedAt = -1;
    for (let i = 0; i < 200_000 && b.phase !== 'over' && revivedAt < 0; i++) {
      for (const e of b.drainEvents()) if (e.type === 'revive' && e.unitId === 2) revivedAt = b.turn;
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(revivedAt).toBe(due);
    expect(sk.alive).toBe(true);
    expect(sk.hp).toBe(Math.round(sk.maxHp * 0.5));
    // 2回目は起きない
    (b as unknown as { destroy(t: unknown, c: string): void }).destroy(sk, 'hp');
    expect(sk.reviveTurn).toBeUndefined();
  });

  it('落ちた雑魚は戻ってこない', () => {
    const b = new Battle({ seed: 4, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('goblin'), mob('goblin')], atb: true });
    const m = b.tanks[1];
    m.y = b.terrain.height + 100;
    m.grounded = false;
    idle(b, 10);
    expect(m.alive).toBe(false);
    expect(m.respawnIn ?? 0).toBe(0);
  });

  it('同じ種なら同じ結果（決定論）', () => {
    const run = () => {
      const b = new Battle({ seed: 9, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('goblin'), mob('skeleton'), mob('bomber'), mob('orc', 1)], atb: true });
      idle(b, 30_000);
      return b.stateHash();
    };
    expect(run()).toBe(run());
  });

  it('雑魚のいない戦闘は今までと同じ（出撃位置・手番）', () => {
    const units: UnitSetup[] = [hero('A'), { tankId: 'goblin_archer', team: 1, controller: 'ai', name: 'E' }];
    const b = new Battle({ seed: 5, stageId: 'meadow', mode: 'vsAi', units, atb: true });
    expect(b.hasMobs).toBe(false);
    expect(b.turnUnits().length).toBe(2);
  });
});
