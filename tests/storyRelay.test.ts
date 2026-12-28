import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { planBasic } from '../src/core/drawnAttack';
import { replayValley } from '../src/core/valleyReplay';
import { valleyResult } from '../src/core/battleResult';
import { partyBonus } from '../src/data/partyBonus';
import { newSave } from '../src/meta/collection';
import { makeValleyStage, valleyHero } from '../src/meta/valleyStory';

function setup() {
  const save=newSave();
  save.units.push({uid:'sh',tank:'shino',stars:8,xp:240,skills:{smoke_step:5,passive:5}});
  const stage=makeValleyStage(save,'1-1',774);
  stage.roster=save.units.map(u=>u.tank);
  const next=valleyHero(save,{...save.team[0],tank:'shino',unit:'sh'});
  const game=new ScrollBattle(true,stage);
  game.input({kind:'energy'});
  function change(index=0,hero=next) {
    game.input({kind:'relay',index,hero,style:'attack'});
  }
  return {game,stage,change,next};
}

it('交代しても位置、HP割合、回避の待ち、エネルギー、戦闘中の敵が引き継がれる',()=>{
  const {game:g,stage,change,next}=setup();
  const old=g.heroes[0];
  old.hp=Math.floor(old.maxHp*.48); old.dash=1.3; old.cooldown=.7;
  g.omens.now={kind:'mark',e:g.enemies[0],left:1,max:2,got:0,need:500,target:old};
  old.order={slot:1,turn:1};
  const energy=g.energy, hp=old.hp/old.maxHp,foe=g.enemies[0];
  change();
  const h=g.heroes[0];
  expect(h.def).toBe(next);
  expect(h.def.kit!.moves[1].level).toBe(5);
  expect(h.def.kit!.passiveLevel).toBe(5);
  expect(h.style).toBe('attack');
  expect(h.hp/h.maxHp).toBeCloseTo(hp,2);
  expect([h.x,h.depth,h.dash,h.cooldown]).toEqual([old.x,old.depth,1.3,.7]);
  expect(h.order).toBeUndefined();
  expect(g.omens.now?.target).toBe(h);
  expect(g.bonus).toEqual(partyBonus(g.heroes.map(a=>a.def.id)));
  expect(g.enemies[0]).toBe(foe);
  expect(stage.party[0].id).toBe('storm');
  change(0,stage.party[0]); change();
  expect(g.energy).toBe(energy);
  expect(g.openingStock).toBe(0);
});

it('未所持、出撃済み、戦闘不能、発動中、決着後、控えのないモードでは交代しない',()=>{
  const {game:g,stage,change,next}=setup();
  const h=g.heroes[0];
  change(0,g.heroes[1].def);
  change(0,{...next,id:'glen'});
  h.hp=0; change(); h.hp=h.maxHp;
  g.energy=10;
  expect(g.powers.cast(h,1,g.enemies[0])).toBe(true); change();
  h.charge=undefined;
  const available=stage.roster;
  delete stage.roster; change(); stage.roster=available;
  g.state='won'; change();
  expect(g.heroes[0]).toBe(h);
  expect(g.relieved).toHaveLength(0);
});

it('飛行中に交代した矢は元の本人の戦績になる',()=>{
  const {game:g,change}=setup();
  const h=g.heroes[0], e=g.enemies[0];
  const shot=planBasic(h,0,0,g.travel,g.edge,g.terrain);
  e.x=shot.to.x; e.depth=shot.to.depth; e.awake=true; e.air=e.z=0;
  e.hp=e.maxHp=100000;
  e.stats={...e.stats,speed:0,armor:undefined};
  for(const a of g.heroes) a.cooldown=30;
  g.powers.basic(h,e,shot);
  const s=g.impacts.find(a=>a.owner===0)!;
  expect(s).toBeDefined();
  change();
  expect(s.releasedBy).toBe(h);
  g.heroes[0].cooldown=30;
  for(let i=0;i<180;i++) g.step();
  expect(h.damage).toBeGreaterThan(0);
  expect(g.heroes[0].damage).toBe(0);
});

it('再登場で復活や踏みとどまりの回数を戻さない',()=>{
  const {game:g,stage,change}=setup();
  g.heroes[0].fx.prayed=true; g.heroes[0].fx.endured=true;
  change(); change(1,stage.party[0]);
  expect(g.heroes[1].fx.prayed).toBe(true);
  expect(g.heroes[1].fx.endured).toBe(true);
});

it('交代の入力を記録し、再出撃の戦績と出場時間を同じ英雄にまとめる',()=>{
  const {game:g,stage,change}=setup();
  const advance=(n:number)=>{for(let i=0;i<n;i++)g.step();};
  advance(240); change(); advance(180); change(0,stage.party[0]); advance(360);
  const replay=replayValley(JSON.parse(JSON.stringify(g.record())));
  for(const b of [g,replay]) b.state='won';
  const r=valleyResult(g), copy=valleyResult(replay);
  expect(copy.tanks).toEqual(r.tanks);
  expect(copy.valley).toEqual(r.valley);
  expect(r.tanks.map(t=>t.defId)).toEqual(['storm','guardian','medic','shino']);
  expect(r.tanks.every(t=>t.alive)).toBe(true);
  expect(r.valley.participation!.reduce((s,t)=>s+t,0)).toBeCloseTo(3);
  expect(r.valley.participation![3]).toBeCloseTo(180/780);
  expect(r.tanks[0].stats.damageDealt).toBe(g.heroes[0].damage+g.relieved[0].hero.damage);
  expect(r.tanks[3].stats.damageDealt).toBe(g.relieved[1].hero.damage);
});

it('戦闘中の装備・強化でHP割合と行動を維持し、戦闘不能の仲間も復帰させない',()=>{
  const {game:g,next}=setup();
  const h=g.heroes[0], prev=h.def;
  h.hp=Math.floor(h.maxHp*.6); h.damage=77; h.cooldown=.3; h.fx.prayed=true;
  const def={...prev,hp:prev.hp*2,power:prev.power+30};
  const before=h.hp;
  g.input({kind:'develop',index:0,hero:next});
  expect(h.def).toBe(prev);
  g.input({kind:'develop',index:0,hero:def});
  expect(g.heroes[0]).toBe(h);
  expect(h.hp).toBe(before*2);
  expect(h.maxHp).toBe(def.hp);
  expect(h.damage).toBe(77);
  expect(h.cooldown).toBe(.3);
  expect(h.fx.prayed).toBe(true);
  expect(g.relieved).toHaveLength(0);
  h.hp=0;
  g.input({kind:'develop',index:0,hero:prev});
  expect(h.hp).toBe(0);
  expect(h.maxHp).toBe(prev.hp);
});

it('交代直後に変更した装備と強化は同じ入力で再現し、最初の英雄と育成状況は書き換えない',()=>{
  const {game:g,stage,change,next}=setup();
  const start=JSON.stringify(stage.party);
  change();
  for(let i=0;i<60;i++)g.step();
  const def={...next,power:next.power+80,hp:next.hp+180};
  g.input({kind:'develop',index:0,hero:def});
  for(let i=0;i<270;i++)g.step();
  const replay=replayValley(JSON.parse(JSON.stringify(g.record())));
  expect(JSON.stringify(stage.party)).toBe(start);
  expect(replay.heroes[0].def.power).toBe(def.power);
  expect(replay.heroes[0].maxHp).toBe(def.hp);
  expect(replay.heroes[0].hp).toBe(g.heroes[0].hp);
  expect(replay.heroes[0].damage).toBe(g.heroes[0].damage);
});
