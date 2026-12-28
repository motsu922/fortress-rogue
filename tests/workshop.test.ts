import { describe, expect, it } from 'vitest';
import { FIXED_DT } from '../src/data/balance';
import { ScrollBattle } from '../src/core/scrollBattle';
import { replayValley } from '../src/core/valleyReplay';
import { HERO_LIST, TANK_LIST } from '../src/data/tanks';
import { DISHES, JEWELS, lifeBonus, MEAL_BATTLES, REGEN_SECONDS, type LifeBuff } from '../src/data/workshop';
import { addUnit, assignHero, newSave, sanitizeSave } from '../src/meta/collection';
import { decodeBackup, encodeBackup } from '../src/meta/cloudSave';
import { poolOf } from '../src/meta/gacha';
import { newRun } from '../src/meta/expedition';
import { duelStage } from '../src/meta/duel';
import { freshLife } from '../src/meta/life';
import { xpForLevel } from '../src/meta/progression';
import { makeValleyStage, valleyHero } from '../src/meta/valleyStory';
import { eventValleyStage, expeditionHero } from '../src/meta/valleyModes';
import { eatDish, equipJewel, exchangeHarvest, finishMealBattle, lifeBuff, makeProduct, mastery } from '../src/meta/workshop';

function setup() {
  const save=newSave();
  const w=(save.life=freshLife()).workshop;
  w.fish=6; w.ore=7;
  return {save,w,uid:save.units[0].uid};
}

