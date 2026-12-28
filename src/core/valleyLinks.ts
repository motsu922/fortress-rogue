import { QUIRK } from '../data/valleyEnergy';
import { amplifiedLink, applyLink, linkFor, linkParts, LINK_MAX, LINK_PAD, LINK_STACK_POWER, type AwakenDef } from '../data/links';
import { PACE, VALLEY } from '../data/scroll';
import { liftAt } from './valleyTerrain';
import { FIXED_DT as DT, COLLISION_SUBSTEP } from '../data/balance';
import { crushMult } from '../data/control';
import { slowRate } from '../data/turns';
import { normal, unit } from './valleyEffects';
import type { ValleyMove } from '../data/valleyKit';
import type { WarheadDef } from '../data/weapons';
import type { Hero, HitTone, Enemy, Point, ScrollBattle, Shot } from './scrollBattle';
import type { DrawnAttack } from './drawnAttack';

const RADIUS = 30 + LINK_PAD;
/** 導きの指輪（秘宝）を持つ仲間は通ったとみなす幅が広い */
const reach = (a:Hero) => RADIUS + (unit(a)?.linkPadAdd ?? 0);
const dist = (a:Point,b:Point) => Math.hypot(a.x-b.x,(a.depth??0)-(b.depth??0));
const active = (e:Enemy) => e.awake && e.hp>0;
const ink = (color:number) => '#' + color.toString(16).padStart(6,'0');
// ターン制で固定値だった追加ダメージと回復を見下ろし版のHPに合わせる。倍率は共通。
const SCALE = .22;
/** コンボの固定値も、レベルの伸びに合わせる（DECISIONS 746） */
const unitScale = (h:Hero) => SCALE*(h.def.kit?.swell ?? 1);
const TURN = 1;
export interface Flight {
  move?:ValleyMove; prey?:Enemy;
  by: number[];
  skip: number;
  head: WarheadDef;
  pierce: number;
  pad: number;
  homing: number;
  scatter: number;
  color?: string;
  awaken: AwakenDef[];
}
/** コンボで技に乗る、前の仲間の効果。flight は飛ばない技のための見本、fired は1回だけの効果を出したか */
export interface Tie { move:ValleyMove; by:number[]; mult:number; flight:Flight; fired:boolean; until:number }
type Strike = (e:Enemy,h:Hero,power:number,strong:boolean,by:number[],move?:ValleyMove,head?:boolean,tone?:HitTone)=>void;
type Source = { h:Hero; by:number[]; damage:number };
type Zone = Source & { at:Point; radius:number; frost:boolean; left:number; hit:Set<Enemy> };

function attach(f:Flight, hero:Hero) {
  const l=linkFor(hero.def.id,hero.def.base);
  if(!l) return;
  f.skip |= 1<<hero.index;
  f.by.push(hero.index);
  const amp=hero.def.gear?.chainPow ?? 0;
  for (const p of linkParts(amp ? amplifiedLink(l,amp) : l)) {
    f.head=applyLink(f.head,p);
    if (p.kind==='pierce') f.pierce+=p.value;
    if (p.kind==='size') f.pad+=p.value;
    if (p.kind==='homing') f.homing=Math.max(f.homing,p.value);
    if (p.kind==='scatter') f.scatter=p.value;
  }
  if (f.by.length===2) f.head.damage=Math.round(f.head.damage*(1+LINK_STACK_POWER));
  // 1人ごとに上乗せ（DECISIONS 717）。
  f.head.damage=Math.round(f.head.damage*(1+PACE.chainManual));
  if(l.awaken) f.awaken.push(l.awaken);
  f.color=l.awaken ? ink(l.awaken.color) : l.look ? ink(l.look.color) : hero.def.color;
  return l;
}

// 線分が体の手前に達する割合。射線の予告と斬り抜けの通過順を共用。
function entry(s:DrawnAttack,b:Hero|Enemy,r:number) {
  const dx=s.to.x-s.from.x, dd=s.to.depth-s.from.depth;
  const x=b.x-s.from.x, d=b.depth-s.from.depth;
  const length=Math.hypot(dx,dd) || 1;
  const along=(dx*x+dd*d)/length, side=(dx*d-dd*x)/length;
  if(Math.abs(side)>r) return Infinity;
  const extent=Math.sqrt(Math.max(0,r*r-side*side));
  return along+extent<0 ? Infinity : Math.max(0,along-extent)/length;
}

