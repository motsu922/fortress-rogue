import { hashSeed, Rng } from '../core/rng';
import { heroPower } from './arena';
import { unitLevel } from './progression';
import { STORY_STAGES } from '../data/story';
import { AREAS, RAID_CHANCE, RAID_SPREAD, LIFE, WORKS, type Work } from '../data/life';
import { emptyWorkshop, sanitizeWorkshop, type Workshop } from './workshop';
import type { HeroUnit, SaveData } from './collection';

export type Raid = { at:number; area:number; power:number; enemy:number };
type Site = { uid:string|null; stamp:number; progress:number; stock:number;
  area?:number; power?:number; seed?:number; raid?:Raid };
type Worker = { uid:string } & Record<Work,number>;
export type LifeState = Record<Work,Site> & { workers:Worker[]; workshop:Workshop };
const site = ():Site=>({uid:null,stamp:0,progress:0,stock:0});
export const freshLife=():LifeState=>({fishing:site(),mining:site(),farming:site(),workers:[],workshop:emptyWorkshop()});
const cap=(v:unknown,max:number)=>typeof v==='number' && Number.isFinite(v)?Math.min(max,Math.max(0,Math.floor(v))):0;
const valid=(ms:number)=>Number.isSafeInteger(ms) && ms>=0;
// 各レベルの所要ミリ秒の最小公倍数を100%にする。交代や途中受取で1ミリ秒ずつ遅れない。
function gcd(a:number,b:number):number { return b===0?a:gcd(b,a%b); }
export const WORK_SCALE=LIFE.minutes.reduce<number>((a,m)=>a/gcd(a,m*60000)*(m*60000),1);
const maxXp=(LIFE.minutes.length-1)*LIFE.levelEvery;
type Party=Pick<SaveData,'units'|'team'|'story'>;

export const workPower=(u:HeroUnit)=>heroPower({tankId:u.tank,level:unitLevel(u),stars:u.stars});
export function areaOpen(save:Pick<SaveData,'story'>,area:number) {
  if(!Number.isSafeInteger(area) || area<0 || area>=AREAS.length) return false;
  if(area===0) return true;
  const stage=AREAS[area]?.stage, stars=save.story?.stars;
  if(!stage || !stars) return false;
  const from=STORY_STAGES.findIndex(s=>s.id===stage);
  return from>=0 && STORY_STAGES.some((s,i)=>i>=from && stars[s.id]>0);
}
function resetArea(s:Site) { delete s.area; delete s.power; }
const speed=(s:Site)=>AREAS[s.area??0].speed;

const reserve=(save:Party,uid:string)=>save.units.some(u=>u.uid===uid) && !save.team.some(t=>t.unit===uid);

/** 古いセーブには追加しない。重複・未所持・出撃中の担当だけ外し、受取前の成果は残す。 */
export function sanitizeLife(raw:unknown,save:Party):LifeState|undefined {
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) return;
  const out=freshLife(), v=raw as Partial<LifeState>;
  out.workshop=sanitizeWorkshop(v.workshop,save);
  if(Array.isArray(v.workers)) for(const w of v.workers) {
    if(!w || !save.units.some(u=>u.uid===w.uid) || out.workers.some(u=>u.uid===w.uid)) continue;
    out.workers.push({uid:w.uid,fishing:cap(w.fishing,maxXp),mining:cap(w.mining,maxXp),farming:cap(w.farming,maxXp)});
  }
  for(const key of WORKS) {
    const item=v[key],s=out[key];
    if(!item || typeof item!=='object') continue;
    s.stock=cap(item.stock,LIFE.storage);
    s.progress=s.stock===LIFE.storage ? 0 : cap(item.progress,WORK_SCALE-1);
    if(item.seed!==undefined && valid(item.seed)) s.seed=item.seed>>>0;
    const r=item.raid;
    if(r && item.uid && valid(r.at) && r.at<=item.stamp && r.area>0 && areaOpen(save,r.area) &&
       valid(r.power) && valid(r.enemy) && r.enemy<=AREAS[r.area].power+RAID_SPREAD) {
      s.raid={at:r.at,area:r.area,power:r.power,enemy:r.enemy};
    }
    if(item.uid===null && valid(item.stamp)) s.stamp=item.stamp;
    if(item.uid && valid(item.stamp) && reserve(save,item.uid) && !WORKS.some(k=>out[k].uid===item.uid)) {
      s.uid=item.uid; s.stamp=item.stamp;
      if(item.area && areaOpen(save,item.area)) {
        const u=save.units.find(h=>h.uid===item.uid)!;
        const power=Math.min(workPower(u),cap(item.power,999));
        if(power>=AREAS[item.area].power) {s.area=item.area;s.power=power;}
      }
    }
  }
  return out;
}

