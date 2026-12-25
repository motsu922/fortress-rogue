import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { STYLES } from '../src/data/battleStyles';
import { FIXED_DT } from '../src/data/balance';
import { newSave } from '../src/meta/collection';
import { makeValleyStage } from '../src/meta/valleyStory';

// 作戦と技の指示（DECISIONS 721）。初期編成は 0 ミント（弓）・1 アルト（近接）・2 ノエル（回復）。
function start(id = '1-1') {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), id, 123));
  g.input({ kind: 'skillAuto', on: false });
  return g;
}
function run(g: ScrollBattle, seconds: number, until = () => false) {
  for (let t = 0; t < seconds / FIXED_DT && g.state === 'play' && !until(); t++) { g.step(); g.events.length = 0; }
}

it('技をおまかせにしなければ、指示した技だけを使う。1-1 は指示なしでも勝てる', () => {
  const g = start();
  run(g, 200);
  expect(g.heroes.map(h => h.skills)).toEqual([0, 0, 0]);
  expect(g.state).toBe('won');
  const auto = start();
  auto.input({ kind: 'skillAuto', on: true });
  run(auto, 200);
  expect(auto.heroes.some(h => h.skills > 0)).toBe(true);
});

it('待ち時間中の指示は予約になり、使えるようになると1回だけ出る。もう一度の指示で取り消す', () => {
  const g = start(), h = g.heroes[0];
  expect(g.powers.reason(h, 1)).not.toBe('');
  g.input({ kind: 'order', index: 0, slot: 1 });
  expect(h.order?.slot).toBe(1);
  g.input({ kind: 'order', index: 0, slot: 1 });
  expect(h.order).toBeUndefined();
  g.input({ kind: 'order', index: 0, slot: 1 });
  run(g, 60, () => h.skills > 0);
  expect(h.skills).toBe(1);
  expect(h.order).toBeUndefined();
  run(g, 5);
  expect(h.skills).toBe(1);
});

it('無い技・倒れた英雄への指示は無視し、倒れると予約も消える', () => {
  const g = start(), h = g.heroes[0];
  g.input({ kind: 'order', index: 0, slot: 0 });
  g.input({ kind: 'order', index: 0, slot: 9 });
  g.input({ kind: 'order', index: 9, slot: 1 });
  expect(h.order).toBeUndefined();
  g.input({ kind: 'order', index: 0, slot: 1 });
  g.loseHp(h, 1e6);
  expect(h.order).toBeUndefined();
  g.input({ kind: 'order', index: 0, slot: 1 });
  expect(h.order).toBeUndefined();
});

it('指示した技は連鎖の対象になる（おまかせの技はならない）', () => {
  const links = (order: boolean) => {
    const g = start('1-4');
    if (!order) g.input({ kind: 'skillAuto', on: true });
    for (let t = 0; t < 90 / FIXED_DT && g.state === 'play'; t++) {
      if (order && t % 60 === 0) for (const h of g.heroes) if (!h.order) g.input({ kind: 'order', index: h.index, slot: 1 + (t / 60) % 2 });
      g.step(); g.events.length = 0;
    }
    return g.heroes.reduce((n, h) => n + h.links, 0);
  };
  expect(links(true)).toBeGreaterThan(0);
  expect(links(false)).toBe(0);
});

it('守る：受けるダメージが減り、敵を引きつける。攻める：与えるダメージが増える', () => {
  const taken = (style: 'balance' | 'guard') => {
    const g = start(), h = g.heroes[1];
    g.input({ kind: 'style', index: 1, style });
    const before = h.hp;
    g.powers.damage([h], 100);
    return before - h.hp;
  };
  expect(taken('guard') / taken('balance')).toBeCloseTo(STYLES.guard.take, 1);
  const dealt = (style: 'balance' | 'attack') => {
    const g = start(), e = g.enemies[0];
    e.awake = true;
    g.input({ kind: 'style', index: 1, style });
    const before = e.hp;
    g.strike(e, g.heroes[1], 50);
    return before - e.hp;
  };
  expect(dealt('attack') / dealt('balance')).toBeCloseTo(STYLES.attack.deal, 1);
});

it('回復：通常攻撃で弱った仲間が回復する。状態異常：通常攻撃で毒と鈍足が付く', () => {
  const g = start();
  g.input({ kind: 'style', index: 0, style: 'heal' });
  run(g, 60, () => g.heroes[0].healed > 0);
  expect(g.heroes[0].healed).toBeGreaterThan(0);
  const p = start();
  p.input({ kind: 'style', index: 0, style: 'ailment' });
  const sick = () => p.enemies.some(e => e.hp > 0 && p.links.poisoned(e) && e.slow > 0);
  run(p, 60, sick);
  expect(sick()).toBe(true);
});

it('作戦・技の指示・おまかせの切り替えを記録から同じ結果に再計算できる', () => {
  const g = start('1-2');
  g.input({ kind: 'style', index: 1, style: 'guard' });
  g.input({ kind: 'style', index: 0, style: 'range' });
  for (let t = 0; t < 40 / FIXED_DT && g.state === 'play'; t++) {
    if (t % 400 === 0) g.input({ kind: 'order', index: t / 400 % 3, slot: 1 });
    if (t === 2400) g.input({ kind: 'skillAuto', on: true });
    g.step(); g.events.length = 0;
  }
  const r = replayValley(g.record()!);
  const state = (b: ScrollBattle) => ({ time: b.time, heroes: b.heroes.map(h => [h.hp, h.x, h.damage, h.skills, h.style]), foes: b.enemies.map(e => e.hp) });
  expect(state(r)).toEqual(state(g));
});
