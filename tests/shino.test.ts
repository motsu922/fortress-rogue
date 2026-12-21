import { describe, expect, it } from 'vitest';
import { AiController } from '../src/ui/aiController';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import { FIXED_DT } from '../src/data/balance';
import { planSwordStep } from '../src/ai/swordAi';
import { simulateLeap } from '../src/combat/melee';
import { iaiRoute } from '../src/combat/iai';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { WEAPONS, type WeaponId } from '../src/data/weapons';
import { weaponIcon } from '../src/data/icons';
import { existsSync } from 'node:fs';

function stage(hero: 'shino' | 'phantom' | 'cat_blades' = 'shino') {
  const b = new Battle({
    mode: 'vsAi', stageId: 'highland', seed: 8, playerFirst: true,
    units: [0, 1, 0, 1, 1].map((team, i) => ({ tankId: i ? 'storm' : hero, team, controller: 'human', name: String(i) })),
  });
  for (let x = 0; x < b.terrain.width; x++) {
    for (let y = 0; y <= 305; y++) b.terrain.set(x, y, y < 300 ? 0 : 1);
  }
  b.tanks.forEach((t, i) => Object.assign(t, { x: [220, 254, 291, 363, 460][i], y: 300, grounded: true, facing: 1 }));
  expect(b.activeId).toBe(0);
  b.drainEvents();
  return b;
}

function throwAt(b: Battle, weaponId: WeaponId, x: number) {
  readySkill(b.tanks[0], weaponId);
  expect(b.apply({ type: 'weapon', weaponId })).toBe(true);
  expect(b.apply({ type: 'fire' })).toBe(true);
  // 着弾点を固定し、発射時の強化消費も含めて検査。
  const p = b.projectiles.shift()!;
  const api = b as unknown as { resolveImpact(p: object, c: object): void };
  api.resolveImpact(p, { kind: 'terrain', x, y: 300, prevX: x, prevY: 299 });
}
function nextTurn(b: Battle) {
  for (const t of b.tanks) t.nextTime = t.id === 0 ? -100 : 1_000;
  const api = b as unknown as { startTurn(first: boolean): void; activeId: number };
  api.activeId = -1;
  api.startTurn(false);
  expect(b.activeId).toBe(0);
}

