import { describe, expect, it } from 'vitest';
import { simulateLeap } from '../src/combat/melee';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { TANKS, TANK_LIST } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { planSwordStep } from '../src/ai/swordAi';
import { Rng } from '../src/core/rng';

function place(b: Battle, id: number, x: number) {
  const t = b.tanks[id];
  t.x = x;
  let y = b.terrain.firstSolidBelow(x, 0);
  while (y >= 0) {
    let thick = 0;
    while (thick < 24 && b.terrain.isSolid(x, y + thick)) thick++;
    if (thick >= 24) break;
    y = b.terrain.firstSolidBelow(x, y + thick);
  }
  t.y = y;
  t.grounded = true;
  t.vy = 0;
  t.vx = 0;
}
/** id を other の横（dx）に同じ高さで置く */
function nextTo(b: Battle, id: number, other: number, dx: number) {
  const t = b.tanks[id];
  t.x = b.tanks[other].x + dx;
  t.y = b.tanks[other].y;
  t.grounded = true;
  t.vy = 0;
  t.vx = 0;
}
const setup = (tankId: 'guardian' | 'phantom', realtime = false): BattleSetup => ({
  seed: 7,
  stageId: 'fortress',
  mode: 'practice',
  realtime,
  units: [
    { tankId, team: 0, controller: 'human', name: 'P' },
    { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
  ],
});
/** 剣士の手番になるまで進める */
function myTurn(b: Battle) {
  for (let i = 0; i < 2000 && b.activeId !== 0; i++) {
    if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
    b.step();
  }
  expect(b.activeId).toBe(0);
  expect(b.phase).toBe('aiming');
}
const settle = (b: Battle, sec = 0.5) => {
  for (let i = 0; i < sec / FIXED_DT; i++) b.step();
};

describe('騎士（盾と特攻）', () => {
  it('ガチャ・編成に出る。忍者は廃止', () => {
    const ids = TANK_LIST.map((t) => t.id);
    expect(ids).toContain('guardian');
    expect(ids as string[]).not.toContain('swordsman'); // 騎士に統合
    expect(ids as string[]).not.toContain('ninja');
  });

  it('受けるダメージは常に半分（armor 0.5、毒も半分）', () => {
    expect(TANKS.guardian.armor).toBe(0.5);
    const b = new Battle(setup('guardian'));
    const sw = b.tanks[0];
    const orc = b.tanks[1];
    const wh = WEAPONS.normal.warhead;
    const toSword = b.hitFor(orc, sw, sw.x, sw.y - 10, sw.id, wh)!;
    // 同じ条件で騎士以外の普通の体（armor 1）なら倍
    const plain = { ...b.defOf(sw), armor: 1 };
    (b as unknown as { defs: unknown[] }).defs[0] = plain;
    const toPlain = b.hitFor(orc, sw, sw.x, sw.y - 10, sw.id, wh)!;
    expect(toSword.damage).toBe(Math.round(toPlain.damage * 0.5));
  });

  it('基本行動は「盾を構える」：斬撃は無く、構えると次の自分の手番まで受けるダメージがさらに半分。手番は終わらない', () => {
    expect(TANKS.guardian.weapons[0]).toBe('leap'); // 騎士系は1番目が特攻（DECISIONS 245）
    expect(TANKS.guardian.weapons[1]).toBe('guard');
    expect(TANKS.guardian.weapons as string[]).not.toContain('slash');
    const b = new Battle(setup('guardian'));
    myTurn(b);
    const me = b.tanks[0];
    const orc = b.tanks[1];
    const wh = WEAPONS.normal.warhead;
    const before = b.hitFor(orc, me, me.x, me.y - 10, me.id, wh)!.damage;
    b.apply({ type: 'weapon', weaponId: 'guard' });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(me.guarding).toBe(1);
    expect(b.hitFor(orc, me, me.x, me.y - 10, me.id, wh)!.damage).toBe(Math.round(before * 0.5) || 1);
    expect(b.phase).toBe('aiming');
    expect(b.eventLog.some((e) => e.type === 'guard')).toBe(true);
    // 次の自分の手番で解ける
    b.apply({ type: 'endTurn' });
    settle(b, 0.5);
    myTurn(b);
    expect(me.guarding).toBe(0);
  });

  it('特攻：飛んでいる途中で敵の体に触れるとダメージ。当たると勢いが止まり、同じ敵には1回だけ', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 400);
    const me = b.tanks[0];
    const orc = b.tanks[1];
    // 平らな足場を作って、敵を少し先に置く
    for (let x = 300; x < 700; x++) for (let y = me.y; y < me.y + 30; y++) b.terrain.set(x, y, 2);
    for (let x = 300; x < 700; x++) for (let y = me.y - 200; y < me.y; y++) b.terrain.set(x, y, 0);
    nextTo(b, 1, 0, 70);
    me.facing = 1;
    const hp0 = orc.hp;
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'aim', angle: 20 });
    b.apply({ type: 'power', power: 60 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    settle(b, 3);
    expect(orc.hp).toBeLessThan(hp0);
    const hits = b.eventLog.filter((e) => e.type === 'damage' && e.unitId === 1).length;
    expect(hits).toBe(1);
    expect(me.charging).toBeNull();
    expect(b.phase).toBe('aiming');
    expect(me.stamina).toBe(TANKS.guardian.stamina! - WEAPONS.leap.leap!.stamina);
  });

  it('近くで特攻して斬ったあと、真上へ飛び上がらない（昇るのを止めて少し後ろへ降りる。DECISIONS 245）', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 400);
    const me = b.tanks[0];
    for (let x = 300; x < 700; x++) for (let y = me.y; y < me.y + 30; y++) b.terrain.set(x, y, 2);
    for (let x = 300; x < 700; x++) for (let y = me.y - 300; y < me.y; y++) b.terrain.set(x, y, 0);
    nextTo(b, 1, 0, 30);
    me.facing = 1;
    const y0 = me.y;
    const x0 = me.x;
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'aim', angle: 60 });
    b.apply({ type: 'power', power: 90 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    let top = y0;
    let hitTop = Infinity;
    for (let i = 0; i < Math.round(3 / FIXED_DT); i++) {
      b.step();
      top = Math.min(top, me.y);
      if (hitTop === Infinity && b.eventLog.some((e) => e.type === 'damage' && e.unitId === 1)) hitTop = me.y;
    }
    expect(hitTop).toBeLessThan(Infinity);
    // 当たった高さより上へは行かない
    expect(top).toBeGreaterThanOrEqual(hitTop - 2);
    expect(me.grounded).toBe(true);
    expect(me.x).toBeLessThan(x0 + 30);
  });

  it('特攻で敵に触れなければダメージは無く、予測どおりの場所に着地する', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 400);
    place(b, 1, 1100);
    settle(b, 0.1);
    const me = b.tanks[0];
    me.facing = 1;
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 60 });
    const pred = simulateLeap(b.terrain, me, WEAPONS.leap, 45, 60, 1);
    const hp0 = b.tanks[1].hp;
    b.apply({ type: 'fire' });
    settle(b, 4);
    expect(Math.abs(me.x - pred.x)).toBeLessThan(1);
    expect(b.tanks[1].hp).toBe(hp0);
  });

  it('スタミナは次の自分の手番で満タンに戻る', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 400);
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'fire' });
    expect(b.tanks[0].stamina).toBeLessThan(TANKS.guardian.stamina!);
    settle(b, 3);
    b.apply({ type: 'endTurn' });
    settle(b, 0.5);
    myTurn(b);
    expect(b.tanks[0].stamina).toBe(TANKS.guardian.stamina);
  });

  it('リプレイで同じ結果になる（盾・特攻込み）', () => {
    const s = setup('guardian');
    const b = new Battle(s);
    myTurn(b);
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'aim', angle: 50 });
    b.apply({ type: 'power', power: 70 });
    b.apply({ type: 'fire' });
    settle(b, 3);
    b.apply({ type: 'weapon', weaponId: 'guard' });
    b.apply({ type: 'fire' });
    b.apply({ type: 'endTurn' });
    settle(b, 1);
    const r = Battle.replay(s, b.commandLog, b.tick);
    expect(r.stateHash()).toBe(b.stateHash());
  });

  it('AI：特攻で敵に当てられる跳び方を選ぶ。届かなければ歩くか盾を構える', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 400);
    const me = b.tanks[0];
    for (let x = 300; x < 700; x++) for (let y = me.y; y < me.y + 30; y++) b.terrain.set(x, y, 2);
    for (let x = 300; x < 700; x++) for (let y = me.y - 200; y < me.y; y++) b.terrain.set(x, y, 0);
    nextTo(b, 1, 0, 70);
    const step = planSwordStep(b, 0, 'hard', new Rng(1));
    expect(step.kind).toBe('leap');
    place(b, 1, 1150);
    b.tanks[0].moveUsed = 9999;
    b.tanks[0].stamina = 0;
    expect(planSwordStep(b, 0, 'normal', new Rng(1)).kind).toBe('guard');
  });

  it('リアルタイム：盾は数秒で解け、スタミナは時間で回復する', () => {
    const b = new Battle(setup('guardian', true));
    const me = b.tanks[0];
    b.apply({ type: 'weapon', weaponId: 'guard' }, 0);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    expect(me.guarding).toBeGreaterThan(0);
    settle(b, WEAPONS.guard.guard!.seconds + 0.2);
    expect(me.guarding).toBe(0);
  });
});

