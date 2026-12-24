import { describe, expect, it } from 'vitest';
import { Battle, hookRange, hookTurnCost } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { AWAKEN_ATK, AWAKEN_HP, effectiveTankDef } from '../src/combat/loadout';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import type { PilotId } from '../src/data/pilots';
import { WEAPONS } from '../src/data/weapons';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { STAR_MAX, addUnit, assignHero, newSave, sanitizeSave, soulCount, starLabel } from '../src/meta/collection';
import { awakening, battleXp, canFuse, canRaise, fuse, fusionCost, giveXp, maxLevelFor, raiseSkill, resetSkills, skillPointsLeft, unitLevel, xpForLevel } from '../src/meta/progression';

const run = (b: Battle, sec: number) => {
  for (let i = 0; i < sec / FIXED_DT; i++) b.step();
};
const setup = (units: BattleSetup['units'], realtime = false): BattleSetup => ({ seed: 5, stageId: 'fortress', mode: 'practice', realtime, units });
const flat = (b: Battle, x0: number, x1: number, y: number) => {
  for (let x = x0; x < x1; x++) {
    for (let yy = y; yy < y + 30; yy++) b.terrain.set(x, yy, 2);
    for (let yy = 0; yy < y; yy++) b.terrain.set(x, yy, 0);
  }
};
const stand = (b: Battle, id: number, x: number, y: number) => {
  const t = b.tanks[id];
  t.x = x;
  t.y = y;
  t.grounded = true;
  t.vy = 0;
  t.vx = 0;
};

