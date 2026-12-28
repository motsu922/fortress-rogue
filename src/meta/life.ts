import { LIFE, WORKS, type Work } from '../data/life';
import { emptyWorkshop, sanitizeWorkshop, type Workshop } from './workshop';
import type { SaveData } from './collection';

type Site = { uid:string|null; stamp:number; progress:number; stock:number };
type Worker = { uid:string; fishing:number; mining:number };
export type LifeState = { fishing:Site; mining:Site; workers:Worker[]; workshop:Workshop };
const site = ():Site=>({uid:null,stamp:0,progress:0,stock:0});
export const freshLife=():LifeState=>({fishing:site(),mining:site(),workers:[],workshop:emptyWorkshop()});
const cap=(v:unknown,max:number)=>typeof v==='number' && Number.isFinite(v)?Math.min(max,Math.max(0,Math.floor(v))):0;
const valid=(ms:number)=>Number.isSafeInteger(ms) && ms>=0;
// 各レベルの所要ミリ秒の最小公倍数を100%にする。交代や途中受取で1ミリ秒ずつ遅れない。
function gcd(a:number,b:number):number { return b===0?a:gcd(b,a%b); }
export const WORK_SCALE=LIFE.minutes.reduce<number>((a,m)=>a/gcd(a,m*60000)*(m*60000),1);
const maxXp=(LIFE.minutes.length-1)*LIFE.levelEvery;
type Party=Pick<SaveData,'units'|'team'>;

const reserve=(save:Party,uid:string)=>save.units.some(u=>u.uid===uid) && !save.team.some(t=>t.unit===uid);

/** 古いセーブには追加しない。重複・未所持・出撃中の担当だけ外し、受取前の成果は残す。 */
export function sanitizeLife(raw:unknown,save:Party):LifeState|undefined {
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) return;
  const out=freshLife(), v=raw as Partial<LifeState>;
  out.workshop=sanitizeWorkshop(v.workshop,save);
  if(Array.isArray(v.workers)) for(const w of v.workers) {
    if(!w || !save.units.some(u=>u.uid===w.uid) || out.workers.some(u=>u.uid===w.uid)) continue;
    out.workers.push({uid:w.uid,fishing:cap(w.fishing,maxXp),mining:cap(w.mining,maxXp)});
  }
  for(const key of WORKS) {
    const item=v[key],s=out[key];
    if(!item || typeof item!=='object') continue;
    s.stock=cap(item.stock,LIFE.storage);
    s.progress=s.stock===LIFE.storage ? 0 : cap(item.progress,WORK_SCALE-1);
    if(item.uid===null && valid(item.stamp)) s.stamp=item.stamp;
    if(item.uid && valid(item.stamp) && reserve(save,item.uid) && !WORKS.some(k=>out[k].uid===item.uid)) {
      s.uid=item.uid; s.stamp=item.stamp;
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
  return s.uid && s.stock<LIFE.storage ? Math.ceil((WORK_SCALE-s.progress)/(WORK_SCALE/workMs(state,key,s.uid))) : 0;
}

/** 進み具合は場所ごとに割合で保管。担当変更で時短率が変わっても、端数を失わない。 */
function settle(state:LifeState,key:Work,now:number) {
  const s=state[key];
  if(!s.uid || now<=s.stamp) return;
  let elapsed=now-s.stamp;
  s.stamp=now;
  let worker=state.workers.find(w=>w.uid===s.uid);
  if(!worker) { worker={uid:s.uid,fishing:0,mining:0};state.workers.push(worker); }
  // 最大でも保管枠の数だけ計算し、満杯以降の経過分は貯め込まない。
  while(s.stock<LIFE.storage) {
    const need=nextWorkMs(state,key);
    if(elapsed<need) {
      s.progress+=elapsed*(WORK_SCALE/workMs(state,key,s.uid));
      break;
    }
    elapsed-=need;
    s.stock++;s.progress=0;
    worker[key]=Math.min(maxXp,worker[key]+1);
  }
}

/** 旧版で仕事中の専任者は移行時刻まで精算し、倉庫と端数を残す。 */
export function endOldWork(state:LifeState,uid:string,now:number) {
  for(const k of WORKS) if(state[k].uid===uid) {
    if(valid(now)) settle(state,k,now);
    state[k].uid=null;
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
  return true;
}

export function recallWorker(save:SaveData,uid:string,now:number) {
  const k=WORKS.find(key=>save.life?.[key].uid===uid);
  return !!k && assignWork(save,k,null,now);
}

/** 魚と鉱石を保管。再読込・再受取でも同じ分を二度渡さない。 */
export function collectWork(save:SaveData,key:Work,now:number) {
  if(!save.life || !valid(now)) return 0;
  const state=save.life,s=state[key];
  settle(state,key,now);
  const n=s.stock;
  if(!n) return 0;
  const item=key==='fishing'?'fish':'ore';
  const total=state.workshop[item]+n;
  if(!Number.isSafeInteger(total)) return 0;
  state.workshop[item]=total;
  s.stock=0;
  return n;
}