describe('盗賊（近接）', () => {
  /** 跳び掛かり（DECISIONS 287）：目の前の敵へ低く跳ぶ */
  const pounce = (b: Battle) => {
    b.apply({ type: 'weapon', weaponId: 'stab' });
    b.apply({ type: 'aim', angle: 20 });
    b.apply({ type: 'power', power: 60 });
    const ok = b.apply({ type: 'fire' });
    settle(b, 3);
    return ok;
  };
  it('跳び掛かりで敵に当たる。盗賊は背中から当てると2倍（DECISIONS 287）', () => {
    const front = new Battle(setup('phantom'));
    myTurn(front);
    nextTo(front, 1, 0, 70);
    front.tanks[0].facing = 1;
    front.tanks[1].facing = -1; // こちらを向いている
    const hp0 = front.tanks[1].hp;
    expect(pounce(front)).toBe(true);
    const dFront = hp0 - front.tanks[1].hp;
    expect(dFront).toBeGreaterThan(0);

    const back = new Battle(setup('phantom'));
    myTurn(back);
    nextTo(back, 1, 0, 70);
    back.tanks[0].facing = 1;
    back.tanks[1].facing = 1; // 背を向けている
    const hb = back.tanks[1].hp;
    pounce(back);
    expect(TANKS.phantom.stabEffect).toEqual({ kind: 'backstab', mult: 2 });
    expect(Math.abs(hb - back.tanks[1].hp - dFront * 2)).toBeLessThanOrEqual(1);
    expect(back.eventLog.some((e) => e.type === 'slash' && e.backstabs === 1)).toBe(true);
  });

  it('跳び掛かりは1手番に1回。そのあとは攻撃できず、移動・隠れ身だけ。手番は終わらない（DECISIONS 287）', () => {
    const b = new Battle(setup('phantom'));
    myTurn(b);
    nextTo(b, 1, 0, 70);
    b.tanks[0].facing = 1;
    expect(pounce(b)).toBe(true);
    expect(b.tanks[0].stabUsed).toBe(true);
    expect(pounce(b)).toBe(false);
    // 飛び道具（スロウの罠）も使えない
    b.apply({ type: 'weapon', weaponId: 'snare' });
    expect(b.apply({ type: 'fire' })).toBe(false);
    expect(b.activeId).toBe(0);
    // 隠れ身は使える（押すだけ・手番は終わらない）
    b.apply({ type: 'weapon', weaponId: 'ambush' });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.tanks[0].hidden).toBeGreaterThan(0);
    expect(b.activeId).toBe(0);
  });

  it('隠れ身は押すだけで身を隠し、2手番に1回（DECISIONS 287）', () => {
    const b = new Battle(setup('phantom'));
    myTurn(b);
    b.apply({ type: 'weapon', weaponId: 'ambush' });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.tanks[0].hidden).toBeGreaterThan(0);
    expect(b.eventLog.some((e) => e.type === 'hide' && e.unitId === 0 && !e.reveal)).toBe(true);
    b.apply({ type: 'endTurn' });
    settle(b, 1);
    myTurn(b);
    expect(b.turnCdLeft(b.tanks[0], 'ambush')).toBeGreaterThan(0);
    b.apply({ type: 'endTurn' });
    settle(b, 1);
    myTurn(b);
    b.apply({ type: 'endTurn' });
    settle(b, 1);
    myTurn(b);
    expect(b.turnCdLeft(b.tanks[0], 'ambush')).toBe(0);
  });

  it('AI：届く敵には跳び掛かる。跳び掛かったあとは隠れ身', () => {
    const b = new Battle(setup('phantom'));
    myTurn(b);
    nextTo(b, 1, 0, 70);
    const step = planSwordStep(b, 0, 'normal', new Rng(1));
    expect(step.kind).toBe('leap');
    if (step.kind === 'leap') expect(step.weaponId).toBe('stab');
    b.tanks[0].stabUsed = true;
    b.tanks[0].moveUsed = 99999; // もう歩けない（歩けるなら先に離れる）
    const after = planSwordStep(b, 0, 'normal', new Rng(1));
    expect(after).toEqual({ kind: 'guard', weaponId: 'ambush' });
  });

  it('古い保存データの忍者は盗賊として引き継ぐ', async () => {
    const { sanitizeSave } = await import('../src/meta/collection');
    const s = sanitizeSave({ tanks: { ninja: 2 } });
    expect(s.tanks.phantom).toBe(1);
    expect(s.units.find((u) => u.tank === 'phantom')!.stars).toBe(4);
  });
});

describe('フック強襲（ピコ）', () => {
  it('フックで着いた直後の跳び掛かりは強い', () => {
    const run = (ready: boolean) => {
      const b = new Battle({ seed: 7, stageId: 'fortress', mode: 'practice', units: [
        { tankId: 'acrobat', team: 0, controller: 'human', name: 'P' },
        { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'E' },
      ] });
      myTurn(b);
      nextTo(b, 1, 0, 70);
      b.tanks[0].facing = 1;
      b.tanks[1].facing = -1;
      b.tanks[0].hookStrikeReady = ready;
      const hp0 = b.tanks[1].hp;
      b.apply({ type: 'weapon', weaponId: 'stab' });
      b.apply({ type: 'aim', angle: 20 });
      b.apply({ type: 'power', power: 60 });
      b.apply({ type: 'fire' });
      settle(b, 3);
      return hp0 - b.tanks[1].hp;
    };
    const plain = run(false);
    expect(plain).toBeGreaterThan(0);
    expect(run(true) / plain).toBeCloseTo(TANKS.acrobat.hookStrike!, 1);
  });
});
