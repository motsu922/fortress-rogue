import { describe, expect, it } from 'vitest';
import { valleyResult } from '../src/core/battleResult';
import { ScrollBattle } from '../src/core/scrollBattle';
import { DUEL, duelRage } from '../src/data/duel';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import { duelHero, duelStage } from '../src/meta/duel';
import { DuelScene } from '../src/scroll/duelScene';

const team = (ids: TankId[], level = 20) => ids.map(tankId => duelHero({ tankId, level, stars: 3 }));
const A: TankId[] = ['guardian', 'elf_archer', 'medic'], B: TankId[] = ['crimson_sword', 'frost_witch', 'life_mage'];
const make = (a = team(A), b = team(B), seed = 5) => { const g = new ScrollBattle(true, duelStage(a, b, seed, '相手')); g.input({ kind: 'energy' }); return g; };
function run(g: ScrollBattle, each?: () => void) {
  while (g.state === 'play') { g.step(); each?.(); g.events.length = g.rival!.events.length = 0; }
  return g;
}

describe('対戦（見下ろし・オート。DECISIONS 751）', () => {
  it('左右対称に向き合って始まり、どちらも3人・エネルギーは別々', () => {
    const g = make(), r = g.rival!;
    expect(r.rival).toBe(g);
    expect(g.enemies.map(e => Math.round(e.x))).toEqual(r.heroes.map(h => Math.round(DUEL.field - h.x)));
    expect(Math.min(...g.enemies.map(e => e.x))).toBeGreaterThan(Math.max(...g.heroes.map(h => h.x)));
    expect(r.energy).toBe(g.energy);
    for (const side of [g,r]) {
      expect(side.record()!.inputs.map(i=>i.action.kind)).toEqual(['energy']);
    }
  });
  it('同じ種なら同じ結果になり、片方だけが勝つ', () => {
    const a = run(make()), b = run(make());
    expect([a.state, a.time, a.heroes.map(h => h.hp)]).toEqual([b.state, b.time, b.heroes.map(h => h.hp)]);
    expect([a.state, a.rival!.state].sort()).toEqual(['lost', 'won']);
    expect(a.time).toBeLessThanOrEqual(DUEL.limit + .1);
  });
  it('指示は受け付けない（オート専用）', () => {
    const plain = run(make()), g = make();
    g.input({kind:'focus',target:{kind:'foe',index:1}});
    expect(g.focus).toBeUndefined();
    let t = 0;
    run(g, () => { if (t++ % 60 === 0) { g.input({ kind: 'skillAuto', on: false }); g.input({ kind: 'style', index: 0, style: 'attack' as never }); g.input({ kind: 'evade', index: 0, x: 1, depth: 0 }); } });
    expect([g.state, g.time]).toEqual([plain.state, plain.time]);
    expect(g.skillAuto).toBe(true);
    expect(g.heroes.every(h => h.skills > 0) && g.rival!.heroes.some(h => h.skills > 0)).toBe(true);
  });
  it('同じ編成どうしなら勝率はおよそ半分、レベルが3高ければはっきり有利', () => {
    let even = 0, up = 0;
    for (let i = 0; i < 24; i++) {
      if (run(make(team(A), team(A), 100 + i * 7)).state === 'won') even++;
      if (run(make(team(A, 23), team(A), 100 + i * 7)).state === 'won') up++;
    }
    expect(even).toBeGreaterThanOrEqual(6); expect(even).toBeLessThanOrEqual(18);
    expect(up).toBeGreaterThanOrEqual(17);
  }, 60_000);
  it('与ダメージは、相手が実際に受けた量と同じ', () => {
    const g = run(make());
    const dealt = g.heroes.reduce((n, h) => n + h.damage, 0), taken = g.rival!.heroes.reduce((n, h) => n + h.hurt, 0);
    expect(dealt).toBeGreaterThan(0);
    expect(dealt).toBeLessThanOrEqual(taken + 1);
  });
  it('激戦になると、だんだんダメージが上がる。途中でやめたら負け', () => {
    expect(duelRage(DUEL.rage.from)).toBe(1);
    expect(duelRage(DUEL.limit)).toBeGreaterThan(2);
    const g = make(); g.step(); g.forfeit();
    expect([g.state, g.rival!.state]).toEqual(['lost', 'won']);
  });
  it('結果には相手の3人の戦績も入る', () => {
    const r = valleyResult(run(make()));
    expect(r.tanks.map(t => [t.id, t.team, t.defId])).toEqual([...A.map((d, i) => [i, 0, d]), ...B.map((d, i) => [i + 3, 1, d])]);
    expect(r.contrib.performance([3, 4, 5])).toHaveLength(3);
  });
  it('描く時は、相手の英雄を左右を戻した姿で4人目からに並べる', () => {
    const g = make(), scene = new DuelScene(g);
    for (let i = 0; i < 900 && g.state === 'play'; i++) {
      g.step();
      const far = scene.rivalEvents(), v = scene.sync();
      expect(v.heroes).toHaveLength(6);
      v.heroes.slice(3).forEach((h, k) => { expect(h.x).toBeCloseTo(DUEL.field - g.rival!.heroes[k].x, 6); expect(h.foe).toBe(true); });
      expect(far.every(e => !e.damage && (e.helper === undefined || e.helper >= 3))).toBe(true);
      expect(v.shots.every(s => !!v.heroes[s.owner]) && v.impacts.every(s => !!v.heroes[s.owner])).toBe(true);
      g.events.length = 0;
    }
  });
  it('どの英雄が戦っても、最後まで決着する', () => {
    const ids = HERO_LIST.map(h => h.id);
    for (let i = 0; i < ids.length; i += 3) {
      const pick = (k: number) => [0, 1, 2].map(j => ids[(i + k + j) % ids.length]);
      const g = run(make(team(pick(0)), team(pick(7)), i));
      for (const h of [...g.heroes, ...g.rival!.heroes]) expect([h.x, h.depth, h.hp, h.damage].every(Number.isFinite)).toBe(true);
    }
  }, 60_000);
});
