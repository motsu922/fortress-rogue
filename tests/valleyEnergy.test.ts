import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { FIXED_DT } from '../src/data/balance';
import { armorOf, throughArmor } from '../src/data/foeArmor';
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
    e.stats = { ...e.stats, armor: undefined, speed: 0 }; e.awake = true; e.hp = e.maxHp = 1e5; e.x = h.x + 260; e.depth = h.depth;
    for (const a of g.heroes) a.cooldown = 99;
    g.energy = energy;
    g.powers.cast(h, 2, { x: e.x, depth: e.depth, z: 34 });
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
  // 同じ瞬間に当たった弾は1回と数える
  for (let i = 0; i < 5; i++) g.strike(e, h, 50);
  expect(e.hp).toBe(999);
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