export class ValleyLinks {
  private readonly poison = new Map<Enemy,Source & { left:number; wait:number }>();
  readonly zones: Zone[]=[];
  constructor(private readonly g:ScrollBattle, private readonly strike:Strike) {}

  modify(f:Flight,parts:NonNullable<Hero['fx']['ammo']>) {
    for(const p of parts) {
      f.head=applyLink(f.head,p);
      if(p.kind==='homing') f.homing=Math.max(f.homing,p.value);
      if(p.kind==='scatter') f.scatter=p.value;
    }
  }

  /** コンボ：前の仲間 by の効果を、技 move 1回分に乗せる（DECISIONS 727） */
  tie(h:Hero,move:ValleyMove,by:number[]):Tie {
    const f:Flight={by:[],skip:~0,head:{craterRadius:0,craterShape:'circle',rockPower:0,damage:1000,blastRadius:0},pierce:0,pad:0,homing:0,scatter:1,awaken:[]};
    for(const i of by) attach(f,this.g.heroes[i]);
    h.links+=by.length;
    return {move,by:by.slice(),mult:f.head.damage/1000,flight:f,fired:false,until:this.g.time+4};
  }
  /** 突き・息・隕石など、弾でない技が当たった相手にコンボの効果を移す。爆発・雷・大技は技1回につき1度 */
  touch(t:Tie,h:Hero,e:Enemy,dealt:number) {
    const w=t.flight.head;
    this.afflict(w,h,e,t.by,Math.sign(e.x-h.x)||h.face);
    if(w.drain) this.g.powers.heal(h,h,dealt*w.drain);
    if(t.fired) return;
    t.fired=true;
    const at={x:e.x,depth:e.depth,z:e.z+e.stats.radius};
    this.impact({...t.flight,by:t.by.slice(),awaken:t.flight.awaken.slice(),head:{...w,damage:dealt*.5}},h,at,undefined,false,[e]);
  }
  afflict(w:WarheadDef,h:Hero,e:Enemy,by:number[],dir:number) {
    if(!active(e)) return;
    if(w.snare) this.slow(e,slowRate(w.snare.delay));
    if(w.vuln) e.vuln=Math.max(e.vuln,w.vuln);
    if(w.knockback) this.g.fling(e,dir,w.knockback*(this.g.energy===undefined ? 4 : 1));
    if(w.poison) this.poison.set(e,{h,by:by.slice(),damage:w.poison.damage*unitScale(h),
      left:w.poison.turns,wait:this.poison.get(e)?.wait??TURN});
  }

  flight(h:Hero,from:Point,damage:number,blastRadius=0,move?:ValleyMove,linkable=this.g.manualNow):Flight {
    // オートの一撃は仲間を通しても連鎖しない（DECISIONS 717）。
    // エネルギー制では、通り抜けの代わりにコンボで乗る（DECISIONS 727）。
    let skip=linkable && this.g.energy===undefined ? 1<<h.index : ~0;
    for(const a of this.g.heroes) if(dist(a,from)<=RADIUS) skip|=1<<a.index;
    const w=move?.w, d=unit(h);
    const head:WarheadDef={craterRadius:0,craterShape:'circle',rockPower:0,...w?.warhead,damage,blastRadius:blastRadius*h.fx.blast,zone:undefined};
    if(h.fx.drainShot && move) head.drain=(head.drain??0)+h.fx.drainShot;
    const pierce=w?.pierceUnits ? w.pierceUnits.max-1+(d?.pierceMaxAdd??0)+(d?.pierceBonus??0) :
      this.g.energy!==undefined && h.def.id==='iron_gunner' && w?.id==='rail' ? QUIRK.line.pierce : 0;
    const f:Flight={by:[],skip,head,move,color:move?.color,pad:(w?.hitPad??0)+(d?.shotHitPad??0),
      pierce,homing:d?.homing?.range??0,scatter:1,awaken:[]};
    const t=h.tie;
    if(t && move && t.move===move && this.g.time<t.until) {
      for(const i of t.by) attach(f,this.g.heroes[i]);
      // 連射・散弾でも、着弾の大技は技1回につき1度。
      if(t.fired) f.awaken=[];
      t.fired=true;
    }
    return f;
  }

