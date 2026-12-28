import { LIFE, type Work } from '../data/life';
import { awakening, skillPointsSpent, unitLevel } from './progression';
import { ARTISANS, MASTERY, type Trade, DISHES, JEWELS, MEAL_BATTLES, RECIPES, isDish, type Dish, type Jewel, type LifeBuff, type Product } from '../data/workshop';
import type { SaveData } from './collection';

export interface Workshop {
  trades:Record<Trade,{made:number; bonus:number}>;
  fish:number;
  ore:number;
  vegetables:number;
  items:Record<Product,number>;
  meal?:{dish:Dish; left:number};
  // 装備中の宝石は items から除く。控えに戻っても本人が装備したまま。
  sockets:{uid:string; jewel:Jewel}[];
}
export const emptyWorkshop=():Workshop=>({
  trades:{cooking:{made:0,bonus:0},cutting:{made:0,bonus:0}},
  fish:0,ore:0,vegetables:0,items:{grill:0,stew:0,soup:0,ruby:0,sapphire:0,topaz:0},sockets:[]
});
const count=(n:unknown)=>typeof n==='number' && Number.isSafeInteger(n) && n>0?n:0;
export function sanitizeWorkshop(raw:unknown,save:Pick<SaveData,'units'>) {
  const w=emptyWorkshop();
  if(!raw || typeof raw!=='object') return w;
  const r=raw as Partial<Workshop>;
  for(const key of ['cooking','cutting'] as const) {
    const t=r.trades?.[key];
    w.trades[key]={made:count(t?.made),bonus:Math.min(99,count(t?.bonus))};
  }
  w.fish=count(r.fish); w.ore=count(r.ore); w.vegetables=count(r.vegetables);
  for(const id of [...DISHES,...JEWELS]) w.items[id]=count(r.items?.[id]);
  if(r.meal && DISHES.includes(r.meal.dish) && count(r.meal.left))
    w.meal={dish:r.meal.dish,left:Math.min(r.meal.left,MEAL_BATTLES)};
  if(Array.isArray(r.sockets)) for(const s of r.sockets) {
    if(!s || !JEWELS.includes(s.jewel) || !save.units.some(u=>u.uid===s.uid) || w.sockets.some(x=>x.uid===s.uid)) continue;
    w.sockets.push({uid:s.uid,jewel:s.jewel});
  }
  return w;
}

/** 旧キャラの努力は参照するだけ。再読込やクラウド復帰で二重に加算しない。 */
export function mastery(save:SaveData,key:Trade) {
  const tank=ARTISANS[key];
  const u=save.artisans?.find(h=>h.tank===tank);
  const trainee=u && save.training?.heroes.find(h=>h.uid===u.uid);
  const jobs=u && save.life?.workers.find(h=>h.uid===u.uid);
  const inherited=(u?unitLevel(u)+awakening(u)*3+skillPointsSpent(u):0)
    +(trainee?.insight?MASTERY.step:0)+(save.souls?.[tank]??0)+(jobs?jobs.fishing+jobs.mining:0);
  const trade=save.life?.workshop.trades[key];
  const points=inherited+(trade?.made??0);
  const level=Math.min(MASTERY.max,1+Math.floor(points/MASTERY.step));
  const gain=MASTERY.base+(level-1)*MASTERY.perLevel;
  return {level,inherited,next:level===MASTERY.max?0:MASTERY.step-points%MASTERY.step,gain,bonus:trade?.bonus??0};
}

export function makeProduct(save:SaveData,id:Product,vegetables=false) {
  if(vegetables && id!=='soup') return 0;
  const w=save.life?.workshop, key=vegetables?'vegetables':isDish(id)?'fish':'ore';
  if(!w || !Object.hasOwn(RECIPES,id) || w[key]<RECIPES[id].cost) return 0;
  const kind=isDish(id)?'cooking':'cutting',trade=w.trades[kind];
  const bonus=trade.bonus+mastery(save,kind).gain;
  const n=bonus>=100?2:1;
  if(!Number.isSafeInteger(w.items[id]+n)) return 0;
  w[key]-=RECIPES[id].cost;
  w.items[id]+=n;
  trade.made++;trade.bonus=bonus%100;
  return n;
}

/** 以前の自動交換は手動で選べる。加工に使った素材を重複して受け取れない。 */
export function exchangeHarvest(save:SaveData,job:Exclude<Work,'farming'>,n:number) {
  const w=save.life?.workshop, key=LIFE[job].item;
  if(!w || !count(n) || w[key]<n) return false;
  const material=LIFE[job].material;
  w[key]-=n;
  save.materials[material]=(save.materials[material]??0)+n;
  return true;
}

export function eatDish(save:SaveData,dish:Dish) {
  const w=save.life?.workshop;
  if(!w || !DISHES.includes(dish) || !w.items[dish] || w.meal?.dish===dish) return false;
  w.items[dish]--;
  w.meal={dish,left:MEAL_BATTLES};
  return true;
}

/** 勝敗が確定した冒険だけを数える。中断・再挑戦の準備・対戦では呼ばない。 */
export function finishMealBattle(save:SaveData) {
  const w=save.life?.workshop;
  if(w?.meal && --w.meal.left<=0) delete w.meal;
}

export function equipJewel(save:SaveData,uid:string,jewel:Jewel|null) {
  const w=save.life?.workshop;
  if(!w || !save.units.some(u=>u.uid===uid) || (jewel!==null && (!JEWELS.includes(jewel) || !w.items[jewel]))) return false;
  const old=w.sockets.find(s=>s.uid===uid);
  if((old?.jewel??null)===jewel) return false;
  if(old) {
    w.items[old.jewel]++;
    w.sockets=w.sockets.filter(s=>s!==old);
  }
  if(jewel) {
    w.items[jewel]--;
    w.sockets.push({uid,jewel});
  }
  return true;
}

export function lifeBuff(save:SaveData,uid:string|undefined):LifeBuff|undefined {
  const w=save.life?.workshop;
  const dish=w?.meal?.dish, jewel=w?.sockets.find(s=>s.uid===uid)?.jewel;
  return dish || jewel ? {dish,jewel} : undefined;
}
