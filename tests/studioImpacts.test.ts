import { expect, it } from 'vitest';
import { StudioImpacts } from '../src/scroll/studioImpacts';
import trails from '../src/scroll/impactTrails.json';
import { ScrollBattle, type ScrollEvent } from '../src/core/scrollBattle';
import { newSave } from '../src/meta/collection';
import { makeValleyStage } from '../src/meta/valleyStory';

const hit=(x:number):ScrollEvent=>({x,z:0,n:120,kind:'holy',heroArt:'shield',color:'#9abcff',technique:'bulwark'});

it('コンパイル後の軌跡は有限で、粒子の開始・終了と7点の補間データが揃う',()=>{
  expect(Object.keys(trails)).toHaveLength(11);
  for(const [key,paths] of Object.entries(trails)) for(const path of paths) {
    expect(path.every(Number.isFinite)).toBe(true);
    if(['prisms','stars','rays','embers'].includes(key)) {
      expect(path).toHaveLength(30);
      expect(path[0]).toBeLessThan(path[1]);
      expect(path[1]).toBeLessThanOrEqual(24);
    } else {
      expect(path.length%4).toBe(0);
      expect(path.length).toBeGreaterThanOrEqual(8);
    }
  }
});

it('密集時に近い演出をまとめ、低負荷と視差軽減にも従う',()=>{
  const events=[hit(0),hit(10),hit(30)];
  const fx=new StudioImpacts(false);
  fx.receive(events);
  expect(fx.active).toBe(1);
  const many=Array.from({length:10},(_,i)=>hit(i*200));
  fx.receive(many);expect(fx.active).toBe(5);
  fx.reset();fx.light=true;fx.receive(many);expect(fx.active).toBe(2);
  const reduce=new StudioImpacts(true);reduce.receive(events);expect(reduce.active).toBe(0);
});

it('発射だけでは着弾を出さず、通常攻撃を除き命中した技の情報とダメージが一致する',()=>{
  const g=new ScrollBattle(true,makeValleyStage(newSave(),'1-1',775));
  g.input({kind:'energy'});
  const h=g.heroes[0],e=g.enemies[0],moves=h.def.kit!.moves;
  const fx=new StudioImpacts(false);
  e.stats={...e.stats,armor:undefined}; e.hp=e.maxHp=10000; e.awake=true;
  fx.receive([{kind:'launch',heroArt:'fan',n:.2,x:e.x,z:0,color:'#ffe565'}]);
  g.strike(e,h,25,false,undefined,moves[0]);
  fx.receive(g.events);expect(fx.active).toBe(0);
  g.events.length=0;
  g.strike(e,h,120,true,undefined,moves[1]);
  const evt=g.events.find(v=>v.damage?.impact);
  expect(evt?.damage?.impact).toEqual({art:moves[1].art,color:moves[1].color,technique:moves[1].w.id});
  expect(evt!.n).toBeGreaterThan(0);
  fx.receive(g.events);expect(fx.active).toBe(1);
});