  path(s:DrawnAttack) {
    if(this.g.energy!==undefined) return [];
    const h=this.g.heroes[s.owner], f=this.flight(h,s.from,s.damage,0,normal(h),true);
    const touches=this.g.heroes.filter(a=>a.hp && !(f.skip & (1<<a.index)) && this.inHeight(a,s.gravity ? s.from.z-liftAt(this.g.terrain,s.from) : s.from.z))
      .map(a=>({a,t:entry(s,a,reach(a))})).filter(v=>v.t<=1).sort((a,b)=>a.t-b.t);
    const stops=s.kind==='bullet' ? this.g.enemies.filter(active) : [];
    const result:typeof touches=[];
    for(const v of touches) {
      const before=stops.filter(e=>Math.abs(e.z+e.stats.radius-s.from.z)<=e.stats.radius+4+f.pad &&
        entry(s,e,e.stats.radius+4+f.pad)<v.t).length;
      if(before>f.pierce) break;
      if(attach(f,v.a)) result.push(v);
      if(result.length>=LINK_MAX) break;
    }
    return result;
  }

  // 射線と仲間の高さは、それぞれの足元からの距離で比較する。
  private inHeight(a:Hero,z:number) { return Math.abs(a.z+37-z)<=42; }

  pass(f:Flight,h:Hero,a:Hero) {
    if(!a.hp || f.by.length>=LINK_MAX || f.skip & (1<<a.index)) return;
    const l=attach(f,a);
    if(!l) return;
    h.links++;
    this.g.events.push({kind:'spark',x:a.x,depth:a.depth,z:a.z+38,n:82,color:f.color!,
      linkName:l.name, linkCount:f.by.length, helper:a.index});
  }

  // 直射は高さも判定。放物線は着弾点に向かう地上の射線で判定する。
  cross(f:Flight,owner:number,p:Point) {
    if(f.by.length>=LINK_MAX) return;
    for(const a of this.g.heroes) {
      if(f.skip & (1<<a.index) || !a.hp || Math.abs(a.x-p.x)>reach(a)) continue;
      if(this.inHeight(a,p.z) && dist(a,p)<=reach(a)) this.pass(f,this.g.heroes[owner],a);
    }
  }

  slash(h:Hero,s:DrawnAttack,power:number,targets:Enemy[],m?:ValleyMove) {
    const touches=this.path(s);
    if(!touches.length) {
      for(const e of targets) this.g.strike(e,h,power,false,[],m);
      return;
    }
    const f=this.flight(h,s.from,power,0,m);
    const dx=s.to.x-s.from.x, dd=s.to.depth-s.from.depth;
    const time=(e:Enemy)=>((e.x-s.from.x)*dx+(e.depth-s.from.depth)*dd)/(dx*dx+dd*dd||1);
    const passed:Enemy[]=[];
    const collect=(t:number)=>{
      while(touches.length && touches[0].t<=t) this.pass(f,h,touches.shift()!.a);
    };
    for(const e of targets.sort((a,b)=>time(a)-time(b))) {
      collect(time(e));
      if(f.by.length) {
        const at={x:e.x,depth:e.depth,z:e.z+e.stats.radius};
        this.impact(f,h,at,e,false,passed);
        this.scatterAt(f,h,at);
      } else this.g.strike(e,h,power,false,[],m);
      passed.push(e);
    }
    collect(1);
  }

