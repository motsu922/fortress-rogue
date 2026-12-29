import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { FIELD_MIDS, MID_ANY, MID_BOSS, MID_MOVE, MID_RULE, midMove, type MidId, type MidMove } from '../src/data/midBosses';
import { makeValleyStage, stageMids, valleyGoal } from '../src/meta/valleyStory';
import { newSave } from '../src/meta/collection';
import { STORY_STAGES, storyStage } from '../src/data/story';
import { FOES } from '../src/data/scroll';

/** 中ボスだけを仲間の前に置いた戦い。as を渡すとその中ボスに替える */
function duel(move: MidMove, id: '1-1' | '4-1' = '1-1', as?: MidId) {
  const stage = makeValleyStage(newSave(), id, 123);
  if (as) for (const f of stage.foes) if (f.mid) { f.id = f.mid = as; f.stats = { ...FOES[as] }; }
  const g = new ScrollBattle(true, stage);
  g.input({ kind: 'energy' }); g.skillAuto = false;
  const e = g.enemies.find(o => o.mid)!;
  for (const o of g.enemies) if (o !== e) o.x = 99999;
  e.waiting = false;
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

it('大跳びのジャスト回避は跳び始めでなく着地点と着地の瞬間を使う',()=>{
  const {g}=duel('leap');
  run(g,6,()=>!!g.mids.now?.go);
  const c=g.mids.now!,h=g.heroes[0];
  expect(c.go).toBeDefined();
  const at=c.areas[0];
  h.x=at.x; h.depth=at.depth;
  expect(g.evadeIn(h)).toBeGreaterThan(.26);
  run(g,.4,()=>c.go!.time-c.go!.t<.15);
  h.x=at.x; h.depth=at.depth;
  expect(g.evadeIn(h)).toBeLessThan(.16);
  g.input({kind:'evade',index:0,x:1,depth:0});
  run(g,.3,()=>!g.mids.now);
  expect(g.events.filter(e=>e.kind==='perfect')).toHaveLength(1);
});

it('毒胞子：床に残り、時間がたつと消える', () => {
  const { g } = duel('spores');
  run(g, 5, () => g.mids.pools.length > 0);
  expect(g.mids.pools.length).toBeGreaterThan(2);
  run(g, MID_MOVE.spores.floor.stay + .1, () => !g.mids.pools.length);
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

const each = (Object.keys(MID_BOSS) as MidId[]).flatMap(id => MID_BOSS[id].moves.map(move => [id, move] as const));

it('全10か所と汎用2体：場所の中ボスと汎用が入れ替わりで出る（DECISIONS 733）', () => {
  const seen = new Map<string, Set<string>>();
  for (const s of STORY_STAGES) {
    const mids = stageMids(s.id), own = FIELD_MIDS[s.stageId]!;
    expect(mids.length, s.id).toBe(Number(s.id.split('-')[0]) >= 7 && !s.id.endsWith('-6') ? 2 : 1);
    for (const m of mids) {
      expect([...own, ...MID_ANY], s.id).toContain(m.id);
      seen.set(s.stageId, (seen.get(s.stageId) ?? new Set()).add(m.id));
    }
    // 初めて来た場所では、その場所の中ボスに会う
    if (STORY_STAGES.find(o => o.stageId === s.stageId) === s) expect(own, s.id).toContain(mids[0].id);
  }
  for (const [field, ids] of seen) expect(ids.size, field).toBeGreaterThan(1);
  expect(new Set([...seen.values()].flatMap(v => [...v])).size).toBe(Object.keys(MID_BOSS).length);
});

it.each(each)('%s の %s は決まった回数だけ出て終わる', (id, move) => {
  const { g } = duel(move, '1-1', id);
  for (const h of g.heroes) h.hp = h.maxHp = 1e9;
  let hits = 0;
  run(g, 10, () => { hits += g.events.filter(v => v.kind === 'midHit').length; g.events.length = 0; return hits > 0 && !g.mids.now; });
  expect(hits).toBe(midMove(move).steps);
});

it('大津波と地鳴り：ふところは安全で、輪の中だけ当たる', () => {
  for (const [id, move] of [['mid_namazu', 'tide'], ['mid_sphinx', 'quake']] as const) {
    const { g, e } = duel(move, '1-1', id), [a, b] = g.heroes;
    run(g, 5, () => !!g.mids.now && g.mids.now.left < .02);
    const area = g.mids.now!.areas[0];
    for (const h of g.heroes) { h.x = e.x - 60; h.depth = e.depth; h.hp = h.maxHp = 1e6; }
    b.x = e.x - (area.hole! + area.r) / 2;
    run(g, .1, () => !g.mids.now);
    expect(a.hp, move).toBe(1e6);
    expect(b.hp, move).toBeLessThan(1e6);
  }
});

it('猪突猛進：誰にも当たらなければ目を回し、当たれば回さない', () => {
  for (const dodge of [true, false]) {
    const { g, e } = duel('rush', '1-1', 'mid_boar');
    for (const h of g.heroes) h.hp = h.maxHp = 1e6;
    run(g, 5, () => !!g.mids.now && g.mids.now.left < .02);
    if (dodge) for (const h of g.heroes) h.x = 9999;
    else { g.heroes[0].x = e.x - 20; g.heroes[0].depth = e.depth; g.mids.now!.areas = [{ x: e.x, depth: e.depth, r: 62, to: { x: e.x - 200, depth: e.depth } }]; }
    run(g, 1, () => !g.mids.now);
    expect(e.broken > 0).toBe(dodge);
  }
});

it('召喚：2体ずつ呼び、残っている間は呼び足しすぎない', () => {
  const { g } = duel('call', '1-1', 'mid_grimoire');
  for (const h of g.heroes) h.hp = h.maxHp = 1e9;
  const before = g.enemies.length;
  run(g, 60);
  expect(g.enemies.length - before).toBe(4);
});

it('重装の敵が後ろに残っても、おまかせの仲間が技の届く所まで戻って倒す（DECISIONS 733）', () => {
  // 6章の敵に見合うレベルの仲間で確かめる（DECISIONS 746）
  const save = newSave();
  for (const u of save.units) u.xp = 99999;
  const stage = makeValleyStage(save, '6-1', 137);
  stage.foes = stage.foes.filter(f => f.id === 'mob_frost').slice(0, 1);
  for (const p of stage.party) { p.hp *= 4; p.power *= 3; p.skillScale = (p.skillScale ?? 1) * 3; }
  const g = new ScrollBattle(true, stage);
  g.input({ kind: 'energy' });
  const e = g.enemies[0], [bow, knight, medic] = g.heroes;
  e.awake = true; e.x = 1500; knight.x = 1540; bow.x = 2080; medic.x = 2040;
  run(g, 40, () => g.state !== 'play');
  expect(g.state).toBe('won');
});
