import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { INFANTRY } from '../src/data/infantry';
import { WEAPONS } from '../src/data/weapons';
import { dropToGround } from '../src/physics/tankBody';

const setup = (seed = 3, stageId = 'highland'): BattleSetup => ({
  seed,
  stageId,
  mode: 'vsAi',
  infantry: 2,
  units: [
    { tankId: 'storm', team: 0, controller: 'human', name: 'A' },
    { tankId: 'storm', team: 1, controller: 'human', name: 'B' },
  ],
});

/** 1行動（待機）を終えて、歩兵の行軍が済み次の手番になるまで進める */
function passTurn(b: Battle) {
  b.apply({ type: 'endTurn' });
  let sawMarch = false;
  for (let i = 0; i < 5000 && b.phase !== 'aiming' && b.phase !== 'over'; i++) {
    b.step();
    if (b.phase === 'march') sawMarch = true;
  }
  return sawMarch;
}

describe('infantry (invincible, uncontrollable, auto-advancing)', () => {
  it('each side starts with soldiers placed on solid ground in front of its party', () => {
    const b = new Battle(setup());
    expect(b.infantry).toHaveLength(4);
    for (const f of b.infantry) {
      expect(f.grounded).toBe(true);
      const own = b.tanks.find((t) => t.team === f.team)!;
      const foe = b.tanks.find((t) => t.team !== f.team)!;
      expect(Math.sign(f.x - own.x)).toBe(Math.sign(foe.x - own.x)); // 敵の側に立つ
    }
    expect(new Battle({ ...setup(), infantry: 0 }).infantry).toHaveLength(0);
  });

  it('marches toward the enemy after every action, and cannot be commanded', () => {
    const b = new Battle(setup());
    const before = b.infantry.map((f) => f.x);
    expect(passTurn(b)).toBe(true);
    b.infantry.forEach((f, i) => {
      const foe = b.tanks.find((t) => t.team !== f.team)!;
      if (!f.blocked) expect(Math.abs(foe.x - f.x)).toBeLessThan(Math.abs(foe.x - before[i]));
    });
    // 歩兵を動かすコマンドは無い（移動入力は手番のキャラクターにだけ効く）
    expect(b.apply({ type: 'move', dir: -1 })).toBe(true);
    expect(b.infantry.every((f, i) => f.x !== before[i] || f.blocked)).toBe(true);
  });

  it('is invincible: explosions neither hurt nor remove it', () => {
    const b = new Battle(setup());
    const f = b.infantry[2];
    const owner = b.tanks[0];
    const n = b.eventLog.length;
    (b as unknown as { resolveImpact: (p: unknown, c: unknown) => void }).resolveImpact(
      { id: 999, ownerId: owner.id, weaponId: 'normal', warhead: WEAPONS.normal.warhead, x: f.x, y: f.y - 5, vx: 0, vy: 0, generation: 0, age: 1 },
      { kind: 'terrain', x: f.x, y: f.y - 5 },
    );
    expect(b.infantry).toHaveLength(4);
    expect(b.eventLog.slice(n).some((e) => e.type === 'damage' && e.hitType === 'melee')).toBe(false);
  });

  it('is stopped by a wall it cannot climb', () => {
    const b = new Battle(setup());
    const f = b.infantry[0];
    const wallX = Math.round(f.x + f.facing * 14);
    b.terrain.addWall(wallX, Math.round(f.y) - 1, 8, 44, []);
    for (let i = 0; i < 3; i++) passTurn(b);
    expect(f.facing * (wallX - f.x)).toBeGreaterThan(0); // 壁を越えていない
    expect(f.blocked).toBe(true);
  });

  it('attacks an enemy within reach once per march', () => {
    const b = new Battle(setup());
    const f = b.infantry[0];
    const foe = b.tanks[1];
    foe.x = f.x + f.facing * 12;
    dropToGround(foe, b.terrain);
    f.y = foe.y;
    const hp = foe.hp;
    passTurn(b);
    const hits = b.eventLog.filter((e) => e.type === 'infantryAttack' && e.targetId === foe.id).length;
    expect(hits).toBeGreaterThanOrEqual(1);
    expect(foe.hp).toBeLessThan(hp);
    expect(hp - foe.hp).toBeLessThanOrEqual(hits * INFANTRY.damage);
  });

  it('stays deterministic under replay', () => {
    const b = new Battle(setup(9, 'canyon'));
    for (let i = 0; i < 4; i++) passTurn(b);
    const r = Battle.replay(setup(9, 'canyon'), b.commandLog, b.tick);
    expect(r.stateHash()).toBe(b.stateHash());
  });
});