  advanceOrb(f:Flight,s:DrawnAttack,delay:number) {
    const dx=s.to.x-s.from.x, dd=s.to.depth-s.from.depth;
    const z=s.from.z-liftAt(this.g.terrain,s.from);
    const start=Math.max(0,1-(delay+DT)/s.duration), end=Math.min(1,1-delay/s.duration);
    const steps=Math.ceil(Math.hypot(dx,dd)*(end-start)/COLLISION_SUBSTEP);
    for(let i=1;i<=steps && f.by.length<LINK_MAX;i++) {
      const t=start+(end-start)*i/steps;
      this.cross(f,s.owner,{x:s.from.x+dx*t,depth:s.from.depth+dd*t,z});
    }
  }

  landOrb(f:Flight,h:Hero,at:Point) {
    this.impact(f,h,at);
    this.scatterAt(f,h,at);
  }

  // 落下弾・斬撃は着弾点の左右に小さな分裂弾を散らす。
  private scatterAt(f:Flight,h:Hero,at:Point) {
    if(f.scatter<=1) return;
    const count=f.scatter;
    f.scatter=1;
    for(let i=1;i<count;i++) {
      const side={...at,x:at.x+(i%2 ? 1 : -1)*56};
      this.impact({...f,head:{...f.head,blastRadius:60},awaken:[]},h,side);
    }
  }

  steer(s:Shot,dt:number) {
    const f=s.flight!;
    if(!f.homing) return;
    let reach=f.homing, target:Enemy|undefined;
    for(const e of this.g.enemies) {
      if((f.prey && f.prey!==e) || !active(e) || s.hit.includes(e) || (e.x-s.x)*s.vx+(e.depth-s.depth)*s.vd<0) continue;
      const d=dist(e,s);
      if(d<reach) { reach=d; target=e; }
    }
    if(!target) return;
    const angle=Math.atan2(s.vd,s.vx), delta=Math.atan2(target.depth-s.depth,target.x-s.x)-angle;
    const max=(unit(this.g.heroes[s.owner])?.homing?.turnDeg??140)*Math.PI/180*dt;
    const turn=angle+Math.max(-max,Math.min(max,Math.atan2(Math.sin(delta),Math.cos(delta))));
    const speed=Math.hypot(s.vx,s.vd);
    s.vx=speed*Math.cos(turn); s.vd=speed*Math.sin(turn);
  }

  split(s:Shot) {
    const f=s.flight!, count=f.scatter;
    if(count<=1) return;
    f.scatter=1;
    for(let i=1;i<count;i++) {
      const angle=(i%2 ? 1 : -1)*Math.ceil(i/2)*.145, c=Math.cos(angle), d=Math.sin(angle);
      this.g.shots.push({...s,vx:s.vx*c-s.vd*d,vd:s.vd*c+s.vx*d,hit:s.hit.slice(),
        flight:{...f,by:f.by.slice(),awaken:[]}});
    }
  }

  private effect(at:Point,color:string,n=96,kind:'magic'|'holy'|'fire'|'cut'='magic',from?:Point) {
    this.g.events.push({kind,quiet:true,x:at.x,depth:at.depth,z:at.z,n,color,from});
  }

  private heal(h:Hero,a:Hero,amount:number) {
    if(!a.hp || a.hp>=a.maxHp) return;
    const n=Math.min(a.maxHp-a.hp,Math.round(amount/this.g.rage*(1+(a.def.gear?.healRecv??0))));
    if(!n) return;
    a.hp+=n; h.healed+=n; this.g.healEvent(a,n);
    this.effect(a,'#9fffc1',90,'holy');
  }

  poisoned(e:Enemy) { return this.poison.has(e); }

  pull(e:Enemy,at:Point,strength:number) {
    if(e.boss||e.mid) return;
    const t=Math.min(1,strength/Math.max(1,dist(at,e)));
    e.x+=t*(at.x-e.x);
    e.depth=Math.max(VALLEY.front,Math.min(VALLEY.back,e.depth+t*((at.depth??0)-e.depth)));
  }

  slow(e:Enemy,rate:number) {
    e.slow=Math.max(e.slow,rate);
    e.slowTime=TURN;
  }

  private zone(h:Hero,by:number[],at:Point,radius:number,damage:number,frost:boolean) {
    this.zones.push({h,by:by.slice(),at:{x:at.x,depth:at.depth,z:0},radius,damage,frost,left:TURN,hit:new Set()});
    this.effect(at,frost?'#94eaff':'#ff7336',radius*2,frost?'magic':'fire');
  }