describe('職業の個性', () => {
  it('魔法使い：火力と地形破壊が高く、歩ける距離は短い。固有スキルは隕石', () => {
    const m = TANKS.vulcan;
    expect(m.firepower).toBeGreaterThan(1.05);
    expect(m.craterMult).toBeGreaterThan(1.3);
    expect(m.moveRange).toBeLessThan(TANKS.storm.moveRange / 2);
    expect(m.signature).toBe('meteor');
  });

  it('銃士：銃弾はほぼ真っ直ぐ飛び、風の影響を受けない', () => {
    const b = new Battle(setup([{ tankId: 'phantom_mirage', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    const env = (wind: number) => ({ terrain: b.terrain, tanks: [], wind });
    const shot = () => {
      let n = 1;
      return spawnShot(WEAPONS.bullet, 100, 100, 0, 100, 1, 0, 1, () => n++);
    };
    const calm = simulateShot(env(0), shot(), true).paths[0];
    const windy = simulateShot(env(10), shot(), true).paths[0];
    expect(calm).toEqual(windy);
    // 400px 進んでも落ちるのはわずか
    const at = calm.find((p) => p.x >= 500)!;
    expect(Math.abs(at.y - 100)).toBeLessThan(12);
    expect(TANKS.phantom_mirage.weapons).toEqual(['bullet', 'duel_shot', 'rail']); // 真っ直ぐの銃撃・決闘の一弾・狙撃（DECISIONS 396）
  });

  it('弓使い：拡散矢は大きな的に何本も当たる（多段ヒット）。歩ける距離が長い', () => {
    expect(TANKS.storm.signature).toBe('split');
    expect(TANKS.storm.moveRange).toBeGreaterThanOrEqual(150);
    expect(WEAPONS.split.split!.count).toBeGreaterThanOrEqual(5);
  });

  it('錬金術師：浮島生成の瓶は放物線の頂点で弾け、空中に足場ができる', () => {
    // 浮島生成を持つ人は今いない（テオは弾の改造に作り直し。DECISIONS 396）。仕組みだけ、一時的に持たせて確かめる
    const keep = TANKS.vulcan_titan.weapons;
    TANKS.vulcan_titan.weapons = ['normal', 'rally', 'island'];
    let b: Battle;
    try {
      b = new Battle(setup([{ tankId: 'vulcan_titan', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    } finally {
      TANKS.vulcan_titan.weapons = keep;
    }
    for (let i = 0; i < 2000 && b.activeId !== 0; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    const me = b.tanks[0];
    readySkill(me, 'island');
    expect(b.apply({ type: 'weapon', weaponId: 'island' })).toBe(true);
    b.apply({ type: 'aim', angle: 60 });
    b.apply({ type: 'power', power: 60 });
    b.apply({ type: 'fire' });
    run(b, 6);
    const ev = b.eventLog.find((e) => e.type === 'island');
    expect(ev).toBeDefined();
    if (ev?.type !== 'island') return;
    expect(ev.cells).toBeGreaterThan(50);
    expect(ev.y).toBeLessThan(me.y - 40); // 空中
    expect(b.terrain.isSolid(Math.round(ev.x), Math.round(ev.y) + 1)).toBe(true);
    // 足場の下は空いている
    expect(b.terrain.isSolid(Math.round(ev.x), Math.round(ev.y) + 30)).toBe(false);
  });

  it('騎士：盾を構えている間、近くの仲間への攻撃を肩代わりする', () => {
    const b = new Battle(setup([
      { tankId: 'guardian', team: 0, controller: 'human', name: 'K' },
      { tankId: 'storm', team: 0, controller: 'human', name: 'A' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
    ]));
    flat(b, 200, 700, 300);
    stand(b, 0, 300, 300);
    stand(b, 1, 360, 300);
    stand(b, 2, 600, 300);
    const [k, ally, foe] = b.tanks;
    k.guarding = 1;
    const hpK = k.hp;
    const hpA = ally.hp;
    (b as unknown as { resolveImpact(p: unknown, c: unknown): void }).resolveImpact(
      { id: 1, ownerId: foe.id, weaponId: 'normal', generation: 0, warhead: WEAPONS.normal.warhead, x: ally.x, y: ally.y - 10 },
      { kind: 'tank', x: ally.x, y: ally.y - 10, tankId: ally.id },
    );
    expect(ally.hp).toBe(hpA);
    expect(k.hp).toBeLessThan(hpK);
    expect(b.eventLog.some((e) => e.type === 'intercept')).toBe(true);
  });

  it('盗賊：跳び掛かりで体当たりし、隠れ身（押すだけ）で次の自分の手番まで攻撃を受けない。隠れると手番が終わり、攻撃した手番は隠れられない（DECISIONS 287・692）', () => {
    const b = new Battle(setup([{ tankId: 'phantom', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    for (let i = 0; i < 2000 && b.activeId !== 0; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    flat(b, 200, 800, 300);
    stand(b, 0, 300, 300);
    stand(b, 1, 370, 300);
    const [me, foe] = b.tanks;
    me.facing = 1;
    // 隠れ身：押すだけ。使うとその手番は終わる（隠れ身を持つ全員。DECISIONS 692）
    readySkill(me, 'ambush');
    expect(b.apply({ type: 'weapon', weaponId: 'ambush' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(me.hidden).toBe(1);
    expect(b.hitFor(foe, me, me.x, me.y - 10, me.id, WEAPONS.normal.warhead)).toBeNull();
    expect(b.phase).toBe('settling');
    // 攻撃した手番には隠れ身を使えない
    readySkill(me, 'ambush');
    (b as unknown as { attackedThisTurn: boolean; phase: string }).attackedThisTurn = true;
    expect(b.usable(me, 'ambush')).toBe(false);
    (b as unknown as { attackedThisTurn: boolean }).attackedThisTurn = false;
    expect(b.usable(me, 'ambush')).toBe(true);
    // 隠れている間に跳び掛かると姿を現す
    const b2 = new Battle(setup([{ tankId: 'phantom', team: 0, controller: 'human', name: 'P' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    for (let i = 0; i < 2000 && b2.activeId !== 0; i++) {
      if (b2.phase === 'aiming') b2.apply({ type: 'endTurn' });
      b2.step();
    }
    flat(b2, 200, 800, 300);
    stand(b2, 0, 300, 300);
    stand(b2, 1, 370, 300);
    const [me2, foe2] = b2.tanks;
    me2.facing = 1;
    me2.hidden = 1;
    const hp0 = foe2.hp;
    b2.apply({ type: 'weapon', weaponId: 'stab' });
    b2.apply({ type: 'aim', angle: 20 });
    b2.apply({ type: 'power', power: 60 });
    expect(b2.apply({ type: 'fire' })).toBe(true);
    run(b2, 3);
    expect(foe2.hp).toBeLessThan(hp0);
    expect(me2.hidden).toBe(0);
    expect(b2.eventLog.some((e) => e.type === 'hide' && e.reveal)).toBe(true);
  });

  it('聖職者：回復と、中くらいの威力の広い範囲攻撃（聖光）', () => {
    expect(TANKS.medic.weapons).toEqual(['normal', 'repair', 'holy']);
    const h = WEAPONS.holy.warhead;
    expect(h.blastRadius).toBeGreaterThan(WEAPONS.normal.warhead.blastRadius * 1.8);
    expect(h.damage).toBeLessThan(WEAPONS.normal.warhead.damage);
  });

  it('スキルレベルで威力が上がる', () => {
    const mk = (lv: number) =>
      new Battle(setup([{ tankId: 'vulcan', team: 0, controller: 'human', name: 'P', skillLevels: { normal: lv } }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }]));
    const a = mk(1);
    const c = mk(5);
    const hit = (b: Battle) => b.hitFor(b.tanks[0], b.tanks[1], b.tanks[1].x, b.tanks[1].y - 10, 1, WEAPONS.normal.warhead, 'normal')!.damage;
    expect(hit(c)).toBeGreaterThan(hit(a) * 1.25);
  });
});

describe('成長（個体ごとのレベル・星・スキルポイント）', () => {
  it('経験値でレベルが上がり、レベルと覚醒（星）でスキルポイントを得て、好きなわざに振れる', () => {
    const s = newSave();
    const u = addUnit(s, 'vulcan');
    expect(unitLevel(u)).toBe(1);
    expect(skillPointsLeft(u)).toBe(0);
    expect(canRaise(u, 'meteor')).toBe(false);
    expect(giveXp(u, xpForLevel(4))).toEqual({ from: 1, to: 4 });
    expect(skillPointsLeft(u)).toBe(0); // レベル5ごとに1
    giveXp(u, xpForLevel(10) - u.xp);
    expect(unitLevel(u)).toBe(10);
    expect(skillPointsLeft(u)).toBe(2);
    u.stars += 2; // 覚醒2回（入手時の星から+2）
    expect(skillPointsLeft(u)).toBe(2 + 2);
    for (let i = 0; i < 4; i++) expect(raiseSkill(u, 'meteor')).toBe(true);
    expect(raiseSkill(u, 'meteor')).toBe(false); // 上限5
    expect(u.skills.meteor).toBe(5);
    expect(raiseSkill(u, 'storm' as never)).toBe(false); // 持っていないわざ
    resetSkills(u);
    expect(skillPointsLeft(u)).toBe(4);
    expect(battleXp(true, 2)).toBeGreaterThan(battleXp(false, 0));
  });

  it('最大レベル：★5まで30、★6で35、その上は星1つごとに+1。経験値は今の最大で止まる', () => {
    expect(maxLevelFor(3)).toBe(30);
    expect(maxLevelFor(5)).toBe(30);
    expect(maxLevelFor(6)).toBe(35);
    expect(maxLevelFor(7)).toBe(36); // 赤★1
    expect(maxLevelFor(STAR_MAX)).toBe(41); // 赤★6
    const s = newSave();
    const u = addUnit(s, 'star_princess'); // SSR ★5
    giveXp(u, 1e9);
    expect(unitLevel(u)).toBe(30);
    expect(skillPointsLeft(u)).toBe(6);
    u.stars = 6;
    expect(unitLevel(u)).toBe(30); // 経験値は30で止まっていたので、上がった枠はこれから
    giveXp(u, 1e9);
    expect(unitLevel(u)).toBe(35);
    expect(skillPointsLeft(u)).toBe(7 + 1); // Lv35 → 7、覚醒1回 → 1
  });

  it('同じ英雄の再入手は魂になり、本人の成長はそのまま', () => {
    const s = newSave();
    const u = addUnit(s, 'vulcan');
    giveXp(u, xpForLevel(5));
    raiseSkill(u, 'meteor');
    const before = structuredClone(u);
    expect(addUnit(s, 'vulcan')).toBe(u);
    expect(u).toEqual(before);
    expect(s.tanks.vulcan).toBe(1);
    expect(soulCount(s, 'vulcan')).toBe(1);
    expect(s.units.filter(h => h.tank === 'vulcan')).toHaveLength(1);
  });

  it('編成の交換では枠の装備と英雄のオート設定を維持する', () => {
    const s = newSave();
    const [a, b] = s.units;
    s.autoUnits = [a.uid];
    expect(assignHero(s, a.uid, 1)).toBe(true);
    expect(s.team[0]).toMatchObject({ unit: b.uid, tank: b.tank, gear: 'g1' });
    expect(s.team[1]).toMatchObject({ unit: a.uid, tank: a.tank, gear: null });
    expect(s.autoUnits).toEqual([a.uid]);
    expect(assignHero(s, a.uid, 1)).toBe(false);
    expect(assignHero(s, 'missing', 2)).toBe(false);
    expect(assignHero(s, addUnit(s, 'vulcan').uid, 1)).toBe(true);
    expect(s.team[1].tank).toBe('vulcan');
  });

  it('入手時の星はレアリティで決まる（R=★3・SR=★4・SSR=★5）', () => {
    const s = newSave();
    expect(addUnit(s, 'guardian').stars).toBe(3); // R
    expect(addUnit(s, 'vulcan_titan').stars).toBe(4); // SR
    expect(addUnit(s, 'star_princess').stars).toBe(5); // SSR
    expect(starLabel(6)).toBe('★6');
    expect(starLabel(7)).toBe('赤★1');
    expect(starLabel(STAR_MAX)).toBe('赤★6');
  });

  it.each(['guardian', 'vulcan_titan', 'star_princess'] as const)('覚醒に必要な魂は以前の素材の人数と同じ（%s）', tank => {
    const s = newSave();
    const u = s.units.find(x => x.tank === tank) ?? addUnit(s, tank);
    const n = s.units.length;
    const first = u.stars;
    expect(awakening(u)).toBe(0);
    addUnit(s, 'storm');
    for (let stars = first; stars < STAR_MAX; stars++) {
      const cost = 2 ** (Math.min(5, stars) - first);
      expect(fusionCost(u)).toBe(cost);
      for (let i = 1; i < cost; i++) addUnit(s, tank);
      expect(fuse(s, u.uid)).toBe(false);
      addUnit(s, tank);
      expect(canFuse(s, u)).toBe(true);
      expect(fuse(s, u.uid)).toBe(true);
      expect(u.stars).toBe(stars + 1);
      expect(awakening(u)).toBe(stars + 1 - first);
      expect(soulCount(s, tank)).toBe(0);
      expect(s.units).toHaveLength(n);
    }
    for (let i = 0; i < 4; i++) addUnit(s, tank);
    expect(fuse(s, u.uid)).toBe(false);
    expect(soulCount(s, tank)).toBe(4);
    expect(soulCount(s, 'storm')).toBe(1);
  });

  it('旧版の重複は星と経験値を残し、再読み込みでも魂は増えない', () => {
    const s = newSave();
    const [a, b, c] = s.units;
    a.xp = xpForLevel(8);
    a.skills = { normal: 2 };
    s.units.push({ ...a, uid: 'u9', stars: 5, xp: 0, skills: {} }, { ...a, uid: 'u10', stars: 4 });
    s.autoUnits = ['u9'];
    s.team[1] = { tank: a.tank, unit: 'u9', pilot: null };
    s.souls = { storm: 2 };
    const loaded = sanitizeSave(s);
    expect(loaded.units).toHaveLength(3);
    expect(loaded.units[0]).toMatchObject({ ...a, stars: 5 });
    expect(loaded.team.map(t => t.unit)).toEqual([a.uid, b.uid, c.uid]);
    expect(loaded.autoUnits).toEqual([a.uid]);
    expect(loaded.souls).toEqual({ storm: 5 });
    const again = sanitizeSave(JSON.parse(JSON.stringify(loaded)));
    expect(again.units).toEqual(loaded.units);
    expect(again.souls).toEqual(loaded.souls);
    expect(fuse(again, a.uid)).toBe(true);
    expect(soulCount(again, a.tank)).toBe(1);
  });

  it('覚醒ごとに HP +4%・攻撃力 +3%（上限なし）', () => {
    const t = TANKS.storm;
    for (const aw of [0, 1, 4, 9]) {
      const d = effectiveTankDef('storm', undefined, aw);
      expect(d.maxHp).toBe(Math.round(t.maxHp * (1 + AWAKEN_HP * aw)));
      expect(d.firepower).toBeCloseTo(t.firepower * (1 + AWAKEN_ATK * aw), 6);
    }
    expect(AWAKEN_HP).toBe(0.04);
    expect(AWAKEN_ATK).toBe(0.03);
  });

  it('旧データ（職業ごとの所持数・経験値）を個体へ引き継ぐ：限界突破の段数は星に', () => {
    const s = sanitizeSave({ tanks: { storm: 1, vulcan: 3 }, heroes: { vulcan: { xp: xpForLevel(5), skills: { meteor: 3 } } }, team: [{ tank: 'vulcan', pilot: null }, { tank: 'storm', pilot: null }, { tank: 'storm', pilot: null }] });
    const v = s.units.filter((u) => u.tank === 'vulcan');
    expect(v[0].stars).toBe(3 + 2); // R の★3 ＋ 限界突破2段
    expect(unitLevel(v[0])).toBe(5);
    expect(v[0].skills.meteor).toBe(3);
    expect(s.team[0].unit).toBe(v[0].uid);
    // 同じ職業を2枠に入れていた場合は、空いている別の英雄を入れる
    expect(s.team[1].unit).not.toBe(s.team[2].unit);
    // 読み直しても同じ
    const again = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(again.units).toEqual(s.units);
    expect(again.team).toEqual(s.team);
    // スキルポイントが足りなくなった個体は振り直し
    const over = sanitizeSave({ starRule: 2, units: [{ uid: 'u1', tank: 'vulcan', xp: 0, stars: 3, skills: { meteor: 5 } }] });
    expect(over.units.find((u) => u.uid === 'u1')!.skills).toEqual({});
    // 前の版（★1始まり）の個体データは、覚醒の回数を保って初期星へ
    const old = sanitizeSave({ units: [{ uid: 'u1', tank: 'storm_dragoon', xp: 0, stars: 2, skills: {} }] });
    expect(old.units.find((u) => u.uid === 'u1')!.stars).toBe(6);
  });
});

describe('装備品：操作・性能に効く効果', () => {
  const mk = (tankId: TankId, pilotId?: PilotId) =>
    new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [{ tankId, team: 0, controller: 'human', name: 'P', pilotId }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }] });
  it('フック：消費が半分・届く距離が伸びる', () => {
    const plain = mk('storm');
    const glove = mk('storm', 'jin');
    expect(hookTurnCost(glove.defOf(glove.tanks[0]))).toBe(hookTurnCost(plain.defOf(plain.tanks[0])) / 2);
    const far = mk('storm', 'crow');
    expect(hookRange(far.defOf(far.tanks[0]))).toBeCloseTo(hookRange(plain.defOf(plain.tanks[0])) * 1.6);
  });
  it('回復量が増える', () => {
    const heal = (pilotId?: PilotId) => {
      const b = mk('medic', pilotId);
      const me = b.tanks[0];
      me.hp = 100;
      (b as unknown as { applySupport: (o: unknown, w: unknown, x: number, y: number, id: string) => void }).applySupport(me, WEAPONS.repair.warhead, me.x, me.y - 8, 'repair');
      return me.hp - 100;
    };
    expect(heal('elena')).toBe(Math.round(heal() * 1.3));
  });
});

describe('弓のヘッドショットと味方へのすり抜け', () => {
  const mk = () =>
    new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'A' },
      { tankId: 'guardian', team: 0, controller: 'human', name: 'B' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
    ] });
  it('弓使いの矢は頭に当たれば一撃必殺（ボス以外）。他の職業の矢は普通のダメージ', () => {
    const b = mk();
    const [archer, , foe] = b.tanks;
    const head = b.defOf(foe).weakPoints[0];
    const hx = foe.x + (head.x + head.w / 2) * foe.facing;
    const hy = foe.y + head.y + head.h / 2;
    const r = b.hitFor(archer, foe, hx, hy, foe.id, WEAPONS.normal.warhead, 'normal')!;
    expect(r.hitType).toBe('weak');
    expect(r.damage).toBe(foe.hp);
    const mage = new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [{ tankId: 'vulcan', team: 0, controller: 'human', name: 'M' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }] });
    const f2 = mage.tanks[1];
    const r2 = mage.hitFor(mage.tanks[0], f2, f2.x + (head.x + head.w / 2) * f2.facing, f2.y + head.y + head.h / 2, f2.id, WEAPONS.normal.warhead, 'normal');
    expect(r2!.damage).toBeLessThan(f2.hp);
  });
  it('銃士の銃弾（銃撃・狙撃など）も頭に当たれば一撃必殺（ボス以外）。大砲や魔法使いの魔弾は普通のダメージ', () => {
    const g = new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [{ tankId: 'phantom_mirage', team: 0, controller: 'human', name: 'G' }, { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' }] });
    const [gun, foe] = g.tanks;
    const head = g.defOf(foe).weakPoints[0];
    const hx = foe.x + (head.x + head.w / 2) * foe.facing;
    const hy = foe.y + head.y + head.h / 2;
    for (const w of ['bullet', 'rail', 'bullet_pierce', 'hex_bullet', 'ricochet', 'triple_shot', 'dice_shot'] as const) {
      const r = g.hitFor(gun, foe, hx, hy, foe.id, WEAPONS[w].warhead, w)!;
      expect(r.hitType, w).toBe('weak');
      expect(r.damage, w).toBe(foe.hp);
    }
    // 体に当てたときは普通のダメージ
    const body = g.hitFor(gun, foe, foe.x, foe.y - 6, foe.id, WEAPONS.bullet.warhead, 'bullet')!;
    expect(body.damage).toBeLessThan(foe.hp);
    // 大砲は頭でも一撃必殺ではない
    const c = g.hitFor(gun, foe, hx, hy, foe.id, WEAPONS.cannon.warhead, 'cannon');
    expect(c!.damage).toBeLessThan(foe.hp);
  });
  it('味方には当たらない（ダメージも当たり判定も無い）。自分の爆風は従来どおり', () => {
    const b = mk();
    const [me, ally] = b.tanks;
    expect(b.hitFor(me, ally, ally.x, ally.y - 10, ally.id, WEAPONS.normal.warhead)).toBeNull();
    expect(b.hitFor(me, me, me.x, me.y - 10, me.id, WEAPONS.howitzer.warhead)).not.toBeNull();
    // 弾は味方の体をすり抜ける：味方の真横を水平に飛ぶ弾が味方に当たらない
    const env = b.env();
    const ally2 = env.tanks.find((t) => t.id === ally.id)!;
    const p = { id: 1, ownerId: me.id, weaponId: 'normal' as const, generation: 0, x: ally2.x - 30, y: ally2.y - 10, vx: 400, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true };
    const r = simulateShot({ ...env, tanks: env.tanks.filter((t) => t.id !== 2) }, p);
    expect(r.impacts.some((im) => im.tankId === ally.id)).toBe(false);
  });
});

describe('弓の当てやすさ', () => {
  const mk = () =>
    new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'A' },
      { tankId: 'vulcan', team: 0, controller: 'human', name: 'M' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
    ] });
  it('弓使いの矢は当たり判定が太い（体のすぐ横をかすめても当たる）。他の職業はそのまま', () => {
    const b = mk();
    const [archer, mage, foe] = b.tanks;
    const env = b.env();
    const fv = env.tanks.find((t) => t.id === foe.id)!;
    const shot = (owner: number) => ({ id: 1, ownerId: owner, weaponId: 'normal' as const, generation: 0, x: fv.x - 14, y: fv.y - fv.h - 2, vx: 900, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true });
    const r1 = simulateShot(env, shot(archer.id));
    const r2 = simulateShot(env, shot(mage.id));
    expect(r1.impacts.some((im) => im.tankId === foe.id)).toBe(true);
    expect(r2.impacts.some((im) => im.tankId === foe.id)).toBe(false);
  });
  it('頭の判定は上と左右に広がるが、下（胴）には広がらない', () => {
    const b = mk();
    const [archer, , foe] = b.tanks;
    const head = b.defOf(foe).weakPoints[0];
    const cx = foe.x + (head.x + head.w / 2) * foe.facing;
    const above = b.hitFor(archer, foe, cx, foe.y + head.y - 3, foe.id, WEAPONS.normal.warhead)!;
    expect(above.hitType).toBe('weak');
    const below = b.hitFor(archer, foe, cx, foe.y + head.y + head.h + 3, foe.id, WEAPONS.normal.warhead)!;
    expect(below.hitType).toBe('direct');
  });
});

describe('魔法使いのホーミングと隕石', () => {
  const mk = (me: 'vulcan' | 'storm') =>
    new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [
      { tankId: me, team: 0, controller: 'human', name: 'A' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
    ] });
  const flyBy = (b: Battle) => {
    // 人の弾のエイムアシスト（DECISIONS 237）は外して、キャラの追尾だけを見る
    const env0 = b.env();
    const env = { ...env0, tanks: env0.tanks.map((t) => ({ ...t, assist: false })) };
    const fv = env.tanks.find((t) => t.team === 1)!;
    // 敵の体の少し上（判定の外）を、水平に通り過ぎる弾（追尾は弾道に沿って少し寄るだけ。DECISIONS 450）
    const p = { id: 1, ownerId: 0, weaponId: 'normal' as const, generation: 0, x: fv.x - 90, y: fv.y - fv.h - 16, vx: 420, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true };
    return simulateShot({ ...env, wind: 0 }, p).impacts.some((im) => im.tankId === fv.id);
  };
  it('魔法使いの魔弾は敵の近くで敵へ曲がって当たる。弓使いの矢は曲がらない', () => {
    expect(flyBy(mk('vulcan'))).toBe(true);
    expect(flyBy(mk('storm'))).toBe(false);
  });
  it('隕石は最高点で、近くの敵へ向けて一直線に落ちる', () => {
    const b = mk('vulcan');
    const env = { ...b.env(), wind: 0 };
    const fv = env.tanks.find((t) => t.team === 1)!;
    // 敵の横 150px・上空 300px で最高点を迎える隕石
    const p = { id: 1, ownerId: 0, weaponId: 'meteor' as const, generation: 0, x: fv.x - 150, y: fv.y - 300, vx: 0, vy: -1, t: 1, prevVy: -1, warhead: WEAPONS.meteor.warhead, alive: true };
    const r = simulateShot(env, p);
    expect(r.impacts.some((im) => im.tankId === fv.id)).toBe(true);
    // 敵が遠すぎる（lockRange の外）なら真下に落ちる
    const far = { ...p, x: fv.x - 400 };
    const r2 = simulateShot(env, far);
    expect(r2.impacts.some((im) => im.tankId === fv.id)).toBe(false);
    expect(Math.abs(r2.impacts[0].x - far.x)).toBeLessThan(3);
  });
});

describe('銃士の貫通弾（DECISIONS 120）', () => {
  it('一直線に並んだ敵を貫いて、全員に当たる（同じ敵には1回）', () => {
    const b = new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [
      { tankId: 'phantom_mirage', team: 0, controller: 'human', name: 'A' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E1' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E2' },
    ] });
    const env = { ...b.env(), wind: 0 };
    const [e1, e2] = env.tanks.filter((t) => t.team === 1);
    // 2体を同じ高さに並べる
    e2.x = e1.x + 40;
    e2.y = e1.y;
    const p = { id: 1, ownerId: 0, weaponId: 'bullet_pierce' as const, generation: 0, x: e1.x - 60, y: e1.y - 12, vx: 1150, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.bullet_pierce.warhead, alive: true, pierceLeft: WEAPONS.bullet_pierce.pierce };
    const r = simulateShot(env, p);
    const passed = r.impacts.filter((im) => im.passMult !== undefined).map((im) => im.tankId);
    expect(passed).toEqual([e1.id, e2.id]);
    // 普通の銃撃は1体目で止まる
    const q = { ...p, weaponId: 'bullet' as const, warhead: WEAPONS.bullet.warhead, pierceLeft: undefined };
    const r2 = simulateShot(env, q);
    expect(r2.impacts.filter((im) => im.passMult !== undefined)).toHaveLength(0);
    expect(r2.impacts[0].tankId).toBe(e1.id);
  });
  it('戦闘本体でも、貫いた敵それぞれにダメージが入る', () => {
    const b = new Battle({ seed: 5, stageId: 'canyon', mode: 'vsAi', units: [
      { tankId: 'phantom_mirage', team: 0, controller: 'human', name: 'A' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E1' },
      { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E2' },
    ] });
    const [, e1, e2] = b.tanks;
    e2.x = e1.x + 40;
    e2.y = e1.y;
    b.wind = 0;
    b.projectiles.push({ id: 77, ownerId: 0, weaponId: 'bullet_pierce', generation: 0, x: e1.x - 60, y: e1.y - 12, vx: 1150, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.bullet_pierce.warhead, alive: true, pierceLeft: WEAPONS.bullet_pierce.pierce });
    (b as unknown as { phase: string }).phase = 'flight';
    for (let i = 0; i < 400 && b.projectiles.length; i++) b.step();
    expect(e1.hp).toBeLessThan(e1.maxHp);
    expect(e2.hp).toBeLessThan(e2.maxHp);
  });
});
