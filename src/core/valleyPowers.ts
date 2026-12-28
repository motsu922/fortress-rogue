import { ACTION_SEC as TURN, SKILL_SCALE, type ValleyMove } from '../data/valleyKit';
import { liftAt } from './valleyTerrain';
import { TEAM_PLAY } from '../data/synergies';
import { FIELD_PULSE, HAIL } from '../data/weapons';
import { ENERGY, QUIRK, energyOf, modPower, tossPower } from '../data/valleyEnergy';
import { bloomPower } from '../data/control';
import { coverHeal } from '../data/skillLevels';
import { PACE, VALLEY } from '../data/scroll';
import { linkFor } from '../data/links';
import { inSlash, type DrawnAttack } from './drawnAttack';
import { cap, gap2, kind, lowest, normal, onField, pos, unit, ValleyEffects } from './valleyEffects';
import type { Hero, Enemy, Point, Shot, SkillTarget } from './scrollBattle';
import type { Flight } from './valleyLinks';

const AIM_RANGE = 620;
/** 雷雲が雷を落とす半径と、聖域の半径 */
const STORM=610, HAVEN=130;
/** 技の効果が届く範囲。aid：仲間に効く、harm：敵に効く */
export interface Area extends Point { depth:number; r:number; tone:'aid'|'harm'; stay:boolean; cone?:{dir:number;half:number} }
export function waitFor(h:Hero,i:number) {
  return i===((h.def.kit?.moves.length??1)-1) ? h.skill : h.wait[i]??0;
}
export function isSelf(m:ValleyMove) {
  const w=m.w;
  return !!(w.instant||w.hideSelf||w.cast || w.revive || w.warhead.ammoMod);
}
export function radiusFor(m:ValleyMove) {
  const w=m.w,a=w.warhead;
  return a.heal?.radius??a.buff?.radius??a.ammoMod?.radius??a.zone?.radius??a.pull?.radius??
    (w.smoke && 'radius' in w.smoke ? w.smoke.radius : w.melee?.reach || a.blastRadius || 42);
}