export function workLevel(state:LifeState,key:Work,uid:string) {
  const xp=state.workers.find(w=>w.uid===uid)?.[key]??0;
  return 1+Math.min(LIFE.minutes.length-1,Math.floor(xp/LIFE.levelEvery));
}
export function workMs(state:LifeState,key:Work,uid:string) {
  return LIFE.minutes[workLevel(state,key,uid)-1]*60000;
}
export function nextWorkMs(state:LifeState,key:Work) {
  const s=state[key];
  return s.uid && s.stock<LIFE.storage ? Math.ceil((WORK_SCALE-s.progress)/(speed(s)*(WORK_SCALE/workMs(state,key,s.uid)))) : 0;
}

/** 収穫ごとに1回だけ判定。表示や再読込、行き先の変更では乱数を進めない。 */
function repelled(s:Site,key:Work,at:number) {
  if(!s.area) return true;
  const rng=new Rng(s.seed??hashSeed(key+':'+s.uid+':'+at));
  const raid=rng.next()<RAID_CHANCE;
  const enemy=AREAS[s.area].power+rng.int(-2,RAID_SPREAD);
  s.seed=rng.state;
  if(!raid) return true;
  const power=s.power??0;
  s.raid={at,area:s.area,enemy,power};
  if(power>=enemy) return true;
  resetArea(s);
  return false;
}

/** 進み具合は場所ごとに割合で保管。担当変更で時短率が変わっても、端数を失わない。 */
function settle(state:LifeState,key:Work,now:number) {
  const s=state[key];
  if(!s.uid || now<=s.stamp) return;
  let elapsed=now-s.stamp;
  s.stamp=now;
  let worker=state.workers.find(w=>w.uid===s.uid);
  if(!worker) { worker={uid:s.uid,fishing:0,mining:0,farming:0};state.workers.push(worker); }
  // 保管上限と、負けて初級へ戻る1回まで。満杯以降の経過分は貯め込まない。
  while(s.stock<LIFE.storage) {
    const need=nextWorkMs(state,key);
    if(elapsed<need) {
      s.progress+=elapsed*(speed(s)*(WORK_SCALE/workMs(state,key,s.uid)));
      break;
    }
    elapsed-=need;
    s.progress=0;
    if(!repelled(s,key,now-elapsed)) continue;
    s.stock++;
    worker[key]=Math.min(maxXp,worker[key]+1);
  }
}

/** 旧版で仕事中の専任者は移行時刻まで精算し、倉庫と端数を残す。 */
export function endOldWork(state:LifeState,uid:string,now:number) {
  for(const k of WORKS) if(state[k].uid===uid) {
    if(valid(now)) settle(state,k,now);
    state[k].uid=null;resetArea(state[k]);delete state[k].raid;
  }
}

/** 表示時は写しだけを進める。セーブは担当変更、交代、受け取りのときだけ。 */
export function inspectLife(save:SaveData,now:number) {
  const state=sanitizeLife(save.life,save)??freshLife();
  if(valid(now)) for(const k of WORKS) settle(state,k,now);
  return state;
}

export function assignWork(save:SaveData,key:Work,uid:string|null,now:number) {
  if(!valid(now) || (save.life?.[key].uid??null)===uid) return false;
  if(uid!==null && (!reserve(save,uid) || WORKS.some(k=>save.life?.[k].uid===uid))) return false;
  const state=save.life??=freshLife(),s=state[key];
  settle(state,key,now);
  s.uid=uid;s.stamp=Math.max(s.stamp,now);
  delete s.raid;
  const power=uid?workPower(save.units.find(u=>u.uid===uid)!):0;
  if(s.area && power>=AREAS[s.area].power) s.power=power;
  else resetArea(s);
  return true;
}

/** 移動前の分は旧エリアで確定。強さは入場時に固定する。 */
export function travelTo(save:SaveData,key:Work,area:number,now:number) {
  const state=save.life,s=state?.[key],u=save.units.find(h=>h.uid===s?.uid);
  if(!state || !s || !u || !valid(now) || now<s.stamp || !areaOpen(save,area) ||
    !reserve(save,u.uid) || workPower(u)<AREAS[area].power) return false;
  settle(state,key,now);
  if(!area) resetArea(s);
  else {s.area=area;s.power=workPower(u);s.seed??=hashSeed(key+':'+u.uid+':'+now);}
  delete s.raid;
  return true;
}

export function recallWorker(save:SaveData,uid:string,now:number) {
  const k=WORKS.find(key=>save.life?.[key].uid===uid);
  return !!k && assignWork(save,k,null,now);
}

/** 魚・鉱石・野菜を保管。再読込・再受取でも同じ分を二度渡さない。 */
export function collectWork(save:SaveData,key:Work,now:number) {
  if(!save.life || !valid(now)) return 0;
  const state=save.life,s=state[key];
  settle(state,key,now);
  const n=s.stock;
  if(!n) return 0;
  const item=LIFE[key].item;
  const total=state.workshop[item]+n;
  if(!Number.isSafeInteger(total)) return 0;
  state.workshop[item]=total;
  delete s.raid;
  s.stock=0;
  return n;
}
