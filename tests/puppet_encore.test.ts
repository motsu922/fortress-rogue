import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Battle, SKILL_STEP, TURRET, TURRET_SHOT } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup, TankState, UnitSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';
import { castValue } from '../src/ai/ai';

/** アネモネ（からくり砲台）とハルモニア（アンコール）。DECISIONS 195 */
function setup(mine: TankId[], theirs: TankId[], seed = 3, realtime = false, extra: Partial<UnitSetup> = {}): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi', realtime,
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}`, ...extra })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
function place(b: Battle, id: number, x: number) {
  const t = b.tanks[id];
  t.x = x;
  t.y = b.terrain.firstSolidBelow(x, 0);
  t.grounded = true;
}
type Internal = { resolveImpact: (p: object, c: object) => void; startTurn: (f: boolean) => void; finishAction: () => void; activeId: number };
const I = (b: Battle) => b as unknown as Internal;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
function turnOf(b: Battle, t: TankState) {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
}
/** t の手番を終える（使い魔は手番の終わりに撃つ。DECISIONS 288） */
function endOf(b: Battle, t: TankState) {
  I(b).activeId = t.id;
  I(b).finishAction();
  land(b);
}
/** 飛んでいる使い魔の弾が着くまで進める（DECISIONS 441） */
function land(b: Battle) {
  for (let i = 0; i < 20_000 && (b.phase === 'flight' || b.phase === 'settling'); i++) b.step();
}
// 使い魔の弾は狙いがぶれる（DECISIONS 441）。ここでは決まった結果を見るため、ぶれを無くす
const ERR = { a: TURRET_SHOT.errAngle, p: TURRET_SHOT.errPower };
beforeAll(() => { TURRET_SHOT.errAngle = 0; TURRET_SHOT.errPower = 0; });
afterAll(() => { TURRET_SHOT.errAngle = ERR.a; TURRET_SHOT.errPower = ERR.p; });
const ground = (b: Battle, x: number) => b.terrain.firstSolidBelow(x, 0);
/** 敵を置き、砲台から見通せる（地形にさえぎられない）所を探す。戻り値は砲台を置く x */
function openSpot(b: Battle, foeId: number, from = 400): number {
  for (let x = from; x < 1100; x += 20) {
    place(b, foeId, x + 60);
    if (b.turretTarget({ team: 0, x, y: ground(b, x), range: 520 })?.id === foeId) return x;
  }
  throw new Error('no open spot');
}

describe('アネモネ：からくり砲台', () => {
  it('データ：SR の錬金術師、固有スキルは砲台', () => {
    expect(TANKS.anemone.rarity).toBe('SR');
    expect(TANKS.anemone.base).toBe('vulcan_titan');
    // 攻撃は使い魔だけ。2つ目のわざは身を守る（DECISIONS 286）
    expect(TANKS.anemone.weapons).toEqual(['puppet_turret', 'puppet_guard']);
  });

  it('使い魔は味方の手番の終わりに撃ち、敵の手番では撃たない。残りは置いた本人の手番でだけ減る（DECISIONS 284・288・440）', () => {
    const b = new Battle(setup(['anemone', 'storm'], ['orc_warrior']));
    place(b, 0, 200);
    place(b, 1, 150);
    const [me, mate, foe] = b.tanks;
    const x = openSpot(b, foe.id);
    detonate(b, me.id, 'puppet_turret', x, ground(b, x));
    const shots = () => b.eventLog.filter((e) => e.type === 'turret' && e.state === 'shot').length;
    const n0 = shots();
    endOf(b, mate);
    expect(shots()).toBe(n0 + 1);
    endOf(b, foe);
    expect(shots()).toBe(n0 + 1);
    expect(b.turrets[0].turnsLeft).toBe(3);
    endOf(b, me);
    expect(shots()).toBe(n0 + 2);
    expect(b.turrets[0].turnsLeft).toBe(2);
  });

  it('仲間の手番で放つ援護射撃は本人の手番の半威力。設置のAI評価も同じ重みで数える', () => {
    function shot(slot: number) {
      const b = new Battle(setup(['anemone','storm'], ['orc_warrior']));
      place(b,0,200);
      place(b,1,150);
      const x = openSpot(b,2);
      detonate(b,0,'puppet_turret',x,ground(b,x));
      expect(b.turretPulseRate(0)).toBe(1.5);
      (b as unknown as {turretsAtTurnEnd(t: TankState): void}).turretsAtTurnEnd(b.tanks[slot]);
      const p = b.projectiles.find(p=>p.familiar)!;
      expect(p.warhead.damage).toBeGreaterThan(0);
      return p.warhead.damage;
    }
    expect(Math.abs(shot(1)*2 - shot(0))).toBeLessThanOrEqual(1);
  });

  it('使い魔の弾は必中ではなく、キャラと同じように飛んでいき、着いてから当たる（DECISIONS 441）', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior']));
    place(b, 0, 200);
    const [me, foe] = b.tanks;
    const x = openSpot(b, foe.id);
    detonate(b, me.id, 'puppet_turret', x, ground(b, x));
    const hp0 = foe.hp;
    I(b).activeId = me.id;
    I(b).finishAction();
    expect(b.phase).toBe('flight');
    expect((b as unknown as { projectiles: unknown[] }).projectiles.length).toBeGreaterThan(0);
    expect(foe.hp).toBe(hp0);
    land(b);
    expect(foe.hp).toBeLessThan(hp0);
  });

  it('使い魔の弾は、置いた本人の連鎖を初めから乗せて飛ぶ（DECISIONS 442）', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior']));
    place(b, 0, 200);
    const [me, foe] = b.tanks;
    const x = openSpot(b, foe.id);
    detonate(b, me.id, 'puppet_turret', x, ground(b, x));
    I(b).activeId = me.id;
    I(b).finishAction();
    const ps = (b as unknown as { projectiles: { links?: number[]; linkHoming?: object }[] }).projectiles;
    expect(ps.length).toBeGreaterThan(0);
    expect(ps[0].links).toEqual([me.id]);
    expect(ps[0].linkHoming).toBeDefined();
  });

  it('狙いが大きくぶれると外れることがある（DECISIONS 441）', () => {
    const save = { a: TURRET_SHOT.errAngle, p: TURRET_SHOT.errPower };
    TURRET_SHOT.errAngle = 40; TURRET_SHOT.errPower = 40;
    try {
      let missed = 0;
      for (let seed = 1; seed <= 8; seed++) {
        const b = new Battle(setup(['anemone'], ['orc_warrior'], seed));
        place(b, 0, 200);
        const [me, foe] = b.tanks;
        const x = openSpot(b, foe.id);
        detonate(b, me.id, 'puppet_turret', x, ground(b, x));
        const hp0 = foe.hp;
        endOf(b, me);
        if (foe.hp === hp0) missed++;
      }
      expect(missed).toBeGreaterThan(0);
    } finally {
      TURRET_SHOT.errAngle = save.a; TURRET_SHOT.errPower = save.p;
    }
  });

  it('着いた所に砲台を置き、置いたその手番の終わりから近くの敵を撃つ。本人の手番3回で消える', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior']));
    place(b, 0, 200);
    const [me, foe] = b.tanks;
    const x = openSpot(b, foe.id);
    detonate(b, me.id, 'puppet_turret', x, ground(b, x));
    expect(b.turrets).toHaveLength(1);
    expect(b.eventLog.some((e) => e.type === 'turret' && e.state === 'placed')).toBe(true);
    const hp0 = foe.hp;
    endOf(b, me);
    expect(foe.hp).toBeLessThan(hp0);
    expect(b.turrets[0].turnsLeft).toBe(2);
    endOf(b, me);
    endOf(b, me);
    expect(b.turrets).toHaveLength(0);
    expect(b.eventLog.some((e) => e.type === 'turret' && e.state === 'gone')).toBe(true);
  });

  it('射程の外・隠れている敵は撃たない', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior']));
    place(b, 0, 200);
    place(b, 1, 1100);
    const [me, foe] = b.tanks;
    detonate(b, me.id, 'puppet_turret', 300, ground(b, 300));
    const hp0 = foe.hp;
    endOf(b, me);
    expect(foe.hp).toBe(hp0);
    place(b, 1, 380);
    foe.hidden = 1;
    expect(b.turretTarget(b.turrets[0])).toBeNull();
  });

  it('敵の爆風で壊れる。覚醒すると2体まで（3体目で古いものが消える）。本人が倒れると消える', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior'], 3, false, { tankLimitBreak: 1 }));
    place(b, 0, 300);
    place(b, 1, 900);
    const [me, foe] = b.tanks;
    detonate(b, me.id, 'puppet_turret', 500, ground(b, 500));
    const tur = b.turrets[0];
    detonate(b, foe.id, 'normal', tur.x, tur.y - 8);
    expect(b.turrets[0]?.hp ?? 0).toBeLessThan(tur.maxHp);
    for (let i = 0; i < 6 && b.turrets.length; i++) detonate(b, foe.id, 'normal', tur.x, tur.y - 8);
    expect(b.turrets).toHaveLength(0);
    // 自分の爆風では壊れない
    detonate(b, me.id, 'puppet_turret', 520, ground(b, 520));
    detonate(b, me.id, 'normal', b.turrets[0].x, b.turrets[0].y - 8);
    expect(b.turrets[0].hp).toBe(b.turrets[0].maxHp);
    detonate(b, me.id, 'puppet_turret', 560, ground(b, 560));
    detonate(b, me.id, 'puppet_turret', 600, ground(b, 600));
    expect(b.turrets.map((q) => Math.round(q.x))).toEqual([560, 600]);
    me.hp = 1;
    detonate(b, foe.id, 'normal', me.x, me.y - 8);
    expect(me.alive).toBe(false);
    expect(b.turrets).toHaveLength(0);
  });

  it('糸の守り：自分に盾（ダメージを肩代わり）。盾があるうちは AI は使わない（DECISIONS 286）', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior']));
    place(b, 0, 200);
    place(b, 1, 500);
    const [me, foe] = b.tanks;
    turnOf(b, me);
    expect(castValue(b, me, 'selfShield')).toBeGreaterThan(0);
    readySkill(me, 'puppet_guard');
    expect(b.apply({ type: 'weapon', weaponId: 'puppet_guard' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(me.shield).toBeGreaterThanOrEqual(400);
    expect(castValue(b, me, 'selfShield')).toBe(0);
    const hp0 = me.hp;
    detonate(b, foe.id, 'normal', me.x, me.y - 8);
    expect(me.hp).toBe(hp0);
    expect(me.shield ?? 0).toBeLessThan(400);
  });
});

describe('使い魔は置いたその手番の終わりから撃つ（DECISIONS 288）', () => {
  it('砲台・ぜんまい兵・騎士とも、置いた瞬間は撃たず、その手番の終わりに近くの敵へ1発', () => {
    for (const [who, w] of [['anemone', 'puppet_turret'], ['clock_tinker', 'tin_soldier'], ['marionetta', 'puppet_knight']] as const) {
      const b = new Battle(setup([who], ['orc_warrior']));
      place(b, 0, 200);
      const foe = b.tanks[1];
      const x = openSpot(b, foe.id);
      const hp0 = foe.hp;
      detonate(b, 0, w, x, ground(b, x));
      expect(b.eventLog.filter((e) => e.type === 'turret' && e.state === 'shot')).toHaveLength(0);
      endOf(b, b.tanks[0]);
      expect(b.eventLog.filter((e) => e.type === 'turret' && e.state === 'shot')).toHaveLength(1);
      expect(foe.hp).toBeLessThan(hp0);
    }
  });
});

describe('アネモネ：使い魔の強化（DECISIONS 263）', () => {
  it('毎ターン置ける（クールダウン 0）', () => {
    expect(WEAPONS.puppet_turret.cooldownTurns).toBe(0);
  });

  it('覚醒していなければ1体まで（置き直すと古いものが消える）', () => {
    const b = new Battle(setup(['anemone'], ['orc_warrior']));
    place(b, 0, 300);
    place(b, 1, 900);
    const me = b.tanks[0];
    expect(b.turretMax(me)).toBe(TURRET.max);
    detonate(b, me.id, 'puppet_turret', 500, ground(b, 500));
    detonate(b, me.id, 'puppet_turret', 560, ground(b, 560));
    expect(b.turrets.map((q) => Math.round(q.x))).toEqual([560]);
    const b2 = new Battle(setup(['anemone'], ['orc_warrior'], 3, false, { tankLimitBreak: 1 }));
    expect(b2.turretMax(b2.tanks[0])).toBe(TURRET.maxAwakened);
  });

  it('スキルLvで使い魔の HP・攻撃が上がる（Lv5：HP ×1.8・攻撃 ×1.6）', () => {
    const lo = new Battle(setup(['anemone'], ['orc_warrior']));
    const hi = new Battle(setup(['anemone'], ['orc_warrior'], 3, false, { skillLevels: { puppet_turret: 5 } }));
    for (const b of [lo, hi]) {
      place(b, 0, 300);
      place(b, 1, 900);
      detonate(b, 0, 'puppet_turret', 500, ground(b, 500));
    }
    const d = WEAPONS.puppet_turret.warhead.turret!;
    // アネモネは使い魔の HP に最大HPの一部が足される（DECISIONS 439）
    const hp = d.hp + lo.tanks[0].maxHp * TANKS.anemone.statSkill!.mult;
    expect(lo.turrets[0].maxHp).toBe(Math.round(hp));
    expect(hi.turrets[0].maxHp).toBe(Math.round(hp * (1 + 4 * TURRET.lvHp)));
    // 当たるときの skillPower（+8%/Lv）と合わせて、攻撃は 1 + 0.15×4 倍
    expect(hi.turrets[0].damage * (1 + 4 * SKILL_STEP)).toBeCloseTo(d.damage * (1 + 4 * TURRET.lvDamage), -1);
  });
});

describe('からくり系：ネジ（R）とマリオネッタ（SSR）。DECISIONS 264', () => {
  it('データ：R のネジ（使い魔の攻撃 +35%）・SSR のマリオネッタ（千の糸の号令）。攻撃は使い魔だけ', () => {
    expect(TANKS.clock_tinker.weapons).toEqual(['tin_soldier', 'tune_up']);
    // マリオネッタは操り糸（当たった敵へ騎士が追撃）が増えて3つ（DECISIONS 385）
    expect(TANKS.marionetta.weapons).toEqual(['puppet_knight', 'puppet_thread', 'grand_finale']);
    expect(TANKS.clock_tinker.rarity).toBe('R');
    expect(TANKS.clock_tinker.turretAura).toBeCloseTo(0.35);
    expect(TANKS.marionetta.rarity).toBe('SSR');
    expect(TANKS.marionetta.signature).toBe('grand_finale');
    expect(WEAPONS.tin_soldier.warhead.turret?.kind).toBe('soldier');
    expect(WEAPONS.puppet_knight.warhead.turret?.kind).toBe('knight');
  });

  it('ネジの手番と自分の兵を抑え、仲間の騎士には同じ補正をかけない', () => {
    const b = new Battle(setup(['clock_tinker', 'marionetta'], ['orc_warrior']));
    const [neji, mage] = b.tanks;
    expect(b.defOf(neji)).toMatchObject({ initiative: 15, delayMult: .95 });
    expect(b.weaponFor(neji, 'tin_soldier').warhead.turret?.damage).toBe(76);
    expect(b.weaponFor(mage, 'puppet_knight').warhead.turret?.damage).toBe(WEAPONS.puppet_knight.warhead.turret?.damage);
    expect(b.weaponFor(neji, 'tune_up').description).toContain('最大HPの10%');
  });

  it('ネジがいると、味方の誰の使い魔も攻撃 +35%（ネジが倒れると元に戻る）', () => {
    const hit = (withNeji: boolean) => {
      const b = new Battle(setup(withNeji ? ['anemone', 'clock_tinker'] : ['anemone', 'storm'], ['orc_warrior']));
      place(b, 0, 200);
      place(b, 1, 150);
      const foe = b.tanks[2];
      const x = openSpot(b, foe.id);
      detonate(b, 0, 'puppet_turret', x, ground(b, x));
      const hp0 = foe.hp;
      endOf(b, b.tanks[0]);
      return { dmg: hp0 - foe.hp, b };
    };
    const base = hit(false).dmg;
    const { dmg, b } = hit(true);
    // 使い魔の弾には本人の連鎖（雷）も乗るので、その分は同じ。差が砲台の一撃（120）の 25% より大きいかを見る（DECISIONS 442）
    expect(dmg - base).toBeGreaterThan(WEAPONS.puppet_turret.warhead.turret!.damage * 0.25);
    expect(b.turretAura(0)).toBeCloseTo(0.35);
    b.tanks[1].alive = false;
    expect(b.turretAura(0)).toBe(0);
  });

  it('千の糸の号令：味方全員の使い魔の攻撃が1.5倍（本人の手番2回）。使い魔がいないと使えない（DECISIONS 286）', () => {
    const b = new Battle(setup(['marionetta', 'anemone', 'clock_tinker'], ['orc_warrior']));
    place(b, 0, 100);
    place(b, 1, 160);
    place(b, 2, 220);
    const [me, ane, neji, foe] = b.tanks;
    b.turrets.length = 0; // 開幕の騎士（DECISIONS 289）は除いて調べる
    turnOf(b, me);
    readySkill(me, 'grand_finale');
    expect(b.apply({ type: 'weapon', weaponId: 'grand_finale' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(false);
    expect(castValue(b, me, 'familiarBoost')).toBe(0);
    const x = openSpot(b, foe.id);
    detonate(b, ane.id, 'puppet_turret', x, ground(b, x));
    detonate(b, neji.id, 'tin_soldier', x + 30, ground(b, x + 30));
    expect(b.turrets.map((q) => q.kind).sort()).toEqual(['cannon', 'soldier']);
    expect(castValue(b, me, 'familiarBoost')).toBeGreaterThan(0);
    turnOf(b, me);
    b.apply({ type: 'weapon', weaponId: 'grand_finale' });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.turretBoost(0)).toBeCloseTo(1.5);
    expect(castValue(b, me, 'familiarBoost')).toBe(0);
    // 号令は本人の手番2回で切れる（使った手番の次の手番の始めで残り1、その次で0）
    turnOf(b, ane);
    expect(b.turretBoost(0)).toBeCloseTo(1.5);
    turnOf(b, me);
    expect(b.turretBoost(0)).toBeCloseTo(1.5);
    turnOf(b, me);
    expect(b.turretBoost(0)).toBe(1);
  });

  it('からくり整備：味方全員の使い魔を全回復し、1ターン延ばす', () => {
    const b = new Battle(setup(['clock_tinker', 'anemone'], ['orc_warrior']));
    place(b, 0, 100);
    place(b, 1, 160);
    place(b, 2, 1000);
    detonate(b, 1, 'puppet_turret', 400, ground(b, 400));
    const q = b.turrets[0];
    q.hp = 50;
    turnOf(b, b.tanks[0]);
    readySkill(b.tanks[0], 'tune_up');
    expect(b.apply({ type: 'weapon', weaponId: 'tune_up' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(q.hp).toBe(q.maxHp);
    expect(q.turnsLeft).toBe(4);
  });
});

describe('ハルモニア：アンコール', () => {
  it('データ：SSR の聖職者、固有スキルはアンコール、覚醒あり', () => {
    expect(TANKS.harmonia.rarity).toBe('SSR');
    expect(TANKS.harmonia.base).toBe('medic');
    expect(TANKS.harmonia.signature).toBe('encore');
  });

  it('直前に動いた仲間に、すぐもう一度手番をあげる。まだ誰も動いていなければ使えない', () => {
    const b = new Battle(setup(['harmonia', 'storm', 'guardian'], ['orc_warrior']));
    for (let i = 0; i < 4; i++) place(b, i, 200 + i * 120);
    const [me, archer, knight] = b.tanks;
    turnOf(b, me);
    readySkill(me, 'encore');
    expect(b.apply({ type: 'weapon', weaponId: 'encore' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(false);
    // 弓使いが直前に動いた（騎士はその前）
    knight.lastActSeq = 3;
    archer.lastActSeq = 5;
    turnOf(b, me);
    for (const o of b.tanks) if (o.id !== me.id) o.nextTime = 500;
    me.nextTime = 100;
    b.apply({ type: 'weapon', weaponId: 'encore' });
    expect(b.encoreTarget(me)?.id).toBe(archer.id);
    expect(castValue(b, me, 'encore')).toBeGreaterThan(0);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(archer.nextTime).toBeLessThan(100);
    // アンコールは使うと手番が終わる（スタミナ制でも。DECISIONS 407）
    for (let i = 0; i < 400 && b.activeId === me.id; i++) b.step();
    expect(b.activeId).toBe(archer.id);
    // 使ったらしばらく使えない
    expect(b.turnCdLeft(me, 'encore')).toBeGreaterThan(0);
  });

  it('リアルタイム：待ち時間のいちばん残っている仲間の、わざの待ち時間を全部戻す', () => {
    const b = new Battle(setup(['harmonia', 'storm'], ['orc_warrior'], 3, true));
    const [me, archer] = b.tanks;
    expect(b.apply({ type: 'weapon', weaponId: 'encore' }, me.id)).toBe(true);
    expect(b.apply({ type: 'fire' }, me.id)).toBe(false);
    archer.cooldowns = { normal: 3, split: 5 };
    expect(b.apply({ type: 'fire' }, me.id)).toBe(true);
    expect(archer.cooldowns).toEqual({});
  });
});

describe('使い魔の挑発・からくり騎士（DECISIONS 288）', () => {
  it('からくり騎士は毎ターン置ける（クールダウン 0）', () => {
    expect(WEAPONS.puppet_knight.cooldownTurns).toBe(0);
  });

  it('敵のAIは使い魔を優先して狙う（使い魔のそばに撃つ）', async () => {
    const { planAiAction } = await import('../src/ai/ai');
    const { Rng } = await import('../src/core/rng');
    let near = 0;
    let tried = 0;
    for (const seed of [3, 5, 7, 11]) {
      const b = new Battle(setup(['anemone'], ['goblin_archer'], seed));
      const [me, foe] = b.tanks;
      place(b, 0, 250);
      place(b, 1, 800);
      detonate(b, me.id, 'puppet_turret', 600, ground(b, 600));
      if (!b.turrets.length) continue;
      const q = b.turrets[0];
      turnOf(b, foe);
      const plan = planAiAction(b, foe.id, 'hard', new Rng(seed), false);
      if (!plan.shot) continue;
      tried++;
      b.apply({ type: 'weapon', weaponId: plan.shot.weaponId });
      b.apply({ type: 'face', facing: plan.shot.facing });
      b.apply({ type: 'aim', angle: plan.shot.angle });
      b.apply({ type: 'power', power: plan.shot.power });
      b.apply({ type: 'fire' });
      for (let i = 0; i < 400; i++) b.step();
      if (!b.turrets.includes(q) || q.hp < q.maxHp) near++;
    }
    expect(tried).toBeGreaterThan(0);
    expect(near).toBeGreaterThanOrEqual(Math.ceil(tried / 2));
  });
});

describe('マリオネッタ：開幕の騎士（DECISIONS 289）', () => {
  it('戦闘の始めから、自分の前にからくり騎士が1体立っている（ほかのキャラには無い）', () => {
    const b = new Battle(setup(['marionetta', 'anemone'], ['orc_warrior']));
    const me = b.tanks[0];
    const mine = b.turrets.filter((q) => q.ownerId === me.id);
    expect(mine.length).toBe(1);
    expect(mine[0].kind).toBe('knight');
    expect(Math.sign(mine[0].x - me.x)).toBe(me.facing);
    expect(b.turrets.filter((q) => q.ownerId !== me.id).length).toBe(0);
    expect(TANKS.marionetta.openingFamiliar).toBe('puppet_knight');
  });
  it('リアルタイムでも開幕から立っている', () => {
    const b = new Battle(setup(['marionetta'], ['orc_warrior'], 3, true));
    expect(b.turrets.filter((q) => q.kind === 'knight').length).toBe(1);
  });
});

describe('ネジの整備', () => {
  it('使い魔がいない時は整備不可。盾は発動せず、AIも選ばない', () => {
    const b = new Battle(setup(['clock_tinker', 'smoke_alchemist'], ['orc_warrior']));
    b.activeId = 0;
    expect(castValue(b, b.tanks[0], 'tune')).toBe(0);
    readySkill(b.tanks[0], 'tune_up');
    expect(b.apply({ type: 'weapon', weaponId: 'tune_up' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(false);
    expect(b.tanks[1].shield).toBeUndefined();
  });

  it('整備は味方の使い魔を直し、残HPの割合が最低の仲間を守る。仲間がいなければ自分を守る', () => {
    for (const solo of [false, true]) {
      const b = new Battle(setup(['clock_tinker', 'marionetta', 'guardian'], ['orc_warrior']));
      b.activeId = 0;
      const [me, mage, knight] = b.tanks;
      mage.alive = knight.alive = !solo;
      mage.hp = 700;
      knight.hp = 800;
      const q = b.turrets[0];
      q.ownerId = me.id;
      q.hp = 1;
      const turns = q.turnsLeft;
      expect(castValue(b, me, 'tune')).toBeGreaterThan(0);
      readySkill(me, 'tune_up');
      expect(b.apply({ type: 'weapon', weaponId: 'tune_up' })).toBe(true);
      expect(b.apply({ type: 'fire' })).toBe(true);
      const protectedUnit = solo ? me : knight;
      expect(protectedUnit.shield).toBe(Math.round(protectedUnit.maxHp * 0.10));
      expect(mage.shield).toBeUndefined();
      expect(q.hp).toBe(q.maxHp);
      expect(q.turnsLeft).toBe(turns + 1);
    }
  });
});
