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

describe('騎士（剣士の性能）', () => {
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

  it('目の前の敵を斬れる。スタミナがある限り何度でも斬れ、手番は終わらない', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    const me = b.tanks[0];
    const orc = b.tanks[1];
    place(b, 0, 600);
    nextTo(b, 1, 0, 25);
    me.facing = 1;
    settle(b, 0.1);
    expect(b.apply({ type: 'weapon', weaponId: 'slash' })).toBe(true);
    const hp0 = orc.hp;
    let slashes = 0;
    for (let k = 0; k < 10; k++) {
      if (b.apply({ type: 'fire' })) slashes++;
      settle(b, 0.4);
    }
    const cost = WEAPONS.slash.melee!.stamina;
    expect(slashes).toBe(Math.floor(TANKS.guardian.stamina! / cost));
    expect(me.stamina).toBeLessThan(cost);
    expect(orc.hp).toBeLessThan(hp0);
    // まだ自分の手番
    expect(b.activeId).toBe(0);
    expect(b.phase === 'aiming' || b.phase === 'over').toBe(true);
    // 続けて振るには間合い（クールタイム）が必要
    const b2 = new Battle(setup('guardian'));
    myTurn(b2);
    b2.apply({ type: 'weapon', weaponId: 'slash' });
    expect(b2.apply({ type: 'fire' })).toBe(true);
    expect(b2.apply({ type: 'fire' })).toBe(false);
  });

  it('遠くの敵には斬撃が当たらない', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 500);
    place(b, 1, 800);
    b.tanks[0].facing = 1;
    const hp0 = b.tanks[1].hp;
    b.apply({ type: 'weapon', weaponId: 'slash' });
    b.apply({ type: 'fire' });
    expect(b.tanks[1].hp).toBe(hp0);
  });

  it('跳躍：投げる代わりに自分が飛び、予測どおりの場所に着地する。スタミナを使い、手番は続く', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 400);
    place(b, 1, 1400);
    settle(b, 0.1);
    const me = b.tanks[0];
    me.facing = 1;
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 60 });
    const pred = simulateLeap(b.terrain, me, WEAPONS.leap, 45, 60, 1);
    const st0 = me.stamina!;
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(me.grounded).toBe(false);
    settle(b, 4);
    expect(me.grounded).toBe(true);
    expect(me.x).toBeGreaterThan(400 + 60);
    expect(Math.abs(me.x - pred.x)).toBeLessThan(1);
    expect(me.stamina).toBe(st0 - WEAPONS.leap.leap!.stamina);
    expect(b.activeId).toBe(0);
    expect(b.phase).toBe('aiming');
  });

  it('スタミナは次の自分の手番で満タンに戻る', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    b.apply({ type: 'weapon', weaponId: 'slash' });
    b.apply({ type: 'fire' });
    expect(b.tanks[0].stamina).toBeLessThan(TANKS.guardian.stamina!);
    b.apply({ type: 'endTurn' });
    settle(b, 0.5);
    myTurn(b);
    expect(b.tanks[0].stamina).toBe(TANKS.guardian.stamina);
  });

  it('リプレイで同じ結果になる（斬撃・跳躍込み）', () => {
    const s = setup('guardian');
    const b = new Battle(s);
    myTurn(b);
    b.apply({ type: 'weapon', weaponId: 'leap' });
    b.apply({ type: 'aim', angle: 50 });
    b.apply({ type: 'power', power: 70 });
    b.apply({ type: 'fire' });
    settle(b, 3);
    b.apply({ type: 'weapon', weaponId: 'slash' });
    b.apply({ type: 'fire' });
    settle(b, 0.5);
    b.apply({ type: 'endTurn' });
    settle(b, 1);
    const r = Battle.replay(s, b.commandLog, b.tick);
    expect(r.stateHash()).toBe(b.stateHash());
  });

  it('AI：目の前に敵がいれば斬る。離れていれば跳ぶか歩く', () => {
    const b = new Battle(setup('guardian'));
    myTurn(b);
    place(b, 0, 600);
    nextTo(b, 1, 0, 25);
    expect(planSwordStep(b, 0, 'normal', new Rng(1)).kind).toBe('slash');
    place(b, 1, 900);
    expect(['leap', 'move']).toContain(planSwordStep(b, 0, 'normal', new Rng(1)).kind);
  });

  it('リアルタイム：スタミナは時間で回復し、斬撃にはクールタイムがある', () => {
    const b = new Battle(setup('guardian', true));
    const me = b.tanks[0];
    b.apply({ type: 'weapon', weaponId: 'slash' }, 0);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    expect(b.apply({ type: 'fire' }, 0)).toBe(false);
    const after = me.stamina!;
    settle(b, 0.5);
    expect(me.stamina).toBeGreaterThan(after);
  });
});

describe('盗賊（近接）', () => {
  it('短剣で何度も刺せる。背後から刺すと2倍', () => {
    const front = new Battle(setup('phantom'));
    myTurn(front);
    place(front, 0, 600);
    nextTo(front, 1, 0, 22);
    front.tanks[0].facing = 1;
    front.tanks[1].facing = -1; // こちらを向いている
    front.apply({ type: 'weapon', weaponId: 'stab' });
    const hp0 = front.tanks[1].hp;
    expect(front.apply({ type: 'fire' })).toBe(true);
    const dFront = hp0 - front.tanks[1].hp;
    expect(dFront).toBeGreaterThan(0);

    const back = new Battle(setup('phantom'));
    myTurn(back);
    place(back, 0, 600);
    nextTo(back, 1, 0, 22);
    back.tanks[0].facing = 1;
    back.tanks[1].facing = 1; // 背を向けている
    back.apply({ type: 'weapon', weaponId: 'stab' });
    const hb = back.tanks[1].hp;
    back.apply({ type: 'fire' });
    expect(hb - back.tanks[1].hp).toBe(dFront * 2);
    expect(back.eventLog.some((e) => e.type === 'slash' && e.backstabs === 1)).toBe(true);
  });

  it('スタミナの範囲で何度でも刺せ、手番は終わらない', () => {
    const b = new Battle(setup('phantom'));
    myTurn(b);
    place(b, 0, 600);
    nextTo(b, 1, 0, 22);
    b.apply({ type: 'weapon', weaponId: 'stab' });
    let n = 0;
    for (let k = 0; k < 12; k++) {
      if (b.apply({ type: 'fire' })) n++;
      settle(b, 0.3);
    }
    expect(n).toBe(Math.floor(TANKS.phantom.stamina! / WEAPONS.stab.melee!.stamina));
    expect(b.activeId).toBe(0);
  });

  it('AI：目の前の敵を刺す', () => {
    const b = new Battle(setup('phantom'));
    myTurn(b);
    place(b, 0, 600);
    nextTo(b, 1, 0, 22);
    const step = planSwordStep(b, 0, 'normal', new Rng(1));
    expect(step.kind).toBe('slash');
    if (step.kind === 'slash') expect(step.weaponId).toBe('stab');
  });

  it('古い保存データの忍者は盗賊として引き継ぐ', async () => {
    const { sanitizeSave } = await import('../src/meta/collection');
    const s = sanitizeSave({ tanks: { ninja: 2 } });
    expect(s.tanks.phantom).toBe(2);
  });
});