describe('料理と宝石加工',()=>{
  it('新規でも2人に頼める。すべてのレシピで使った分だけ減り、二重に交換できない',()=>{
    const {save,w}=setup();
    for(const item of [...DISHES,...JEWELS]) expect(makeProduct(save,item)).toBe(1);
    expect(w).toMatchObject({fish:0,ore:0});
    expect(makeProduct(save,'soup')).toBe(0);
    expect(exchangeHarvest(save,'mining',1)).toBe(false);
    w.fish=4; w.ore=2;
    expect(exchangeHarvest(save,'fishing',-1)).toBe(false);
    expect(exchangeHarvest(save,'fishing',4)).toBe(true);
    expect(exchangeHarvest(save,'mining',2)).toBe(true);
    expect(save.materials).toMatchObject({book_s:4,stone:2});
  });
  it('食事効果は1種類。完成させただけでは効かず、食べてから3戦だけ持続',()=>{
    const {save,w,uid}=setup();
    expect(eatDish(save,'grill')).toBe(false);
    makeProduct(save,'grill');makeProduct(save,'grill');makeProduct(save,'soup');
    expect(lifeBuff(save,uid)).toBeUndefined();
    expect(eatDish(save,'grill')).toBe(true);
    expect(eatDish(save,'grill')).toBe(false);
    expect(w.items.grill).toBe(1);
    finishMealBattle(save);
    expect(w.meal?.left).toBe(2);
    expect(eatDish(save,'soup')).toBe(true);
    for(let i=MEAL_BATTLES;i>0;i--) {
      expect(w.meal?.left).toBe(i);
      finishMealBattle(save);
    }
    expect(w.meal).toBeUndefined();
  });
  it('装備は本人に1個。交代、再起動、着け替えでも消えず、複製できない',()=>{
    const {save,uid}=setup();
    const a=addUnit(save,'shino');
    makeProduct(save,'ruby');makeProduct(save,'sapphire');
    expect(equipJewel(save,'unknown','ruby')).toBe(false);
    expect(equipJewel(save,uid,'ruby')).toBe(true);
    expect(equipJewel(save,a.uid,'ruby')).toBe(false);
    assignHero(save,a.uid,0);
    const next=decodeBackup(encodeBackup(save));
    expect(lifeBuff(next,a.uid)).toBeUndefined();
    expect(lifeBuff(next,uid)?.jewel).toBe('ruby');
    expect(equipJewel(next,uid,'sapphire')).toBe(true);
    expect(equipJewel(next,uid,null)).toBe(true);
    expect(equipJewel(next,uid,null)).toBe(false);
    expect(next.life?.workshop.items).toMatchObject({ruby:1,sapphire:1});
  });
  it('生活専任の2人は召喚・編成・ライバルから外れ、育成済みなら腕前と大成功の進みが増す',()=>{
    const s=newSave(),w=(s.life=freshLife()).workshop;
    const before=mastery(s,'cooking');
    for(const id of ['vulcan_titan','porter'] as const) {
      expect([...HERO_LIST,...TANK_LIST,...poolOf('tank')].some(t=>t.id===id)).toBe(false);
      const u=addUnit(s,id);
      expect(assignHero(s,u.uid,0)).toBe(false);
      expect(s.units).not.toContain(u);
      u.xp=xpForLevel(25);u.stars=7;u.skills={normal:3,passive:3};
    }
    expect(mastery(s,'cooking').gain).toBeGreaterThan(before.gain);
    expect(mastery(s,'cutting').inherited).toBeGreaterThan(25);
    w.fish=3;w.trades.cooking.bonus=99;
    expect(makeProduct(s,'grill')).toBe(2);
    expect(w.items.grill).toBe(2);
    expect(w.fish).toBe(2);
    expect(w.trades.cooking.made).toBe(1);
    expect(w.trades.cutting.made).toBe(0);
  });
  it('旧クラウドの編成・訓練・採集・遠征を移し、装備と収穫、元の育成値を保つ',()=>{
    const s=newSave();
    const old=[{tank:'porter' as const,uid:'g',stars:7,xp:xpForLevel(20),skills:{normal:4}},
      {tank:'vulcan_titan' as const,uid:'t',stars:6,xp:xpForLevel(18),skills:{passive:2}}];
    s.units.push(...old);
    s.team[0]={...s.team[0],tank:'porter',unit:'g'};
    s.run=newRun(52,s.team.map(t=>({tankId:t.tank,unitUid:t.unit,pilotId:t.pilot})));
    s.run.party[0].hp=.5;
    s.training={slots:['t'],heroes:[{uid:'t',seed:1,updatedAt:1,fraction:0,waitMs:1000000}]};
    s.life=freshLife();
    s.life.fishing={uid:'u1',stock:0,progress:0,stamp:1};
    s.life.mining={uid:'t',stock:2,progress:0,stamp:1};
    const moved=decodeBackup(encodeBackup(s),1+31*60_000);
    expect(moved.life?.fishing).toMatchObject({uid:null,stock:1});
    expect(moved.life?.mining).toMatchObject({uid:null,stock:3});
    expect(moved.training?.slots).not.toContain('t');
    expect(moved.units).toHaveLength(3);
    expect(moved.artisans?.[0]).toMatchObject(old[0]);
    expect(moved.artisans?.[1].xp).toBeGreaterThanOrEqual(old[1].xp);
    expect(moved.team[0]).toMatchObject({gear:'g1',tank:'storm'});
    expect(moved.run?.party[0]).toMatchObject({tankId:'storm',hp:.5});
    const reread=decodeBackup(encodeBackup(moved));
    expect(reread.artisans).toEqual(moved.artisans);
    expect(mastery(reread,'cutting')).toEqual(mastery(moved,'cutting'));
  });
  it('破損した在庫・重複装備・無効な料理を復旧する',()=>{
    const {save,w,uid}=setup();
    w.ore=-1;
    w.sockets=[{uid,jewel:'ruby'},{uid,jewel:'topaz'},{uid:'bad',jewel:'ruby'}];
    const next=sanitizeSave({...save,life:{...save.life,workshop:{...w,meal:{dish:'other',left:4}}}});
    expect(next.life?.workshop.sockets).toHaveLength(1);
    expect(next.life?.workshop.ore).toBe(0);
    expect(next.life?.workshop.meal).toBeUndefined();
  });
});

