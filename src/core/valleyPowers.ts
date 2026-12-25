import { ACTION_SEC as TURN, SKILL_SCALE, type ValleyMove } from '../data/valleyKit';
import { liftAt } from './valleyTerrain';
import { TEAM_PLAY } from '../data/synergies';
import { FIELD_PULSE, HAIL } from '../data/weapons';
import { ENERGY, QUIRK, energyOf } from '../data/valleyEnergy';
import { bloomPower } from '../data/control';
import { coverHeal } from '../data/skillLevels';
import { VALLEY } from '../data/scroll';
import { inSlash, type DrawnAttack } from './drawnAttack';
import { cap, gap2, kind, lowest, normal, onField, pos, unit, ValleyEffects } from './valleyEffects';
import type { Hero, Enemy, Point, Shot } from './scrollBattle';
import type { Flight } from './valleyLinks';

export function waitFor(h:Hero,i:number) {
  return i===((h.def.kit?.moves.length??1)-1) ? h.skill : h.wait[i]??0;
}
export function isSelf(m:ValleyMove) {
  const w=m.w;
  return !!(w.instant||w.hideSelf||w.cast || w.warhead.ammoMod);
}
export function radiusFor(m:ValleyMove) {
  const w=m.w,a=w.warhead;
  return a.heal?.radius??a.buff?.radius??a.ammoMod?.radius??a.zone?.radius??a.pull?.radius??
    (w.smoke && 'radius' in w.smoke ? w.smoke.radius : w.melee?.reach || a.blastRadius || 42);
}

