import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { FIELD_MIDS, MID_BOSS, MID_MOVE, MID_RULE, type MidMove } from '../src/data/midBosses';
import { makeValleyStage, stageMids, valleyGoal } from '../src/meta/valleyStory';
import { newSave } from '../src/meta/collection';
import { storyStage } from '../src/data/story';

/** 中ボスだけを仲間の前に置いた戦い */
function duel(move: MidMove, id: '1-1' | '4-1' = '1-1') {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), id, 123));
  g.input({ kind: 'energy' }); g.skillAuto = false;
  const e = g.enemies.find(o => o.mid)!;
  for (const o of g.enemies) if (o !== e) o.x = 99999;
  e.x = g.heroes[0].x + 240; e.depth = g.heroes[0].depth;
  e.mid!.turn = MID_BOSS[e.mid!.id].moves.indexOf(move as never);
  e.stats = { ...e.stats, speed: 0, reach: 0 };
  for (const h of g.heroes) { h.cooldown = 1e9; h.def = { ...h.def, power: 0 }; }
  return { g, e };
}
const run = (g: ScrollBattle, sec: number, stop = () => false) => { for (let i = 0; i < sec * 120 && !stop(); i++) g.step(); };

it('草原の面に中ボスを置く：1章は1体、7章からは2種類。目標時間も伸びる（DECISIONS 730）', () => {
  expect(FIELD_MIDS.meadow).toHaveLength(2);
  expect(stageMids('1-1').map(m => m.id)).toEqual(['mid_morgu']);
  expect(stageMids('4-1').map(m => m.id)).toEqual(['mid_hayate']);
  for (const id of ['7-1', '10-1']) {
    expect(new Set(stageMids(id).map(m => m.id)).size).toBe(2);
    const stage = makeValleyStage(newSave(), id, 1), xs = stage.foes.filter(f => f.mid || f.rewardIndex !== undefined).map(f => f.x);
    expect(new Set(xs).size).toBe(xs.length);
    expect(Math.max(...xs)).toBe(stage.end);
  }
  const s = storyStage('1-1')!;
  expect(valleyGoal(s)).toBe(Math.ceil(s.turnGoal * 3) + MID_RULE.goal);
});

it('大跳び：当たる前に狙いが決まり、その場所へ跳んで着地する', () => {
  const { g, e } = duel('leap');
  run(g, 4, () => !!g.mids.now?.locked);
  const at = { ...g.mids.now!.areas[0] };
  let top = 0;
  run(g, 2, () => { top = Math.max(top, e.z); return !g.mids.now; });
  expect(top).toBeGreaterThan(100);
  expect(Math.hypot(e.x - at.x, e.depth - at.depth)).toBeLessThan(2);
  expect(e.z).toBe(0);
});

it('毒胞子：床に残り、時間がたつと消える', () => {
  const { g } = duel('spores');
  run(g, 5, () => g.mids.pools.length > 0);
  expect(g.mids.pools.length).toBeGreaterThan(2);
  run(g, MID_RULE.spores.stay + .1, () => !g.mids.pools.length);
  expect(g.mids.pools).toHaveLength(0);
});

it('鎌風は2回、三連斬りは3回続き、斬るたびに場所が変わる', () => {
  for (const move of ['blades', 'dashes'] as const) {
    const { g } = duel(move, '4-1');
    for (const h of g.heroes) h.hp = h.maxHp = 1e9;
    let hits = 0;
    run(g, 8, () => { hits += g.events.filter(v => v.kind === 'midHit').length; g.events.length = 0; return hits > 0 && !g.mids.now; });
    expect(hits).toBe(MID_MOVE[move].steps);
  }
});

it('構えている間に技を集めると崩れ、エネルギーが戻る。吹き飛ばしは効かない', () => {
  const { g, e } = duel('leap');
  run(g, 4, () => !!g.mids.now);
  const h = g.heroes[1], move = h.def.kit!.moves[1];
  g.energy = 0;
  g.mids.hit(e, h, move, e.maxHp * MID_RULE.need);
  expect(g.mids.now).toBeUndefined();
  expect(e.broken).toBeGreaterThan(0);
  expect(g.energy).toBe(MID_RULE.reward);
  g.fling(e, 1, 300);
  expect(e.fling).toBeUndefined();
});

it('アルトの突き飛ばし：2秒スタンし、中ボスの構えを止める（DECISIONS 731）', () => {
  const { g, e } = duel('leap');
  run(g, 4, () => !!g.mids.now);
  g.energy = 0;
  g.stun(e, 2);
  expect(g.mids.now).toBeUndefined();
  expect(g.energy).toBe(0);
  const x = e.x;
  run(g, 1.9);
  expect(e.frozen).toBeGreaterThan(0);
  expect(e.x).toBe(x);
  run(g, .2);
  expect(e.frozen).toBe(0);
});

it('崩れた時間は、1章のほかでも終わる', () => {
  const { g, e } = duel('blades', '4-1');
  run(g, 4, () => !!g.mids.now);
  g.mids.hit(e, g.heroes[1], g.heroes[1].def.kit!.moves[1], e.maxHp);
  expect(e.broken).toBeGreaterThan(0);
  run(g, MID_RULE.stun + .1);
  expect(e.broken).toBe(0);
  run(g, MID_RULE.gap + 1, () => !!g.mids.now);
  expect(g.mids.now).toBeDefined();
});

it('中ボスのいる面も、記録から同じ結果になる', () => {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), '1-1', 5));
  g.input({ kind: 'energy' });
  run(g, 240, () => g.state !== 'play');
  expect(g.state).not.toBe('play');
  const again = replayValley(g.record()!);
  expect([again.state, again.time, ...again.heroes.map(h => h.hp)]).toEqual([g.state, g.time, ...g.heroes.map(h => h.hp)]);
}, 60000);
