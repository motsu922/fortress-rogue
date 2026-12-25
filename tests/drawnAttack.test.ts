import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { basicPoint, planBasic } from '../src/core/drawnAttack';
import { FIXED_DT } from '../src/data/balance';
import { PARTY, VALLEY } from '../src/data/scroll';
import { AIM_FULL_PX, drawPower } from '../src/ui/aimFine';

function prepare(index: number) {
  const g = new ScrollBattle(true);
  for (const e of g.enemies) e.hp = 0;
  for (const h of g.heroes) {
    h.skill = h.cooldown = 10;
    h.wait.fill(10);
  }
  g.select(index);
  g.hero.wait[0]=0;
  // 1発の引き量だけを比較する。ミントの3連射、頭への即死は実際の編成で別に検査。
  const kit=g.hero.def.kit!;
  kit.moves[0].w={...kit.moves[0].w,volley:undefined};
  kit.unit.headshotKill=false;
  Object.assign(g.hero, { x:386, depth:0, cooldown:0, skill:0 });
  const foe = (i: number, offset: number, depth=0) => Object.assign(g.enemies[i], {
    x:g.hero.x+offset, depth, id:'slime' as const, awake:true, hp:1500, maxHp:1500, tell:10,
  });
  return { g, foe };
}

function advance(g: ScrollBattle, seconds: number) {
  for (let i=0; i<Math.round(seconds/FIXED_DT); i++) g.step();
}

for (const [i,hero] of PARTY.entries()) {
  it(hero.name+'は引いた長さで通常攻撃のダメージ・距離・次の攻撃までの時間が変わり、大技は使わない', () => {
    function fire(strength: number) {
      const {g,foe} = prepare(i);
      g.drawBasic(i,0,strength);
      const shot = g.sight!;
      const reach = shot.to.x-shot.from.x;
      const e = foe(0,i === 2 ? reach : 70);
      g.releaseBasic();
      g.step();
      const cooldown = g.hero.cooldown;
      advance(g,1);
      expect(g.hero.skills).toBe(0);
      expect(g.hero.skill).toBe(0);
      expect(g.hero.damage).toBe(e.maxHp-e.hp);
      return { damage:g.hero.damage, reach, cooldown, speed:reach / shot.duration, radius:shot.radius };
    }
    const weak = fire(22), strong = fire(100);
    expect(weak.damage).toBeGreaterThan(0);
    expect(weak.damage).toBeLessThan(strong.damage);
    expect(weak.reach).toBeLessThan(strong.reach);
    expect(weak.cooldown).toBeLessThan(strong.cooldown);
    if (i===1) expect(weak.speed).toBeLessThan(strong.speed);
    if (i===2) expect(weak.radius).toBeLessThan(strong.radius);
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

it('ミントの通常矢は手前の敵で止まり、弱く引いた矢は射程の先に当たらない', () => {
  for (const [strength, expected] of [[20,0],[100,1]]) {
    const {g,foe} = prepare(1);
    const a = foe(0,330), b = foe(1,470);
    g.drawBasic(1,0,strength);
    g.releaseBasic(); advance(g,1);
    expect(g.events.filter(e=>e.damage)).toHaveLength(expected);
    expect(a.hp<1500).toBe(!!expected);
    expect(b.hp).toBe(1500);
    expect(g.shots).toHaveLength(0);
  }
});

it('ルミナは敵を越えて飛ばし、予測線の先に着弾した時点でだけ爆発する', () => {
  const {g,foe} = prepare(2);
  const near = foe(0,100), target = foe(1,600), next = foe(2,600,90), far = foe(3,600,-170);
  g.drawBasic(2,0,100);
  const s = g.sight!;
  expect(basicPoint(s,.5).z).toBeGreaterThan(s.from.z);
  expect(basicPoint(s,1)).toEqual(s.to);
  g.releaseBasic();
  advance(g,.4);
  expect(g.hero.damage).toBe(0);
  advance(g,.1);
  expect(g.events.filter(e=>e.damage).map(e=>e.damage!.target)).toEqual([target,next]);
  expect([near.hp,far.hp]).toEqual([1500,1500]);
});

it('オート中でも引いたキャラが通常攻撃。待ち時間中は次の1回だけを残す', () => {
  const {g,foe} = prepare(1);
  g.select(0); g.select(-1);
  const h = g.heroes[1];
  // このテストは予約の上書きだけを見る。待機中にシノが前に出て抜刀を付けない位置へ。
  g.heroes[0].x=220;
  h.cooldown = .3;
  h.skill=10; // 予約した通常攻撃だけを見るため、直後の拡散矢は待機させる。
  const target = foe(0,190);
  g.drawBasic(1,Math.PI,50);
  g.releaseBasic();
  g.drawBasic(1,0,100);
  g.releaseBasic();
  advance(g,.25);
  expect(g.shots).toHaveLength(0);
  advance(g,.45);
  expect(g.events.filter(e=>e.damage)).toHaveLength(1);
  expect(h.damage).toBe(1500-target.hp);
  expect(g.manual).toBe(false);
  expect(g.selected).toBe(0);
});

it('照準中は停止。指戻しと交代で攻撃せずに再開する。横版は対象外', () => {
  const {g} = prepare(0);
  g.drawBasic(0,0,drawPower(AIM_FULL_PX/2));
  advance(g,1);
  expect(g.time).toBe(0);
  expect(g.sight?.strength).toBe(.5);
  g.drawBasic(0,0,drawPower(3));
  g.releaseBasic();
  expect(g.hero.pending).toBeUndefined();
  g.drawBasic(0,0,100); g.select(2); g.releaseBasic();
  advance(g,.1);
  expect(g.time).toBeCloseTo(.1);
  expect(g.heroes[0].pending).toBeUndefined();
  expect(g.events.some(e=>e.kind==='cut')).toBe(false);
  const side = new ScrollBattle();
  side.drawBasic(0,0,100);
  expect(side.sight).toBeUndefined();
});
