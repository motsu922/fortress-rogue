import { expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { ScrollBattle } from '../src/core/scrollBattle';
import { normal, pos } from '../src/core/valleyEffects';
import { waitFor } from '../src/core/valleyPowers';
import { replayValley } from '../src/core/valleyReplay';
import { FIXED_DT } from '../src/data/balance';
import { passiveOf } from '../src/data/passives';
import { HERO_LIST, TANKS, type TankId } from '../src/data/tanks';
import { MOVE_RANGE_SCALE } from '../src/data/turns';
import { makeValleyHero } from '../src/data/valleyKit';
import { newSave } from '../src/meta/collection';
import { makeValleyStage } from '../src/meta/valleyStory';

function team(...ids:TankId[]) {
  const save=newSave();
  save.team=ids.map(tank=>({tank,pilot:null}));
  return makeValleyStage(save,'1-1',757);
}

function setup(id:TankId,second:TankId='storm',level=1) {
  const stage=team(id,second,'vulcan');
  const levels=Object.fromEntries(TANKS[id].weapons.map(w=>[w,level]));
  const d=effectiveTankDef(id,undefined,0,0,undefined,level);
  stage.party[0]=makeValleyHero(d,{...levels,passive:level});
  const g=new ScrollBattle(true,stage);
  g.select(0);
  g.heroes.forEach((t,i)=>Object.assign(t,{x:400-i*52,depth:0,skill:i?55:0,cooldown:55,wait:t.wait.map(()=>i?55:0)}));
  g.enemies.forEach((e,i)=>Object.assign(e,{x:510+i*62,z:0,depth:0,hp:9999,maxHp:9999,awake:true,tell:44}));
  const [h,ally]=g.heroes;
  const [e,far]=g.enemies;
  return {g,h,ally,e,far,kit:h.def.kit!,p:g.powers};
}

function advance(g:ScrollBattle,sec:number) {
  for(let i=0;i<Math.round(sec/FIXED_DT);i++) {g.step(); g.events.length=0;}
}

it('ミャオは跳ばずに斬り抜け、元の無敵時間と命中までの間を保つ',()=>{
  const {g,h,e,p}=setup('cat_blades');
  const before=h.x;
  p.basic(h,e);
  expect(h).toMatchObject({grounded:true,z:0,vz:0,evade:.21});
  advance(g,.2);
  expect(h.x).toBe(before);
  expect(h.damage).toBe(0);
  advance(g,.1);
  expect(h.damage).toBeGreaterThan(0);
  expect(h.x).toBeGreaterThan(before);
  expect(h).toMatchObject({grounded:true,z:0,vz:0});
});

it('ジークの衝撃波は回避が終わる時に一度だけ発動する',()=>{
  const {g,h}=setup('storm_dragoon');
  g.input({kind:'evade',index:h.index,x:1,depth:0});
  let waves=0;
  for(let i=0;i<.6/FIXED_DT;i++) {
    g.step();
    for(const f of g.events) if(f.kind==='magic' && f.color==='#75ddff') {
      expect(h.dashTime).toBe(0);
      waves++;
    }
    g.events.length=0;
  }
  expect(waves).toBe(1);
  expect(h).toMatchObject({grounded:true,z:0,vz:0});
});

it('全英雄の育成済みパッシブと本人の技が揃い、開放条件を満たせば全枠を発動できる',()=>{
  let count=0,passives=0;
  for(const d of HERO_LIST) {
    const {g,p,h,e,kit}=setup(d.id,d.id==='storm'?'medic':'storm',5);
    const passive=passiveOf(d,5);
    if(passive) {
      const {moveRange,...bonuses}=passive.bonus;
      if(moveRange) expect(kit.unit.moveRange).toBe(Math.round(moveRange*MOVE_RANGE_SCALE));
      expect(kit.unit,d.id).toMatchObject(bonuses);
      passives++;
    }
    expect(kit.passive,d.id).toEqual(passive?.title);
    expect(kit.moves.map(m=>m.w.id)).toEqual(d.weapons);
    for(const [i,m] of kit.moves.entries()) {
      expect(m.level).toBe(5);
      expect(m.w.mastery).toBeDefined();
      h.fx.wrath=130;
      expect(p.reason(h,i),d.id+' '+m.name).toBe('');
      if(i===0) p.basic(h,e);
      else expect(p.cast(h,i),d.id+' '+m.name).toBe(true);
      expect(waitFor(h,i),m.name).toBe(m.reuse);
      count++;
    }
    advance(g,1.3);
    expect([h.x,h.depth,h.damage,h.hp,...g.enemies.map(e=>e.hp)].every(Number.isFinite),d.id).toBe(true);
  }
  expect([count,passives]).toEqual([119,36]);
});

it('ミントの通常攻撃は間隔を空けた3射。頭に命中してもボスは一撃必殺の対象外',()=>{
  const {h,e,g,p}=setup('storm','medic');
  e.x=770;
  for(const other of g.enemies.slice(1)) other.x=1240;
  p.basic(h,e);
  expect(g.shots.length).toBe(1);
  advance(g,.15);
  expect(g.shots.length).toBe(2);
  advance(g,.12);
  expect(g.shots.length).toBe(3);
  const flight=g.shots[0].flight!;
  const head=pos(e,e.stats.radius*1.6);
  e.boss=true;
  g.links.impact(flight,h,head,e);
  expect(e.hp).toBeGreaterThan(0);
  expect(e.hp).toBeLessThan(e.maxHp);
  e.boss=false;
  g.links.impact(flight,h,head,e);
  expect(e.hp).toBe(0);
});

it('シノは影渡りで一発を防ぎ、強化した一閃の斬撃を遅れて当てる',()=>{
  const {g,h,e,p}=setup('shino');
  expect(p.cast(h,1,pos(e))).toBe(true);
  expect(h.fx.actions).toBe(1);
  h.evade=0;
  p.damage([h],100);
  expect(h.hp).toBe(h.maxHp);
  p.damage([h],100);
  expect(h.hp).toBeLessThan(h.maxHp);
  expect(p.cast(h,2,pos(e))).toBe(true);
  expect(h.fx.actions).toBe(0);
  expect(h.wait[1]).toBeGreaterThan(0);
  expect(h.skill).toBeGreaterThan(0);
  expect(p.cast(h,2)).toBe(false);
  advance(g,.21);
  expect(e.hp).toBe(e.maxHp);
  advance(g,.12);
  expect(e.hp).toBeLessThan(e.maxHp);
});

it.each(['glen','setsuna'] as const)('%s は専用の地面の上だけで変身し、大技と近接攻撃が解放される',id=>{
  const {g,h,e,p,kit}=setup(id,'storm',5);
  expect(kit.moves[1].opening).toBe(0);
  expect(p.cast(h,2)).toBe(false);
  expect(p.cast(h,1,pos(e))).toBe(true);
  expect(h.form).toBe(true);
  expect(normal(h)).toBe(kit.form);
  expect(p.cast(h,2,pos(e))).toBe(true);
  expect(g.events.some(f=>id==='glen'?!!f.cone:f.technique==='blizzard')).toBe(true);
  advance(g,.8);
  expect(e.hp).toBeLessThan(e.maxHp);
  h.x=30;
  p.transform(h);
  expect(h.form).toBe(false);
  expect(normal(h)).toBe(kit.moves[0]);
});

it('フローラの開花は離れた相手にも弱体の数を反映し、印と眠りを残す',()=>{
  const {g,h,e,far,p}=setup('flower_fairy');
  h.hp-=400;
  far.x=980;
  far.fx.sleep=1;far.fx.mark=.3;far.fx.markOwner=2;far.vuln=.2;
  expect(p.cast(h,2)).toBe(true);
  advance(g,.26);
  expect(e.hp).toBe(e.maxHp);
  advance(g,.14);
  expect(e.hp).toBeLessThan(e.maxHp);
  expect(far.hp).toBeLessThan(e.hp);
  expect(far.fx.sleep).toBeGreaterThan(0);
  expect(far.fx.mark).toBe(.3);
  expect(h.healed).toBeGreaterThan(0);
});

it('かばう範囲はパッシブで拡大し、範囲攻撃の肩代わりは1人分だけ',()=>{
  for(const level of [1,5]) {
    const {h,ally,p}=setup('guardian','storm',level);
    ally.x=h.x-TANKS.guardian.intercept!-12;
    p.damage([h,ally],200);
    expect(ally.hurt===0).toBe(level===5);
    expect(h.hurt).toBeGreaterThan(0);
    expect(h.hurt).toBeLessThan(201);
    expect(!!h.fx.cover).toBe(level===5);
  }
});

it('聖域の加護は場を離れても一度だけ致命傷を防ぎ、盾を残す',()=>{
  const {h,ally,p}=setup('seraph_knight');
  expect(p.cast(h,2)).toBe(true);
  ally.x=800;
  p.damage([ally],9999);
  expect(ally.hp).toBe(1);
  expect(ally.fx.barrier).toBeGreaterThan(0);
  ally.hit=0;
  p.damage([ally],9999);
  expect(ally.hp).toBe(0);
});

it('マリオネッタは開幕召喚、ネジは味方の使い魔も整備して延命',()=>{
  const {p,h,ally}=setup('clock_tinker','marionetta');
  expect(p.pets.length).toBe(1);
  const pet=p.pets[0],time=pet.time;
  pet.hp=1;
  expect(p.cast(h,1)).toBe(true);
  expect(pet.hp).toBe(pet.maxHp);
  expect(pet.time).toBeGreaterThan(time);
  expect(ally.fx.barrier).toBeGreaterThan(0);
  ally.skill=0;
  expect(p.cast(ally,2)).toBe(true);
  expect(ally.damage).toBeGreaterThan(0);
  expect(h.fx.petBuff).toBeGreaterThan(1);
});

it('第2・第3スロットの手動入力は別々に記録して再現する',()=>{
  const g=new ScrollBattle(true,team('shino','medic','guardian'));
  g.input({kind:'select',index:0});
  advance(g,6);
  for(const slot of [1,2] as const) {
    g.input({kind:'skill',slot,at:{x:550,z:0,depth:0}});
    advance(g,.6);
  }
  expect(g.hero.skills).toBe(2);
  const replay=replayValley(g.record()!);
  expect(replay.heroes).toEqual(g.heroes);
  expect(replay.enemies).toEqual(g.enemies);
});
