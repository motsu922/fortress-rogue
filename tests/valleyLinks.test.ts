import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { valleyResult } from '../src/core/battleResult';
import { replayValley } from '../src/core/valleyReplay';
import { FIXED_DT } from '../src/data/balance';
import { PACE } from '../src/data/scroll';
import { playBot } from './helpers/valleyBot';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import { linkFor } from '../src/data/links';
import { makeValleyStage } from '../src/meta/valleyStory';
import { newSave } from '../src/meta/collection';

function setup(ids:TankId[]=['storm','guardian','medic']) {
  const save=newSave();
  save.team=ids.map(tank=>({tank,pilot:null}));
  const stage=makeValleyStage(save,'1-1',123);
  const g=new ScrollBattle(true,{ ...stage, terrain:{ walls:[], hills:[] } });
  g.select(0);
  // 直進の射線で連鎖を確かめる。弓は山なりになったので、撃ち手だけ弾丸系にする（DECISIONS 717）。
  if(g.heroes[0].def.basic==='arrow') g.heroes[0].def={...g.heroes[0].def,basic:'bullet'};
  for(const e of g.enemies) e.hp=0;
  for(const h of g.heroes) {
    Object.assign(h,{x:386+h.index*105,depth:0,cooldown:h.index ? 20 : 0,skill:20});
    h.def.speed=0;
    h.wait.fill(h.index?20:0);
  }
  // 1発あたりの通過順・倍率を固定して検査。本人の連射数と頭への即死は個別に検査する。
  const kit=g.hero.def.kit!,m=kit.moves[0];
  m.w={...m.w,volley:undefined};
  kit.unit.headshotKill=false;
  g.powers.pets.length=0;
  const target=(i:number,x:number,hp=1000)=>Object.assign(g.enemies[i],{
    x:386+x,depth:0,hp,maxHp:hp,awake:true,tell:10,
  });
  return {g,target};
}

function advance(g:ScrollBattle,sec:number) {
  for(let i=0;i<Math.round(sec/FIXED_DT);i++) g.step();
}
function shoot(g:ScrollBattle) {
  g.drawBasic(0,0,100);
  const predicted=g.links.path(g.sight!).map(v=>v.a.index);
  g.releaseBasic();
  return predicted;
}

it('2人を通る順に複合し、装備の増幅、2人目の25%、連鎖ダメージ補正と吸収を適用する',()=>{
  const {g,target}=setup();
  const [h,a,b]=g.heroes;
  a.def.gear={chainPow:.5};
  h.def.gear={chainDmg:.2};
  h.hp=Math.max(1,h.hp-2000);
  const enemy=target(0,440,5000);
  g.drawBasic(0,0,100);
  const damage=g.sight!.damage;
  expect(shoot(g)).toEqual([1,2]);
  advance(g,.25);
  const flight=g.shots[0].flight!;
  expect(flight.by).toEqual([1,2]);
  // 1人ごとに手動の連鎖の上乗せ（PACE.chainManual）が付く。
  const up=(n:number)=>Math.round(n*(1+PACE.chainManual));
  expect(flight.head.damage).toBe(up(Math.round(up(Math.round(damage*1.45))*1.25)));
  advance(g,.3);
  const critical=g.events.find(e=>e.damage)?.damage?.critical;
  const actual=Math.round(flight.head.damage*1.2*(critical?1.6:1));
  expect(h.damage).toBe(actual);
  expect(h.healed).toBe(Math.round(actual*.35));
  expect(enemy.hp).toBe(5000-actual);
  expect([h.chainDamage,a.chainDamage,b.chainDamage]).toEqual([0,Math.ceil(actual/2),Math.floor(actual/2)]);
  expect(h.links).toBe(2);
});

it('先に通した仲間に端数を付け、残HPを超えるダメージを貢献度やMVPに加算しない',()=>{
  const {g,target}=setup();
  [g.heroes[1].x,g.heroes[2].x]=[g.heroes[2].x,g.heroes[1].x];
  target(0,390,13);
  g.enemies.splice(1);
  expect(shoot(g)).toEqual([2,1]);
  advance(g,.5);
  const result=valleyResult(g);
  expect(result.tanks[0].stats.links).toBe(2);
  expect(result.contrib.performance([0,1,2]).map(r=>[r.dealt,r.chain,r.mvp])).toEqual([[13,0,true],[0,6,false],[0,7,false]]);
});

it('手前で止まる矢・戦闘不能・射線外・発射位置の重なりは連鎖にしない',()=>{
  for(const cause of ['stop','dead','outside','same','height']) {
    const {g,target}=setup();
    const [,a,b]=g.heroes;
    b.depth=140;
    if(cause==='dead') a.hp=0;
    if(cause==='outside') a.depth=90;
    if(cause==='same') a.x=g.hero.x;
    if(cause==='height') {a.z=150;a.grounded=false;}
    target(0,cause==='stop'?56:350);
    expect(shoot(g),cause).toEqual([]);
    advance(g,.5);
    expect(g.hero.links,cause).toBe(0);
  }
});

