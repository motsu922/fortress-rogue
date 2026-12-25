import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { basicPoint, planBasic } from '../src/core/drawnAttack';
import { FIXED_DT } from '../src/data/balance';
import { PARTY, VALLEY, type ValleyTerrain } from '../src/data/scroll';
import { AIM_FULL_PX, drawPower } from '../src/ui/aimFine';

function prepare(index: number) {
  const g = new ScrollBattle(true);
  for (const e of g.enemies) e.hp = 0;
  for (const h of g.heroes) h.skill = h.cooldown = 10;
  g.select(index);
  // 技の組（3連射など）を外し、引き撃ちの基本の決まりだけを確かめる。
  for (const h of g.heroes) h.def = { ...h.def, kit:undefined };
  Object.assign(g.hero, { x:386, depth:0, cooldown:0, skill:0 });
  const foe = (i: number, offset: number, depth=0) => Object.assign(g.enemies[i], {
    x:g.hero.x+offset, depth, id:'slime' as const, awake:true, hp:1500, maxHp:1500, tell:10,
  });
  return { g, foe };
}

function advance(g: ScrollBattle, seconds: number) {
  for (let i=0; i<Math.round(seconds/FIXED_DT); i++) g.step();
}

function setTerrain(g: ScrollBattle, terrain: ValleyTerrain) {
  Object.assign(g, { terrain });
}

for (const [i,hero] of PARTY.entries()) {
  it(hero.name+'は引いた長さで通常攻撃のダメージ・距離・次の一撃までの時間が変わり、大技は使わない', () => {
    function fire(strength: number) {
      const {g,foe} = prepare(i);
      g.drawBasic(i,0,strength);
      const shot = g.sight!;
      const reach = shot.to.x-shot.from.x;
      // 山なりは着地点に、居合は通り道に置く。
      const e = foe(0,i === 0 ? 70 : reach);
      g.releaseBasic();
      g.step();
      const recover = g.hero.recover;
      advance(g,1.6);
      expect(g.hero.skills).toBe(0);
      expect(g.hero.skill).toBe(0);
      expect(g.hero.damage).toBe(e.maxHp-e.hp);
      return { damage:g.hero.damage, reach, recover, radius:shot.radius, duration:shot.duration };
    }
    const weak = fire(22), strong = fire(100);
    expect(weak.damage).toBeGreaterThan(0);
    expect(weak.damage).toBeLessThan(strong.damage);
    expect(weak.reach).toBeLessThan(strong.reach);
    expect(weak.recover).toBeLessThan(strong.recover);
    if (i>0) {
      expect(weak.radius).toBeLessThan(strong.radius);
      expect(weak.duration).toBeLessThan(strong.duration);
    }
  });
}

it('シノは指定方向に斬り抜け、線上だけを一度ずつ攻撃する', () => {
  const {g,foe} = prepare(0);
  const front = foe(0,66), rear = foe(1,235), off = foe(2,90,95), back = foe(3,-100);
  g.drawBasic(0,0,100);
  const x = g.sight!.to.x;
  g.releaseBasic();
  g.step();
  expect(g.hero.x).toBe(x);
  expect(g.events.filter(e=>e.damage).map(e=>e.damage!.target)).toEqual([front,rear]);
  expect([off.hp,back.hp]).toEqual([1500,1500]);
  expect(planBasic(g.hero,Math.PI/2,100,g.travel,g.edge).to.depth).toBe(VALLEY.back);
});

it('山なりは重力の放物線で、予測線の先に着地した時だけ爆発し、高台からは遠くまで届く', () => {
  const {g,foe} = prepare(2);
  g.drawBasic(2,0,100);
  const s = g.sight!;
  const near = foe(0,100), target = foe(1,s.to.x-g.hero.x), far = foe(3,s.to.x-g.hero.x,-170);
  expect(basicPoint(s,.5).z).toBeGreaterThan(s.from.z);
  expect(basicPoint(s,1)).toEqual(s.to);
  g.releaseBasic();
  advance(g,s.duration-.08);
  expect(g.hero.damage).toBe(0);
  advance(g,.15);
  expect(g.events.filter(e=>e.damage).map(e=>e.damage!.target)).toEqual([target]);
  expect([near.hp,far.hp]).toEqual([1500,1500]);
  const flat = planBasic(g.hero,0,60,g.travel,9999);
  setTerrain(g,{ walls:[], hills:[{ x:g.hero.x, depth:0, r:150, h:70 }] });
  const high = planBasic(g.hero,0,60,g.travel,9999,g.terrain);
  expect(high.to.x).toBeGreaterThan(flat.to.x + 20);
});

it('弾丸系はまっすぐ飛んで岩に止まり、山なりは同じ岩を越えて当たる', () => {
  for (const basic of ['bullet','arrow'] as const) {
    const {g,foe} = prepare(1);
    g.hero.def = { ...g.hero.def, basic };
    setTerrain(g,{ walls:[{ x:g.hero.x+200, depth:0, r:30, h:80, kind:'rock' }], hills:[] });
    g.drawBasic(1,0,60);
    const e = foe(0,g.sight!.to.x-g.hero.x);
    g.releaseBasic();
    advance(g,1.4);
    expect(e.hp<1500, basic).toBe(basic === 'arrow');
  }
});

