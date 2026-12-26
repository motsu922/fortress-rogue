import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { OMEN, OMEN_RULE, TACTICS } from '../src/data/foeOmen';
import { FIXED_DT } from '../src/data/balance';
import { ENERGY } from '../src/data/valleyEnergy';
import { SWIPE_COOLDOWN } from '../src/data/scroll';
import { makeValleyStage } from '../src/meta/valleyStory';
import { newSave } from '../src/meta/collection';

function start(id = '1-1', energy = true) {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), id, 123));
  if (energy) g.input({ kind: 'energy' });
  g.input({ kind: 'skillAuto', on: false });
  return g;
}
const run = (g: ScrollBattle, sec: number, until = () => false) => {
  for (let t = 0; t < sec / FIXED_DT && g.state === 'play' && !until(); t++) g.step();
};
/** 1体だけの敵が、決めた大技を構えたところ */
function omen(kind: 'mark' | 'roar') {
  const g = start(), h = g.heroes[0], e = g.enemies.find(f => f.rewardIndex !== undefined)!;
  g.enemies.splice(0, g.enemies.length, e);
  e.awake = true; e.x = h.x + 260; e.depth = h.depth; e.hp = e.maxHp = 1e5; e.stats = { ...e.stats, armor: undefined };
  for (const a of g.heroes) a.cooldown = 99;
  // かばう守護役が受けないよう離す
  g.heroes.forEach((a, i) => { if (i) { a.x = h.x - 200 * i; a.def = { ...a.def, armor: 1 }; } });
  g.omens.begin(e, kind, OMEN[kind].time, kind === 'mark' ? h : undefined);
  return { g, h, e };
}

it('1章だけが新しい決まり。エネルギーは半分の速さで、技は重い', () => {
  const g = start(), old = start('2-1');
  expect([g.tactics, old.tactics, start('1-1', false).tactics]).toEqual([true, false, false]);
  expect([g.energySec, old.energySec]).toEqual([TACTICS.sec, ENERGY.sec]);
  expect(g.skillPower).toBeGreaterThan(1);
  expect(old.skillPower).toBe(1);
  run(g, 60, () => !!g.omens.now); run(old, 60, () => !!old.omens.now);
  expect(g.omens.now).toBeDefined();
  expect(old.omens.now).toBeUndefined();
});

it('大技は足止めの技で崩せる。敵は止まり、エネルギーが増え、受けるダメージが増える', () => {
  const { g, e } = omen('roar'), alto = g.heroes.find(h => h.def.id === 'guardian')!;
  const i = alto.def.kit!.moves.findIndex(m => m.w.id === 'knock_strike');
  g.energy = 0;
  g.strike(e, alto, 1, false, undefined, alto.def.kit!.moves[i]);
  expect(g.omens.now).toBeUndefined();
  expect(g.omens.count.broken).toBe(1);
  expect(g.energy).toBe(OMEN_RULE.reward);
  expect(e.frozen).toBe(OMEN_RULE.stun);
  expect(e.broken).toBe(OMEN_RULE.stun);
});

it('弱い技では崩れず、量がたまれば崩れる。通常攻撃は数えない', () => {
  const { g, e, h } = omen('roar'), o = g.omens.now!;
  g.strike(e, h, 5000);
  expect(o.got).toBe(0);
  const move = h.def.kit!.moves[1];
  g.omens.hit(e, h, { ...move, w: { ...move.w, id: 'split' } }, o.need * .6);
  expect(g.omens.now).toBe(o);
  g.omens.hit(e, h, { ...move, w: { ...move.w, id: 'split' } }, o.need * .6);
  expect(g.omens.now).toBeUndefined();
});

it('狙い撃ち：何もしなければ大きく減り、直前にスワイプすればよけられる', () => {
  const plain = omen('mark');
  run(plain.g, 5, () => !plain.g.omens.now);
  expect(plain.g.omens.count.hit).toBe(1);
  expect(plain.h.hp).toBeLessThan(plain.h.maxHp * .5);

  const { g, h } = omen('mark');
  run(g, 5, () => !!g.omens.now?.at && g.omens.now.left < .4);
  g.input({ kind: 'evade', index: 0, x: -1, depth: 0 });
  expect(h.evade).toBeGreaterThan(0);
  run(g, 1, () => !g.omens.now);
  expect(g.omens.count.dodged).toBe(1);
  expect(h.hp).toBe(h.maxHp);
});

it('盾は大技を受け止める', () => {
  const { g, h } = omen('mark');
  h.fx.barrier = h.maxHp * 2; h.fx.barrierTime = 99;
  run(g, 5, () => !g.omens.now);
  expect(h.hp).toBe(h.maxHp);
});

it('スワイプの回避は、はじいた向きへ動き、続けては出せない。予約した技も消えない', () => {
  const g = start('2-1'), h = g.heroes[1], x = h.x, d = h.depth;
  g.energy = 0;
  g.input({ kind: 'order', index: 1, slot: 2 });
  g.input({ kind: 'evade', index: 1, x: 3, depth: 4 });
  run(g, .2);
  expect(h.x - x).toBeGreaterThan(60);
  expect((h.depth - d) / (h.x - x)).toBeCloseTo(4 / 3, 1);
  expect(h.order).toBeDefined();
  run(g, .3);
  g.input({ kind: 'evade', index: 1, x: -1, depth: 0 });
  expect(h.dashTime).toBe(0);
  run(g, SWIPE_COOLDOWN);
  g.input({ kind: 'evade', index: 1, x: 0, depth: 0 });
  expect(h.dashTime).toBe(0);
  g.input({ kind: 'evade', index: 1, x: -1, depth: 0 });
  expect(h.dashTime).toBeGreaterThan(0);
});

it('ボスの得意技の構えも崩せる', () => {
  const g = start('1-6'), boss = g.enemies.find(e => e.boss)!;
  g.enemies.splice(0, g.enemies.length, boss);
  for (const h of g.heroes) { h.x = boss.x - 300; h.hp = h.maxHp = 1e6; h.cooldown = 99; }
  run(g, 30, () => g.omens.now?.kind === 'boss');
  expect(g.warning).toBeGreaterThan(0);
  const h = g.heroes[0], o = g.omens.now!;
  g.omens.hit(boss, h, h.def.kit!.moves[2], o.need);
  expect(g.warning).toBe(0);
  expect(boss.broken).toBeGreaterThan(0);
  g.step();
  expect(g.warning).toBe(0);
});

it('大技と回避の入った戦いも、記録から同じ結果になる', () => {
  const g = start('1-3');
  for (let t = 0; t < 60 / FIXED_DT && g.state === 'play'; t++) {
    if (t % 200 === 0) g.input({ kind: 'evade', index: t / 200 % 3, x: 1, depth: t % 400 ? 1 : -1 });
    if (t % 300 === 0) g.input({ kind: 'order', index: t / 300 % 3, slot: 1 });
    g.step(); g.events.length = 0;
  }
  const r = replayValley(g.record()!);
  expect([r.state, r.kills, r.heroes.map(h => h.hp), r.omens.count]).toEqual([g.state, g.kills, g.heroes.map(h => h.hp), g.omens.count]);
});