it('シノの貫通で手前の敵の後ろにいる仲間も通す。紅月一閃は初弾だけ',()=>{
  const {g,target}=setup(['storm','shino','guardian']);
  const first=target(0,155), last=target(1,446);
  expect(shoot(g)).toEqual([1,2]);
  advance(g,.55);
  expect(first.hp).toBeLessThan(first.maxHp);
  expect(last.hp).toBeLessThan(last.maxHp);
  expect(g.events.filter(e=>e.kind==='cut')).toHaveLength(1);
  expect(g.events.filter(e=>e.linkName).map(e=>e.linkName)).toEqual(['抜刀','騎士の加護']);
  expect(g.heroes[2].chainDamage).toBe(Math.floor((last.maxHp-last.hp)/2));
});

it('狙い中の予告は状態を変えない。発射待ちに入った味方は実際の射線で判定',()=>{
  const {g,target}=setup();
  target(0,333);
  const a=g.heroes[1];
  a.depth=110;
  g.hero.recover=.3;
  g.drawBasic(0,0,100);
  expect(g.links.path(g.sight!).map(v=>v.a.index)).toEqual([2]);
  advance(g,.5);
  expect(g.hero.links).toBe(0);
  expect(g.events).toHaveLength(0);
  g.releaseBasic();
  a.depth=0;
  advance(g,.7);
  expect(g.hero.links).toBe(2);
});

it('落下弾は地上の射線で連鎖して着地時だけ攻撃。居合は通過後の敵だけに効果が乗る',()=>{
  const orb=setup(['vulcan','guardian','medic']);
  orb.g.drawBasic(0,0,100);
  const flight=orb.g.sight!;
  orb.target(0,flight.to.x-386);
  expect(shoot(orb.g)).toEqual([1,2]);
  advance(orb.g,flight.duration*.6);
  expect(orb.g.hero.links).toBe(2);
  expect(orb.g.hero.damage).toBe(0);
  advance(orb.g,flight.duration*.4+.06);
  expect(orb.g.heroes[1].chainDamage).toBeGreaterThan(0);
  const {g,target}=setup(['shino','guardian','medic']);
  const front=target(0,48),rear=target(1,278);
  expect(shoot(g)).toEqual([1,2]);
  g.step();
  expect(g.hero.damage).toBe(2000-front.hp-rear.hp);
  expect(g.heroes[1].chainDamage+g.heroes[2].chainDamage).toBe(1000-rear.hp);
});

it('分裂は3発。毒と火は直撃後も味方の実績に加算する',()=>{
  const {g,target}=setup(['storm','quick_gunner','medic']);
  target(0,448);
  shoot(g);
  advance(g,.15);
  expect(g.shots).toHaveLength(3);
  const dot=setup(['storm','smoke_alchemist','crimson_sword']);
  dot.target(0,370);
  shoot(dot.g);
  advance(dot.g,.5);
  const before=dot.g.heroes[1].chainDamage;
  advance(dot.g,3.2);
  expect(dot.g.heroes[1].chainDamage).toBeGreaterThan(before);
  expect(dot.g.links.zones).toHaveLength(0);
});

it('全英雄に従来の連鎖を引き継ぎ、各キャラの効果が実戦で発動する',()=>{
  for(const hero of HERO_LIST) {
    const {g,target}=setup(['storm',hero.id,'medic']);
    const a=g.heroes[1];
    expect(linkFor(a.def.id,a.def.base),hero.id).toBeDefined();
    target(0,310); target(1,390);
    g.heroes[2].depth=123;
    shoot(g);
    advance(g,.65);
    expect(g.hero.links,hero.id).toBe(1);
    expect(a.chainDamage,hero.id).toBeGreaterThan(0);
    expect(g.heroes.every(h=>Number.isFinite(h.hp)),hero.id).toBe(true);
  }
});

it('引いて撃つ操作を含むストーリーの戦闘が、リプレイで戦績まで一致する',()=>{
  const g=new ScrollBattle(true,makeValleyStage(newSave(),'1-6',92));
  playBot(g,3,1,5,300);
  expect(g.state).not.toBe('play');
  expect(g.heroes.some(h=>h.damage>0)).toBe(true);
  const r=replayValley(JSON.parse(JSON.stringify(g.record())));
  expect(r.heroes).toEqual(g.heroes);
  expect(valleyResult(r).contrib.performance([0,1,2])).toEqual(valleyResult(g).contrib.performance([0,1,2]));
});
