import { expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { ScrollBattle } from '../src/core/scrollBattle';
import { foeLevel, swellOf } from '../src/data/growth';
import { TOUGH } from '../src/data/scroll';
import { STORY_STAGES } from '../src/data/story';
import type { TankId } from '../src/data/tanks';
import { makeValleyHero } from '../src/data/valleyKit';
import { newSave } from '../src/meta/collection';
import { makeValleyStage, storyTough } from '../src/meta/valleyStory';

const hero = (id: TankId, level: number) => makeValleyHero(effectiveTankDef(id), {}, 0, level);

it('レベルが上がるほどHP・攻撃・固定値がそろって伸びる（DECISIONS 746）', () => {
  const a = hero('medic', 1), b = hero('medic', 30), k = swellOf(30);
  expect(k).toBeGreaterThan(4);
  expect(b.hp / a.hp).toBeCloseTo(k, 1);
  expect(b.power / a.power).toBeCloseTo(k, 5);
  b.kit!.moves.forEach((m, i) => expect(m.flat / a.kit!.moves[i].flat).toBeCloseTo(k, 5));
  expect(b.kit!.moves[1].scale).toBe(a.kit!.moves[1].scale);
});

it('英雄と敵を同じ割合で伸ばすと、戦いの展開は変わらない', () => {
  const play = (level: number) => {
    const stage = makeValleyStage(newSave(), '5-1', 5, 1), k = swellOf(level);
    stage.party = (['storm', 'guardian', 'medic'] as const).map(id => hero(id, level));
    for (const { stats } of stage.foes) if (stats) {
      const shell = stats.armor?.kind === 'shell';
      stats.power *= k;
      if (!shell) stats.hp *= k;
      if (stats.armor && !shell) stats.armor = { ...stats.armor, value: stats.armor.value * k };
    }
    const g = new ScrollBattle(true, stage);
    g.input({ kind: 'energy' });
    for (let i = 0; i < 120 * 15; i++) { g.step(); g.events.length = 0; }
    return [...g.heroes.map(h => h.hp / h.maxHp), ...g.enemies.map(e => e.hp / e.maxHp)];
  };
  const low = play(40), high = play(70);
  low.forEach((v, i) => expect(high[i]).toBeCloseTo(v, 1));
});

it('敵は面の想定レベルに合わせて強くなり、1-1は据え置き。遠征とイベントの土台には物語の倍率を掛けない（DECISIONS 745）', () => {
  const levels = STORY_STAGES.map((_, i) => foeLevel(i));
  expect(levels[0]).toBe(1);
  expect(levels[71]).toBe(30);
  levels.forEach((l, i) => i && expect(l).toBeGreaterThanOrEqual(levels[i - 1]));
  expect(storyTough('1-1')).toBe(1);
  expect(storyTough('4-6')).toBeLessThan(storyTough('4-5'));
  const power = (tough?: number) => makeValleyStage(newSave(), '4-1', 1, tough).foes[0].stats!.power;
  expect(power() / power(1)).toBeCloseTo(storyTough('4-1'), 0);
});

it('ストーリーの追加倍率は中ボス・章ボスの攻撃のみ。遠征・イベントの元の数値は維持する',()=>{
  const save=newSave();
  expect(TOUGH.elitePower).toHaveLength(12);
  for (const c of [1,6,8]) expect(TOUGH.elitePower[c-1]).toBe(1);
  for (const id of ['1-1','3-2','3-6','6-6','8-6','12-6']) {
    const chapter=Number(id.split('-')[0])-1;
    const stage=makeValleyStage(save,id,59),base=makeValleyStage(save,id,59,1);
    expect(base.rest).toBeUndefined();
    stage.foes.forEach((f,i)=>{
      const factor=storyTough(id)*(f.mid||f.boss?TOUGH.elitePower[chapter]:1);
      // 双方の端数丸めを含む。
      expect(Math.abs(f.stats!.power-base.foes[i].stats!.power*factor)).toBeLessThanOrEqual((factor+1)/2+.001);
    });
  }
});

it('予告の無いふつうの攻撃は、1発で最大HPの決まった割合までしか削れない', () => {
  const g = new ScrollBattle(true, makeValleyStage(newSave(), '1-1', 1)), h = g.heroes[0], e = g.enemies[0];
  const hurt = (how: string) => { h.hp = h.maxHp; h.hit = 0; h.evade = 0; (g as unknown as { hurt: (...a: unknown[]) => void }).hurt(h, 1e6, e, false, { sprite: e.sprite, how }); return h.maxHp - h.hp; };
  expect(hurt('melee')).toBeLessThanOrEqual(h.maxHp * TOUGH.cap + 1);
  expect(hurt('sweep')).toBe(h.maxHp);
});
