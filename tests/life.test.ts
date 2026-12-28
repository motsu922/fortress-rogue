import { describe, expect, it } from 'vitest';
import { addUnit, assignHero, newSave, sanitizeSave } from '../src/meta/collection';
import { assignWork, collectWork, freshLife, inspectLife, nextWorkMs, recallWorker, WORK_SCALE, workLevel } from '../src/meta/life';
import { LIFE } from '../src/data/life';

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
    s.life.workers=[{uid:a,fishing:-1,mining:1e10},{uid:a,fishing:10,mining:10}];
    s.life.fishing={uid:a,stamp:start,stock:-1,progress:0};
    s.life.mining={uid:a,stamp:start,stock:99,progress:WORK_SCALE+1};
    const next=sanitizeSave(s);
    expect(next.life?.workers).toEqual([{uid:a,fishing:0,mining:32}]);
    expect(next.life?.mining).toMatchObject({uid:null,stock:LIFE.storage,progress:0});
    expect(collectWork(next,'fishing',after(-60))).toBe(0);
    expect(collectWork(next,'fishing',after(29))).toBe(0);
    expect(inspectLife(next,after(30)).fishing.stock).toBe(1);
    s.life.fishing.uid=s.units[0].uid;
    expect(sanitizeSave(s).life?.fishing.uid).toBeNull();
  });
});
