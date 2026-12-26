import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { FIXED_DT } from '../src/data/balance';
import { ARMOR, armorOf, throughArmor } from '../src/data/foeArmor';
import { ENERGY, QUIRK } from '../src/data/valleyEnergy';
import { newSave } from '../src/meta/collection';
import { makeValleyStage, valleyHero } from '../src/meta/valleyStory';
import type { TankId } from '../src/data/tanks';

// 共有エネルギー・英雄の癖・敵の防御（DECISIONS 721）
function start(party: TankId[] = ['storm', 'guardian', 'medic'], id = '1-1') {
  const save = newSave(), stage = makeValleyStage(save, id, 123);
  stage.party = party.map(tank => valleyHero(save, { tank } as never));
  const g = new ScrollBattle(true, stage);
  g.input({ kind: 'energy' });
  g.input({ kind: 'skillAuto', on: false });
  return g;
}
function run(g: ScrollBattle, seconds: number, until = () => false) {
  for (let t = 0; t < seconds / FIXED_DT && g.state === 'play' && !until(); t++) { g.step(); g.events.length = 0; }
}

it('エネルギーは時間でたまり、上限で止まる。技はコストを払い、足りなければ予約のまま待つ', () => {
  const g = start();
  expect(g.energy).toBe(ENERGY.start);
  run(g, .5);
  expect(g.energy!).toBeCloseTo(ENERGY.start + .5 / g.energySec, 1);
  g.energy = 0;
  g.input({ kind: 'order', index: 1, slot: 2 });
  run(g, .5);
  expect(g.heroes[1].skills).toBe(0);
  expect(g.heroes[1].order).toBeDefined();
  run(g, 10, () => g.heroes[1].skills > 0);
  expect(g.heroes[1].skills).toBe(1);
  expect(g.energy!).toBeLessThan(.5);
  g.gainEnergy(99);
  expect(g.energy).toBe(ENERGY.max);
});

it('技に待ち時間は無く、エネルギーがあれば続けて使える', () => {
  const g = start(['storm', 'guardian', 'medic']), h = g.heroes[1];
  g.energy = ENERGY.max;
  expect(g.powers.cast(h, 2)).toBe(true);
  // 溜めの間だけ次を使えない。放てばすぐ次を使える（DECISIONS 725）
  expect(g.powers.cast(h, 2)).toBe(false);
  run(g, 2, () => !h.charge);
  expect(g.powers.cast(h, 2)).toBe(true);
  expect(h.skills).toBe(2);
  g.energy = 0;
  expect(g.powers.cast(h, 2)).toBe(false);
});

it('先に指示した高い技の分は、後から押した安い技に使われない', () => {
  const g = start(['vulcan', 'guardian', 'medic']);
  run(g, 60, () => g.enemies.some(e => e.awake && Math.abs(e.x - g.heroes[0].x) < 400));
  g.energy = 5;
  g.input({ kind: 'order', index: 0, slot: 2 });
  g.input({ kind: 'order', index: 1, slot: 2 });
  run(g, 1);
  expect(g.heroes[1].skills).toBe(0);
  run(g, 15, () => g.heroes[0].skills > 0);
  expect(g.heroes[0].skills).toBe(1);
});

it('アルト：仲間をかばう・盾で防ぐとエネルギーが増え、自分への攻撃では増えない', () => {
  const g = start(), [mint, alto] = g.heroes;
  g.energy = 0;
  mint.x = alto.x; mint.depth = alto.depth;
  g.powers.damage([alto], 60);
  expect(g.energy).toBe(0);
  alto.hit = 0;
  g.powers.damage([mint], alto.maxHp);
  expect(mint.hp).toBe(mint.maxHp);
  expect(g.energy).toBeGreaterThanOrEqual(1);
  expect(Number.isInteger(g.energy)).toBe(true);
  // 離れた仲間：誓いの盾が受けた分
  g.energy = ENERGY.max;
  expect(g.powers.cast(alto, 2)).toBe(true);
  run(g, 2, () => !alto.charge);
  mint.x = alto.x + 900;
  g.energy = 0;
  alto.saved = 0;
  const shield = mint.fx.barrier;
  g.powers.damage([mint], 200);
  expect(mint.fx.barrier).toBeLessThan(shield);
  expect(alto.saved + g.energy).toBeCloseTo((shield - mint.fx.barrier) / (alto.maxHp * QUIRK.guard.per), 1);
});

