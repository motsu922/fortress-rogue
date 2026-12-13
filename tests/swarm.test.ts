import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { MOBS, STORY_SWARM, type MobKind, stageMobs, storySwarmEnemies } from '../src/data/swarm';

const hero = (name: string): UnitSetup => ({ tankId: 'guardian', team: 0, controller: 'human', name });
const mob = (kind: MobKind, wave = 0): UnitSetup => ({ tankId: 'goblin_shield', team: 1, controller: 'ai', name: 'm', mob: kind, wave });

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

  /** 雑魚が最初に殴るまでの戦闘の時計（tick）と、そのときの位置 */
  function firstHit(kind: MobKind, seed = 2) {
    const b = new Battle({ seed, stageId: 'canyon', mode: 'vsAi', units: [hero('A'), mob(kind)], atb: true });
    const m = b.tanks[1];
    let ys: number[] = [];
    for (let i = 0; i < 60_000 && b.phase !== 'over'; i++) {
      for (const e of b.drainEvents()) if (e.type === 'mobHit') return { tick: b.tick, b, m, ys };
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
      ys.push(m.y);
    }
    ys = [];
    return { tick: Infinity, b, m, ys };
  }

  it('狼は速い：ゴブリンより先に届いて噛みつく（DECISIONS 341）', () => {
    const wolf = firstHit('wolf');
    const goblin = firstHit('goblin');
    expect(wolf.tick).toBeLessThan(goblin.tick);
    expect(wolf.b.defOf(wolf.m).flying).toBeFalsy();
  });

  it('ハーピーは空を飛んで来て、届くと舞い降りてつつく（DECISIONS 341）', () => {
    const { tick, b, m, ys } = firstHit('harpy');
    expect(tick).toBeLessThan(Infinity);
    expect(b.defOf(m).flying).toBe(true);
    // 飛んでいる間は地面より上にいる（一番高い所は、殴るときより上）
    expect(Math.min(...ys)).toBeLessThan(m.y - 15);
  });

  it('ステージごとに雑魚の顔ぶれが違う（月夜は狼・空はハーピー）', () => {
    // 群れはストーリーで使わなくなった（DECISIONS 426）。作り方そのものは残っているので、ここだけ有効にして確かめる
    STORY_SWARM.enabled = true;
    try {
    expect(stageMobs('4-3')).toContain('wolf');
    expect(stageMobs('3-1')).toContain('harpy');
    expect(stageMobs('2-2').every((k) => k === 'skeleton' || k === 'orc')).toBe(true);
    const kinds = new Set(storySwarmEnemies('3-1', [{ id: 'harpy' }]).map((e) => e.mob).filter(Boolean));
    expect(kinds.has('harpy')).toBe(true);
    for (const e of storySwarmEnemies('4-3', [{ id: 'orc_warrior' }])) if (e.mob) expect(e.tankId).toBe(MOBS[e.mob].look);
    } finally {
      STORY_SWARM.enabled = false;
    }
  });

  it('雑魚は連鎖を持たない（群れを抜けた敵の弾が強くならない。DECISIONS 342）', async () => {
    const { tankLink } = await import('../src/core/battle');
    const b = new Battle({ seed: 1, stageId: 'meadow', mode: 'vsAi', units: [hero('A'), mob('harpy'), { tankId: 'harpy', team: 1, controller: 'ai', name: 'E' }], atb: true });
    expect(tankLink(b.tanks[1], b.defOf(b.tanks[1]))).toBeUndefined();
    expect(tankLink(b.tanks[2], b.defOf(b.tanks[2]))).toBeTruthy();
  });

  it('スライムは跳ねて進み、届くと体当たりする。ゴブリンより遅い（DECISIONS 345）', () => {
    const slime = firstHit('slime');
    const goblin = firstHit('goblin');
    expect(slime.tick).toBeLessThan(Infinity);
    expect(slime.tick).toBeGreaterThan(goblin.tick);
    // 跳ねている：地面より上にいた時がある
    expect(Math.min(...slime.ys)).toBeLessThan(Math.max(...slime.ys) - 5);
  });

  it('序盤（第1章）の群れはスライム中心', () => {
    for (const id of ['1-2', '1-3', '1-4', '1-5', '1-6']) {
      const kinds = stageMobs(id);
      expect(kinds.filter((k) => k === 'slime' || k === 'king_slime').length * 2, id).toBeGreaterThanOrEqual(kinds.length);
    }
  });
});

describe('ハーピーが浮き島の下に潜ったまま出てこない（DECISIONS 354）', () => {
  it('島の下から出て上がり、上の相手をつつく。島ごしには殴らない', () => {
    // 近接職は前寄りに立つ（DECISIONS 418）ので、元の島に立つ遠距離の英雄で測る
    const b = new Battle({ seed: 3, stageId: 'sky', mode: 'vsAi', units: [{ ...hero('A'), tankId: 'storm' }, mob('harpy')], atb: true });
    const h = b.tanks[0];
    const m = b.tanks[1];
    idle(b, 30);
    // 英雄の立つ島の、底のすぐ下に置く
    const T = b.terrain;
    let y = Math.floor(h.y) + 2;
    while (y < T.height - 1 && T.isSolid(Math.floor(h.x), y)) y++;
    m.x = h.x;
    m.y = y + 40;
    let hitAt = -1;
    let hitY = 0;
    for (let i = 0; i < 60_000 && b.phase !== 'over' && hitAt < 0; i++) {
      for (const e of b.drainEvents()) if (e.type === 'mobHit' && hitAt < 0) { hitAt = b.tick; hitY = m.y; }
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(hitAt).toBeGreaterThan(0);
    // つついた時は、相手の頭の高さ（島の上）にいる
    expect(hitY).toBeLessThan(h.y);
  });
});
