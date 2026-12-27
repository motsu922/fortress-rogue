import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { hasRush, RUSH } from '../src/data/rush';
import { duelHero, duelStage } from '../src/meta/duel';
import { newSave } from '../src/meta/collection';
import { makeValleyStage } from '../src/meta/valleyStory';
import type { TankId } from '../src/data/tanks';

const hero = (tankId: TankId) => duelHero({ tankId, level: 20 });
const battle = (ids: TankId[]) => new ScrollBattle(true, { ...makeValleyStage(newSave(), '4-2', 5), party: ids.map(hero) });

it('攻撃・特殊タイプだけの3人にだけ「猛攻」が付く。対戦では付かない（DECISIONS 760）', () => {
  expect(hasRush(['storm', 'vulcan', 'star_princess'])).toBe(true);
  expect(hasRush(['storm', 'vulcan', 'guardian'])).toBe(false);
  expect(hasRush(['storm', 'vulcan', 'medic'])).toBe(false);
  expect(hasRush(['storm', 'vulcan'])).toBe(false);
  const team = (['storm', 'vulcan', 'glen'] as TankId[]).map(hero);
  expect(new ScrollBattle(true, duelStage(team, team, 1, '')).rush).toBe(false);
});

it('猛攻の間は、敵を倒すと立っている全員が回復する', () => {
  for (const [ids, gain] of [[['storm', 'vulcan', 'glen'], RUSH.heal], [['storm', 'vulcan', 'guardian'], 0]] as [TankId[], number][]) {
    const g = battle(ids), e = g.enemies.find(o => !o.waiting)!;
    for (const h of g.heroes) h.hp = Math.round(h.maxHp / 2);
    g.powers.slain(e);
    for (const h of g.heroes) expect(h.hp).toBe(Math.round(h.maxHp / 2) + Math.round(h.maxHp * gain));
  }
});

it('物語の4章からは、一掃したときの回復が減る', () => {
  expect(makeValleyStage(newSave(), '3-6', 1).rest).toBeGreaterThan(makeValleyStage(newSave(), '4-1', 1).rest!);
  expect(makeValleyStage(newSave(), '4-1', 1, 1).rest).toBeUndefined();
});

it('盾役のバルドとドラクスは近接で前に立つ', () => {
  for (const id of ['baldo', 'drax_hunter'] as TankId[]) expect(hero(id).basic).toBe('slash');
});

it('リーフェの「蔓縛り」は、仲間全員に盾を張る', () => {
  const g = battle(['elf_archer', 'storm', 'medic']);
  g.input({ kind: 'energy' });
  for (let i = 0; i < 1200 && !g.heroes.every(h => h.fx.barrier > 0); i++) { if (!g.heroes[0].charge) g.powers.cast(g.heroes[0], 2); g.step(); }
  expect(g.heroes.every(h => h.fx.barrier > 0)).toBe(true);
});