it('ミント：とどめで＋1。ノエル：弱った仲間を技で癒すと＋1', () => {
  const g = start(), [mint, , noel] = g.heroes, e = g.enemies[0];
  e.awake = true; e.hp = 1; g.energy = 0;
  g.strike(e, mint, 50);
  expect(g.energy).toBe(QUIRK.kill);
  g.energy = 0;
  mint.hp = mint.maxHp * .9;
  g.powers.heal(noel, mint, 10);
  expect(g.energy).toBe(0);
  mint.hp = mint.maxHp * .3;
  g.powers.heal(noel, mint, 10);
  expect(g.energy).toBe(QUIRK.rescue);
});

it('ルミナ：満タンから撃つ隕石は強い', () => {
  const dealt = (energy: number) => {
    const g = start(['vulcan', 'guardian', 'medic']), h = g.heroes[0], e = g.enemies[0];
    g.enemies.splice(1);
    e.stats = { ...e.stats, armor: undefined, speed: 0 }; e.awake = true; e.hp = e.maxHp = 1e5; e.frozen = 99; e.x = h.x + 260; e.depth = h.depth;
    for (const a of g.heroes) a.cooldown = 99;
    g.energy = energy;
    g.powers.cast(h, 2, { x: e.x, depth: e.depth, z: 34 }, e);
    run(g, 4);
    return h.damage;
  };
  expect(dealt(ENERGY.max) / dealt(9)).toBeCloseTo(QUIRK.meteor, 1);
});

it('甲殻は1ずつ（技は手数ぶん）、重装は一定以下を弾く、厚皮は1回ごとに引く', () => {
  const [shell, plate, hide] = ['mob_dango', 'mob_frost', 'troll'].map(id => armorOf(id, 20));
  expect(throughArmor(shell, 999)).toBe(1);
  expect(throughArmor(shell, 999, 4)).toBe(4);
  expect(throughArmor(plate, plate!.value)).toBe(0);
  expect(throughArmor(plate, plate!.value + 1)).toBe(plate!.value + 1);
  expect(throughArmor(hide, 100)).toBe(100 - hide!.value);
  expect(throughArmor(hide, 1)).toBe(1);
  expect(armorOf('mob_dango', 0)).toBeUndefined();
  expect(armorOf('mob_frost', 5)).toBeUndefined();

  const g = start(), e = g.enemies[0], h = g.heroes[0];
  e.awake = true;
  e.stats = { ...e.stats, armor: plate }; e.hp = e.maxHp = 1000;
  g.strike(e, h, 50);
  expect(e.hp).toBe(1000);
  e.stats = { ...e.stats, armor: shell };
  // 同じ瞬間に当たった弾は1回と数える。通常攻撃は1回で shell だけ削る
  for (let i = 0; i < 5; i++) g.strike(e, h, 50);
  expect(e.hp).toBe(1000 - ENERGY.basic.shell);
});

it('エネルギーの戦闘も、記録から同じ結果に再計算できる', () => {
  const g = start(undefined, '1-2');
  for (let t = 0; t < 40 / FIXED_DT && g.state === 'play'; t++) {
    if (t % 300 === 0) g.input({ kind: 'order', index: t / 300 % 3, slot: 1 + (t / 900 | 0) % 2 });
    g.step(); g.events.length = 0;
  }
  const r = replayValley(g.record()!);
  const state = (b: ScrollBattle) => [b.time, b.energy, b.heroes.map(h => [h.hp, h.x, h.damage, h.skills, h.gained]), b.enemies.map(e => e.hp)];
  expect(state(r)).toEqual(state(g));
});

it('技を使うと、カメラ用に使った英雄・費用・着弾する所を1回だけ知らせる（DECISIONS 723）', () => {
  const g = start(), casts = [];
  g.energy = ENERGY.max;
  g.input({ kind: 'order', index: 1, slot: 2 });
  const cost = g.powers.price(g.heroes[1], 2);
  for (let t = 0; t < 10 / FIXED_DT && g.heroes[1].order; t++) { g.step(); casts.push(...g.events.filter(e => e.kind === 'cast')); g.events.length = 0; }
  expect(casts).toHaveLength(1);
  expect(casts[0]).toMatchObject({ helper: 1, n: cost, skillName: g.heroes[1].def.kit!.moves[2].name });
  expect(casts[0].from!.x).toBeCloseTo(g.heroes[1].x, -2);
});

