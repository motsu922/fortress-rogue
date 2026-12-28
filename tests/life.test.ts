import { describe, expect, it } from 'vitest';
import { addUnit, assignHero, newSave, sanitizeSave } from '../src/meta/collection';
import { areaOpen, travelTo, workPower, assignWork, collectWork, freshLife, inspectLife, nextWorkMs, recallWorker, WORK_SCALE, workLevel } from '../src/meta/life';
import { AREAS, LIFE, WORKS } from '../src/data/life';

import { makeProduct, eatDish } from '../src/meta/workshop';

const minute=60_000;
const start=1_800_000_000_000;
const after=(min:number)=>start+min*minute;
function party() {
  const s=newSave();
  const a=addUnit(s,'shino').uid,b=addUnit(s,'glen').uid;
  return {s,a,b};
}

describe('控えの仕事',()=>{
  it('旧データでは空。未所持・出撃中・同じ人の掛け持ちは不可',()=>{
    const {s,a}=party();
    expect(sanitizeSave(s).life).toBeUndefined();
    expect(assignWork(s,'fishing','unknown',start)).toBe(false);
    expect(assignWork(s,'fishing',s.units[0].uid,start)).toBe(false);
    expect(assignWork(s,'fishing',a,start)).toBe(true);
    expect(assignWork(s,'mining',a,after(2))).toBe(false);
    expect(assignWork(s,'fishing',a,after(5))).toBe(false);
    expect(s.life?.fishing.stamp).toBe(start);
  });
  it('放置中の進捗を確認してもデータは変わらず、保存・復帰を挟んでも二重に受け取れない',()=>{
    const {s,a,b}=party();
    assignWork(s,'fishing',a,start);
    assignWork(s,'mining',b,after(20));
    const before=JSON.stringify(s);
    const state=inspectLife(s,after(75));
    expect(state.fishing.stock).toBe(2);
    expect(nextWorkMs(state,'fishing')).toBe(15*minute);
    expect(state.mining.stock).toBe(1);
    expect(JSON.stringify(s)).toBe(before);
    const resumed=sanitizeSave(JSON.parse(before));
    expect(collectWork(resumed,'fishing',after(75))).toBe(2);
    expect(collectWork(resumed,'mining',after(75))).toBe(1);
    const next=sanitizeSave(resumed);
    expect(collectWork(next,'fishing',after(75))).toBe(0);
    expect(next.life?.workshop).toMatchObject({fish:2,ore:1});
    expect(next.materials).toEqual({});
    expect(collectWork(next,'fishing',after(90))).toBe(1);
  });
  it('担当と仕事ごとに上達し、8個目の直後から次の所要時間を短縮する',()=>{
    const {s,a,b}=party();
    assignWork(s,'fishing',a,start);
    const v=inspectLife(s,after(240));
    expect(workLevel(v,'fishing',a)).toBe(2);
    expect(workLevel(v,'mining',a)).toBe(1);
    expect(workLevel(v,'fishing',b)).toBe(1);
    expect(nextWorkMs(v,'fishing')).toBe(27*minute);
    expect(collectWork(s,'fishing',after(267))).toBe(9);
    for(let day=1;day<=4;day++) expect(collectWork(s,'fishing',after(1440*day))).toBe(LIFE.storage);
    expect(workLevel(s.life!,'fishing',a)).toBe(5);
    expect(nextWorkMs(s.life!,'fishing')).toBe(18*minute);
    expect(collectWork(s,'fishing',after(1440*4+17))).toBe(0);
    expect(collectWork(s,'fishing',after(1440*4+18))).toBe(1);
  });
  it('通常編成に入ると作業を止め、収穫済みと進捗を引き継ぐ。失敗時は止めない',()=>{
    const {s,a,b}=party();
    assignWork(s,'mining',a,start);
    expect(assignHero(s,a,22,after(40))).toBe(false);
    expect(s.life?.mining.uid).toBe(a);
    expect(assignHero(s,a,1,after(45))).toBe(true);
    expect(s.life?.mining).toMatchObject({uid:null,stock:1,progress:WORK_SCALE/2});
    expect(recallWorker(s,a,after(46))).toBe(false);
    const next=sanitizeSave(s);
    assignWork(next,'mining',b,after(120));
    expect(collectWork(next,'mining',after(135))).toBe(2);
  });
  it('交代時に未受取の個数・割合を保ち、呼び戻したまま受け取れる',()=>{
    const {s,a,b}=party();
    assignWork(s,'mining',a,start);
    assignWork(s,'mining',b,after(45));
    expect(recallWorker(s,b,after(60))).toBe(true);
    expect(collectWork(s,'mining',after(240))).toBe(2);
    expect(s.life?.workers.map(w=>w.mining)).toEqual([1,1]);
  });
  it('時刻が戻ったら計算を停止。壊れた担当・重複・上限外の保存値を修復',()=>{
    const {s,a}=party();
    s.life=freshLife();
    s.life.workers=[{uid:a,fishing:-1,mining:1e10,farming:-5},{uid:a,fishing:10,mining:10,farming:3}];
    s.life.fishing={uid:a,stamp:start,stock:-1,progress:0};
    s.life.mining={uid:a,stamp:start,stock:99,progress:WORK_SCALE+1};
    const next=sanitizeSave(s);
    expect(next.life?.workers).toEqual([{uid:a,fishing:0,mining:32,farming:0}]);
    expect(next.life?.mining).toMatchObject({uid:null,stock:LIFE.storage,progress:0});
    expect(collectWork(next,'fishing',after(-60))).toBe(0);
    expect(collectWork(next,'fishing',after(29))).toBe(0);
    expect(inspectLife(next,after(30)).fishing.stock).toBe(1);
    s.life.fishing.uid=s.units[0].uid;
    expect(sanitizeSave(s).life?.fishing.uid).toBeNull();
  });
});