export class ValleyPowers extends ValleyEffects {
  start() {
    for(const h of this.g.heroes) {
      const d=unit(h),moves=h.def.kit?.moves;
      if(!moves || !d) continue;
      h.wait=moves.map(m=>m.opening);
      h.skill=h.wait.pop()!;
      const summon=moves.find(m=>m.w.id===d.openingFamiliar);
      if(summon) this.addPet(h,summon,{...pos(h),x:h.x+65});
    }
  }
  reason(h:Hero,i:number):string {
    const m=h.def.kit?.moves[i];
    if(!m || !h.hp) return '使用不可';
    const w=m.w,d=unit(h)!;
    if(i===2 && d.fieldForm && !h.form) return d.fieldForm.element==='fire'?'炎の上で':'氷の上で';
    if(waitFor(h,i)>0) return Math.ceil(waitFor(h,i))+'秒';
    if(w.cast==='wrathBurst' && !h.fx.wrath) return '被弾後';
    if(w.volleyMult && !w.selfShield && !this.pets.some(p=>p.hp>0 && p.h.hp)) return '召喚後';
    if(w.carry && !this.live().some(a=>a!==h && gap2(a,h)<=155)) return '仲間の近くで';
    if((w.cast==='rescue' || w.cast==='encore'||w.bannerCall) && !this.live().some(a=>a!==h)) return '仲間が必要';
    if(w.warhead.bloom && !this.g.enemies.some(onField)) return '敵が必要';
    return '';
  }
  /** 技のエネルギー。技ごとの待ち時間の戦闘では0 */
  price(h:Hero,i:number) { return this.g.energy===undefined ? 0 : energyOf(h.def.id,h.def.kit!.moves[i]).cost; }
  /** 技1回の威力のめやす（防御に合う相手を選ぶため） */
  blow(h:Hero,i:number) { const m=h.def.kit!.moves[i]; return m.power*(this.g.energy===undefined ? 1 : energyOf(h.def.id,m).power); }
  aim(h:Hero,i:number,at?:Point) {
    const m=h.def.kit!.moves[i], w=m.w;
    if(w.cast==='rescue') return pos(lowest(this.live().filter(t=>t!==h))??h);
    if(isSelf(m)) return pos(h);
    const aid=w.warhead.heal || w.warhead.buff || w.warhead.zone?.kind==='heal';
    const target=at ?? (aid ? lowest(this.live()) : this.g.target(h,true)) ?? {x:h.x+h.face*315,depth:h.depth,z:0};
    const reach=w.breath?.maxRange??(w.melee?145:w.smoke?385:620);
    const fraction=Math.min(1,reach/Math.max(1,gap2(h,target)));
    return { x:cap(h.x+(target.x-h.x)*fraction,36,this.g.edge+85),
      depth:cap(h.depth+((target.depth??0)-h.depth)*fraction,VALLEY.front,VALLEY.back),z:34 };
  }
  /** 指示された技がオートの狙いで届く距離。相手が要らない技は Infinity（DECISIONS 721） */
  reachOf(h:Hero,i:number) {
    const m=h.def.kit!.moves[i],w=m.w,a=w.warhead;
    if(w.cast==='hail') return radiusFor(m);
    if(w.cast==='wrathBurst'||w.cast==='soulChain') return a.blastRadius;
    if(isSelf(m)||a.heal||a.buff||a.zone?.kind==='heal') return Infinity;
    if(w.melee) return 125;
    if(w.breath) return w.breath.maxRange;
    return w.smoke ? 385 : 560;
  }
  auto(h:Hero,target:Enemy|undefined,range:number) {
    if(h.swing>0 || this.g.time<h.fx.nextAuto || !target || range>500) return false;
    h.fx.nextAuto=this.g.time+.13;
    const moves=h.def.kit!.moves;
    const ally=lowest(this.live());
    const e=this.g.energy;
    // 共有エネルギー：指示された技を優先し、ふだんは強い技の分までためる。
    if(e!==undefined && (this.g.heroes.some(a=>a.order) || e<ENERGY.autoSave && ally.hp/ally.maxHp>.55)) return false;
    const need=ally.hp/ally.maxHp<(h.style==='heal'?.95:.85);
    // 優先順位は状況で変わる。準備技を使った直後に条件を満たした大技を選べる。
    let choice=-1, score=-99;
    for(let i=1;i<moves.length;i++) {
      if(this.reason(h,i) || this.price(h,i)>(e??0)) continue;
      const m=moves[i], w=m.w, a=w.warhead;
      let priority=i+1;
      if(a.heal||a.zone?.kind==='heal') {if(!need) continue; priority=12;}
      if(w.cast==='rescue' && need) priority=12;
      if(w.hideSelf && range>160 && !this.g.warning) continue;
      if(w.instant?.kind==='sanctuary' && !need && !this.g.warning) continue;
      if(w.melee && range>125 || w.cast==='hail' && range>radiusFor(m) || w.breath && range>w.breath.maxRange) continue;
      if((w.cast==='wrathBurst'||w.cast==='soulChain') && range>a.blastRadius) continue;
      if(w.cast==='soulChain' && !this.pets.some(p=>p.h===h)) priority=5;
      if(w.id==='smoke_step' && !h.fx.actions) priority=7;
      if(w.id==='smoke_flash' && !h.fx.actions && !h.wait[1]) continue;
      if(w.cast==='lifeFlame' && !h.fx.actions) priority=6;
      if(w.id==='big_magnet' && !target.fx.magnet) priority=6;
      if(w.id==='powder_keg' && !this.fields.some(f=>f.kind==='keg'&&f.h===h)) priority=6;
      if(a.bloom && !this.g.enemies.some(e=>onField(e) && this.debuffs(e))) continue;
      if(a.ammoMod && this.live().some(t=>t.fx.ammo)) continue;
      if(w.cast==='encore' && !this.live().some(t=>t!==h&&t.fx.last>=0)) continue;
      if(w.cast==='familiarBoost' && !this.pets.length) continue;
      if(w.warhead.turret && this.pets.some(p=>p.h===h)) continue;
      if(unit(h)?.fieldForm?.cast===w.id && h.form) continue;
      if(w.cast==='wrathBurst') priority=8;
      if(this.suits(h,m)) priority+=4;
      if(e!==undefined) {
        // 待ち時間が無いので、張ったままの盾や同じ技をくり返さない。
        if((w.teamShield||a.shield) && this.live().every(t=>t.fx.barrier>0)) continue;
        if(h.fx.last===i) priority-=4;
      }
      if(priority>score) {score=priority;choice=i;}
    }
    if(choice<0) return false;
    if(!this.cast(h,choice)) return false;
    // おまかせでは、続けて同じ仲間だけがエネルギーを使わないように順番を譲る。
    if(e!==undefined) h.fx.nextAuto=this.g.time+ENERGY.autoTurn;
    return true;
  }
  /** 技をおまかせにしたとき、作戦に合う技を先に選ぶ */
  private suits(h:Hero,m:ValleyMove) {
    const w=m.w,a=w.warhead;
    switch(h.style) {
      case 'guard': return !!(w.teamShield||w.selfShield||w.entryShield||a.wall||a.vineWall||a.shield||a.buff?.shield||w.instant?.kind==='sanctuary');
      case 'heal': return !!(a.heal||a.zone?.kind==='heal'||w.cast==='rescue');
      case 'ailment': return !!(a.poison||a.snare||a.vuln||a.freeze||a.sleep||a.root||a.magnetize||a.zone?.kind==='miasma');
      case 'attack': return m.power>0 && !isSelf(m) && !a.heal && !a.buff;
      default: return false;
    }
  }
  private begin(h:Hero,m:ValleyMove,i:number) {
    const w=m.w,f=h.fx,d=unit(h)!;
    let power=(h.form ? d.fieldForm!.attack : 1)*(h.buff||h.encore?1.3:1)*
      (this.g.perk===0?1.4:1)*(f.actions?f.boost:1);
    if(this.g.energy!==undefined && i) power*=energyOf(h.def.id,m).power;
    if(f.actions>0 && !w.lifeFlame && !w.hideSelf && --f.actions===0) f.boost=1;
    if(w.warhead.rekindle) {
      power*=1+Math.max(f.storedLoss,1-h.hp/h.maxHp)*w.warhead.rekindle;
      f.storedLoss=0;
    }
    f.last=this.g.time;
    if(!w.hideSelf) f.hidden=0;
    h.encore=false;
    if(!i) h.wait[0]=m.reuse*(this.g.perk===1 ? .6:1);
    if(w.entryShield && (i || this.g.time>=f.entryReady)) {
      f.entryReady=this.g.time+TURN;
      this.shield(h,h.maxHp*w.entryShield*(i ? .75 : .28));
    }
    const a=lowest(this.live());
    if(w.mastery?.effect==='shield') this.shield(a,a.maxHp*.08);
    if(w.mastery?.effect==='inspire') this.boost(a,1.2);
    if(d.twinTurn) {
      if(!f.twin) this.cost(h,d.twinTurn.self);
      f.twin=!f.twin;
      if(f.twin) h.cooldown=.14;
    }
    if(d.doubleShot) {
      f.twin=!f.twin;
      if(f.twin) h.cooldown=.12;
    }
    return power;
  }
  cast(h:Hero,i:number,at?:Point) {
    if(i<1||this.g.state!=='play'||this.g.choosing||this.reason(h,i)) return false;
    let full=false;
    if(this.g.energy!==undefined) {
      if(this.g.energy<this.price(h,i)) return false;
      full=this.g.energy>=ENERGY.max;
      this.g.energy-=this.price(h,i);
    }
    this.caster=h.index;
    this.casting=this.g.energy===undefined ? 0 : energyOf(h.def.id,h.def.kit!.moves[i]).power;
    const m=h.def.kit!.moves[i], w=m.w, a=w.warhead, d=unit(h)!;
    const to=this.aim(h,i,at),from=pos(h,36);
    h.face=Math.sign(to.x-h.x)||h.face;
    h.swing=.44; h.casting=true; h.castSlot=i; h.pending=undefined;
    if(!w.freeAction) h.cooldown=Math.max(.32*(w.nextDelayMult??1),h.cooldown);
    // ルミナの癖：満タンから撃つ隕石は強い。
    const charged=full && h.def.id==='vulcan' && w.id==='meteor' ? QUIRK.meteor : 1;
    const boost=this.begin(h,m,i)*charged, power=m.power*boost;
    h.skills++;
    const mates=this.live();
    const emit=()=>this.fx(m,to,radiusFor(m)*2,from);
    const others=mates.filter(t=>t!==h).sort((a,b)=>b.fx.last-a.fx.last);
    if(w.smoke) {
      this.g.emit('dirt',from,110);
      this.g.emit('dirt',to,120);
      this.moveTo(h,to); h.evade=.46;
      if('boost' in w.smoke) {
        this.boost(h,1+(w.smoke.boost-1)*m.scale);
        h.fx.decoy=TURN;
        h.cooldown*=.5;
        h.skill=Math.max(0,h.skill-TURN*.5);
      }
      else {
        const e=this.near(to,w.smoke.radius);
        if(e) {
          this.g.events.push({kind:'cut',...pos(e,35),n:145,color:m.color,from:{x:e.x-145,depth:e.depth,z:15},heroArt:'cut',technique:'smoke_flash'});
          this.later(.27,()=>this.g.strike(e,h,power,true,undefined,m));
        }
      }
    } else if(w.breath) {
      const angle=Math.atan2(to.depth-h.depth,to.x-h.x);
      const b=w.breath,r=cap(gap2(h,to),b.minRange,b.maxRange);
      const end={x:h.x+Math.cos(angle)*r,depth:h.depth+Math.sin(angle)*r,z:34};
      this.g.events.push({kind:'fire',...end,n:r,color:m.color,from,cone:b.halfDeg});
      for(const e of this.foes(h,r)) {
        const x=e.x-h.x,y=e.depth-h.depth,t=x*Math.cos(angle)+y*Math.sin(angle);
        if(t<0||Math.abs(y*Math.cos(angle)-x*Math.sin(angle))>t*Math.tan(b.halfDeg*Math.PI/180)+e.stats.radius) continue;
        this.later(b.duration*t/r,()=>{
          this.g.strike(e,h,power,true,undefined,m);
          if(!e.boss) e.knock=h.face*(a.knockback??0)*3;
        });
      }
    } else if(w.cast==='hail') {
      const center=pos(h),r=radiusFor(m);
      this.terrain(h,m,center,0);
      this.fx(m,center,r*2);
      for(let j=0;j<HAIL.waves;j++) this.later((j+1)*HAIL.interval,()=>{
        for(const e of this.foes(center,r)) this.g.strike(e,h,power/HAIL.waves,false,undefined,m);
      });
    } else if(w.cast==='bloom' && a.bloom) {
      const flower=a.bloom;
      const seeds=this.g.enemies.filter(onField).reduce((n,e)=>n+this.debuffs(e),0);
      const targets=this.g.enemies.filter(onField).map(e=>({e,damage:bloomPower(flower,this.debuffs(e))*m.scale*d.firepower*SKILL_SCALE*boost}));
      const center=pos(h,75); center.x+=175;
      this.g.events.push({kind:'magic',...center,n:360,color:'#ff91cf',heroArt:'drain',flower:true});
      this.later(.34,()=>{
        for(const {e,damage} of targets) this.g.strike(e,h,damage,true,undefined,m);
        this.heal(h,h,h.maxHp*Math.min(seeds,TEAM_PLAY.flower.maxSeeds)*TEAM_PLAY.flower.healPerSeed);
      });
    } else if(w.cast==='wrathBurst') {
      const n=(h.fx.wrath*1.5+(h.maxHp-h.hp)*(d.statSkill?.mult??0))*m.scale;
      h.fx.wrath=0; emit();
      for(const e of this.foes(h,a.blastRadius)) this.g.strike(e,h,n,true,undefined,m);
    } else if(w.cast==='soulChain') {
      emit();
      for(const e of this.foes(h,a.blastRadius)) this.g.strike(e,h,power,false,undefined,m);
    } else if(w.cast==='abyss') {
      const mine=this.pets.filter(p=>p.h===h);
      if(!mine.length) {
        for(const dx of [-50,50]) this.shadow(h,{...pos(h),x:h.x+dx});
        const e=this.near(h,350);
        if(e && !e.boss) e.fx.soul={owner:h.index,time:d.soulReap!.turns*TURN};
      } else for(const p of mine) {
        this.volley(p,1);
        this.fx(m,p,2*a.blastRadius);
        this.g.area(pos(p,25),a.blastRadius,h,power+h.maxHp*(d.statSkill?.mult??0)*m.scale,true,m);
        p.hp=0;
      }
    } else if(w.cast==='rescue') {
      const ally=lowest(others);
      this.moveTo(h,ally); this.heal(h,ally,ally.maxHp*TEAM_PLAY.wing.rescue*m.scale);
      for(const e of this.foes(h,a.blastRadius)) {
        this.g.strike(e,h,power,true,undefined,m);
        if(!e.boss) e.knock=(Math.sign(e.x-h.x)||1)*(a.knockback??0);
      }
      emit();
    } else if(w.teamShield) {
      for(const t of mates) this.shield(t,(d.defense??0)*w.teamShield.mult*m.scale*.54);
    } else if(w.instant) {
      const storm=w.instant.kind==='storm';
      this.place(h,m,h,storm?'storm':'sanctuary',storm?610:130,w.instant.turns*TURN,FIELD_PULSE.stormDamage*m.scale);
      if(!storm) for(const t of mates) if(gap2(h,t)<=130 && !t.fx.saved) t.fx.undying={owner:h.index,scale:m.scale};
      emit();
    } else if(w.hideSelf) {
      h.fx.hidden=TURN;
      this.heal(h,h,h.maxHp*coverHeal(m.level)); this.boost(h,1.15);
      this.g.emit('evade',h,h.face,m.color);
    } else if(w.lifeFlame) {
      this.cost(h,w.lifeFlame.self);
      this.boost(h,1+(w.lifeFlame.attack-1)*m.scale,2);emit();
    } else if(w.cast==='encore'||w.bannerCall) {
      for(const t of others.slice(0,w.bannerCall?.count??1)) {
        this.hasten(t,TURN); t.cooldown=0;
        this.boost(t,1+((w.encoreBuff??w.bannerCall?.attack??1)-1)*m.scale);this.fx(m,t);
      }
    } else if(w.volleyMult) {
      const team=w.familiarBoost;
      if(team || w.cast==='tune') for(const t of mates) {
        t.fx.petBuff=1+((team?.mult??TEAM_PLAY.tuneBoost)-1)*m.scale;
        t.fx.petTime=(team?.turns??1)*TURN;
      }
      if(w.cast==='tune') {
        for(const p of this.pets) {p.hp=p.maxHp;p.time+=TURN;}
        const t=lowest(others)??h;
        this.shield(t,t.maxHp*TEAM_PLAY.tuneShield);
      }
      if(w.selfShield) this.shield(h,w.selfShield*m.scale);
      const shooters=this.pets.filter(p=>(team||p.h===h) && p.hp>0 && p.h.hp && this.near(p,p.range));
      const base=TEAM_PLAY.shadow.volley;
      const mult=!team ? w.volleyMult : shooters.length<2 ? base : base+(w.volleyMult-base)*2/shooters.length;
      for(const p of shooters) {
        this.volley(p,mult*m.scale);
        if(w.mastery?.effect==='extraShot') this.volley(p,mult*m.scale*.5);
      }
      emit();
    } else if(w.carry) {
      const t=others.sort((a,b)=>gap2(a,h)-gap2(b,h))[0];
      this.moveTo(t,to);this.boost(t,1+.3*m.scale);this.fx(m,t,90,from);
    } else if(a.heal || a.buff || a.ammoMod) {
      const r=radiusFor(m);
      for(const t of mates.filter(t=>gap2(t,to)<=r)) {
        if(a.heal) {
          const bonus=d.statSkill?.kind==='targetMaxHp'?t.maxHp*d.statSkill.mult:0;
          this.heal(h,t,(a.heal.amount+bonus)*m.scale*.62);
        }
        if(a.ammoMod) t.fx.ammo=a.ammoMod.parts.map(p=>({...p,value:p.kind==='power'?p.value*m.scale:p.value}));
        if(a.buff) {
          const b=a.buff;
          this.boost(t,(1+(b.attack-1)*m.scale)*(t.hp<=t.maxHp*.5?d.lowHpBuff??1:1),b.actions);
          this.hasten(t,(b.haste??0)/100+(b.cdCut??0)*TURN);
          if(b.blast) t.fx.blast=b.blast;
          if(b.shield) this.shield(t,h.maxHp*b.shield*m.scale);
          if(d.statSkill?.kind==='allyShield') this.shield(t,h.maxHp*d.statSkill.mult*m.scale);
        }
      }
      if(d.flagBearer) this.flag(h,true);
      emit();
    } else if(w.melee || w.leap) {
      const end=w.leap?{...to,x:to.x+55*h.face}:to;
      this.fx(m,end,128,from);
      const route:DrawnAttack={owner:h.index,from,to:end,damage:power,strength:1,duration:0,kind:'slash',radius:w.melee?.reach??46,recovery:0};
      for(const e of this.g.enemies) if(onField(e) && inSlash(route,e)) {
        this.g.strike(e,h,power,true,undefined,m);
        if(w.melee?.knock && !e.boss) e.knock=h.face*w.melee.knock;
      }
      if(w.leap) {
        this.moveTo(h,end);
        const trail=w.leap.fireTrail;
        if(trail) for(let t=0;t<1;t+=trail.step/Math.max(1,gap2(from,end))) {
          this.place(h,m,{x:from.x+(end.x-from.x)*t,depth:from.depth+(end.depth-from.depth)*t,z:0},
            'fire',trail.radius,trail.turns*TURN,trail.amount*.36*m.scale);
        }
      }
    } else if(w.airstrike || w.meteor && !a.turret) {
      const rain=w.airstrike, n=rain?.bombs??1;
      for(let j=0;j<n;j++) {
        const at={...to,x:to.x+(j-(n-1)/2)*(rain?.spacing??0)};
        this.later(.32+j*.085,()=>{
          this.fx(m,at,135);
          this.g.area(at,rain?.bomb.blastRadius??a.blastRadius,h,power,true,m);
        });
      }
    } else if(a.turret) this.addPet(h,m,to);
    else if(a.keg||a.gate||a.zone?.kind==='heal') {
      this.terrain(h,m,to,0);emit();
    } else if(w.split || w.volley || w.bounce || w.id==='rail' || w.id==='bullet_pierce' || w.id==='puppet_thread' || w.id==='thunder_spear') {
      this.projectiles(h,m,from,to,power);
    } else {
      if(d.fieldForm?.cast===w.id) {
        const f=d.fieldForm;
        this.place(h,m,h,f.element,f.radius,TURN*f.turns,f.amount*.36*m.scale);
      }
      this.later(.16,()=>{
        if(w.blink) this.moveTo(h,to);
        const e=this.near(to,24);
        if(w.swap && e && !e.boss) {
          const old=pos(e);e.x=from.x;e.depth=from.depth;this.moveTo(h,old);
        }
        if(a.purgeReturn) {
          for(const ally of this.live()) if(gap2(h,ally)<=a.purgeReturn.radius) {
            if(ally.hit>0 && e) e.frozen=Math.max(e.frozen,ally.hit);
            ally.hit=0;
            if(a.purgeReturn.heal) this.heal(h,ally,a.purgeReturn.heal*m.scale);
          }
        }
        const f=this.g.links.flight(h,from,power,a.blastRadius,m);
        this.g.links.impact(f,h,to,e,true);
        if(a.cluster) {
          const c=a.cluster;
          for(let j=0;j<c.count;j++) this.later(.1+j*.05,()=>{
            const p={...to,x:to.x+c.spread*(2*j/Math.max(1,c.count-1)-1)};
            this.g.emit('fire',p,c.blastRadius*2,m.color);
            this.g.area(p,c.blastRadius,h,c.damage*m.scale*SKILL_SCALE,false,m);
          });
        }
      });
    }
    // 自分にも掛かる待ち時間短縮で、今使った技自身を連打できないようにする。
    this.casting=0;
    // エネルギー制では技ごとの待ち時間を持たない。使える回数はエネルギーだけで決まる（DECISIONS 721）。
    const cd=this.g.energy===undefined ? m.reuse*(this.g.perk===1 ? .6:1) : 0;
    if(i===h.def.kit!.moves.length-1) h.skill=cd;
    else h.wait[i]=cd;
    return true;
  }
  private flag(h:Hero,again=false) {
    const r=unit(h)?.flagBearer?.radius;
    if(!r) return;
    const t=this.live().filter(a=>a!==h && Math.abs(a.x-h.x)<=r && Math.abs(a.depth-h.depth)<=r*.6)
      .sort((a,b)=>b.cooldown-a.cooldown)[0];
    if(t) this.hasten(t,again?TURN:.65);
  }
  afterImpact(f:Flight,h:Hero,at:Point,targets:Enemy[],damage:number) {
    const m=f.move;
    if(!m) return;
    const w=m.w,a=w.warhead;
    this.terrain(h,m,at,f.head.blastRadius);
    if(a.allyDrain && this.live().length) this.heal(h,lowest(this.live()),damage*a.allyDrain);
    if(a.rekindle) for(const e of targets) if(!e.hp) this.heal(h,h,h.maxHp*TEAM_PLAY.rekindleHeal);
    if(a.shield) for(const t of this.live()) if(gap2(t,at)<=a.shield.radius) this.shield(t,a.shield.amount*m.scale);
    if(a.puppetChase && targets.length) for(const p of this.pets) if(p.h===h) this.volley(p,a.puppetChase,targets[0]);
    if(w.flagHaste) this.flag(h);
  }
  bounce(s:Shot,first:Enemy) {
    const b=s.flight!.move!.w.bounce!;
    if((s.bounced??0)>=b.count) return false;
    s.hit.push(first);
    const next=this.foes(first,275).filter(e=>!s.hit.includes(e)).sort((a,b)=>gap2(a,first)-gap2(b,first))[0];
    if(!next) return false;
    const k=660/Math.max(1,gap2(next,s));
    s.bounced=(s.bounced??0)+1;
    s.vx=(next.x-s.x)*k;s.vd=(next.depth-s.depth)*k;s.vz=(next.stats.radius-s.z)*k;
    s.flight!.head.damage*=b.restitution;
    return true;
  }
  gate(s:Shot) {
    for(const a of this.fields) if(a.kind==='gate' && gap2(a,s)<a.radius) {
      const b=this.fields.find(z=>z.h===a.h&&z.kind==='gate'&&z!==a);
      if(!b) continue;
      s.gated=true;s.x=b.x;s.depth=b.depth??0;
      this.fx(b.move,b,125);this.g.area(pos(b,32),84,b.h,b.damage+78*b.move.scale,false);
      return;
    }
  }
  private projectiles(h:Hero,m:ValleyMove,from:ReturnType<typeof pos>,to:Point,power:number,duration?:number) {
    const w=m.w;
    const n=w.volley?.count??w.split?.count??1;
    const delta=(w.volley?.angleStep??(w.split?w.split.spreadDeg/(n-1):0))*Math.PI/180;
    const angle=Math.atan2((to.depth??0)-from.depth,to.x-from.x), length=Math.max(1,gap2(from,to));
    const ammo=h.fx.ammo;h.fx.ammo=undefined;
    for(let j=0;j<n;j++) {
      const shoot=()=>{
        const dir=angle+delta*(j-(n-1)/2);
        const aim={x:from.x+Math.cos(dir)*length,depth:from.depth+Math.sin(dir)*length,z:to.z};
        const s=this.g.fire(from,aim,h.index,kind(h)==='orb'?'bolt':kind(h)==='bullet'?'bullet':'arrow',
          w.split?power*w.split.child.damage/(w.warhead.damage||1):power,
          duration?length/duration:kind(h)==='orb'?590:790,duration,m);
        if(s.flight && ammo) this.g.links.modify(s.flight,ammo);
        if(j===0) this.g.emit('spark',from,63,m.color,undefined,m.art);
      };
      if(j && w.volley?.gap) this.later(j*w.volley.gap,shoot); else shoot();
    }
  }
  basic(h:Hero,target?:Enemy,draw?:DrawnAttack) {
    const m=normal(h)!, w=m.w;
    if(this.reason(h,0)) return;
    const d=unit(h)!, from=pos(h,h.z+37);
    const to=draw?.to??(target?pos(target,target.z+target.stats.radius):{...from,x:h.x+360*h.face});
    h.face=Math.sign(to.x-h.x)||h.face;
    h.cooldown=(draw?.recovery??h.def.interval)*(w.nextDelayMult??1)*(1-(d.lastStand?.speed??0)*(1-h.hp/h.maxHp));
    h.swing=Math.min(h.cooldown,.29);h.casting=false;
    const roll=w.dice?this.g.random.int(1,6):0;
    const power=(draw?.damage??m.power)*this.begin(h,m,0)*(roll?roll/3.5:1);
    if(roll===1) { this.g.emit('dirt',from,65); return; }
    if(roll===6) h.cooldown=.12;
    const prey=h.fx.prey;
    if(d.preyHunt && prey && onField(prey) && gap2(h,prey)<=620) {
      const s=this.g.fire(from,pos(prey,prey.z+prey.stats.radius),h.index,'arrow',power*d.preyHunt.mult,810);
      if(s.flight) { s.flight.homing=640; s.flight.color='#b589ff'; s.flight.prey=prey; }
    }
    if(w.warhead.turret) { this.addPet(h,m,to);return; }
    if(w.leap||w.melee) {
      const end=draw?.to??{...to,x:to.x+(w.iaiBodies?75:-34)*h.face};
      const slash:DrawnAttack=draw??{owner:h.index,from,to:end,kind:'slash',strength:1,damage:power,recovery:0,duration:0,radius:39};
      const foes=this.g.enemies.filter(e=>onField(e)&&inSlash(slash,e));
      if(w.leap?.ward) for(const a of this.live()) if(gap2(a,to)<155) this.shield(a,h.maxHp*.1*m.scale);
      const hit=()=>{
        this.fx(m,end,132,from);
        this.g.links.slash(h,slash,power,foes,m);
        if(draw||target) this.moveTo(h,end);
        if(w.leap?.landCrater) this.g.emit('dirt',end,120);
      };
      if(d.id==='cat_blades') {
        h.vz=310; h.grounded=false;h.evade=.21;
        this.later(.26,()=>{if(h.hp)hit();});
      } else hit();
    } else if(draw && (draw.kind==='orb' || draw.kind==='arrow')) {
      // 弓と魔法は山なり（DECISIONS 717）。着地点で当たり、岩を越える。
      const count=w.volley?.count??1;
      const ammo=h.fx.ammo; h.fx.ammo=undefined;
      for(let j=0;j<count;j++) {
        const dd=(j-(count-1)/2)*(w.volley?.angleStep??0)*.15;
        const orb={...draw,to:{...draw.to,depth:cap(draw.to.depth+dd*30,VALLEY.front,VALLEY.back)}};
        orb.to.z=liftAt(this.g.terrain,orb.to);
        const flight=this.g.links.flight(h,from,power,draw.radius+w.warhead.blastRadius*.25,m);
        if(ammo) this.g.links.modify(flight,ammo);
        const launch=()=>this.g.impacts.push({...orb.to,owner:h.index,delay:orb.duration,power,radius:orb.radius,orb,flight});
        if(j && w.volley?.gap) this.later(j*w.volley.gap,launch); else launch();
      }
    } else this.projectiles(h,m,from,to,power,draw?.duration);
    h.fx.blast=1;
  }
}