// 技の溜めと発射、コンボ（DECISIONS 725・727）
function dummy(g: ScrollBattle) {
  const e = g.enemies[0], h = g.heroes[0];
  g.enemies.splice(1);
  e.stats = { ...e.stats, armor: undefined, speed: 0, power: 0 }; e.awake = true; e.hp = e.maxHp = 1e6; e.x = h.x + 200; e.depth = h.depth;
  for (const a of g.heroes) { a.x = h.x; a.cooldown = 1e3; }
  g.energy = ENERGY.max;
  return e;
}

it('技は溜めてから放つ。溜めの間に倒れれば出ず、敵の動いた先へ放つ', () => {
  const g = start(), e = dummy(g), [mint] = g.heroes, seen: string[] = [];
  g.powers.cast(mint, 1, undefined, e);
  expect(mint.charge).toBeDefined();
  expect(mint.damage).toBe(0);
  let to = 0;
  for (let t = 0; t < 1 / FIXED_DT; t++) {
    if (mint.charge) e.x += 1;
    g.step();
    for (const v of g.events) if (v.kind === 'cast' || v.kind === 'launch') { seen.push(v.kind); if (v.kind === 'launch') to = v.x - e.x; }
    g.events.length = 0;
  }
  expect(seen).toEqual(['cast', 'launch']);
  expect(Math.abs(to)).toBeLessThan(5);
  const b = start(); dummy(b);
  b.powers.cast(b.heroes[0], 1);
  b.powers.damage([b.heroes[0]], 1e6);
  run(b, 1);
  expect(b.events.some(v => v.kind === 'launch')).toBe(false);
});

it('コンボ：2秒以内に別の仲間の技を続けると、前の仲間の効果が乗る。同じ仲間・時間切れではつながらない', () => {
  const g = start(), e = dummy(g), [mint, alto, noel] = g.heroes;
  g.powers.cast(alto, 1, undefined, e);
  expect(g.powers.comboFor(alto)).toEqual([]);
  run(g, 2, () => !alto.charge);
  expect(alto.tie).toBeUndefined();
  run(g, ENERGY.combo.window - .3);
  expect(g.powers.comboFor(mint)).toEqual([1]);
  g.energy = ENERGY.max;
  g.powers.cast(mint, 1, undefined, e);
  run(g, 2, () => !mint.charge);
  expect(mint.tie!.by).toEqual([1]);
  expect(mint.tie!.mult).toBeGreaterThan(1.3);
  run(g, 1);
  expect(alto.chainDamage).toBeGreaterThan(0);
  // 3人目には直前の2人の効果が乗り、数は続く
  g.energy = ENERGY.max;
  g.powers.cast(noel, 2, undefined, e);
  expect(noel.charge).toMatchObject({ by: [1, 0], count: 3 });
  run(g, 2, () => !noel.charge);
  run(g, ENERGY.combo.window + .1);
  expect(g.powers.comboFor(alto)).toEqual([]);
});

it('コンボ：飛ばない技・盾の技にも乗る', () => {
  const strike = (combo: boolean) => {
    const g = start(), e = dummy(g), [mint, alto] = g.heroes;
    e.x = alto.x + 60;
    if (combo) { g.powers.cast(mint, 1, undefined, e); run(g, 2, () => !mint.charge); g.shots.length = 0; }
    g.energy = ENERGY.max;
    const before = alto.damage;
    g.powers.cast(alto, 1, undefined, e);
    run(g, 2, () => alto.damage > before);
    return [alto.damage - before, mint.chainDamage] as const;
  };
  const [plain, none] = strike(false), [up, shared] = strike(true);
  expect(none).toBe(0);
  expect(up).toBeGreaterThan(plain * 1.1);
  expect(shared).toBeGreaterThan(0);
  const shield = (combo: boolean) => {
    const g = start(), e = dummy(g), [mint, alto] = g.heroes;
    if (combo) { g.powers.cast(mint, 1, undefined, e); run(g, 2, () => !mint.charge); }
    g.energy = ENERGY.max;
    g.powers.cast(alto, 2);
    run(g, 2, () => !alto.charge);
    return mint.fx.barrier;
  };
  expect(shield(true)).toBeGreaterThan(shield(false) * 1.3);
});