describe('生活フィールドの進行と襲撃',()=>{
  it('農園がなかった旧データを引き継いで3人で同時に放置、野菜だけでも料理ができる',()=>{
    const {s,a,b}=party();
    const c=addUnit(s,'setsuna').uid;
    assignWork(s,'fishing',a,start);
    assignWork(s,'mining',b,start);
    const old=JSON.parse(JSON.stringify(s));
    delete old.life.farming;delete old.life.workshop.vegetables;
    const loaded=sanitizeSave(old);
    expect(loaded.life?.farming).toEqual(freshLife().farming);
    expect(assignWork(loaded,'farming',a,start)).toBe(false);
    expect(assignWork(loaded,'farming',c,start)).toBe(true);
    for(const job of WORKS) expect(inspectLife(loaded,after(90))[job].stock).toBe(3);
    expect(collectWork(loaded,'farming',after(90))).toBe(3);
    expect(makeProduct(loaded,'ruby',true)).toBe(0);
    expect(makeProduct(loaded,'soup',true)).toBe(1);
    expect(loaded.life?.workshop).toMatchObject({fish:0,ore:0,vegetables:0});
    expect(eatDish(loaded,'soup')).toBe(true);
    const restored=sanitizeSave(loaded);
    expect(restored.life?.workshop.meal?.dish).toBe('soup');
    expect(collectWork(restored,'farming',after(90))).toBe(0);
    expect(assignHero(restored,c,1,after(105))).toBe(true);
    expect(restored.life?.farming).toMatchObject({uid:null,progress:WORK_SCALE/2});
  });
  it('章末の星で順番に開く。未クリア・未配置・戦力不足なら上位へは移動不可',()=>{
    const {s,a}=party();
    for(const [i,zone] of AREAS.entries()) {
      if(i) s.story={stars:{[zone.stage]:1}};
      expect(AREAS.map((_,j)=>areaOpen(s,j))).toEqual(AREAS.map((_,j)=>j<=i));
    }
    expect(travelTo(s,'fishing',1,start)).toBe(false);
    const weak=addUnit(s,'rookie_guard');
    expect(workPower(weak)).toBeLessThan(10);
    assignWork(s,'fishing',weak.uid,start);
    expect(travelTo(s,'fishing',1,start)).toBe(false);
    assignWork(s,'fishing',a,start);
    s.story={stars:{'1-5':3}};
    expect(travelTo(s,'fishing',1,start)).toBe(false);
    s.story={stars:{'1-6':1}};
    expect(travelTo(s,'fishing',1,after(15))).toBe(true);
    expect(nextWorkMs(s.life!,'fishing')).toBe(450000);
    const lost=sanitizeSave({...s,story:{stars:{}}});
    expect(lost.life?.fishing.area).toBeUndefined();
    assignWork(s,'fishing',weak.uid,after(15));
    expect(s.life?.fishing.area).toBeUndefined();
    expect(travelTo(s,'fishing',-1,start)).toBe(false);
  });
  it('襲撃の乱数は画面を開き直しても変わらず、敗北後は在庫を残して初級に戻る',()=>{
    const {s,a}=party();
    s.story={stars:{'1-6':1}};
    assignWork(s,'farming',a,start);
    travelTo(s,'farming',1,after(30));
    const f=s.life!.farming;
    f.seed=9;
    const untouched=JSON.stringify(s);
    const result=inspectLife(s,after(60)).farming;
    expect(result).toMatchObject({stock:1,progress:WORK_SCALE/2,raid:{power:13,enemy:17,at:after(45)}});
    expect(result.area).toBeUndefined();
    expect(inspectLife(sanitizeSave(s),after(60)).farming).toEqual(result);
    expect(JSON.stringify(s)).toBe(untouched);
    expect(collectWork(s,'farming',after(60))).toBe(1);
    expect(collectWork(sanitizeSave(s),'farming',after(75))).toBe(1);
  });
  it('十分な戦力なら同じ魔物を撃退して上位に残る。放置と途中受取で結果が一致',()=>{
    const {s,a}=party();
    s.story={stars:{'9-6':1}};
    s.units.find(u=>u.uid===a)!.stars=6;
    assignWork(s,'mining',a,start);
    travelTo(s,'mining',1,start);
    s.life!.mining.seed=9;
    const first=inspectLife(s,after(15)).mining;
    expect(first).toMatchObject({stock:1,area:1,raid:{power:18,enemy:17}});
    const batch=inspectLife(s,after(90)).mining;
    expect(collectWork(s,'mining',after(15))).toBe(1);
    const next=sanitizeSave(s);
    expect(inspectLife(next,after(90)).mining.raid).toEqual(batch.raid);
    expect(collectWork(next,'mining',after(90))).toBe(5);
    expect(next.life?.mining.seed).toBe(batch.seed);
    expect(next.life?.mining.raid).toBeUndefined();
    expect(next.life?.workshop.ore).toBe(batch.stock);
  });
});