it('弾丸系は最初の敵で止まる', () => {
  const {g,foe} = prepare(1);
  g.hero.def = { ...g.hero.def, basic:'bullet' };
  const a = foe(0,330), b = foe(1,470);
  g.drawBasic(1,0,100);
  g.releaseBasic(); advance(g,1);
  expect(a.hp).toBeLessThan(1500);
  expect(b.hp).toBe(1500);
  expect(g.shots).toHaveLength(0);
});

it('盾持ちは正面からの直進を大きく減らし、背後と山なりはそのまま通る', () => {
  const hits: Record<string, number> = {};
  for (const [name, angle, face, basic] of [['正面',0,-1,'bullet'],['背後',0,1,'bullet'],['山なり',0,-1,'arrow']] as const) {
    const {g,foe} = prepare(1);
    g.hero.def = { ...g.hero.def, basic };
    g.drawBasic(1,angle,60);
    const e = foe(0,g.sight!.to.x-g.hero.x);
    e.stats = { ...e.stats, ai:'shield' };
    g.random.next = () => .5;
    g.releaseBasic();
    for (let t=0; t<Math.round(1.4/FIXED_DT); t++) { e.face = face; e.tell = 10; g.step(); }
    hits[name] = 1500-e.hp;
  }
  expect(hits['正面']).toBeGreaterThan(0);
  expect(hits['正面']).toBeLessThan(hits['背後']*.4);
  expect(hits['山なり']).toBeGreaterThan(hits['正面']*2);
});

it('空の敵には地面の爆発が届かず、直進の弾は当たる', () => {
  for (const basic of ['orb','bullet'] as const) {
    const {g,foe} = prepare(2);
    g.hero.def = { ...g.hero.def, basic };
    g.drawBasic(2,0,60);
    const e = foe(0,g.sight!.to.x-g.hero.x);
    Object.assign(e, { air:72, stats:{ ...e.stats, ai:'flier' } });
    g.releaseBasic();
    for (let t=0; t<Math.round(1.4/FIXED_DT); t++) { e.tell = 0; e.swing = 0; e.cooldown = 9; g.step(); e.air = 72; }
    expect(e.hp<1500, basic).toBe(basic === 'bullet');
  }
});

it('オート中でも引いたキャラが撃つ。手動の待ち時間中は次の1回だけを残す', () => {
  const {g,foe} = prepare(2);
  g.select(0); g.select(-1);
  const h = g.heroes[2];
  g.heroes[0].x=220;
  h.recover = .3;
  g.drawBasic(2,Math.PI,50);
  g.releaseBasic();
  g.drawBasic(2,0,100);
  const landing = g.sight!.to.x - h.x;
  const flight = g.sight!.duration;
  const target = foe(0,0);
  target.x = h.x + landing;
  g.releaseBasic();
  advance(g,.25);
  expect(g.impacts).toHaveLength(0);
  advance(g,.1+flight+.15);
  expect(g.events.filter(e=>e.damage)).toHaveLength(1);
  expect(h.damage).toBe(1500-target.hp);
  expect(g.manual).toBe(false);
});

it('狙う間も時間は止まらない。狙っている英雄は足を止め、離した位置から撃ち直す。横版は対象外', () => {
  const {g} = prepare(0);
  g.drawBasic(0,0,drawPower(AIM_FULL_PX/2));
  advance(g,.5);
  expect(g.time).toBeCloseTo(.5);
  expect(g.sight?.strength).toBe(.5);
  g.drawBasic(0,0,drawPower(3));
  g.releaseBasic();
  expect(g.hero.pending).toBeUndefined();
  g.select(-1);
  const h = g.heroes[2];
  g.input({ kind:'hold', index:2 });
  const x = h.x;
  advance(g,.5);
  expect(h.x).toBe(x);
  h.x += 40;
  const shot = planBasic(h,0,60,g.travel,g.edge);
  shot.from.x -= 999;
  g.input({ kind:'draw', shot });
  expect(g.holding).toBe(-1);
  g.step();
  expect(g.impacts.at(-1)?.orb?.from.x).toBeCloseTo(x+40,0);
  const side = new ScrollBattle();
  side.drawBasic(0,0,100);
  expect(side.sight).toBeUndefined();
});

it('連鎖は手動の一撃だけに付き、オートの一撃には付かない', () => {
  const {g,foe} = prepare(2);
  g.select(-1);
  const h = g.heroes[2];
  const e = foe(0,500);
  e.tell = 10;
  h.cooldown = 0; h.skill = 10;
  for (let t=0; t<10 && !g.impacts.length; t++) g.step();
  expect(g.impacts.length).toBeGreaterThan(0);
  expect(g.impacts.every(s=>!s.flight || s.flight.skip===~0)).toBe(true);
  g.drawBasic(2,0,100);
  g.releaseBasic(); h.recover = 0;
  for (let t=0; t<10 && g.impacts.length<2; t++) g.step();
  const manual = g.impacts.at(-1)?.flight;
  expect(manual).toBeDefined();
  expect(manual!.skip).not.toBe(~0);
});
