import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { triangleArc, triangleHit } from '../src/core/triangleShot';
import { FIXED_DT } from '../src/data/balance';
import { TRIANGLE, VALLEY } from '../src/data/scroll';
import { AIM_FULL_PX, drawPower } from '../src/ui/aimFine';

function advance(g: ScrollBattle, seconds: number) {
  for (let i=0; i<Math.round(seconds/FIXED_DT); i++) g.step();
}

it('オート中の一射だけ時間が止まり、引きを戻したら未消費で再開', () => {
  const g = new ScrollBattle(true);
  g.drawBow(0, drawPower(AIM_FULL_PX / 2));
  const s = g.sight!;
  expect(s.to.x-g.hero.x).toBeCloseTo(TRIANGLE.reach / 2);
  expect(triangleArc(s,0)).toEqual(s.from);
  expect(triangleArc(s,.5).z).toBeGreaterThan(s.from.z);
  expect(triangleArc(s,1)).toEqual(s.to);
  advance(g,1);
  expect(g.time).toBe(0);
  g.drawBow(0,drawPower(5));
  g.releaseBow();
  advance(g,1);
  expect(g.time).toBeCloseTo(1);
  expect(g.manual).toBe(false);
  expect(g.formations).toBe(0);
  expect(g.canShoot).toBe(true);
});

it('奥行き、陣の内外、直撃、仲間が欠けたときの線を分ける', () => {
  const g = new ScrollBattle(true);
  const [,a,b] = g.heroes;
  a.x = b.x = 200; a.depth = -130; b.depth = 130;
  g.drawBow(Math.PI/2,100);
  expect(g.sight!.to.depth).toBe(VALLEY.back);
  g.drawBow(-Math.PI/2,100);
  expect(g.sight!.to.depth).toBe(VALLEY.front);
  const inside = {x:400,depth:0,z:0};
  g.drawBow(0,100);
  const s = g.sight!;
  expect(triangleHit(s,s.to)).toBe('direct');
  expect(triangleHit(s,inside)).toBe('inside');
  expect(triangleHit(s,{...inside,depth:180})).toBeUndefined();
  expect(triangleHit({...s, anchors:[...s.anchors].reverse()}, inside)).toBe('inside');
  b.hp=0;
  g.drawBow(0,100);
  expect(triangleHit(g.sight!,inside)).toBeUndefined();
  expect(triangleHit(g.sight!,a)).toBe('inside');
  a.hp=0;
  g.drawBow(0,100);
  expect(triangleHit(g.sight!,a)).toBeUndefined();
  expect(triangleHit(g.sight!,g.sight!.to)).toBe('direct');
});

it('発射時の陣を固定。着弾時の敵だけを一度攻撃し、交代しても射手に加算', () => {
  const g = new ScrollBattle(true);
  for (const h of g.heroes) h.cooldown=h.skill=10;
  const [hit,exit,enter] = g.enemies;
  for (const e of g.enemies) e.hp=0;
  for (const e of [hit,exit,enter]) {
    e.hp=e.maxHp=2000; e.awake=true; e.tell=5; e.depth=0; e.x=540;
  }
  g.drawBow(0,70);
  const s = g.sight!;
  hit.x=s.to.x; enter.depth=180;
  g.releaseBow();
  g.select(2);
  g.drawBow(0,100);
  expect(g.sight).toBeUndefined();
  advance(g,.2);
  expect(hit.hp).toBe(2000);
  exit.depth=180; enter.depth=0;
  advance(g,.3);
  expect(g.caught).toBe(2);
  expect(g.events.filter(e=>e.damage).length).toBe(2);
  expect(hit.hp).toBeLessThan(enter.hp);
  expect(exit.hp).toBe(2000);
  expect(g.heroes[0].damage).toBe(4000-hit.hp-enter.hp);
  expect(g.heroes[2].damage).toBe(0);
  expect(g.canShoot).toBe(false);
  advance(g,TRIANGLE.recharge);
  expect(g.canShoot).toBe(true);
});

for (const gate of [0,1]) it('予告中の直撃だけが大技を止める ' + gate, () => {
  const play = (warning: number, offset: number) => {
    const g = new ScrollBattle(true);
    g.gate = gate;
    const boss = g.enemies.filter(e=>e.boss)[gate];
    for (const e of g.enemies) if(e!==boss) e.hp=0;
    for (const h of g.heroes) { h.x=boss.x-250-100*h.index; h.cooldown=h.skill=9; }
    g.select(0);
    g.step();
    g.warning=warning;
    g.marks=[{x:g.hero.x,z:0,depth:g.hero.depth}];
    g.drawBow(0,(250+offset)/TRIANGLE.reach*100);
    g.releaseBow();
    advance(g,1.1);
    return g;
  };
  const direct = play(.9,0);
  expect(direct.interrupts).toBe(1);
  expect(direct.marks).toEqual([]);
  expect(direct.hero.hurt).toBe(0);
  const indirect = play(.9,80);
  expect(indirect.caught).toBe(1);
  expect(indirect.interrupts).toBe(0);
  expect(indirect.hero.hurt).toBeGreaterThan(0);
  expect(play(.05,0).interrupts).toBe(0);
});

it('横版や紋章選択中には射撃しない', () => {
  for (const g of [new ScrollBattle(), new ScrollBattle(true)]) {
    if(g.valley) g.choosing=3;
    g.drawBow(0,80);
    g.releaseBow();
    expect(g.flight).toBeUndefined();
  }
});