  tick() {
    for(const [e,p] of this.poison) {
      if(!active(e)) { this.poison.delete(e); continue; }
      if((p.wait-=DT)>0) continue;
      // ミアズマの毒は、重装と厚皮をすり抜ける（DECISIONS 736）
      this.g.pure=p.h.def.id==='smoke_alchemist';
      this.strike(e,p.h,p.damage*(1+(p.h.def.gear?.dot??0)),false,p.by,undefined,false,'poison');
      this.g.pure=false;
      p.wait+=TURN;
      if(!--p.left) this.poison.delete(e);
    }
    for(let i=this.zones.length-1;i>=0;i--) {
      const z=this.zones[i];
      for(const e of this.g.enemies) if(active(e) && !z.hit.has(e) && dist(e,z.at)<=z.radius+e.stats.radius) {
        z.hit.add(e);
        this.strike(e,z.h,z.damage*(1+(z.frost ? 0 : z.h.def.gear?.dot??0)),false,z.by,undefined,false,z.frost ? 'ice' : 'fire');
        if(z.frost) this.slow(e,.5);
      }
      if((z.left-=DT)<=0) this.zones.splice(i,1);
    }
  }

  clear() { this.zones.length=0; this.poison.clear(); }

  impact(f:Flight,h:Hero,at:Point,direct?:Enemy,strong=false,exclude:Enemy[]=[]) {
    const {head:w,by}=f;
    const before=h.damage+this.g.booked;
    // 地面の爆発は空を飛ぶ敵に届かない（DECISIONS 717）。
    const targets=this.g.enemies.filter(e=>active(e) && !exclude.includes(e) && (e===direct || !e.air || at.z>e.air-30) &&
      (e===direct || (w.blastRadius>0 && dist(e,at)<=w.blastRadius+e.stats.radius)));
    const crowd=unit(h)?.crowdBlast;
    let mult=crowd && targets.length>=2 ? crowd[Math.min(2,targets.length-2)] : 1;
    if(w.crowdHaste && targets.length>=4) this.g.powers.hasten(h,w.crowdHaste/100);
    if(w.magnetCrush) {
      let marks=0, marked=0;
      for(const e of targets) if(e.fx.magnet) {
        marks+=e.fx.magnet;
        marked++;
        e.fx.magnet=0;
      }
      mult*=crushMult(w.magnetCrush,marks,marked);
    }
    for(const e of targets) {
      const head=e===direct && (f.move?.w.id==='rail'||unit(h)?.headshotKill||w.executeOnWeak) &&
        Math.abs(at.z-e.z-e.stats.radius*1.6)<=5+f.pad && Math.abs((at.depth??0)-e.depth)<=7+f.pad;
      this.g.strike(e,h,w.damage*mult,strong,by,f.move,head);
      this.afflict(w,h,e,by,Math.sign(at.x-h.x)||h.face);
    }
    if(f.move) this.g.powers.afterImpact(f,h,at,targets,h.damage+this.g.booked-before);
    if(f.move && (f.move.w.id==='firework' || f.move!==normal(h) && !f.move.w.volley && !f.move.w.split)) {
      this.g.events.push({kind:'magic',x:at.x,z:at.z,depth:at.depth,n:Math.max(80,w.blastRadius*2),
        color:f.color!,from:{x:h.x,z:h.z+36,depth:h.depth},heroArt:f.move.art,technique:f.move.w.id});
    } else if(w.blastRadius>0 && (w.blastRadius>30||by.length)) this.effect(at,f.color!,w.blastRadius*2);
    if(w.drain) this.g.powers.heal(h,h,(h.damage+this.g.booked-before)*w.drain);
    if(w.heal) for(const a of this.g.heroes) if(dist(at,a)<=w.heal.radius) this.heal(h,a,w.heal.amount*unitScale(h));
    if(w.pull) for(const e of this.g.enemies) if(active(e) && dist(at,e)<=w.pull.radius) this.pull(e,at,w.pull.strength);
    if(w.zone) this.zone(h,by,at,w.zone.radius,w.zone.amount*unitScale(h),w.zone.kind==='frost');
    if(w.chain) {
      for(let i=0;i<(w.chain.count??1);i++) {
      const next=this.g.enemies.filter(e=>active(e) && !targets.includes(e) && dist(e,at)<=w.chain!.range)
        .sort((a,b)=>dist(a,at)-dist(b,at))[0];
      if(next) {
        this.g.events.push({kind:'cut',...{x:next.x,depth:next.depth,z:28},n:74,color:f.color!,from:at,technique:'thunder',quiet:true});
        this.strike(next,h,w.chain.damage*unitScale(h)*(f.move?.scale??1),false,by,undefined,false,'thunder');
        targets.push(next);
      } else break;
      }
    }
    // 貫通しても着弾の大技は一度。分裂の子弾には複製しない。
    for(const a of f.awaken.splice(0)) this.awaken(a,f,h,at);
  }