describe('盗賊の斬り抜け', () => {
  it('レンは6体分を一瞬で斬り抜ける。背後かどうかは移動前の向きで判定する', () => {
    const b = stage('phantom'), t = b.tanks[0];
    b.tanks[3].facing = -1;
    b.apply({ type: 'aim', angle: 0 });
    b.apply({ type: 'power', power: 5 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(t.x).toBe(220 + b.defOf(t).hitbox.h * 6);
    expect(t.charging).toBeFalsy();
    const hits = b.drainEvents().filter(e => e.type === 'damage');
    expect(hits.map(e => e.unitId)).toEqual([1, 3]);
    expect(hits[0].amount / hits[1].amount).toBeCloseTo(2, 2);
  });

  it('ミャオは放物線上で2体を斬り、跳ね返らず予測した地点に着地する', () => {
    const b = stage('cat_blades'), t = b.tanks[0];
    const w = b.weaponFor(t, 'stab');
    expect(w.iaiBodies).toBeUndefined();
    const arc = simulateLeap(b.terrain, t, w, 24, 85, 1);
    expect(Math.min(...arc.path.map(p => p.y))).toBeLessThan(t.y - 8);
    expect(arc.x).toBeGreaterThan(t.x + 65);
    b.tanks[1].x = t.x + (arc.x - t.x) * 0.2;
    b.tanks[3].x = t.x + (arc.x - t.x) * 0.8;
    b.tanks[4].x = arc.x + 100;
    b.apply({ type: 'aim', angle: 24 });
    b.apply({ type: 'power', power: 85 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(t.grounded).toBe(false);
    for (let i = 0; i < 1000 && !t.grounded; i++) b.step();
    expect(t.grounded).toBe(true);
    expect(t.x).toBeCloseTo(arc.x);
    expect(b.drainEvents().filter(e => e.type === 'damage').map(e => e.unitId)).toEqual([1, 3]);
    expect(b.tanks[1].slow).toBeDefined();
    expect(b.tanks[3].slow).toBeDefined();
  });
});

describe('シノ', () => {
  it('オートは居合いが届かない相手へ、直接ダメージのない影渡りで接近する', () => {
    const b = stage(), me = b.tanks[0];
    readySkill(me, 'smoke_step');
    for (const enemy of b.tanks.filter(t => t.team !== me.team)) enemy.x = me.x + 410;
    const ai = new AiController(b);
    ai.begin(me.id);
    for (let i = 0; i < 2000 && b.phase === 'aiming'; i++) {
      ai.update(FIXED_DT);
      b.step();
    }
    expect(me.lastWeaponId).toBe('smoke_step');
  });
  it('召喚に参加し、3つのわざの絵と立ち絵、戦闘の絵が揃う', () => {
    const d = TANKS.shino;
    expect(HERO_LIST).toContain(d);
    expect(d.rarity).toBe('SSR');
    expect(existsSync('public/sprites/shino.png')).toBe(true);
    expect(existsSync('public/portraits/shino.webp')).toBe(true);
    for (const w of d.weapons) expect(existsSync('public/sprites/icons/' + weaponIcon(d, w) + '.webp')).toBe(true);
  });

  it.each([5, 100])('強さ%dでも身長6体分。通り道の敵だけを1回ずつ斬る', (power) => {
    const b = stage(), t = b.tanks[0];
    expect(t.weaponId).toBe('iai');
    expect(b.turnCooldown(WEAPONS.iai)).toBe(0);
    b.apply({ type: 'aim', angle: 0 });
    b.apply({ type: 'power', power });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(t.x).toBe(220 + b.defOf(t).hitbox.h * 6);
    expect(t.y).toBe(300);
    expect(b.drainEvents().filter(e => e.type === 'damage').map(e => e.unitId)).toEqual([1, 3]);
    expect(b.projectiles).toHaveLength(0);
    expect(b.apply({ type: 'fire' })).toBe(false);
  });

  it('左上の斜線上にいる敵に当たり、地上の敵は外す。端を越えない', () => {
    const b = stage(), t = b.tanks[0];
    Object.assign(b.tanks[1], { x: 140, y: 220 });
    b.tanks[3].x = 140;
    b.apply({ type: 'face', facing: -1 });
    b.apply({ type: 'aim', angle: 45 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(Math.hypot(t.x - 220, t.y - 300)).toBeCloseTo(b.defOf(t).hitbox.h * 6);
    expect(b.drainEvents().filter(e => e.type === 'damage').map(e => e.unitId)).toEqual([1]);
    expect(iaiRoute(b.terrain, t, b.defOf(t), 0, -1, 6).x).toBeCloseTo(t.halfSpan);
  });

  it('オートは複数に届く時に居合いを選ぶ', () => {
    const b = stage();
    expect(planSwordStep(b, 0, 'normal', b.aiRng)).toMatchObject({ kind: 'leap', weaponId: 'iai', facing: 1 });
  });

  it('影渡りは移動して次の居合い全体を一度だけ強化し、着弾自体は無害', () => {
    const b = stage(), t = b.tanks[0];
    throwAt(b, 'smoke_step', 230);
    expect(t.x).toBe(230);
    expect(t.smokeBoost).toBeCloseTo(1.5);
    expect(t.decoy).toBe(true);
    expect(b.drainEvents().some(e => e.type === 'damage')).toBe(false);
    nextTurn(b);
    expect(t.decoy).toBe(false);
    b.apply({ type: 'weapon', weaponId: 'iai' });
    b.apply({ type: 'aim', angle: 0 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    const hits = b.drainEvents().filter(e => e.type === 'damage');
    expect(hits).toHaveLength(2);
    expect(hits[0].amount).toBe(hits[1].amount);
    expect(t.smokeBoost).toBeUndefined();
  });

  it('影渡りで次の手番までの待ち時間が半分になり、分身は最初の一撃だけを防ぐ', () => {
    const b = stage(), [t, foe] = b.tanks;
    const start = t.nextTime;
    const wait = b.delayFor(t, true);
    throwAt(b, 'smoke_step', 230);
    const api = b as unknown as { iaiStrike(a: typeof t, o: typeof t, id: WeaponId, base: number): void };
    const hit = () => api.iaiStrike(foe, t, 'iai', 50);
    hit();
    expect(t.hp).toBe(t.maxHp);
    hit();
    expect(t.hp).toBeLessThan(t.maxHp);
    for (let i = 0; i < 500 && t.nextTime === start; i++) b.step();
    expect(t.nextTime - start).toBe(Math.round(wait / 2));
  });

  it('一閃は強化を消費し、近くの味方と2番目の敵に当てない。範囲外では移動のみ', () => {
    const run = (boost: number, x: number) => {
      const b = stage(), t = b.tanks[0];
      t.smokeBoost = boost;
      throwAt(b, 'smoke_flash', x);
      expect(t.x).toBe(x);
      expect(t.smokeBoost).toBeUndefined();
      const start = b.tick;
      const hp = b.tanks.map(u => u.hp);
      const clock = b.clock;
      const delay = Math.round(0.8 / FIXED_DT);
      expect(b.flashProgress).toBe(0);
      expect(b.drainEvents().some(e => e.type === 'damage')).toBe(false);
      for (let i = 1; i < delay; i++) b.step();
      expect(b.flashProgress).toBeCloseTo(1 - 1 / delay);
      expect(b.clock).toBe(clock);
      expect(b.tanks.map(u => u.hp)).toEqual(hp);
      expect(t.stats.damageDealt).toBe(0);
      expect(b.drainEvents()).toEqual([]);
      b.step();
      expect(b.flashProgress).toBeNull();
      const hits = b.drainEvents().filter(e => e.type === 'damage');
      for (const e of hits) expect(e.tick).toBe(start + delay);
      b.step();
      expect(b.drainEvents().some(e => e.type === 'damage')).toBe(false);
      return hits;
    };
    const normal = run(1, 294), strong = run(1.5, 294);
    expect(normal.map(e => e.unitId)).toEqual([1]);
    expect(strong[0].amount / normal[0].amount).toBeCloseTo(1.5, 2);
    expect(run(1, 720)).toHaveLength(0);
  });
});