it('溜めの間に狙いを選び直せる。突きは離れた敵へ踏み込み、記録からも同じ結果になる', () => {
  const g = start(), [mint, alto] = g.heroes, [near, far] = g.enemies;
  g.enemies.splice(2);
  for (const [e, x] of [[near, 60], [far, 300]] as const) {
    e.stats = { ...e.stats, armor: undefined, speed: 0, power: 0 }; e.awake = true; e.hp = e.maxHp = 1e6; e.x = alto.x + x; e.depth = alto.depth;
  }
  for (const a of g.heroes) a.cooldown = 1e3;
  g.energy = ENERGY.max;
  g.powers.cast(alto, 1, undefined, near);
  g.input({ kind: 'pick', index: 1, at: { x: far.x, depth: far.depth, z: 0 }, foe: 1 });
  expect(alto.charge).toMatchObject({ picked: true });
  const x = alto.x;
  run(g, 1);
  expect(far.hp).toBeLessThan(1e6);
  expect(alto.x).toBeGreaterThan(x + 100);
  // 溜めていない仲間・全員への技には効かない
  g.input({ kind: 'pick', index: 0, at: { x: 0, z: 0 } });
  expect(mint.charge).toBeUndefined();
  g.powers.cast(alto, 2);
  expect(g.powers.picks(alto)).toBeUndefined();
});

it('先に選んだ敵を記録。移動後も近くの別の敵ではなく、指定した敵を追う', () => {
  const g = start(), [h] = g.heroes, [near, far] = g.enemies;
  g.enemies.splice(2);
  for (const e of [near, far]) {
    e.awake = true; e.frozen = 10; e.hp = 1e5; e.depth = h.depth;
    e.x = h.x + (e === near ? 140 : 380);
  }
  for (const a of g.heroes) a.cooldown = 10;
  g.energy = ENERGY.max;
  g.input({kind:'order', index:0, slot:1, target:{kind:'foe',index:1}});
  g.step();
  expect(h.charge?.foe).toBe(far);
  expect(h.charge?.picked).toBe(true);
  far.depth -= 75;
  expect(g.powers.goal(h).depth).toBeCloseTo(far.depth);
});

it('予約中に対象を変更でき、同じ技と対象でもう一度押すと解除。倒れた相手に消費しない', () => {
  const g = start(), h = g.heroes[0];
  const reserve = (index:number) => g.input({kind:'order',index:0,slot:1,target:{kind:'foe',index}});
  g.energy = 0;
  reserve(0); reserve(1);
  expect(h.order?.target?.index).toBe(1);
  reserve(1);
  expect(h.order).toBeUndefined();
  reserve(0);
  g.enemies[0].hp = 0;
  g.step();
  expect(h.order).toBeUndefined();
  expect(h.skills).toBe(0);
  g.input({kind:'order',index:0,slot:1,target:{kind:'mate',index:1}});
  expect(h.order).toBeUndefined();
});

it('回復はタップした仲間の移動先に届く。別の仲間のHPが少なくても狙いは変わらない', () => {
  const g = start(), [a,b,h] = g.heroes;
  g.energy = ENERGY.max;
  a.hp = 1; a.x = 80;
  b.hp = Math.floor(b.maxHp/2); b.x = 370;
  h.x = 200;
  const before = b.hp;
  g.input({kind:'order',index:2,slot:1,target:{kind:'mate',index:1}});
  g.step();
  expect(h.charge?.mate).toBe(1);
  b.x += 160;
  expect(g.powers.goal(h).x).toBeCloseTo(b.x);
  g.powers.release(h);
  expect(b.hp).toBeGreaterThan(before);
  expect(a.hp).toBe(1);
});

it('救援・再行動では自分以外を指定できる。全体防御は対象を取らない', () => {
  const g = start(['seraph_knight','harmonia','guardian']), [s,h,t] = g.heroes;
  g.energy = ENERGY.max;
  expect(g.powers.accepts(s,1,{kind:'mate',index:0})).toBe(false);
  expect(g.powers.picks(t,2)).toBeUndefined();
  h.hp = 1;
  const hp = t.hp = Math.floor(t.maxHp/2);
  g.input({kind:'order',index:0,slot:1,target:{kind:'mate',index:2}});
  g.step();
  g.powers.release(s);
  expect(t.hp).toBeGreaterThan(hp);
  g.energy = ENERGY.max;
  t.cooldown = 10;
  g.input({kind:'order',index:1,slot:1,target:{kind:'mate',index:2}});
  g.step();
  g.powers.release(h);
  expect(t.cooldown).toBe(0);
});

