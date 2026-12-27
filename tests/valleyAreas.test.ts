import { expect, it } from 'vitest';
import { alive, ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { AREA } from '../src/data/scroll';
import { makeValleyStage } from '../src/meta/valleyStory';
import { newSave } from '../src/meta/collection';

const start = (id = '1-2') => {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), id, 7));
  g.input({ kind: 'energy' });
  return g;
};

it('地点の敵が残っている間は先へ進まず、次の地点の敵は出てこない', () => {
  const g = start(), stop = g.edge, first = g.enemies.filter(e => !e.area);
  expect(first.length).toBeGreaterThan(1);
  for (const e of first) { e.hp = e.maxHp = 1e8; e.stats = { ...e.stats, power: 0 }; }
  for (let i = 0; i < 25 * 120; i++) g.step();
  expect(g.site).toBe(0);
  for (const h of g.heroes) expect(h.x).toBeLessThanOrEqual(stop + 85);
  for (const e of g.enemies) if (e.area) expect(alive(e) || e.awake).toBe(false);
  // 吹き飛ばされても、画面の外へは出ない
  for (const e of first) expect(e.x).toBeLessThanOrEqual(stop + AREA.back);
  expect(g.arena).toBe(stop - AREA.view);
});

it('一掃すると次の地点が開き、着くまで画面が仲間を追い、着いたら全員が向かってくる', () => {
  const g = start(), stop = g.edge;
  for (const e of g.enemies) e.stats = { ...e.stats, armor: undefined, power: 0 };
  for (const h of g.heroes) h.hp = Math.round(h.maxHp / 2);
  let go = 0;
  for (let i = 0; i < 60 * 120 && !go; i++) {
    for (const e of g.enemies) if (!e.area && e.awake) e.hp = Math.min(e.hp, 1);
    g.step(); go += g.events.filter(e => e.kind === 'go').length; g.events.length = 0;
  }
  expect(go).toBe(1);
  expect(g.site).toBe(1);
  expect(g.edge).toBe(stop + AREA.pitch);
  expect(g.arena).toBeUndefined();
  expect(g.heroes[0].hp).toBeGreaterThan(g.heroes[0].maxHp / 2);
  const next = g.enemies.filter(e => e.area === 1);
  expect(next.every(alive)).toBe(true);
  // 待っている間に、倒れて消える時間が進むと姿が出ない
  expect(next.every(e => e.dead === 0)).toBe(true);
  for (let i = 0; i < 12 * 120 && g.going; i++) g.step();
  expect(Math.max(...g.heroes.map(h => h.x))).toBeGreaterThan(g.edge - AREA.reach - 20);
  expect(next.filter(alive).every(e => e.awake)).toBe(true);
});

it('最後の地点まで一掃すると勝ち。記録からも同じ結果になる', () => {
  const g = start('1-1');
  for (let i = 0; i < 240 * 120 && g.state === 'play'; i++) g.step();
  expect(g.state).toBe('won');
  expect(g.site).toBe(Math.max(...g.enemies.map(e => e.area)));
  expect(replayValley(g.record()!).kills).toBe(g.kills);
});