  private awaken(a:AwakenDef,f:Flight,h:Hero,at:Point) {
    const tint=ink(a.color), allies=this.g.heroes.filter(v=>v.hp);
    const all=this.g.enemies.filter(active).sort((a,b)=>dist(a,at)-dist(b,at));
    const near=all.filter(e=>dist(e,at)<=180+e.stats.radius);
    const tone=a.kind==='stormBolts' ? 'thunder' : a.kind==='dragonBreath' ? 'fire' : undefined;
    const extra=(e:Enemy,scale:number)=>this.strike(e,h,h.def.power*scale,false,f.by,undefined,false,tone);
    this.effect(at,tint,146);
    switch(a.kind) {
      case 'starfall': case 'barrage': case 'stormBolts': case 'moonBolts': case 'moonArrows': {
        const pool=a.kind==='stormBolts' ? all : near;
        const count=a.kind==='starfall' ? 5 : a.kind==='stormBolts' ? 4 : 3;
        const repeat=a.kind==='starfall'||a.kind==='barrage';
        for(let i=0;i<count && pool.length;i++) {
          const e=pool[i%pool.length];
          if(!e.hp) continue;
          this.effect(e,tint,66,'cut',{x:e.x,depth:e.depth,z:200});
          extra(e,repeat ? .23 : .54);
          if(a.kind==='moonBolts') this.slow(e,.4);
          if(!repeat && i+1===pool.length) break;
        }
        break;
      }
      case 'abyssRift': for(const e of near) { this.pull(e,at,102); extra(e,.45); } break;
      case 'goldPlatform': for(const e of near) e.vuln=Math.max(e.vuln,.4); break;
      case 'seraphLight': case 'saintMiracle': case 'encoreSong':
        for(const v of allies) {
          if(a.kind==='seraphLight' && dist(v,at)>320) continue;
          this.heal(h,v,v.maxHp*(a.kind==='encoreSong' ? .04 : .1));
          if(a.kind==='encoreSong') v.encore=true;
        }
        break;
      case 'execute': for(const e of near) if(!e.boss && !e.mid && !this.g.rival && e.hp<=e.maxHp*.3) this.strike(e,h,e.hp,true,f.by); break;
      case 'crimsonSlash': case 'dragonBreath': {
        const flame=a.kind==='dragonBreath';
        this.effect({...at,x:at.x+185},tint,170,'cut',{...at,x:at.x-185});
        for(const e of all) if(Math.abs(e.x-at.x)<185 && Math.abs(e.depth-(at.depth??0))<=46+e.stats.radius) extra(e,flame ? .5 : .72);
        if(flame) this.zone(h,f.by,at,112,h.def.power*.4,false);
        break;
      }
      case 'petalSleep': for(const e of near) if(!e.boss) e.frozen=TURN; break;
      case 'timeStop':
        for(const e of all) this.slow(e,.5);
        for(const v of allies) v.cooldown=Math.max(0,v.cooldown-.18);
        break;
      case 'curseAll': for(const e of all) e.vuln=Math.max(e.vuln,.4); break;
    }
  }
}