it('ゴンザの弁当は重なった仲間のうち指定した方へ渡す。本人は選べない', () => {
  const g = start(['porter','storm','guardian']), [h,a,b] = g.heroes;
  g.energy = ENERGY.max;
  expect(g.powers.accepts(h,1,{kind:'mate',index:0})).toBe(false);
  g.input({kind:'order',index:0,slot:1,target:{kind:'mate',index:2}});
  g.step();
  expect(h.charge?.mate).toBe(2);
  b.x = a.x; b.depth = a.depth;
  g.powers.release(h);
  expect(g.heroes.map(t=>t.fx.meal)).toEqual([0,0,QUIRK.lunch]);
});

it('溜め中に救援先が倒れたら別の仲間を選ばずに実際の消費分を戻す', () => {
  const g = start(['seraph_knight','storm','guardian']), [h,a,b] = g.heroes;
  g.energy = ENERGY.max - 3;
  h.fx.meal = QUIRK.lunch;
  b.hp = 1;
  g.input({kind:'order',index:0,slot:1,target:{kind:'mate',index:1}});
  g.step();
  expect(h.charge?.mate).toBe(1);
  const paid = h.charge!.paid;
  expect(paid).toBeLessThan(g.powers.price(h,1));
  const before = g.energy!;
  a.hp = 0;
  g.powers.release(h);
  expect(g.energy).toBeCloseTo(before+paid);
  expect(b.hp).toBe(1);
});

it('相手を指定した技の予約は、保存した入力から同じ戦闘を再現できる', () => {
  const g = start();
  g.input({kind:'order',index:0,slot:1,target:{kind:'foe',index:1}});
  g.input({kind:'order',index:2,slot:1,target:{kind:'mate',index:0}});
  run(g,12);
  const r = replayValley(JSON.parse(JSON.stringify(g.record())));
  expect(g.heroes[0].skills).toBeGreaterThan(0);
  const state = (b: ScrollBattle) => [b.energy,b.heroes.map(h=>[h.hp,h.skills,h.x,h.damage]),b.enemies.map(e=>e.hp)];
  expect(state(r)).toEqual(state(g));
});

it('吹き飛ばし：突き飛ばしで敵が宙を飛び、離れた所に落ちてしばらく動けない。ボスは飛ばない（DECISIONS 729）', () => {
  const g = start(), alto = g.heroes[1], e = dummy(g);
  e.x = alto.x + 50; e.depth = alto.depth;
  g.powers.cast(alto, 1, undefined, e);
  run(g, 2, () => !!e.fling);
  const x = e.x; let top = 0;
  run(g, ENERGY.fling.time + .02, () => { top = Math.max(top, e.z); return false; });
  expect(e.x - x).toBeGreaterThan(120);
  expect(top).toBeGreaterThan(30);
  expect(e.z).toBe(0);
  expect(e.fling).toBeDefined();
  run(g, ENERGY.fling.down + .05);
  expect(e.fling).toBeUndefined();
  e.boss = true;
  g.fling(e, 1, 300);
  expect(e.fling).toBeUndefined();
});

it('突き飛ばしのスタン：本物のボスにも2秒効き、予備動作を止める。通常の敵も同じ（DECISIONS 731）', () => {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), '1-6', 1)), alto = g.heroes[1], e = g.enemies.find(o => o.boss)!;
  g.input({ kind: 'energy' }); g.skillAuto = false;
  for (const o of g.enemies) if (o !== e) o.hp = 0;
  for (const h of g.heroes) { h.cooldown = 1e9; h.hp = h.maxHp = 1e9; h.x = e.x - 130; h.depth = e.depth; }
  e.hp = e.maxHp = 1e9; g.travel = e.x - 400;
  run(g, 20, () => g.warning > 0);
  expect(g.warning).toBeGreaterThan(0);
  alto.x = e.x - 60; alto.depth = e.depth; alto.face = 1; g.energy = 10;
  g.powers.cast(alto, 1, undefined, e);
  run(g, 1.2, () => !!e.stun);
  expect(e.stun).toBeCloseTo(2, 1);
  expect(g.warning).toBe(0);
  expect(e.fling).toBeUndefined();
  run(g, 1.9);
  expect(e.frozen).toBeGreaterThan(0);
  expect(g.warning).toBe(0);
});

it('甲殻：攻撃が当たっている間は戻らず、4秒空くと戻る（DECISIONS 732）', () => {
  const g = start(), e = dummy(g);
  e.stats = { ...e.stats, armor: { kind: 'shell', value: 1 } };
  e.maxHp = 20; e.hp = 10; e.shellHit[0] = g.time;
  run(g, ARMOR.calm - .1);
  expect(e.hp).toBe(10);
  run(g, 2.2);
  expect(e.hp).toBeGreaterThan(10);
});
