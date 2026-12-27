import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { bonusKeyOf, PARTY_BONUS } from '../src/data/partyBonus';
import { duelHero, duelStage } from '../src/meta/duel';
import { newSave } from '../src/meta/collection';
import { makeValleyStage } from '../src/meta/valleyStory';
import { TOUGH } from '../src/data/scroll';
import type { TankId } from '../src/data/tanks';

const hero = (tankId: TankId) => duelHero({ tankId, level: 20 });
const battle = (ids: TankId[]) => new ScrollBattle(true, { ...makeValleyStage(newSave(), '4-2', 5), party: ids.map(hero) });

it('3人のタイプで、編成ボーナスがどれか1つ付く。対戦では付かない（DECISIONS 764）', () => {
  const cases: [TankId[], ReturnType<typeof bonusKeyOf>][] = [
    [['storm', 'vulcan', 'star_princess'], 'rush'],
    [['guardian', 'baldo', 'storm'], 'wall'], [['guardian', 'baldo', 'medic'], 'wall'],
    [['medic', 'harmonia', 'storm'], 'bless'], [['medic', 'harmonia', 'guardian'], 'bless'],
    [['gambler', 'magnet_tinker', 'medic'], 'trick'], [['gambler', 'magnet_tinker', 'guardian'], 'trick'],
    [['storm', 'guardian', 'medic'], 'royal'], [['gambler', 'guardian', 'medic'], 'royal'],
    [['storm', 'vulcan', 'guardian'], 'escort'], [['storm', 'gambler', 'medic'], 'escort'], [['storm', 'vulcan'], undefined],
  ];
  for (const [ids, key] of cases) expect(bonusKeyOf(ids), ids.join()).toBe(key);
  const team = (['storm', 'vulcan', 'glen'] as TankId[]).map(hero);
  expect(new ScrollBattle(true, duelStage(team, team, 1, '')).bonus).toBeUndefined();
});

it('猛攻と護衛の間は、敵を倒すと立っている全員が回復する', () => {
  for (const [ids, gain] of [[['storm', 'vulcan', 'glen'], PARTY_BONUS.rush.heal], [['storm', 'vulcan', 'guardian'], PARTY_BONUS.escort.heal], [['storm', 'guardian', 'medic'], 0]] as [TankId[], number][]) {
    const g = battle(ids), e = g.enemies.find(o => !o.waiting)!;
    for (const h of g.heroes) h.hp = Math.round(h.maxHp / 2);
    g.powers.slain(e);
    for (const h of g.heroes) expect(h.hp).toBe(Math.round(h.maxHp / 2) + Math.round(h.maxHp * gain));
  }
});

it('王道は最初のエネルギーが増え、鉄壁は受けるダメージが減る', () => {
  const start = (ids: TankId[]) => { const g = battle(ids); g.input({ kind: 'energy' }); return g.energy!; };
  expect(start(['storm', 'guardian', 'medic']) - start(['storm', 'vulcan', 'guardian'])).toBe(PARTY_BONUS.royal.start);
  const lost = (ids: TankId[]) => { const g = battle(ids), h = g.heroes[0]; g.powers.damage([h], 100); return h.maxHp - h.hp; };
  const plain = lost(['guardian', 'storm', 'vulcan']), wall = lost(['guardian', 'baldo', 'storm']);
  expect(plain).toBeGreaterThan(0);
  expect(wall / plain).toBeCloseTo(PARTY_BONUS.wall.take, 1);
});

it('物語の4章からは、一掃したときの回復が減る', () => {
  expect(makeValleyStage(newSave(), '3-6', 1).rest).toBeGreaterThan(makeValleyStage(newSave(), '4-1', 1).rest!);
  expect(makeValleyStage(newSave(), '4-1', 1, 1).rest).toBeUndefined();
});

it('後半の敵はHPも増える。6章までと、遠征・イベント（tough=1）は変わらない（DECISIONS 766）', () => {
  expect(TOUGH.body.slice(0, 6).every(n => n === 1)).toBe(true);
  for (let i = 6; i < 12; i++) expect(TOUGH.body[i]).toBeGreaterThan(TOUGH.body[i - 1]);
  const hp = (tough?: number) => makeValleyStage(newSave(), '12-2', 1, tough).foes.find(f => f.stats && f.stats.armor?.kind !== 'shell')!.stats!.hp;
  const t = TOUGH.power[11];
  expect(hp() / hp(1)).toBeCloseTo((1 + (t - 1) * TOUGH.hp) * TOUGH.body[11], 1);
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
