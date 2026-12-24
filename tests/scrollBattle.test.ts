import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { GATES } from '../src/data/scroll';

function move(g: ScrollBattle, seconds: number) {
  for (let i = 0; i < Math.round(seconds / FIXED_DT); i++) g.step();
}

function run(intervene: boolean, perk?: number) {
  const g = new ScrollBattle();
  const bosses = new Set<string>();
  const actions: number[] = [];
  for (let tick = 0; tick < 120 / FIXED_DT && g.state === 'play'; tick++) {
    if (g.boss) bosses.add(g.boss.id);
    if (g.choosing > 0 && perk !== undefined) g.choose(perk);
    if (intervene && g.warning > 0 && g.warning < .38 && !g.manual) {
      actions.push(tick);
      g.select(g.gate === 0 ? 0 : 2);
      g.attacking = true;
      if (g.gate === 0) g.jump();
      else { g.axis = -1; g.dodge(); }
    }
    if (intervene && !g.warning && g.manual) g.select(-1);
    g.step();
    g.events.length = 0;
  }
  return {
    result: g.state, seconds: Number(g.time.toFixed(2)), kills: g.kills, bosses: [...bosses], perk: g.perk,
    hurt: g.heroes.reduce((a, h) => a + h.hurt, 0), hp: g.heroes.map(h => h.hp),
    damage: g.heroes.map(h => h.damage), coins: g.coins, skills: g.heroes.map(h => h.skills), actions,
  };
}

it('全自動で草原を進み、2体のボスに遭遇。手動回避だけ加えた場合も同じ入力なら再現する', () => {
  const auto = run(false);
  const assisted = run(true);
  console.log('草原・全自動と予告回避', JSON.stringify({ auto, assisted }));
  expect(auto).toMatchObject({ result: 'won', kills: 94, bosses: GATES.map(g => g.id), perk: 0 });
  expect(assisted).toMatchObject({ result: 'won', kills: 94, perk: 0 });
  expect(assisted.hurt).toBeLessThan(auto.hurt);
  expect(assisted.hp.every(v => v > 0)).toBe(true);
  expect(run(true)).toEqual(assisted);
});

it.each([0, 1, 2])('紋章 %i を選んでも後半へ進み終了できる', i => {
  const result = run(false, i);
  expect(result.perk).toBe(i);
  expect(result.bosses).toHaveLength(2);
  expect(result.result).not.toBe('play');
});

it('足場を下から跳び抜け、乗って、飛び降りられる', () => {
  const g = new ScrollBattle();
  g.select(0);
  const floor = g.route.ledges[0];
  g.hero.x = floor.x + 65;
  g.jump();
  move(g, .5);
  expect(g.hero.z).toBeGreaterThan(floor.z);
  const vz = g.hero.vz;
  g.jump();
  expect(g.hero.vz).toBe(vz);
  move(g, .3);
  expect(g.hero.z).toBe(floor.z);
  g.jump(g.hero, true);
  move(g, .5);
  expect(g.hero.z).toBe(0);
});

it('交代で操作を引き継がず、選んだ一人だけ動かす。仲間は自動で戦う', () => {
  const g = new ScrollBattle();
  g.select(0);
  const start = g.hero.x;
  move(g, 2);
  expect(g.hero.x).toBe(start);
  expect(g.heroes[1].damage).toBeGreaterThan(0);
  g.axis = 1; g.attacking = true;
  g.select(1);
  expect(g.axis).toBe(0);
  expect(g.attacking).toBe(false);
  g.select(-1);
  move(g, 2);
  expect(g.heroes[0].x).toBeGreaterThan(start);
});

it('大技の指定位置・待ち時間を守る。貫通矢は1本ごとに同じ敵へ1回だけ当たる', () => {
  const g = new ScrollBattle();
  g.select(2); g.hero.skill = 0;
  const pos = { x: 681, z: 140 };
  g.skill(g.hero, pos); g.skill(g.hero, pos);
  expect(g.impacts).toHaveLength(1);
  expect(g.impacts[0]).toMatchObject(pos);
  g.select(1); g.hero.skill = 0;
  g.skill(g.hero, {x: 735, z: 32});
  expect(g.shots).toHaveLength(5);
  move(g, .45);
  for (const s of g.shots.filter(s => s.kind === 'wind')) expect(s.hit.length).toBe(new Set(s.hit).size);
  expect(g.impacts).toHaveLength(0);
});

it('全員が倒れたら止まり、続けて入力してもダメージ・時間・結果を変えない', () => {
  const g = new ScrollBattle();
  g.heroes.forEach(h => { h.hp = 1; h.cooldown = h.skill = 999; });
  move(g, 30);
  expect(g.state).toBe('lost');
  const t = g.time;
  move(g, 3);
  expect(g.time).toBe(t);
});