/** 選んだ敵へ踏み込める最大の距離 */
const LUNGE=340;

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
    if(h.charge) return '発動中';
    if(waitFor(h,i)>0) return Math.ceil(waitFor(h,i))+'秒';
    if(w.cast==='wrathBurst' && !h.fx.wrath) return '被弾後';
    // イグニス：燃えている間は重ねられない。命を使い切らない（DECISIONS 741）
    if(w.lifeFlame && this.g.energy!==undefined && h.fx.actions) return '燃焼中';
    if(w.lifeFlame && this.g.energy!==undefined && h.hp<=h.maxHp*QUIRK.life.hp) return 'HP不足';
    if(w.volleyMult && !w.selfShield && !this.pets.some(p=>p.hp>0 && p.h.hp)) return '召喚後';
    if(w.carry && !this.live().some(a=>a!==h && gap2(a,h)<=155)) return '仲間の近くで';
    if((w.cast==='rescue' || w.cast==='encore'||w.bannerCall) && !this.raises(h,m) && !this.live().some(a=>a!==h)) return '仲間が必要';
    if(w.revive && h.fx.prayed) return '使用済み';
    if(w.revive && this.g.heroes.every(a=>a.hp)) return '仲間が倒れたら';
    if(w.warhead.bloom && !this.g.enemies.some(onField)) return '敵が必要';
    return '';
  }
  /** 倒れた仲間を起こせる状態の、復活の技か（DECISIONS 749） */
  private raises(h:Hero,m:ValleyMove) {
    const r=this.g.energy===undefined || h.fx.prayed ? undefined : QUIRK.raise.of[h.def.id+':'+m.w.id];
    return r && this.g.heroes.some(a=>!a.hp) ? r : undefined;
  }
  private raise(h:Hero,down:Hero,rate:number) {
    if(down.hp || this.g.state!=='play') return;
    this.g.thank('revive',h.index,down,1);
    Object.assign(down,{hp:Math.round(down.maxHp*rate),dead:0,x:h.x-45*h.face,z:h.z,depth:h.depth,evade:1,hit:0,vx:0,vz:0,swing:0,downBy:undefined});
    this.g.emit('holy',down,150,'#fff0a8',pos(h,36),'heal');
  }
  /** 技のエネルギー。技ごとの待ち時間の戦闘では0 */
  price(h:Hero,i:number) {
    if(this.g.energy===undefined) return 0;
    const m=h.def.kit!.moves[i], f=h.fx;
    const near=m.w.cast==='rescue' && this.live().some(t=>t!==h && t.hp<=t.maxHp*QUIRK.wing.hp);
    if(m.w.lifeFlame && h.def.id==='life_mage') return 0;
    const base=near ? QUIRK.wing.cost : h.def.id==='gambler' && m.w.id==='rail' ? f.luck ?? energyOf(h.def.id,m).cost : energyOf(h.def.id,m).cost;
    if(h.def.id==='quick_gunner' && m.w.id==='triple_shot' && f.rapid>=QUIRK.rapid) return 0;
    const off=f.meal-(this.raises(h,m) ? QUIRK.raise.cost : 0)+(m.w.id==='grand_finale' ? Math.min(QUIRK.strings,this.pets.filter(p=>p.hp>0).length) : 0)+(m.w.cast==='abyss' ? this.pets.filter(p=>p.h===h && p.hp>0).length : 0)+
      (h.def.id==='baldo' && m.w.id==='bulwark' && h.hp<=h.maxHp*QUIRK.gate.hp ? QUIRK.gate.off : 0)+(m.w.id==='blizzard' && f.howl ? QUIRK.howl : 0)+(this.backed(h,m) ? QUIRK.field : 0)+(h.def.id==='crimson_sword' && h.hp<=h.maxHp*QUIRK.rage.hp ? QUIRK.rage.off : 0);
    return off ? Math.max(1,base-off) : base;
  }
  /** ジークの雷雲・アストレアの星門が出ている間の大技（DECISIONS 740） */
  private backed(h:Hero,m:ValleyMove) {
    const kind=h.def.id==='storm_dragoon' && m.w.id==='thunder_spear' ? 'storm' : h.def.id==='star_princess' && m.w.id==='airstrike' ? 'gate' : '';
    return !!kind && this.fields.some(f=>f.h===h && f.kind===kind);
  }
  /** 仲間1人だけに渡す技（弁当）。エネルギー制の戦闘だけ（DECISIONS 734） */
  private gift(h:Hero,m:ValleyMove) { return this.g.energy!==undefined && h.def.id==='porter' && !!m.w.warhead.buff; }
  /** エルドの鐘：場所を問わず仲間全員に響き、次の技まで残る（DECISIONS 749） */
  private bell(h:Hero,m:ValleyMove) { return this.g.energy!==undefined && h.def.id==='twilight_priest' && !!m.w.warhead.buff; }
  /** 渡す相手：狙った所にいちばん近い仲間。おまかせなら、技のコストが高い仲間 */
  private receiver(h:Hero,at?:Point) {
    const mates=this.live().filter(a=>a!==h);
    if(at) return mates.sort((a,b)=>gap2(a,at)-gap2(b,at))[0] as Hero|undefined;
    const worth=(a:Hero)=>Math.max(0,...a.def.kit!.moves.map((m,i)=>i && m.power>0 ? this.price(a,i) : 0))-(a.fx.meal ? 20 : 0);
    return mates.sort((a,b)=>worth(b)-worth(a))[0] as Hero|undefined;
  }
  /** 技1回の威力のめやす（防御に合う相手を選ぶため） */
  blow(h:Hero,i:number) { const m=h.def.kit!.moves[i]; return m.power*(this.g.energy===undefined ? 1 : energyOf(h.def.id,m).power*this.g.skillPower); }
  aim(h:Hero,i:number,at?:Point) {
    const m=h.def.kit!.moves[i], w=m.w;
    if(this.gift(h,m)) return pos(this.receiver(h,at)??h);
    if(w.cast==='rescue') return pos(at ?? lowest(this.live().filter(t=>t!==h)) ?? h);
    if(w.cast==='encore' && at) return pos(at);
    if(isSelf(m)) return pos(h);
    const aid=w.warhead.heal || w.warhead.buff || w.warhead.zone?.kind==='heal';
    const target=at ?? (aid ? lowest(this.live()) : this.g.target(h,true)) ?? {x:h.x+h.face*315,depth:h.depth,z:0};
    const reach=w.breath?.maxRange??(w.melee?145:w.smoke?385:AIM_RANGE);
    const fraction=Math.min(1,reach/Math.max(1,gap2(h,target)));
    return { x:cap(h.x+(target.x-h.x)*fraction,36,this.g.edge+85),
      depth:cap(h.depth+((target.depth??0)-h.depth)*fraction,VALLEY.front,VALLEY.back),z:34 };
  }
  /**
   * 技の効果が届く範囲（DECISIONS 771）。溜めの間の予告と、放った直後の表示に使う。1体だけ・全員・画面全体に効く技は空。
   * stay：放った後も場に残る（残っている間は fields の側で描く）
   */
  areas(h:Hero,i:number,to:Point=this.aim(h,i)):Area[] {
    const m=h.def.kit!.moves[i],w=m.w,a=w.warhead,at=pos(to),me=pos(h);
    const one=(p:Point,r:number,tone:Area['tone'],stay=false):Area[]=>[{x:p.x,depth:p.depth??0,z:0,r,tone,stay}];
    const out:Area[]=[];
    if(unit(h)?.fieldForm?.cast===w.id) out.push(...one(me,unit(h)!.fieldForm!.radius,'harm',true));
    if(w.breath) {
      const b=w.breath,dir=Math.atan2((at.depth-me.depth),at.x-me.x);
      return [{...me,r:cap(gap2(me,at),b.minRange,b.maxRange),tone:'harm',stay:false,cone:{dir,half:b.halfDeg*Math.PI/180}}];
    }
    if(w.cast==='hail') return [...out,...one(me,radiusFor(m),'harm')];
    if(w.cast==='wrathBurst'||w.cast==='soulChain') return one(me,a.blastRadius,'harm');
    if(w.cast==='abyss') return this.pets.filter(p=>p.h===h).flatMap(p=>one(p,a.blastRadius,'harm'));
    if(w.cast==='rescue') return one(at,a.blastRadius,'harm');
    if(w.instant) return w.instant.kind==='storm' ? one(me,STORM,'harm',true) : one(me,HAVEN,'aid',true);
    if(w.bannerCall) return this.g.energy===undefined ? [] : one(me,QUIRK.flag.call.radius,'aid',true);
    if(w.carry) return this.g.energy===undefined ? [] : one(at,this.tossRadius(w),'harm');
    if(w.cast||w.teamShield||w.hideSelf||w.lifeFlame||w.revive||w.volleyMult||a.turret||a.ammoMod||this.gift(h,m)||this.bell(h,m)) return out;
    if(a.purgeReturn) return one(me,a.purgeReturn.radius,'aid');
    if(a.zone) return [...out,...one(at,a.zone.radius,a.zone.kind==='heal' ? 'aid' : 'harm',true)];
    if(a.heal||a.buff) return unit(h)?.flagBearer ? one(at,this.flagSize(m),'aid',true) : one(at,radiusFor(m),'aid');
    if(a.keg) return one(at,a.keg.blastRadius,'harm',true);
    if(a.gate) return [...one(me,48,'aid',true),...one(at,48,'aid',true)];
    if(a.wall||a.vineWall) return [...out,...one(at,a.vineWall?74:w.wallRadius??57,'aid',true)];
    if(a.pull) return one(at,a.pull.radius,'harm');
    if(w.airstrike) {
      const r=w.airstrike,n=r.bombs;
      return Array.from({length:n},(_,j)=>one({...at,x:at.x+(j-(n-1)/2)*r.spacing},r.bomb.blastRadius,'harm')[0]);
    }
    if(a.shield) out.push(...one(at,a.shield.radius,'aid'));
    if(a.cluster) return [...out,...one(at,a.cluster.spread+a.cluster.blastRadius,'harm')];
    if(w.smoke) return 'radius' in w.smoke ? one(at,w.smoke.radius,'harm') : [];
    return !w.melee && !w.leap && a.blastRadius>=40 ? [...out,...one(at,a.blastRadius,'harm')] : out;
  }
  /** 旗印の旗が効く半径 */
  private tossRadius(w:ValleyMove['w']) { return QUIRK.toss.radius*(w.tossBoost?1.2:1); }
  private flagSize(m:ValleyMove) { return radiusFor(m)*(this.g.energy===undefined ? 1 : QUIRK.flag.wide); }
  /** 指示された技がオートの狙いで届く距離。相手が要らない技は Infinity（DECISIONS 721） */
  reachOf(h:Hero,i:number) {
    const m=h.def.kit!.moves[i],w=m.w,a=w.warhead;
    if(this.gift(h,m)) return Infinity;
    if(w.cast==='hail') return radiusFor(m);
    if(w.cast==='wrathBurst'||w.cast==='soulChain') return a.blastRadius;
    if(isSelf(m)||a.heal||a.buff||a.zone?.kind==='heal') return Infinity;
    if(w.melee) return 125;
    if(w.breath) return w.breath.maxRange;
    return w.smoke ? 385 : 560;
  }
  auto(h:Hero,target:Enemy|undefined,range:number) {
    if(h.swing>0 || h.charge || this.g.time<h.fx.nextAuto || !target || range>500) return false;
    h.fx.nextAuto=this.g.time+.13;
    const moves=h.def.kit!.moves;
    const ally=lowest(this.live());
    const e=this.g.energy;
    // 共有エネルギー：指示された技を優先し、ふだんは強い技の分までためる。コンボがつながる間は、ためずに続ける。
    const stop=this.g.winding(target) && range<=125 && moves.some(m=>m.w.melee?.stun);
    if(e!==undefined && !stop && (this.g.heroes.some(a=>a.order) || e<ENERGY.autoSave && !this.comboFor(h).length && h.fx.rapid<QUIRK.rapid && !h.fx.howl && !moves.some((m,i)=>this.backed(h,m) || this.raises(h,m) || m.w.lifeFlame && h.hp>h.maxHp*QUIRK.life.auto && !this.reason(h,i) || m.w.id==='smoke_flash' && this.g.time<h.fx.veil || m.w.id==='leaf_arrow' && target.fx.root>0) && h.fx.wrath<h.maxHp*QUIRK.scales.auto && ally.hp/ally.maxHp>.55)) return false;
    const need=ally.hp/ally.maxHp<.85;
    // グレンが火竜の間は、咆哮の分をほかの仲間が使わずに残す（DECISIONS 736）。
    if(e!==undefined && !need && !h.form && this.live().some(a=>a.form)) return false;
    // 優先順位は状況で変わる。準備技を使った直後に条件を満たした大技を選べる。
    let choice=-1, score=-99;
    for(let i=1;i<moves.length;i++) {
      if(this.reason(h,i) || this.price(h,i)>(e??0)) continue;
      const m=moves[i], w=m.w, a=w.warhead;
      let priority=i+1;
      if(a.heal||a.zone?.kind==='heal') {if(!need && !this.raises(h,m)) continue; priority=12;}
      if(w.cast==='rescue' && need) priority=12;
      if(w.revive || this.raises(h,m)) priority=14;
      if(w.id==='leaf_arrow' && e!==undefined && target.fx.root>0) priority=9;
      if(w.id==='vine_bind' && e!==undefined && target.fx.root>0) continue;
      if(w.id==='night_fireworks' && e!==undefined && this.g.enemies.filter(t=>onField(t) && gap2(t,target)<170).length>=QUIRK.bloom.foes) priority=9;
      if(e!==undefined && this.backed(h,m)) priority=11;
      if(e!==undefined && (w.id==='storm_cloud'||w.id==='star_gate') && this.fields.some(f=>f.h===h && f.kind===(a.gate?'gate':'storm'))) continue;
      if(w.hideSelf && range>160 && !this.g.warning) continue;
      if(w.instant?.kind==='sanctuary' && !need && !this.g.warning) continue;
      if(w.melee && range>125 || w.cast==='hail' && range>radiusFor(m) || w.breath && range>w.breath.maxRange) continue;
      if((w.cast==='wrathBurst'||w.cast==='soulChain') && range>a.blastRadius) continue;
      if(w.cast==='soulChain' && !this.pets.some(p=>p.h===h)) priority=5;
      // シノのおまかせは、一閃まで続けられる分があるときだけ影を渡る（DECISIONS 741）
      if(w.id==='smoke_step' && e!==undefined && (this.g.time<h.fx.veil || e<ENERGY.autoSave)) continue;
      if(w.id==='smoke_step' && !h.fx.actions) priority=7;
      if(w.id==='smoke_flash' && !h.fx.actions && !h.wait[1]) continue;
      if(w.cast==='lifeFlame' && e!==undefined && h.hp<=h.maxHp*QUIRK.life.auto) continue;
      if(w.cast==='lifeFlame' && !h.fx.actions) priority=6;
      if(w.id==='big_magnet' && !target.fx.magnet) priority=6;
      if(w.id==='powder_keg' && !this.fields.some(f=>f.kind==='keg'&&f.h===h)) priority=6;
      if(a.bloom && !this.g.enemies.some(e=>onField(e) && this.debuffs(e))) continue;
      if(a.ammoMod && this.live().some(t=>t.fx.ammo)) continue;
      if(this.gift(h,m) && (!this.receiver(h) || this.live().some(t=>t.fx.meal))) continue;
      // 決闘中はかけ直さず、狙撃の分をためる。改造薬は、狙っている相手の防御に合う方を使う（DECISIONS 734）。
      if(a.duel && e!==undefined && h.fx.duel) continue;
      if(a.ammoMod && e!==undefined) priority=a.ammoMod.parts.some(p=>p.kind==='homing')===['plate','hide'].includes(target.stats.armor?.kind??'') ? 9 : 2;
      if(h.def.id==='gambler' && w.id==='rail' && this.price(h,i)>QUIRK.dice.auto) continue;
      if(w.cast==='encore' && !this.raises(h,m)) {
        if(e===undefined) { if(!this.live().some(t=>t!==h&&t.fx.last>=0)) continue; }
        else { const t=this.echoer(h); if(!t || energyOf(t.def.id,t.def.kit!.moves[t.fx.echo!.slot]).cost<QUIRK.echo) continue; priority=9; }
      }
      if(this.bell(h,m)) { if(this.live().some(t=>t!==h && t.fx.toll) && !this.raises(h,m)) continue; priority=Math.max(priority,7); }
      // 立てた旗が残っている間は、同じ旗を立て直さない
      if(e!==undefined && this.fields.some(f=>f.h===h && f.kind==='banner' && f.move===m)) continue;
      if(w.bannerCall && e!==undefined) { if(this.g.time<this.g.surge) continue; priority=8; }
      if(a.bloom && e!==undefined && this.seeds()>=QUIRK.seed.need) priority=8;
      if(a.purgeReturn && e!==undefined && this.wounds(h).length) priority=7;
      if(a.sleep && e!==undefined && (target.boss || target.fx.sleep>0)) continue;
      if(w.cast==='familiarBoost' && !this.pets.length) continue;
      if(w.warhead.turret && this.pets.some(p=>p.h===h)) continue;
      if(unit(h)?.fieldForm?.cast===w.id && h.form) continue;
      if(w.cast==='wrathBurst') { if(e!==undefined && h.fx.wrath<h.maxHp*QUIRK.scales.auto) continue; priority=8; }
      if(e!==undefined && h.fx.brace && a.wall) continue;
      if(w.id==='drill_shot' && e!==undefined && target.stats.armor && !target.fx.bare) priority=9;
      if(this.suits(h,m)) priority+=4;
      if(w.melee?.stun && this.g.winding(target)) priority=13;
      if(e!==undefined) {
        // 待ち時間が無いので、張ったままの盾や同じ技をくり返さない。
        if((w.teamShield||a.shield) && this.live().every(t=>t.fx.barrier>0)) continue;
        if(h.castSlot===i) priority-=4;
      }
      if(priority>score) {score=priority;choice=i;}
    }
    if(choice<0) return false;
    if(!this.cast(h,choice)) return false;
    // おまかせでは、続けて同じ仲間だけがエネルギーを使わないように順番を譲る。
    if(e!==undefined) h.fx.nextAuto=this.g.time+(((unit(h)?.fieldForm||['storm_dragoon','star_princess','shino','life_mage'].includes(h.def.id)) && choice===1 || h.def.id==='elf_archer' && choice===2) ? h.def.id==='glen' ? 2 : 1 : ENERGY.autoTurn);
    return true;
  }
  /** アンコールの相手：いちばん最近に技を使った仲間 */
  private echoer(h:Hero) { return this.live().filter(t=>t!==h && t.fx.echo).sort((a,b)=>b.fx.echo!.at-a.fx.echo!.at)[0] as Hero|undefined; }
  private seeds() { return this.g.enemies.filter(onField).reduce((n,e)=>n+this.debuffs(e),0); }
  /** 祓える傷のある仲間（自分も） */
  private wounds(h:Hero) { return this.live().filter(a=>gap2(h,a)<=(h.def.kit!.moves.find(m=>m.w.warhead.purgeReturn)?.w.warhead.purgeReturn!.radius??0) && this.g.time-a.fx.hurtAt<QUIRK.purge.sec); }
  /** 仲間が最後に使った技を、無料でもう一度。溜めの間は、ふだんの技と同じく狙いを選べる */
  private echo(t:Hero) {
    const slot=t.fx.echo?.slot;
    if(slot===undefined || !t.hp) return;
    if(t.charge) { this.later(.1,()=>this.echo(t)); return; }
    if(this.reason(t,slot)) return;
    t.fx.echo=undefined;
    const m=t.def.kit!.moves[slot], left=ENERGY.cast.windup[energyOf(t.def.id,m).cost>=ENERGY.cast.big ? 1 : 0], to=this.aim(t,slot);
    t.pending=undefined; t.swing=0; t.castSlot=slot; t.skills++;
    t.charge={slot,left,max:left,full:false,paid:0,manual:false,by:[],count:1};
    this.g.events.push({kind:'cast',...to,n:0,color:m.color,from:pos(t,36),helper:t.index,skillName:m.name});
  }
  /** 技をおまかせにしたとき、作戦に合う技を先に選ぶ */
  private suits(h:Hero,m:ValleyMove) {
    const w=m.w,a=w.warhead;
    switch(h.style) {
      case 'guard': return !!(w.teamShield||w.selfShield||w.entryShield||a.wall||a.vineWall||a.shield||a.buff?.shield||w.instant?.kind==='sanctuary');
      case 'attack': return m.power>0 && !isSelf(m) && !a.heal && !a.buff;
      default: return false;
    }
  }
  private begin(h:Hero,m:ValleyMove,i:number) {
    const w=m.w,f=h.fx,d=unit(h)!;
    // シノ：影渡りの力は、ふつうの居合い斬りでは使わず、紅月一閃まで残す（DECISIONS 741）
    const veiled=!i && (this.g.time<f.veil || f.toll);
    let power=(h.form ? d.fieldForm!.attack : 1)*(h.buff||h.encore?1.3:1)*
      (this.g.perk===0?1.4:1)*(f.actions && !veiled?f.boost:1);
    if(this.g.energy!==undefined && i) power*=energyOf(h.def.id,m).power*this.g.skillPower;
    f.drainShot=undefined;
    if(f.drainActions && !w.lifeFlame) {
      f.drainShot=h.def.kit!.moves.find(t=>t.w.lifeFlame)?.w.lifeFlame?.drain;
      f.drainActions--;
    }
    if(f.actions>0 && !veiled && !w.lifeFlame && !w.hideSelf && --f.actions===0) { f.boost=1; f.toll=false; }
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
    if(d.twinTurn && !(w.lifeFlame && this.g.energy!==undefined)) {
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
  /** 技を使う。エネルギー制では払ってから溜めに入り、release で効果が出る（DECISIONS 725） */
  cast(h:Hero,i:number,at?:Point,foe?:Enemy) {
    if(i<1||this.g.state!=='play'||this.g.choosing||this.reason(h,i)) return false;
    let full=false;
    if(this.g.energy!==undefined) {
      if(this.g.energy<this.price(h,i)) return false;
      full=this.g.energy>=ENERGY.max;
      const paid=this.price(h,i);
      this.g.energy-=paid; if(paid) h.fx.meal=0;
      if(h.def.id==='quick_gunner' && h.def.kit!.moves[i].w.id==='triple_shot') h.fx.rapid=paid ? h.fx.rapid+1 : 0;
      const c=ENERGY.cast, m=h.def.kit!.moves[i], to=this.aim(h,i,at), left=c.windup[energyOf(h.def.id,m).cost>=c.big ? 1 : 0];
      h.face=Math.sign(to.x-h.x)||h.face;
      h.pending=undefined; h.swing=0; h.castSlot=i;
      const by=this.comboFor(h), count=by.length ? this.g.tied!.count+1 : 1;
      this.g.tied={last:h.index,by:[...(by.length ? this.g.tied!.by.filter(n=>n!==h.index) : []),h.index],count,until:this.g.time+left+this.window(h)};
      h.charge={slot:i,left,max:left,full,paid,at,foe,manual:this.g.manualNow,by,count};
      h.skills++;
      this.g.events.push({kind:'cast',...to,n:paid,color:m.color,from:pos(h,36),helper:h.index,skillName:m.name});
      return true;
    }
    return this.fireSkill(h,i,at);
  }
  /** 予約と溜めで同じ判定を使う。自分中心・全員への技は対象を取らない。 */
  picks(h:Hero,slot=h.charge?.slot):SkillTarget['kind']|undefined {
    if(slot===undefined) return;
    const m=h.def.kit?.moves[slot];
    if(!m) return;
    if(this.otherOnly(h,slot)) return this.live().some(a=>a!==h) ? 'mate' : undefined;
    if(this.bell(h,m) || isSelf(m) || m.w.teamShield || m.w.volleyMult || m.w.bannerCall || m.w.lifeFlame) return;
    const a=m.w.warhead;
    return a.heal||a.buff||a.zone?.kind==='heal' ? 'mate' : 'foe';
  }
  private otherOnly(h:Hero,slot:number) {
    const m=h.def.kit?.moves[slot];
    return !!m && (this.gift(h,m) || m.w.cast==='rescue' || m.w.cast==='encore');
  }
  aidReach(h:Hero,slot:number) { return this.otherOnly(h,slot) ? Infinity : AIM_RANGE; }
  accepts(h:Hero,slot:number,target:SkillTarget) {
    return this.picks(h,slot)===target.kind && !(target.kind==='mate' && target.index===h.index && this.otherOnly(h,slot));
  }
  pick(h:Hero|undefined,at:Point,foe?:number,mate?:number) {
    const c=h?.charge, kind=h && this.picks(h);
    if(!h || !c || !kind) return;
    if(this.otherOnly(h,c.slot) && (mate===undefined || mate===h.index || !this.g.heroes[mate]?.hp)) return;
    const e=kind==='foe' && foe!==undefined ? this.g.enemies[foe] : undefined;
    c.foe=e && onField(e) ? e : undefined;
    c.mate=kind==='mate' && this.g.heroes[mate??-1]?.hp ? mate : undefined;
    c.at={x:at.x,depth:at.depth??0,z:34}; c.picked=true;
    h.face=Math.sign((c.foe??this.g.heroes[c.mate??-1]??c.at).x-h.x)||h.face;
  }
  /** 溜めている技の、いまの狙い先 */
  goal(h:Hero):Point {
    const c=h.charge!, mate=c.mate===undefined ? undefined : this.g.heroes[c.mate];
    return this.aim(h,c.slot,c.foe && onField(c.foe) ? pos(c.foe,34) : mate?.hp ? pos(mate) : c.at);
  }
  /** コンボの受付。導きの指輪（秘宝）で延びる */
  private window(h:Hero) { return ENERGY.combo.window+(unit(h)?.linkPadAdd ? 1 : 0); }
  /** いま h が技を使うと乗る、前の仲間（使った順）。つながらなければ空 */
  comboFor(h:Hero):number[] {
    const c=this.g.tied;
    if(!c || c.last===h.index || this.g.time>c.until) return [];
    return c.by.filter(i=>i!==h.index).slice(-ENERGY.combo.helpers);
  }
  /** 溜め終わり。狙った相手が動いていれば、今の場所へ撃つ */
  release(h:Hero) {
    const c=h.charge!, m=h.def.kit!.moves[c.slot];
    // 選んだ敵が武器の届かない所なら、そばまで踏み込んで当てる。
    if(c.picked && c.foe && onField(c.foe) && m.w.melee) {
      const e=c.foe, far=gap2(h,e)-90, go=Math.min(LUNGE,far)/Math.max(1,gap2(h,e));
      if(far>0) this.moveTo(h,{x:h.x+(e.x-h.x)*go,depth:h.depth+(e.depth-h.depth)*go,z:0});
    }
    const at=this.goal(h); h.charge=undefined; h.tie=undefined;
    // 溜め終わりまでに指定した仲間が倒れた場合、別の仲間へ勝手に援護を移さない。
    if(this.reason(h,c.slot) || (c.mate!==undefined && !this.g.heroes[c.mate]?.hp)) {
      this.g.gainEnergy(c.paid);
      if(this.g.tied?.last===h.index) this.g.tied=undefined;
      return;
    }
    if(this.g.tied?.last===h.index) this.g.tied.until=this.g.time+this.window(h);
    if(c.by.length) {
      h.tie=this.g.links.tie(h,m,c.by);
      this.g.events.push({kind:'combo',...pos(h,60),n:c.by.length,color:h.tie.flight.color!,helper:c.by[c.by.length-1],linkCount:c.count,
        linkName:c.by.map(i=>linkFor(this.g.heroes[i].def.id,this.g.heroes[i].def.base)?.name).filter(Boolean).join('＋')});
    }
    this.g.manualNow=c.manual;
    this.fireSkill(h,c.slot,at,c.full,c.foe,c.mate);
    if(c.paid) this.g.refillOpening();
    this.g.manualNow=false;
  }
  private fireSkill(h:Hero,i:number,at?:Point,full=false,foe?:Enemy,mate?:number) {
    const slow=this.g.energy!==undefined, c=ENERGY.cast;
    this.caster=h.index;
    this.casting=this.g.energy===undefined ? 0 : energyOf(h.def.id,h.def.kit!.moves[i]).power*this.g.skillPower;
    this.up=1+PACE.chainManual*(h.tie?.by.length??0);
    const m=h.def.kit!.moves[i], w=m.w, a=w.warhead, d=unit(h)!;
    const to=this.aim(h,i,at),from=pos(h,36);
    h.face=Math.sign(to.x-h.x)||h.face;
    h.swing=slow ? c.swing : .44; h.casting=true; h.castSlot=i; h.pending=undefined;
    if(!w.freeAction) h.cooldown=Math.max(.32*(w.nextDelayMult??1),h.cooldown);
    // ルミナの癖：満タンから撃つ隕石は強い。
    const charged=full && h.def.id==='vulcan' && w.id==='meteor' ? QUIRK.meteor : 1;
    const gate=w.airstrike && this.backed(h,m) ? h.def.kit!.moves.find(t=>t.w.gateBoost)?.w.gateBoost??0 : 0;
    const boost=this.begin(h,m,i)*charged*(1+gate), power=m.power*boost;
    // 着弾までの時間。ここで狙う物だけ。弾・突き・味方への技は、それ自体が見える
    const flies=!w.smoke && !w.breath && !w.cast && !w.teamShield && !w.instant && !w.hideSelf && !w.lifeFlame && !w.bannerCall && !w.volleyMult && !w.carry &&
      !(a.heal||a.buff||a.ammoMod) && !w.melee && !w.leap && !a.turret && !a.keg && !a.gate && a.zone?.kind!=='heal' && !this.shoots(m);
    const drop=!!(w.airstrike||w.meteor);
    const travel=!slow ? drop ? .32 : .16 : drop ? c.meteor : cap(gap2(h,to)/c.speed,c.lo,c.hi);
    if(slow && w.cast!=='encore') h.fx.echo={slot:i,at:this.g.time};
    if(!slow) h.skills++;
    else this.g.events.push({kind:'launch',...to,n:flies ? travel : 0,color:m.color,from,helper:h.index,radius:radiusFor(m),areas:this.areas(h,i,to),foe,technique:w.id,heroArt:m.art});
    this.tune(h,m,this.shoots(m));
    if(slow && h.def.id==='setsuna') h.fx.howl=w.id==='frozen_ground';
    if(slow && h.def.id==='dragonblood' && w.id==='bulwark') h.fx.brace=QUIRK.scales.sec;
    if(h.def.id==='drax_hunter' && a.root) h.fx.net={paid:false};
    if(w.id==='vine_bind' && slow) for(const t of this.live()) this.shield(t,h.maxHp*QUIRK.vine*m.scale);
    if(w.id==='root_arrow') h.fx.hunt=undefined;
    h.fx.leaf=0;
    h.fx.line=slow && ['iron_gunner','firework_maker'].includes(h.def.id) ? new Set() : undefined;
    const mates=this.live();
    const emit=()=>this.fx(m,to,radiusFor(m)*2,from);
    const others=mates.filter(t=>t!==h).sort((a,b)=>b.fx.last-a.fx.last);
    const selected=mate===undefined ? undefined : others.find(t=>t.index===mate);
    // 敵が重なっているときも、範囲内なら指定した敵を優先。
    const victim=(radius:number)=>foe && onField(foe) && gap2(to,foe)<=radius+foe.stats.radius ? foe : this.near(to,radius);
    if(w.smoke) {
      this.g.emit('dirt',from,110);
      this.g.emit('dirt',to,120);
      this.moveTo(h,to); h.evade=.46;
      if('boost' in w.smoke) {
        this.boost(h,1+(w.smoke.boost-1)*m.scale);
        h.fx.decoy=TURN;
        if(slow) h.fx.veil=this.g.time+QUIRK.veil.sec;
        h.cooldown*=.5;
        h.skill=Math.max(0,h.skill-TURN*.5);
      }
      else {
        const e=victim(w.smoke.radius),veil=this.g.time<h.fx.veil;
        h.fx.veil=0;
        if(e) {
          this.g.events.push({kind:'cut',...pos(e,35),n:145,color:m.color,from:{x:e.x-145,depth:e.depth,z:15},heroArt:'cut',technique:'smoke_flash'});
          this.later(.27,()=>{
            const alive=e.hp>0;
            this.g.strike(e,h,power,true,undefined,m);
            if(veil && alive && e.hp<=0) this.g.quirk(h,QUIRK.veil.gain);
          });
        }
      }
    } else if(w.breath) {
      const angle=Math.atan2(to.depth-h.depth,to.x-h.x);
      const b=w.breath,r=cap(gap2(h,to),b.minRange,b.maxRange);
      const end={x:h.x+Math.cos(angle)*r,depth:h.depth+Math.sin(angle)*r,z:34};
      this.g.events.push({kind:'fire',...end,n:r,color:m.color,from,cone:b.halfDeg});
      if(a.zone) this.terrain(h,m,end,0);
      for(const e of this.foes(h,r)) {
        const x=e.x-h.x,y=e.depth-h.depth,t=x*Math.cos(angle)+y*Math.sin(angle);
        if(t<0||Math.abs(y*Math.cos(angle)-x*Math.sin(angle))>t*Math.tan(b.halfDeg*Math.PI/180)+e.stats.radius) continue;
        this.later(b.duration*t/r,()=>{
          this.g.strike(e,h,power,true,undefined,m);
          if(a.vuln && e.hp>0) e.vuln=Math.max(e.vuln,a.vuln);
          if(a.knockback) this.g.fling(e,h.face,a.knockback*(slow ? 1 : 3));
        });
      }
    } else if(w.cast==='hail') {
      const center=pos(h),r=radiusFor(m);
      this.terrain(h,m,center,0);
      this.fx(m,center,r*2);
      for(let j=0;j<HAIL.waves;j++) this.later((j+1)*HAIL.interval,()=>{
        for(const e of this.foes(center,r)) {
          this.g.strike(e,h,power/HAIL.waves,false,undefined,m);
          if(a.vuln && e.hp>0) e.vuln=Math.max(e.vuln,a.vuln);
        }
      });
    } else if(w.cast==='bloom' && a.bloom) {
      const flower=a.bloom;
      const seeds=this.seeds();
      if(slow && h.def.id==='flower_fairy' && seeds>=QUIRK.seed.need) this.g.quirk(h,QUIRK.seed.gain);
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
      const ally=selected??lowest(others);
      this.moveTo(h,ally); this.heal(h,ally,ally.maxHp*TEAM_PLAY.wing.rescue*m.scale);
      for(const e of this.foes(h,a.blastRadius)) {
        this.g.strike(e,h,power,true,undefined,m);
        if(a.knockback) this.g.fling(e,Math.sign(e.x-h.x)||1,a.knockback);
      }
      emit();
    } else if(w.revive) {
      // 倒れた仲間をそばに起こす（見下ろしの戦闘では不発だった。DECISIONS 739）
      const down=this.g.heroes.filter(a=>!a.hp).sort((a,b)=>b.maxHp-a.maxHp)[0];
      if(down) {
        h.fx.prayed=true;
        this.raise(h,down,w.revive);
      }
      emit();
    } else if(w.teamShield) {
      for(const t of mates) this.shield(t,(d.defense??0)*w.teamShield.mult*m.flat*.54);
    } else if(w.instant) {
      const storm=w.instant.kind==='storm';
      // ジークの雷雲は、続けて雷槍を撃てるだけ長く残す。合計の威力は変えない（DECISIONS 740）
      const long=slow && h.def.id==='storm_dragoon' ? 1.5 : 1;
      this.place(h,m,h,storm?'storm':'sanctuary',storm?STORM:HAVEN,w.instant.turns*TURN*long,FIELD_PULSE.stormDamage*m.flat/long);
      if(!storm) for(const t of mates) if(gap2(h,t)<=HAVEN && !t.fx.saved) t.fx.undying={owner:h.index,scale:m.scale};
      emit();
    } else if(w.hideSelf) {
      h.fx.hidden=TURN;
      if(w.hideRefund) h.dash=0;
      if(slow) h.fx.ambush=true;
      this.heal(h,h,h.maxHp*coverHeal(m.level)); this.boost(h,1.15);
      this.g.emit('evade',h,h.face,m.color);
    } else if(w.lifeFlame) {
      this.cost(h,w.lifeFlame.self);
      if(w.lifeFlame.drain) h.fx.drainActions=2;
      this.boost(h,1+(slow ? QUIRK.life.boost+Math.max(0,w.lifeFlame.attack-1.6) : w.lifeFlame.attack-1)*m.scale,2);emit();
      if(h.def.id==='life_mage') this.g.quirk(h,QUIRK.life.gain);
    } else if(w.cast==='encore'||w.bannerCall) {
      if(w.bannerCall && slow) {
        this.g.surge=this.g.time+QUIRK.surge.sec;
        const f=QUIRK.flag.call;
        this.place(h,m,h,'banner',f.radius,QUIRK.surge.sec,1+(w.bannerCall.attack-1)*m.scale);
      }
      const again=slow && w.cast==='encore' ? selected ?? this.echoer(h) : undefined;
      if(again) this.later(.12,()=>this.echo(again));
      for(const t of selected ? [selected] : again ? [again] : others.slice(0,w.bannerCall?.count??1)) {
        this.hasten(t,TURN); t.cooldown=0;
        if(!w.bannerCall || !slow) this.boost(t,1+((w.encoreBuff??w.bannerCall?.attack??1)-1)*m.scale);
        this.fx(m,t);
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
      if(w.selfShield) this.shield(h,w.selfShield*m.flat);
      if(w.selfShield && slow && h.def.id==='anemone' && others.length) this.shield(selected??lowest(others),w.selfShield*m.flat*QUIRK.web);
      const shooters=this.pets.filter(p=>(team||p.h===h) && p.hp>0 && p.h.hp && this.near(p,p.range));
      const base=TEAM_PLAY.shadow.volley;
      const mult=!team ? w.volleyMult : shooters.length<2 ? base : base+(w.volleyMult-base)*2/shooters.length;
      for(const p of shooters) {
        this.volley(p,mult*m.scale);
        if(w.mastery?.effect==='extraShot') this.volley(p,mult*m.scale*.5);
      }
      emit();
    } else if(w.carry) {
      // エネルギー制では、前で戦う仲間を選んで投げ、着地した所の敵を止める（DECISIONS 734）。
      const t=others.sort((a,b)=>(slow ? +(b.def.basic==='slash')-+(a.def.basic==='slash') : 0) || gap2(a,h)-gap2(b,h))[0];
      this.moveTo(t,to);this.boost(t,1+.3*m.scale);this.fx(m,t,90,from);
      if(slow) {
        t.evade=Math.max(t.evade,.7);
        if(a.shield) this.shield(t,a.shield.amount*m.flat);
        for(const e of this.foes(t,this.tossRadius(w))) {
          this.g.strike(e,h,tossPower(h.def.power,m,this.casting),true,undefined,m);
          this.g.stun(e,QUIRK.toss.stun);
        }
      }
    } else if(a.heal || a.buff || a.ammoMod) {
      // 軍旗は立てた所に残り、範囲の中にいる間ずっと攻撃が上がる（DECISIONS 770）
      const flag=slow && !!d.flagBearer && !!a.buff, r=flag ? this.flagSize(m) : radiusFor(m);
      if(flag) this.place(h,m,to,'banner',r,QUIRK.flag.sec,1+(a.buff!.attack-1)*m.scale);
      const one=this.gift(h,m) ? selected ?? this.receiver(h,to) : undefined;
      // 改造薬は、自分以外の全員が受け取り、最初に攻撃技を出した1人が使う（DECISIONS 734）
      const next=!!a.ammoMod && this.g.energy!==undefined;
      for(const t of one ? [one] : next ? mates.filter(t=>t!==h) : mates.filter(t=>this.bell(h,m) || gap2(t,to)<=r)) {
        if(a.heal) {
          const bonus=d.statSkill?.kind==='targetMaxHp'?t.maxHp*d.statSkill.mult:0;
          this.heal(h,t,(a.heal.amount*m.flat+bonus*m.scale)*.62);
          if(w.healBarrier) this.shield(t,t.maxHp*w.healBarrier);
        }
        if(a.ammoMod) t.fx.ammo=a.ammoMod.parts.map(p=>({...p,value:p.kind==='power'?p.value*m.scale:p.value}));
        if(a.ammoMod) t.fx.ammoBy=h.index;
        if(one && a.buff) t.fx.meal=QUIRK.lunch;
        if(a.buff && slow && h.def.id==='olga' && t!==h) t.fx.meal=Math.max(t.fx.meal,QUIRK.lesson);
        if(a.buff) {
          const b=a.buff;
          if(!flag) this.boost(t,(1+(b.attack-1)*m.scale+(this.bell(h,m) ? QUIRK.bell : 0))*(t.hp<=t.maxHp*.5?d.lowHpBuff??1:1),this.bell(h,m) ? Math.max(1,b.actions-1) : b.actions);
          if(this.bell(h,m)) t.fx.toll=true;
          this.hasten(t,(b.haste??0)/100+(b.cdCut??0)*TURN);
          if(b.blast) t.fx.blast=b.blast;
          if(w.extraHeal) this.heal(h,t,w.extraHeal.amount*m.flat);
          if(a.shield) this.shield(t,a.shield.amount*m.flat);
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
        if(w.melee?.knock) this.g.fling(e,h.face,w.melee.knock);
        if(w.melee?.stun) this.g.stun(e,w.melee.stun);
      }
      if(w.leap) {
        this.moveTo(h,end);
        const trail=w.leap.fireTrail;
        if(trail) for(let t=0;t<1;t+=trail.step/Math.max(1,gap2(from,end))) {
          this.place(h,m,{x:from.x+(end.x-from.x)*t,depth:from.depth+(end.depth-from.depth)*t,z:0},
            'fire',trail.radius,trail.turns*TURN,trail.amount*.36*m.flat);
        }
      }
    } else if(w.airstrike || w.meteor && !a.turret) {
      const rain=w.airstrike, n=rain?.bombs??1;
      for(let j=0;j<n;j++) {
        const at={...to,x:to.x+(j-(n-1)/2)*(rain?.spacing??0)};
        this.later(travel+j*(slow ? .13 : .085),()=>{
          // 落ちる間に歩いた相手には、そのまま落とす
          if(slow && foe && onField(foe) && gap2(foe,to)<130) { at.x+=foe.x-to.x; at.depth=foe.depth; }
          this.fx(m,at,135);
          const blast=rain?.bomb??a;
          this.g.area(at,blast.blastRadius,h,power,true,m,false,e=>
            this.g.links.afflict(blast,h,e,[],Math.sign(e.x-h.x)||h.face));
          if(!rain && a.zone) this.terrain(h,m,at,0);
        });
      }
    } else if(a.turret) this.addPet(h,m,to);
    else if(a.keg||a.gate||a.zone?.kind==='heal') {
      this.terrain(h,m,to,0);
      if(a.shield) for(const t of mates) if(gap2(t,to)<=a.shield.radius) this.shield(t,a.shield.amount*m.flat);
      emit();
    } else if(this.shoots(m)) {
      this.projectiles(h,m,from,to,power);
    } else {
      if(d.fieldForm?.cast===w.id) {
        const f=d.fieldForm;
        this.place(h,m,h,f.element,f.radius,TURN*f.turns,f.amount*.36*m.flat);
      }
      this.later(travel,()=>{
        // 飛ぶ間に少し動いた相手には、そのまま当てる
        if(slow && foe && onField(foe) && gap2(foe,to)<130) { to.x=foe.x; to.depth=foe.depth; }
        if(w.blink) this.moveTo(h,to);
        const e=victim(24);
        if(w.swap && e && !e.boss && !e.mid) {
          const old=pos(e);e.x=from.x;e.depth=from.depth;this.moveTo(h,old);
        }
        if(a.purgeReturn && slow) {
          // 仲間が受けたばかりの傷を祓い、その数だけ長く敵を縛る（DECISIONS 749）
          const hurt=this.wounds(h);
          for(const t of hurt) { t.fx.hurtAt=-99; if(a.purgeReturn.heal) this.heal(h,t,a.purgeReturn.heal*m.flat); this.g.emit('holy',t,84,m.color,undefined,'heal'); }
          this.g.quirk(h,Math.min(QUIRK.purge.max,hurt.length));
          if(e && !e.boss) e.fx.root=Math.max(e.fx.root,QUIRK.purge.bind+QUIRK.purge.each*hurt.length);
        } else if(a.purgeReturn) {
          for(const ally of this.live()) if(gap2(h,ally)<=a.purgeReturn.radius) {
            if(ally.hit>0 && e) e.frozen=Math.max(e.frozen,ally.hit);
            ally.hit=0;
            if(a.purgeReturn.heal) this.heal(h,ally,a.purgeReturn.heal*m.flat);
          }
        }
        const f=this.g.links.flight(h,from,power,a.blastRadius,m);
        this.g.links.impact(f,h,to,e,true);
        if(a.cluster) {
          const c=a.cluster;
          for(let j=0;j<c.count;j++) this.later(.1+j*.05,()=>{
            const p={...to,x:to.x+c.spread*(2*j/Math.max(1,c.count-1)-1)};
            this.g.emit('fire',p,c.blastRadius*2,m.color);
            this.g.area(p,c.blastRadius,h,c.damage*m.flat*SKILL_SCALE,false,m);
          });
        }
      });
    }
    // からくりは技を使うたびにも1体増える（DECISIONS 769）
    if(slow && this.puppeteer(h) && QUIRK.troupe.call.includes(w.id)) this.addPet(h,h.def.kit!.moves[0],h);
    const wake=this.raises(h,m);
    if(wake) {
      // 倒れた仲間を起こす。花は少しして咲き、鐘は全員、アンコールは力を強めて起こす
      h.fx.prayed=true;
      const down=this.g.heroes.filter(a=>!a.hp).sort((a,b)=>b.maxHp-a.maxHp).slice(0,wake.count);
      for(const t of down) {
        const up=()=>{ this.raise(h,t,wake.hp); if(w.encoreBuff) this.boost(t,1.3,2); };
        if(!wake.wait) up();
        else { this.g.emit('holy',pos(t),96,'#ffb0dc',from,'heal'); this.later(wake.wait,up); }
      }
    }
    // 自分にも掛かる待ち時間短縮で、今使った技自身を連打できないようにする。
    this.casting=0; this.up=1;
    // エネルギー制では技ごとの待ち時間を持たない。使える回数はエネルギーだけで決まる（DECISIONS 721）。
    const cd=this.g.energy===undefined ? m.reuse*(this.g.perk===1 ? .6:1) : 0;
    if(i===h.def.kit!.moves.length-1) h.skill=cd;
    else h.wait[i]=cd;
    return true;
  }
  /** 改造薬の後、最初に出た仲間の攻撃技。使ったらほかの仲間の分も消える。弾の技は弾ごと変わり、ほかの技は威力が上がる。防御への効きはどの技でも同じ（DECISIONS 734） */
  private tune(h:Hero,m:ValleyMove,shot:boolean) {
    const parts=this.g.energy===undefined ? undefined : h.fx.ammo;
    if(!m.power) return;
    if(!parts) {
      if(h.fx.tuned?.move===m) h.fx.tuned=undefined;
      return;
    }
    const split=parts.find(p=>p.kind==='scatter');
    const bonus=parts.find(p=>p.kind==='power')?.value??0;
    const mult=shot ? QUIRK.mod.shot : modPower(!!split,bonus);
    h.fx.tuned={move:m,by:h.fx.ammoBy??h.index,hits:split?.value??1,pierce:!split,mult,until:this.g.time+4};
    for(const a of this.g.heroes) if(a!==h || !shot) a.fx.ammo=undefined;
  }
  private shoots(m:ValleyMove) {
    const w=m.w;
    return !!(w.split || w.volley || w.bounce) || ['rail','drill_shot','leaf_arrow','bullet_pierce','puppet_thread','thunder_spear'].includes(w.id);
  }
  private flag(h:Hero,again=false) {
    const r=unit(h)?.flagBearer?.radius;
    if(!r) return;
    const t=this.live().filter(a=>a!==h && Math.hypot(a.x-h.x,(a.depth-h.depth)/.6)<=r)
      .sort((a,b)=>b.cooldown-a.cooldown)[0];
    if(t) this.hasten(t,again?TURN:.65);
  }
  afterImpact(f:Flight,h:Hero,at:Point,targets:Enemy[],damage:number) {
    const m=f.move;
    if(!m) return;
    const w=m.w,a=w.warhead;
    this.terrain(h,m,at,f.head.blastRadius);
    if(w.extraHeal) for(const t of this.live()) if(gap2(t,at)<=w.extraHeal.radius) this.heal(h,t,w.extraHeal.amount*m.flat);
    if(a.allyDrain && this.live().length) this.heal(h,lowest(this.live()),damage*a.allyDrain);
    if(a.rekindle) for(const e of targets) if(!e.hp) this.heal(h,h,h.maxHp*TEAM_PLAY.rekindleHeal);
    if(a.shield) for(const t of this.live()) if(gap2(t,at)<=a.shield.radius) this.shield(t,a.shield.amount*m.flat);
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
    // エネルギー制では、通常攻撃で改造薬を使ってしまわない（DECISIONS 734）。
    const keep=this.g.energy!==undefined && m===normal(h);
    const ammo=keep ? undefined : h.fx.ammo;if(!keep) h.fx.ammo=undefined;
    for(let j=0;j<n;j++) {
      const shoot=()=>{
        const dir=angle+delta*(j-(n-1)/2);
        const aim={x:from.x+Math.cos(dir)*length,depth:from.depth+Math.sin(dir)*length,z:to.z};
        const s=this.g.fire(from,aim,h.index,kind(h)==='orb'?'bolt':kind(h)==='bullet'?'bullet':'arrow',
          w.split?power*w.split.child.damage/(w.warhead.damage||1):power,
          duration?length/duration:kind(h)==='orb'?590:790,duration,m,h);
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
    // 自動の一撃が技を埋もれさせないよう、英雄ごとの間隔まであけて、その分重くする（DECISIONS 725）
    let weight=1;
    if(this.g.energy!==undefined && draw?.auto && h.cooldown<h.def.interval) { weight=ENERGY.basic.keep*h.def.interval/h.cooldown; h.cooldown=h.def.interval; }
    h.swing=Math.min(h.cooldown,.29);h.casting=false;
    const roll=w.dice?this.g.random.int(1,6):0;
    if(roll && h.def.id==='gambler' && this.g.energy!==undefined) {
      h.fx.luck=QUIRK.dice.cost[roll-1];
      if(roll===6) this.g.quirk(h,QUIRK.dice.six);
    }
    if(h.fx.ambush) { h.fx.ambush=false; h.fx.sneak=this.g.time+.5; }
    const power=(draw?.damage??m.power)*weight*this.begin(h,m,0)*(roll?roll/3.5:1);
    if(roll===1) { this.g.emit('dirt',from,65); return; }
    if(roll===6) h.cooldown=.12;
    const prey=h.fx.prey;
    if(d.preyHunt && prey && onField(prey) && gap2(h,prey)<=620) {
      const s=this.g.fire(from,pos(prey,prey.z+prey.stats.radius),h.index,'arrow',power*d.preyHunt.mult,810);
      if(s.flight) { s.flight.homing=640; s.flight.color='#b589ff'; s.flight.prey=prey; }
    }
    if(w.warhead.turret) { this.addPet(h,m,to);return; }
    if(w.leap||w.melee) {
      const end=draw?.to??{...to,x:to.x+(w.iaiBodies ? 75+(w.iaiBodies-6)*42 : -34)*h.face};
      const slash:DrawnAttack=draw??{owner:h.index,from,to:end,kind:'slash',strength:1,damage:power,recovery:0,duration:0,radius:w.impactRadius ?? (w.melee?.reach || 39)};
      const foes=this.g.enemies.filter(e=>onField(e)&&inSlash(slash,e));
      if(w.leap?.ward) for(const a of this.live()) if(gap2(a,to)<155) this.shield(a,h.maxHp*(w.leap.ward < .5 ? .15 : .1)*m.scale);
      const hit=()=>{
        this.fx(m,end,132,from);
        this.g.links.slash(h,slash,power,foes,m);
        if(w.followUp) for(const e of foes) this.later(.12,()=>{
          if(h.hp && onField(e)) {
            this.fx(m,e,72);
            this.g.strike(e,h,power*w.followUp!,false,undefined,m);
          }
        });
        if(w.landingShock) {
          this.g.emit('dirt',end,120);
          this.g.area(pos(end,25),76,h,power*w.landingShock,false,m);
        }
        if(foes.length && w.flagHaste) {
          if(w.warhead.vuln) for(const e of foes) if(e.hp>0) e.vuln=Math.max(e.vuln,w.warhead.vuln);
          this.flag(h); if(h.def.id==='flag_captain') this.g.quirk(h,1/QUIRK.lance); }
        if(draw||target) this.moveTo(h,end);
        if(w.leap?.landCrater) this.g.emit('dirt',end,120);
      };
      if(d.id==='cat_blades') {
        // ミャオは地上で身をかわしてから斬り抜ける。無敵と命中の時刻はそのまま。
        h.evade=.21;
        this.later(.26,()=>{if(h.hp)hit();});
      } else hit();
    } else if(draw && (draw.kind==='orb' || draw.kind==='arrow')) {
      // 弓と魔法は山なり（DECISIONS 717）。着地点で当たり、岩を越える。
      const count=w.volley?.count??1;
      const keep=this.g.energy!==undefined, ammo=keep ? undefined : h.fx.ammo; if(!keep) h.fx.ammo=undefined;
      for(let j=0;j<count;j++) {
        const dd=(j-(count-1)/2)*(w.volley?.angleStep??0)*.15;
        const orb={...draw,to:{...draw.to,depth:cap(draw.to.depth+dd*30,VALLEY.front,VALLEY.back)}};
        orb.to.z=liftAt(this.g.terrain,orb.to);
        const flight=this.g.links.flight(h,from,power,draw.radius+w.warhead.blastRadius*.25+(d.id==='storm' ? d.shotHitPad??0 : 0),m);
        if(ammo) this.g.links.modify(flight,ammo);
        const tracking=target && draw.auto && d.homing && flight.homing ? {target,x:orb.to.x,depth:orb.to.depth} : undefined;
        // 連射の2発目以降は交代後に飛び出すことがある。
        const launch=()=>this.g.impacts.push({...orb.to,owner:h.index,delay:orb.duration,power,radius:orb.radius,orb,flight,tracking,
          releasedBy:this.g.heroes[h.index]===h?undefined:h});
        if(j && w.volley?.gap) this.later(j*w.volley.gap,launch); else launch();
      }
    } else this.projectiles(h,m,from,to,power,draw?.duration);
    h.fx.blast=1;
  }
}
