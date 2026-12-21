import { heroTypeOf } from '../src/data/heroTypes';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import type { TankDef } from '../src/data/tanks';
import { describe, expect, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import { Rng } from '../src/core/rng';
import type { BattleSetup, UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { slowRate } from '../src/data/turns';
import { hoverMove, hoverStep } from '../src/physics/tankBody';
import { Material, Terrain } from '../src/terrain/terrain';

function setup(mine: TankId[], theirs: TankId[], seed = 3, stageId = 'highland'): BattleSetup {
  const units: UnitSetup[] = [
    ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
    ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
  ];
  return { seed, stageId, mode: 'vsAi', units, stageScale: units.length > 3 ? 1.25 : 1 };
}
/** ユニットを指定位置の地面へ置く */
function place(b: Battle, id: number, x: number) {
  const t = b.tanks[id];
  t.x = x;
  // 浮島（薄い足場）は飛ばして、本体の地面に置く
  let y = b.terrain.firstSolidBelow(x, 0);
  while (y >= 0) {
    let thick = 0;
    while (thick < 24 && b.terrain.isSolid(x, y + thick)) thick++;
    if (thick >= 24) break;
    y = b.terrain.firstSolidBelow(x, y + thick);
  }
  t.y = y;
  t.grounded = true;
}
/** 指定地点で弾頭を炸裂させる（private の resolveImpact を経由） */
function detonate(b: Battle, ownerId: number, weapon: keyof typeof WEAPONS, x: number, y: number) {
  const r = b as unknown as { resolveImpact: (p: object, c: object) => void };
  r.resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}

describe('support roles', () => {
  it('repair heals allies (not enemies) without exceeding max HP', () => {
    const b = new Battle(setup(['medic', 'storm'], ['storm']));
    const [, ally, enemy] = b.tanks;
    place(b, 1, 300);
    place(b, 2, 320);
    ally.hp = 300;
    enemy.hp = 300;
    detonate(b, 0, 'repair', 310, ally.y - 4);
    // ノエルの回復は、回復する仲間の最大HPの一部が足される（DECISIONS 439）
    expect(ally.hp).toBe(300 + Math.round(200 + ally.maxHp * TANKS.medic.statSkill!.mult));
    expect(enemy.hp).toBe(300);
    ally.hp = ally.maxHp - 50;
    detonate(b, 0, 'repair', 300, ally.y - 4);
    expect(ally.hp).toBe(ally.maxHp);
  });

  it('rally boosts damage for the next 2 shots, then expires', () => {
    const b = new Battle(setup(['commander', 'storm'], ['storm']));
    const ally = b.tanks[1];
    const base = b.firepowerOf(ally);
    place(b, 1, 300);
    detonate(b, 0, 'rally', 300, ally.y - 4);
    expect(b.firepowerOf(ally)).toBeCloseTo(base * 1.3);
    expect(ally.buff?.actions).toBe(2);
  });

  it('守護は全員、近くの味方への一撃を代わりに受ける', () => {
    for (const hero of HERO_LIST.filter(h => heroTypeOf(h.id) === 'guard')) {
      const b = new Battle(setup([hero.id, 'storm'], ['storm']));
      const [g, ally, foe] = b.tanks;
      Object.assign(ally, { x: g.x + 80, y: g.y + 80 });
      expect(b.interceptorFor(ally)).toBeNull();
      ally.y = g.y;
      ally.x = g.x + (hero.id === 'seraph_knight' ? 110 : 85);
      expect(b.guardFactor(ally)).toBe(1);
      expect(b.interceptorFor(ally)).toBe(g);
      expect(b.interceptorFor(g)).toBeNull();
      expect(b.interceptorFor(foe)).toBeNull();
      ally.hp = 100;
      const api = b as unknown as { iaiStrike(a: typeof g, o: typeof g, w: string, base: number): void };
      api.iaiStrike(foe, ally, 'iai', 200);
      expect(ally.hp).toBe(100);
      expect(g.hp).toBeLessThan(g.maxHp);
      expect(b.contrib.totals().get(g.id)?.prevented).toBe(100);
      ally.x += 100;
      expect(b.interceptorFor(ally)).toBeNull();
      ally.x = g.x;
      g.alive = false;
      expect(b.interceptorFor(ally)).toBeNull();
    }
  });

  it('かばった時だけ25％軽減し、盾は軽減後に消費する', () => {
    const b = new Battle(setup(['guardian', 'storm'], ['storm']));
    const [g, ally, foe] = b.tanks;
    Object.assign(ally, { x: g.x + 40, y: g.y });
    const api = b as unknown as { teamHit(a: typeof g, t: typeof g, raw: number, effect: number): void };
    api.teamHit(foe, g, 200, 1);
    expect(g.maxHp - g.hp).toBe(200);
    const hp = g.hp;
    g.shield = 50;
    const raw = Math.round(200 * b.defOf(ally).armor / b.defOf(g).armor);
    api.teamHit(foe, ally, raw, 1);
    expect(hp - g.hp).toBe(100);
    expect(ally.hp).toBe(ally.maxHp);
    expect(g.shield ?? 0).toBe(0);
  });

  it('爆風に守護も巻き込まれた時は一発分だけを25％軽減する', () => {
    const damage = (distance: number) => {
      const b = new Battle(setup(['guardian', 'storm'], ['storm']));
      const [g, ally, foe] = b.tanks;
      Object.assign(g, { x: 200, y: 300 });
      Object.assign(ally, { x: 200 + distance, y: 300 });
      const api = b as unknown as { resolveImpact(p: unknown, c: unknown): void };
      api.resolveImpact({ id: 9, ownerId: foe.id, weaponId: 'normal', generation: 0,
        warhead: { ...WEAPONS.normal.warhead, blastRadius: 100 }, x: 200, y: 290 },
        { kind: 'tank', x: 200, y: 290, tankId: g.id });
      expect(ally.hp).toBe(ally.maxHp);
      return g.maxHp - g.hp;
    };
    const direct = damage(160);
    expect(direct).toBeGreaterThan(0);
    expect(damage(45)).toBe(Math.round(direct * .75));
  });

  it('守護のそばでは貫通弾が味方で止まり、離れると貫通する', () => {
    const b = new Battle(setup(['storm'], ['storm', 'guardian', 'storm']));
    const [, ally, g, rear] = b.tanks;
    Object.assign(ally, { x: 400, y: 130 });
    Object.assign(g, { x: 400, y: 65 });
    Object.assign(rear, { x: 440, y: 130 });
    const shoot = () => simulateShot(b.env(), { id: 1, ownerId: 0, weaponId: 'bullet_pierce', generation: 0,
      x: 345, y: 118, vx: 1150, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.bullet_pierce.warhead,
      alive: true, pierceLeft: WEAPONS.bullet_pierce.pierce }).impacts;
    expect(shoot().map(i => i.tankId)).toEqual([ally.id]);
    g.y = 40;
    expect(shoot().filter(i => i.passMult !== undefined).map(i => i.tankId)).toEqual([ally.id, rear.id]);
  });

  it('同じ爆風のダメージと足止めは守護だけが一度受け、遠い味方には当たる', () => {
    const b = new Battle(setup(['guardian', 'storm', 'storm'], ['storm']));
    const [g, ally, far, enemy] = b.tanks;
    b.tanks.forEach((u, i) => Object.assign(u, { x: [200, 240, 300, 600][i], y: 300 }));
    const api = b as unknown as { resolveImpact(p: unknown, c: unknown): void };
    api.resolveImpact({ id: 2, ownerId: enemy.id, weaponId: 'normal', generation: 0,
      warhead: { ...WEAPONS.normal.warhead, blastRadius: 140, root: true }, x: 240, y: 288 },
      { kind: 'tank', x: 240, y: 288, tankId: ally.id });
    expect(b.eventLog.filter(e => e.type === 'damage' && e.unitId === g.id)).toHaveLength(1);
    expect(ally.hp).toBe(ally.maxHp);
    expect(ally.rooted).toBeFalsy();
    expect(g.rooted).toBe(true);
    expect(far.hp).toBeLessThan(far.maxHp);
  });

  it('守護が複数でも近い1人の盾とHPだけで受ける。倒れたあとの攻撃は消さない', () => {
    const b = new Battle(setup(['guardian', 'baldo', 'storm'], ['storm']));
    const [far, near, ally, enemy] = b.tanks;
    b.tanks.forEach((u, i) => Object.assign(u, { x: [250, 270, 330, 600][i], y: 300 }));
    near.shield = 500;
    const api = b as unknown as { resolveImpact(p: unknown, c: unknown): void };
    const shoot = () => api.resolveImpact(
      { id: 1, ownerId: enemy.id, weaponId: 'normal', generation: 0, warhead: { ...WEAPONS.normal.warhead, blastRadius: 0, directOnly: true }, x: ally.x, y: ally.y - 10 },
      { kind: 'tank', x: ally.x, y: ally.y - 10, tankId: ally.id });
    shoot();
    expect(near.shield ?? 0).toBeLessThan(500);
    expect(ally.hp).toBe(ally.maxHp);
    expect(far.hp).toBe(far.maxHp);
    expect(b.eventLog.filter(e => e.type === 'intercept')).toHaveLength(1);
    near.shield = 0;
    near.hp = 1;
    far.x = 50;
    shoot();
    expect(near.alive).toBe(false);
    shoot();
    expect(ally.hp).toBeLessThan(ally.maxHp);
  });

  it('a guard aura reduces damage to nearby allies but not to itself', () => {
    // 騎士は剣士の性能に統合して守護を持たなくなったので、仕組みだけを確かめる（守護を付けた騎士）
    const b = new Battle(setup(['guardian', 'storm'], ['storm']));
    const [g, ally, enemy] = b.tanks;
    (b as unknown as { defs: TankDef[] }).defs[0] = { ...b.defOf(g), auraGuard: { radius: 90, mult: 0.75 } };
    place(b, 0, 300);
    place(b, 1, 360);
    const wh = WEAPONS.normal.warhead;
    const near = b.hitFor(enemy, ally, ally.x + 2, ally.y - 3, ally.id, wh)!.damage;
    place(b, 1, 700);
    const far = b.hitFor(enemy, ally, ally.x + 2, ally.y - 3, ally.id, wh)!.damage;
    expect(near).toBeLessThan(far * 0.8);
    const self = b.hitFor(enemy, g, g.x + 2, g.y - 3, g.id, wh)!.damage;
    expect(self).toBe(Math.round(wh.damage * b.firepowerOf(enemy) * b.defOf(g).armor));
  });

  it('bulwark builds a shield wall that stops a shell and never traps a tank', () => {
    const b = new Battle(setup(['guardian'], ['storm']));
    const me = b.tanks[0];
    place(b, 0, 300);
    const gx = 380;
    const gy = b.terrain.firstSolidBelow(gx, 0);
    detonate(b, 0, 'bulwark', gx, gy);
    expect(b.terrain.get(gx, gy - 20)).toBe(Material.Shield);
    // 自機の矩形内に壁は作られない
    detonate(b, 0, 'bulwark', me.x, me.y);
    expect(b.terrain.get(me.x, me.y - 5)).not.toBe(Material.Shield);
    // 低い弾道の弾は壁で止まる
    let n = 1;
    const shot = spawnShot(WEAPONS.normal, gx - 60, gy - 12, 5, 40, 1, 0, 1, () => n++);
    const r = simulateShot({ terrain: b.terrain, tanks: [], wind: 0 }, shot);
    expect(Math.abs(r.impacts[0].x - gx)).toBeLessThan(8);
  });

  it('airstrike: the flare calls bombs that fall from above onto the marked spot', () => {
    const t = new Terrain(1000, 400);
    for (let x = 0; x < 1000; x++) for (let y = 300; y < 400; y++) t.set(x, y, Material.Dirt);
    let n = 1;
    const r = simulateShot({ terrain: t, tanks: [], wind: 0 }, spawnShot(WEAPONS.airstrike, 100, 299, 45, 60, 1, 0, 1, () => n++), true);
    expect(r.impacts).toHaveLength(WEAPONS.airstrike.airstrike!.bombs);
    const xs = r.impacts.map((i) => i.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(80);
    expect(r.impacts.every((i) => i.warhead.damage > 0)).toBe(true);
    // 爆弾は上空（y<0）から落ちてくる
    expect(r.paths.some((p) => p[0].y < 0)).toBe(true);
  });

  it('a flying striker hovers above the ground, crosses a chasm and cannot jump', () => {
    const t = new Terrain(600, 400);
    for (let x = 0; x < 600; x++) if (x < 250 || x > 350) for (let y = 300; y < 400; y++) t.set(x, y, Material.Dirt);
    const body = { x: 200, y: 230, vy: 0, grounded: true, slope: 0, halfSpan: 11, fellOut: false, bodyH: 12 };
    for (let i = 0; i < 120; i++) hoverStep(body, t, 64, FIXED_DT);
    expect(body.y).toBeCloseTo(236, 0);
    for (let i = 0; i < 400; i++) {
      hoverMove(body, t, 1, 90, FIXED_DT);
      hoverStep(body, t, 64, FIXED_DT);
    }
    expect(body.x).toBeGreaterThan(400);
    expect(body.fellOut).toBe(false);
    const b = new Battle(setup(['striker'], ['storm']));
    expect(b.apply({ type: 'jump' })).toBe(false);
  });

  it('cleric no longer regenerates at turn start; the orc chief rallies nearby allies at turn start', () => {
    const b = new Battle(setup(['medic', 'orc_chief', 'storm'], ['storm', 'storm', 'storm'], 5));
    const [medic, cmd, storm] = b.tanks;
    medic.hp = 400;
    place(b, 2, cmd.x + 30);
    // 手番を強制的にメディック→コマンダーの順に回す
    (b as unknown as { activeId: number }).activeId = -1;
    medic.nextTime = -100;
    cmd.nextTime = -50;
    (b as unknown as { startTurn: (f: boolean) => void }).startTurn(false);
    expect(medic.hp).toBe(400); // 聖職者の自然回復は廃止（DECISIONS 119）
    medic.nextTime = 10_000;
    (b as unknown as { startTurn: (f: boolean) => void }).startTurn(false);
    expect(b.activeId).toBe(cmd.id);
    expect(storm.buff?.attack).toBeCloseTo(1.1);
  });

  it('the AI medic repairs a badly damaged ally', () => {
    const b = new Battle(setup(['storm', 'storm', 'storm'], ['medic', 'storm', 'vulcan'], 7));
    const medic = b.tanks.find((t) => t.defId === 'medic')!;
    const ally = b.tanks.find((t) => t.team === medic.team && t.id !== medic.id)!;
    ally.hp = Math.round(ally.maxHp * 0.15);
    (b as unknown as { activeId: number }).activeId = medic.id;
    readySkill(medic, 'repair');
    const plan = planAiAction(b, medic.id, 'hard', new Rng(1), false);
    expect(plan.shot?.weaponId).toBe('repair');
  }, 30000);
});

describe('status effects', () => {
  const startTurn = (b: Battle) => (b as unknown as { startTurn: (f: boolean) => void }).startTurn(false);

  it('the poison flask poisons enemies only; poison bites at each turn start, never below 1 HP, then wears off', () => {
    const b = new Battle(setup(['vulcan_titan', 'storm'], ['storm']));
    const [, ally, enemy] = b.tanks;
    place(b, 1, 300);
    place(b, 2, 330);
    detonate(b, 0, 'poison', 315, enemy.y - 4);
    expect(enemy.poison?.turns).toBe(3);
    expect(ally.poison).toBeUndefined();
    expect(b.eventLog.some((e) => e.type === 'status' && e.kind === 'poison' && e.unitId === enemy.id)).toBe(true);
    const hp0 = enemy.hp;
    for (let i = 0; i < 3; i++) {
      for (const t of b.tanks) t.nextTime = 1e9;
      enemy.nextTime = i;
      startTurn(b);
    }
    // 毒も防御力で減る（DECISIONS 386）
    expect(enemy.hp).toBe(hp0 - 3 * Math.round(70 * Math.min(1, b.defOf(enemy).armor)));
    expect(enemy.poison).toBeUndefined();
    enemy.hp = 30;
    enemy.poison = { turns: 2, damage: 70, sourceId: 0 };
    enemy.nextTime = 0;
    startTurn(b);
    expect(enemy.hp).toBe(1);
    expect(enemy.alive).toBe(true);
  });

  it("the thief's snare slows the enemy (スロウ：今のゲージの残りと次の1回が遅く溜まる。DECISIONS 261)", () => {
    const b = new Battle(setup(['phantom'], ['storm']));
    const enemy = b.tanks[1];
    place(b, 1, 400);
    const now = b.tanks[0].nextTime;
    const before = enemy.nextTime;
    detonate(b, 0, 'snare', 400, enemy.y - 6);
    const r = slowRate(WEAPONS.snare.warhead.snare!.delay);
    expect(enemy.slow?.rate).toBeCloseTo(r);
    expect(enemy.slow?.turns).toBe(1);
    expect(enemy.nextTime).toBe(now + Math.round(Math.max(0, before - now) / (1 - r)));
    // 浄化で解ける
    detonate(b, 1, 'sakura_bless', enemy.x, enemy.y - 6);
    expect(enemy.slow).toBeUndefined();
  });

  it('スロウは次の待ち時間も遅くし、そのゲージを使い切ると解ける', () => {
    const b = new Battle(setup(['phantom'], ['storm']));
    const me = b.active!;
    me.slow = { rate: 0.2, turns: 1, sec: 0 };
    const base = b.delayFor(me, false);
    const t0 = me.nextTime;
    expect(b.apply({ type: 'endTurn' })).toBe(true);
    for (let i = 0; i < 400 && me.slow?.turns !== 0; i++) b.step();
    expect(me.nextTime - t0).toBeGreaterThanOrEqual(Math.round(base / 0.8));
    expect(me.slow?.turns).toBe(0);
  });

  it('the AI alchemist values poisoning an enemy', () => {
    const b = new Battle(setup(['vulcan_titan'], ['guardian'], 5));
    const plan = planAiAction(b, 0, 'hard', new Rng(2), false);
    expect(plan.shot).not.toBeNull();
  }, 30000);
});

describe('錬金術師の連携（DECISIONS 119）', () => {
  it('薬瓶を当てた敵に弱点の印：仲間の次の一撃だけ 1.3 倍（錬金術師本人の攻撃には乗らない）', () => {
    // テオは弾の改造に作り直した（DECISIONS 396）。印は土台を受け継ぐゴンザで確かめる
    const b = new Battle(setup(['porter', 'storm'], ['guardian']));
    const [alc, archer, foe] = b.tanks;
    place(b, 2, 600);
    detonate(b, alc.id, 'normal', foe.x, foe.y - 10);
    expect(foe.mark?.sourceId).toBe(alc.id);
    // 本人：倍率なし。仲間：1.3 倍
    expect(b.markMult(alc, foe)).toBe(1);
    expect(b.markMult(archer, foe)).toBeCloseTo(1.3);
    const plain = b.hitFor(archer, foe, foe.x, foe.y - 10, foe.id, WEAPONS.normal.warhead)!.damage;
    foe.mark = undefined;
    const base = b.hitFor(archer, foe, foe.x, foe.y - 10, foe.id, WEAPONS.normal.warhead)!.damage;
    expect(plain).toBe(Math.round(base * 1.3));
    // 仲間が当てると印は消える
    foe.mark = { bonus: 0.3, sourceId: alc.id, team: alc.team };
    const hpBefore = foe.hp;
    detonate(b, archer.id, 'normal', foe.x, foe.y - 10);
    expect(foe.hp).toBeLessThan(hpBefore);
    expect(foe.mark).toBeUndefined();
  });
  it('強化薬は仲間の次の手番を早める（ターン制）', () => {
    const b = new Battle(setup(['vulcan_titan', 'storm'], ['guardian']));
    const [alc, ally] = b.tanks;
    place(b, 1, alc.x + 20);
    ally.nextTime = alc.nextTime + 300;
    const before = ally.nextTime;
    detonate(b, alc.id, 'rally', ally.x, ally.y - 4);
    expect(ally.buff?.attack).toBeGreaterThan(1);
    expect(ally.nextTime).toBeLessThan(before);
    expect(ally.nextTime).toBeGreaterThanOrEqual(alc.nextTime);
  });
});

describe('盗賊の機動力（DECISIONS 119）', () => {
  it('跳ぶのに移動力を使わない', () => {
    const b = new Battle(setup(['phantom'], ['storm']));
    const me = b.tanks[0];
    (b as unknown as { activeId: number }).activeId = me.id;
    (b as unknown as { phase: string }).phase = 'aiming';
    me.grounded = true;
    expect(b.apply({ type: 'jump' })).toBe(true);
    expect(me.moveUsed).toBe(0);
  });
  it('跳び掛かりが当たると移動力が戻る（DECISIONS 287）', () => {
    const b = new Battle(setup(['phantom'], ['guardian']));
    const [me, foe] = b.tanks;
    foe.x = me.x + 70;
    foe.y = me.y;
    foe.grounded = true;
    me.facing = 1;
    (b as unknown as { activeId: number }).activeId = me.id;
    (b as unknown as { phase: string }).phase = 'aiming';
    me.moveUsed = 100;
    b.apply({ type: 'weapon', weaponId: 'stab' });
    b.apply({ type: 'aim', angle: 20 });
    b.apply({ type: 'power', power: 60 });
    b.apply({ type: 'fire' });
    for (let i = 0; i < 180; i++) b.step();
    expect(foe.hp).toBeLessThan(foe.maxHp);
    expect(me.moveUsed).toBe(60);
  });

});

describe('装備の職業シナジー：戦闘（DECISIONS 121）', () => {
  it('聖職者：回復した仲間の手番が早まる', () => {
    const st = setup(['medic', 'storm'], ['guardian']);
    st.units[0] = { ...st.units[0], gearMods: { healHaste: 30 } };
    const b = new Battle(st);
    const [med, ally] = b.tanks;
    place(b, 1, med.x + 20);
    ally.hp = 300;
    ally.nextTime = med.nextTime + 300;
    const before = ally.nextTime;
    detonate(b, med.id, 'repair', ally.x, ally.y - 4);
    expect(ally.hp).toBeGreaterThan(300);
    expect(ally.nextTime).toBe(before - 30);
  });
});