function fight() {
  const s=newSave();
  const stage=makeValleyStage(s,'1-1',778);
  stage.roster=s.units.map(u=>u.tank);
  const g=new ScrollBattle(true,stage);
  g.input({kind:'energy'});
  return g;
}
function apply(game:ScrollBattle,buff:LifeBuff) {
  game.input({kind:'life',buffs:[buff,{dish:buff.dish},{dish:buff.dish}]});
}

describe('生活の戦闘反映',()=>{
  it('同じ種・同じ一撃で食事と宝石の補正を確認。付け直しても加算し続けない',()=>{
    const hit=(buff:LifeBuff)=>{
      const g=fight(), h=g.heroes[0], e=g.enemies[0];
      e.hp=e.maxHp=100000;
      apply(g,buff);apply(g,buff);
      g.strike(e,h,1000);
      return e.maxHp-e.hp;
    };
    expect(hit({dish:'grill',jewel:'ruby'})/hit({})).toBeCloseTo(1.14,2);
    expect(lifeBonus({jewel:'topaz'},'crit')).toBe(.08);
    const loss=(buff:LifeBuff)=>{
      const g=fight(),h=g.heroes[0];
      h.x=2000;apply(g,buff);
      g.powers.damage([h],300);
      return h.maxHp-h.hp;
    };
    expect(loss({dish:'stew',jewel:'sapphire'})/loss({})).toBeCloseTo(.8,2);
  });
  it('発動中の技・HPを変えず、6秒で生存中の仲間だけが回復する',()=>{
    const g=fight(),h=g.heroes[0];
    g.energy=10;
    expect(g.powers.cast(h,1,g.enemies[0])).toBe(true);
    const charge=h.charge,kit=h.def.kit;
    h.hp-=80;
    const hp=h.hp;
    g.heroes[1].hp=0;
    apply(g,{dish:'soup',jewel:'ruby'});
    expect(h.hp).toBe(hp);expect(h.charge).toBe(charge);expect(h.def.kit).toBe(kit);
    expect(g.heroes[1].def.life?.jewel).toBeUndefined();
    expect(g.stage?.party[0].life).toBeUndefined();
    for(let i=1;i<Math.round(REGEN_SECONDS/FIXED_DT);i++) g.powers.tick();
    expect(h.hp).toBe(hp);
    g.powers.tick();
    expect(h.hp).toBe(hp+Math.round(h.maxHp*.03));
    expect(g.heroes[1].hp).toBe(0);
  });
  it('途中で食べて装備を付け替えた戦闘も同じ入力で再現できる',()=>{
    const g=fight();
    for(let i=0;i<650;i++) {
      if(i===40) apply(g,{dish:'grill',jewel:'ruby'});
      if(i===300) apply(g,{dish:'grill',jewel:'sapphire'});
      g.step();g.events.length=0;
    }
    const snapshot=(v:ScrollBattle)=>v.heroes.map(h=>[h.hp,h.damage,h.def.life]);
    const replay=replayValley(g.record()!);
    expect(snapshot(replay)).toEqual(snapshot(g));
  });
  it('遠征・イベント・連戦に持ち越し、対戦には持ち込めない',()=>{
    const {save,uid}=setup();
    makeProduct(save,'stew');eatDish(save,'stew');
    makeProduct(save,'topaz');equipJewel(save,uid,'topaz');
    const run=newRun(1,save.team.map(s=>({tankId:s.tank,pilotId:s.pilot,unitUid:s.unit})));
    const buffs={dish:'stew',jewel:'topaz'};
    expect(expeditionHero(save,run,0).life).toEqual(buffs);
    expect(eventValleyStage(save,1,[],1,'試験').party[0].life).toEqual(buffs);
    expect(makeValleyStage(save,'1-2',1).party[0].life).toEqual(buffs);
    const hero=valleyHero(save,save.team[0]);
    const duel=duelStage([hero],[hero],1,'対戦');
    expect(duel.party[0].life).toBeUndefined();
    expect(duel.rivals?.[0].life).toBeUndefined();
    expect(hero.life).toEqual(buffs);
  });
});
