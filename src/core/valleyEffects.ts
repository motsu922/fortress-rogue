import { FIXED_DT as DT } from '../data/balance';
import { TEAM_PLAY } from '../data/synergies';
import { FIELD_PULSE, SANCTUARY_SAVE } from '../data/weapons';
import { triggeredKeg } from '../data/control';
import { ENERGY, QUIRK } from '../data/valleyEnergy';
import { STYLES } from '../data/battleStyles';
import { COVER_REDUCTION } from '../data/tanks';
import { VALLEY } from '../data/scroll';
import { lifeBonus, REGEN_SECONDS } from '../data/workshop';
import { ACTION_SEC as TURN, type ValleyMove } from '../data/valleyKit';
import { RELIC } from '../data/relics';
import type { LinkKind } from '../data/links';
import type { TurretKind, WarheadDef } from '../data/weapons';
import type { Point, Hero, Enemy, ScrollBattle } from './scrollBattle';

export const gap2 = (a:Point,b:Point)=>Math.hypot(a.x-b.x,(a.depth??0)-(b.depth??0));
export const pos = (p:Point,z=0)=>({x:p.x,depth:p.depth??0,z});
export const onField = (e:Enemy)=>e.hp>0 && e.awake;
export const cap = (x:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,x));
export const unit = (h:Hero)=>h.def.kit?.unit;
export const normal = (h:Hero)=>h.form ? h.def.kit?.form : h.def.kit?.moves[0];
export const kind = (h:Hero)=>h.form?'slash':h.def.basic;
export const lowest = (hs:Hero[])=>hs.filter(a=>a.hp).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
type FieldKind = NonNullable<WarheadDef['zone']>['kind']|'wall'|'bridge'|'gate'|'sanctuary'|'storm'|'keg'|'banner';
interface Field extends Point {
  kind:FieldKind; h:Hero; radius:number; damage:number; time:number; wait:number; move:ValleyMove;
  /** 置いたときの残り秒数（範囲の表示が、残り時間の割合を出す） */
  max:number;
}
interface Pet extends Point {
  h:Hero; kind:TurretKind; damage:number; hp:number; maxHp:number; time:number; wait:number; range:number;
  /** からくりが主人のまわりで守る位置の番号 */
  post?:number;
}
const SOUP_TICKS=Math.round(REGEN_SECONDS/DT);
export interface HeroState {
  /** 命の炎の吸収を、強化を消費して放った攻撃だけに付ける。 */
  drainShot?: number; drainActions?: number;
  barrier:number; barrierBy:number; barrierTime:number; entryReady:number; hidden:number; wrath:number; endured:boolean; twin:boolean;
  boost:number; actions:number; blast:number; last:number; nextAuto:number;
  cover?:Point; coverTime:number; prey?:Enemy; duel?:{ e:Enemy; time:number; mult:number; others:number };
  regen?:{ left:number; wait:number; owner:number; pct:number };
  ammo?:{kind:LinkKind;value:number}[];
  petBuff:number; petTime:number; decoy:number; storedLoss:number;
  /** 癒しの祝福（遠征）の次の回復までの秒数 */
  blessWait:number;
  /** スープの次の回復までの固定ステップ数 */
  soupTicks:number;
  undying?:{owner:number;scale:number}; saved?:boolean;
  /** 弁当で次の技から引くコスト、サイコロで決まった大穴狙いのコスト（DECISIONS 734） */
  meal:number; luck?:number;
  /** 改造薬をくれたテオと、改造した技（当たりが終わるまで） */
  ammoBy?:number; net?:{paid:boolean}; tuned?:{move:ValleyMove;by:number;hits:number;pierce:boolean;mult:number;until:number};
  /** 隠れ身の後の一撃を背後からとする。sneak はその一撃が当たる間、backAt は次に癖が働く時刻 */
  ambush?:boolean; sneak:number; backAt:number;
  /** グレイヴ：今の1発が当たった敵。リリィ：無料になるまでに使った連射の回数（DECISIONS 736） */
  line?:Set<Enemy>; rapid:number;
  /** ガルド：仲間をかばう残り秒数。セツナ：次の遠吠えが安い（DECISIONS 739） */
  brace:number; howl:boolean;
  /** 復活の技を使った（1戦に1回） */
  prayed:boolean;
  /** ノクト：影縫いの矢の獲物 */
  hunt?:Enemy;
  /** リーフェ：この矢で縛られた敵を射抜いた数 */
  leaf:number;
  /** シノ：影渡りの力が残る時刻 */
  veil:number;
  /** 最後にダメージを受けた時刻（サクヤが祓う傷）と、最後に使った技（アンコールでもう一度出す） */
  /** エルドの鐘で強まっている。通常攻撃では使わず、次の技まで残す */
  toll:boolean;
  hurtAt:number; echo?:{slot:number;at:number};
}
export const heroState=():HeroState=>({barrier:0,barrierBy:-1,barrierTime:0,entryReady:0,hidden:0,wrath:0,endured:false,twin:false,
  boost:1,actions:0,blast:1,last:-1,nextAuto:0,coverTime:0,petBuff:1,petTime:0,decoy:0,storedLoss:0,blessWait:TURN,soupTicks:SOUP_TICKS,meal:0,sneak:0,backAt:0,rapid:0,brace:0,howl:false,prayed:false,leaf:0,veil:0,hurtAt:-99,toll:false});
export interface EnemyState {
  sleep:number; wake:number; root:number; magnet:number; mark:number; markOwner?:number;
  soul?:{owner:number;time:number};
  /** 破甲弾で防御が壊れている秒数。net：ドラクスの網（1回で得るのは1度だけなので、同じ網の敵で共有） */
  bare:number; net?:{paid:boolean};
  /** フリージアが凍らせた（英雄の番号） */
  ice?:number;
}
export const enemyState=():EnemyState=>({sleep:0,wake:1,root:0,magnet:0,mark:0,bare:0});
export class ValleyEffects {
  readonly pets:Pet[]=[];
  readonly fields:Field[]=[];
  private readonly tasks:{wait:number; run:()=>void}[]=[];
  constructor(protected readonly g:ScrollBattle) {}
  /** 出している最中の技の、払ったエネルギーに応じた倍率（技の回復に掛ける。出していなければ0） */
  protected casting=0;
  /** コンボで、盾・回復・強化の技に掛かる倍率（DECISIONS 727） */
  protected up=1;
  protected caster=-1;
  /** アルトの癖：仲間をダメージから守った量だけエネルギーが増える */
  private protect(by:Hero|undefined,n:number) {
    if(by?.hp && by.def.id==='guardian' && n>0) this.g.quirk(by,n/(by.maxHp*QUIRK.guard.per));
  }
  /** 多段ヒットの続き */
  after(wait:number,run:()=>void) { this.tasks.push({wait,run}); }
  protected later(wait:number,run:()=>void) {
    // 指示した技は、少し遅れて飛ぶ弾も連鎖する（DECISIONS 721）。
    const manual=this.g.manualNow;
    this.tasks.push({wait,run:manual ? ()=>{ this.g.manualNow=true; run(); this.g.manualNow=false; } : run});
  }
  clear() { this.fields.length=0; this.pets.length=0; this.tasks.length=0; }
  protected live() { return this.g.heroes.filter(a=>a.hp>0); }
  protected foes(at:Point,r:number) {
    return this.g.enemies.filter(e=>onField(e) && gap2(e,at)<=r+e.stats.radius);
  }
  protected near(at:Point,r=Infinity) {
    return this.foes(at,r).sort((a,b)=>gap2(at,a)-gap2(at,b))[0] as Enemy|undefined;
  }
  protected fx(m:ValleyMove,p:Point,size=120,from?:Point) {
    const type=m.art==='cut'?'cut':['heal','rally','shield'].includes(m.art)?'holy':
      m.art==='meteor'?'meteor':'magic';
    this.g.events.push({kind:type,...pos(p,24),n:size,color:m.color,from:from && pos(from,34),heroArt:m.art,technique:m.w.id});
  }
  protected moveTo(h:Hero,to:Point) {
    h.x=cap(to.x,Math.max(36,this.g.travel-520),this.g.edge+85);
    h.depth=cap(to.depth??0,VALLEY.front,VALLEY.back);
    h.vz=h.z=0; h.grounded=true;
    this.transform(h);
  }
  protected shield(h:Hero,n:number) {
    n*=this.up/this.g.rage;
    // だれの技で張った盾か（守った英雄の癖に使う）。
    if(this.casting && Math.round(n)>=h.fx.barrier) h.fx.barrierBy=this.caster;
    h.fx.barrierTime=TURN*2;
    h.fx.barrier=Math.max(h.fx.barrier,Math.round(n));
    this.g.emit('holy',h,84,'#80dfff',undefined,'shield');
  }
  protected boost(h:Hero,mult:number,actions=1) {
    h.fx.boost=Math.max(h.fx.boost,1+(mult-1)*this.up);
    h.fx.actions=Math.max(h.fx.actions,actions);
    if(this.casting && mult>1) this.g.thank('buff',this.caster,h,1);
  }
  hasten(h:Hero,amount:number) {
    // 技の待ち時間が縮む効果は、共有エネルギーで渡す（3人で分け合うので1/3）。
    this.g.gainEnergy(amount/this.g.energySec/3);
    h.cooldown=Math.max(0,h.cooldown-amount);
    h.skill=Math.max(0,h.skill-amount);
    h.wait=h.wait.map(n=>Math.max(0,n-amount));
  }
  protected cost(h:Hero,rate:number) {
    const n=Math.min(h.hp-1,Math.round(h.maxHp*rate));
    if(n>0) { h.hp-=n; h.hurt+=n; this.g.damageEvent(h,n,false); }
  }
  /** 編成ボーナスの回復：立っている全員に、最大HPの割合で（DECISIONS 764） */
  mendAll(rate:number) { for(const h of this.live()) this.heal(h,h,h.maxHp*rate,true); }

  heal(h:Hero,a:Hero,value:number,regen=false) {
    if(!a.hp || a.hp>=a.maxHp) return;
    const d=unit(h);
    const bonus=!regen ? (d?.supportMult??1)*(a.hp<=a.maxHp/2 ? d?.lowHpHealMult??1 : 1) : 1;
    const paid=(this.casting && !regen ? this.casting : 1)*this.up;
    const n=Math.min(a.maxHp-a.hp,Math.round(value*bonus*paid/this.g.rage*(1+(a.def.gear?.healRecv??0))));
    if(n<=0) return;
    if(a!==h && a.def.id==='life_mage') a.fx.storedLoss=Math.max(a.fx.storedLoss,1-a.hp/a.maxHp);
    if(!regen && a!==h && h.def.id==='medic' && a.hp<=a.maxHp/2) this.g.quirk(h,QUIRK.rescue);
    h.healed+=n; a.hp+=n; this.g.healEvent(a,n);
    this.g.thank('heal',h.index,a,n/a.maxHp);
    this.g.emit('holy',a,104,'#8affad',undefined,'heal');
    if(!regen && d?.healRegen) a.fx.regen={pct:d.healRegen.pct,left:d.healRegen.turns,owner:h.index,wait:TURN};
    if(!regen && d?.healHaste) this.hasten(a,d.healHaste/100);
  }
  // 範囲攻撃は同じ守護役へ何人分も重ならないよう、先に受け手を決める。
  damage(targets:Hero[],value:number,source?:Enemy,head=false) {
    const receivers=new Map<Hero,Hero>();
    for(const a of targets) {
      if(!a.hp||a.evade>0||a.fx.hidden>0) continue;
      const guard=this.live().find(t=>t!==a && t.fx.brace && !a.fx.brace) ?? (unit(a)?.intercept ? undefined : this.live().filter(t=>t!==a && !t.fx.hidden &&
        !!unit(t)?.intercept && gap2(a,t)<=unit(t)!.intercept!).sort((l,r)=>gap2(a,l)-gap2(a,r))[0]);
      if(guard) receivers.set(guard,a);
      else if(!receivers.has(a)) receivers.set(a,a);
    }
    for(const [h,a] of receivers) {
      // 被弾のあとの短い無敵は、魔物に囲まれたときのため。対戦では付けない
      if((h.hit>0 && !this.g.rival)||h.evade>0||!h.hp) continue;
      const d=unit(h), f=h.fx;
      if(f.decoy) { f.decoy=0; this.g.emit('dirt',h,115); continue; }
      const covered=a!==h;
      if(covered) {
        f.cover=pos(a); f.coverTime=.3;
        this.g.emit('holy',a,92,'#9cebff',pos(h,35),'shield');
        h.prevented+=Math.round(value*(a.def.armor??1));
        this.protect(h,value*(a.def.armor??1));
        this.g.thank('guard',h.index,a,value*(a.def.armor??1)/a.maxHp);
      }
      const taken=(h.form ? d?.fieldForm?.taken??1 : 1)*(covered?1-COVER_REDUCTION:1)*(f.brace ? QUIRK.scales.taken : 1);
      const rival=source && this.g.heroes.find(t=>t.hp && t.fx.duel?.e===source);
      const duel=rival && rival!==h ? rival.fx.duel!.others:1;
      const sanctuary=this.fields.find(z=>z.kind==='sanctuary' && gap2(z,h)<=z.radius);
      const n=Math.round(value*duel*(sanctuary ? .75 : 1)*(this.g.energy!==undefined && this.inside(h,'heal') ? QUIRK.ward : 1)*taken*(h.def.armor??1)*STYLES[h.style].take*(h.hp<=h.maxHp*.3?1-(h.def.gear?.lowDef??0):1)*
        (this.g.perk===2 ? .6:1)*(this.g.bonus?.take ?? 1)*(1-lifeBonus(h.def.life,'guard')));
      const block=Math.min(n,f.barrier);
      f.barrier-=block; h.prevented+=block;
      if(!covered && f.barrierBy!==h.index) { this.protect(this.g.heroes[f.barrierBy],block); this.g.thank('guard',f.barrierBy,h,block/h.maxHp); }
      let loss=n-block;
      const blessing=f.undying ?? (sanctuary && {owner:sanctuary.h.index,scale:sanctuary.move.scale});
      const saved=loss>=h.hp && !f.saved && blessing;
      if(saved) { f.saved=true; loss=h.hp-1; }
      else if(loss>=h.hp && d?.lastStand && !f.endured) { f.endured=true; loss=h.hp-1; }
      else if(head && loss>=h.hp && h.hp===h.maxHp && this.live().some(t=>unit(t)?.headWardAura)) loss=h.hp-1;
      if(d?.wrath) f.wrath=Math.min(f.wrath+Math.min(h.hp,loss)/(f.brace ? QUIRK.scales.taken : 1)*d.wrath.rate,h.maxHp*d.wrath.cap);
      if(loss>0) f.hurtAt=this.g.time;
      this.g.loseHp(h,loss);
      if(saved) {
        const owner=this.g.heroes[saved.owner];
        this.shield(h,h.maxHp*TEAM_PLAY.wing.shield);
        this.heal(owner,owner,owner.maxHp*TEAM_PLAY.wing.selfHeal);
        this.g.area(pos(h,28),SANCTUARY_SAVE.radius,owner,SANCTUARY_SAVE.damage*saved.scale,true);
      }
      if(covered && d?.interceptHeal) this.heal(h,h,loss*d.interceptHeal);
    }
  }
  debuffs(e:Enemy) {
    const f=e.fx;
    return [e.slow,e.vuln,e.frozen,this.g.links.poisoned(e),f.sleep,f.root,f.magnet,f.mark,f.soul,
      this.g.heroes.some(h=>h.fx.prey===e),this.inside(e,'fire'),this.inside(e,'miasma')].filter(Boolean).length;
  }
  // 1撃だけ有効な印・子守歌・逆鱗を、発射者と実際の命中相手で解決。
  damageFor(h:Hero,e:Enemy,raw:number,m?:ValleyMove,head=false) {
    const d=unit(h),f=e.fx;
    if(!d) return raw;
    if(d.lastStand) raw*=1+d.lastStand.attack*(1-h.hp/h.maxHp);
    // 遠征の秘宝（DECISIONS 716）
    const run=h.def.run;
    if(run?.berserk && h.hp<=h.maxHp/2) raw*=run.berserk;
    if(run?.giant && (e.boss||e.stats.radius>=42)) raw*=run.giant;
    if(run?.afflicted && this.debuffs(e)>0) raw*=1+run.afflicted;
    if(d.hunter) raw*=(e.boss||e.stats.radius>=42?d.hunter.big:1)*(f.root?d.hunter.bound:1);
    if(d.pyro && this.inside(e,'fire')) raw*=d.pyro;
    if(this.g.links.poisoned(e)) raw*=1+Math.max(0,...this.live().map(a=>unit(a)?.corrode??0));
    if(this.inside(h,'sanctuary')) raw*=TEAM_PLAY.wing.attack;
    raw*=this.flagged(h);
    if(f.sleep && !m?.w.warhead.bloom) { raw*=f.wake; f.sleep=0; }
    if(f.mark && !m?.w.warhead.bloom && f.markOwner!==h.index) { raw*=1+f.mark; f.mark=0; }
    if(!m) return raw;
    const w=m.w,wh=w.warhead,f0=h.fx;
    const many=h.def.id==='firework_maker' ? QUIRK.bloom : QUIRK.line;
    if(f0.line && m!==normal(h) && !f0.line.has(e) && f0.line.add(e).size===many.foes) this.g.quirk(h,many.gain);
    if(w.id==='leaf_arrow' && f.root>0 && f0.leaf<QUIRK.leaf) { f0.leaf++; this.g.quirk(h,1); }
    if(w.id==='root_arrow' && h.def.id==='shadow_hunter' && (!f0.hunt || e.maxHp>f0.hunt.maxHp)) f0.hunt=e;
    if(w.id==='drill_shot' && h.def.id==='iron_gunner') f.bare=QUIRK.crack.sec;
    if(d.wrath && h.fx.wrath && w.cast!=='wrathBurst' && this.g.energy===undefined) { raw+=h.fx.wrath; h.fx.wrath=0; }
    if(h.fx.duel?.e===e) raw*=h.fx.duel.mult;
    if(d.preyHunt) h.fx.prey=e;
    if(d.markOnHit) {f.mark=d.markOnHit.bonus;f.markOwner=h.index;}
    if(d.statSkill?.weapon===w.id) {
      if(d.statSkill.kind==='targetHp') raw+=e.hp*d.statSkill.mult*.22*m.scale;
      if(d.statSkill.kind==='speed' && d.moveSpeed*3>e.stats.speed) raw*=d.statSkill.mult;
    }
    if(w.id==='stab') {
      if(d.rangedHunt && e.stats.reach>=300) raw*=d.rangedHunt;
      if(d.stabEffect?.kind==='slow') {
        this.g.links.slow(e,.32);
        if(h.face===e.face || this.g.time<f0.sneak) raw*=1+Math.max(0,(w.leap?.backstab??1.5)-1.5);
      }
      if(d.stabEffect?.kind==='backstab' && (h.face===e.face || this.g.time<f0.sneak)) {
        raw*=d.stabEffect.mult+Math.max(0,(w.leap?.backstab??1.5)-1.5);
        if(h.def.id==='phantom' && this.g.time>=f0.backAt) { f0.backAt=this.g.time+QUIRK.back.wait; this.g.quirk(h,QUIRK.back.gain); }
      }
      if(d.hitRefundMove) h.dash=Math.max(0,h.dash-d.hitRefundMove/100);
    }
    if(wh.root) { f.root=TURN*(w.id==='vine_bind' ? 2.2 : 1.35); f.net=h.def.id==='drax_hunter' ? h.fx.net : undefined; }
    if(wh.duel) h.fx.duel={e,time:wh.duel.turns*TURN,mult:wh.duel.mult,others:wh.duel.others};
    if(wh.freeze && !e.boss) { e.frozen=TURN*.65; f.ice=h.def.id==='frost_witch' ? h.index : undefined; }
    if(wh.sleep && !e.boss) { f.sleep=TURN; f.wake=d.lullaby??1; }
    if(wh.magnetize) f.magnet=Math.min(4,f.magnet+wh.magnetize);
    if(!e.boss && d.soulReap && (w.leap || w.cast==='soulChain' || w.cast==='abyss')) f.soul={owner:h.index,time:d.soulReap.turns*TURN};
    if(head) {
      if(h.def.gear?.uHeadCd) this.hasten(h,h.def.gear.uHeadCd);
      // 自動の狙いは頭に当たりやすいので、共有エネルギーの戦闘では弱った敵へのとどめだけにする（DECISIONS 721）。
      if(d.headshotKill && !this.g.rival && !e.boss && !e.mid && (this.g.energy===undefined || e.hp<=e.maxHp*ENERGY.finish)) return Math.max(raw,e.hp);
      raw*=1.5+(d.weaponHeadAdd?.[w.id]??0)+(d.weakPointBonus??0);
    }
    return raw;
  }
  slain(e:Enemy,by?:Hero) {
    if(this.g.bonus?.heal) this.mendAll(this.g.bonus.heal);
    if(by?.hp && by.def.id==='anemone') this.g.quirk(by,QUIRK.kill);
    if(by?.hp && by.def.id==='storm') this.g.quirk(by,QUIRK.kill);
    if(by?.hp && by.def.id==='cat_blades' && e.stats.reach>=300) this.g.quirk(by,QUIRK.prowl);
    for(const h of this.live()) if(h.fx.duel?.e===e) { h.fx.duel=undefined; if(h.def.id==='phantom_mirage') this.g.quirk(h,QUIRK.duel); }
    if(this.g.links.poisoned(e) || this.inside(e,'miasma')) for(const h of this.live()) if(h.def.id==='smoke_alchemist') this.g.quirk(h,QUIRK.venom);
    for(const h of this.live()) if(h.fx.hunt===e) { h.fx.hunt=undefined; this.g.quirk(h,QUIRK.hunt); }
    const ice=e.frozen>0 && e.fx.ice!==undefined ? this.g.heroes[e.fx.ice] : undefined;
    if(ice?.hp && by && by!==ice) this.g.quirk(ice,QUIRK.ice);
    const net=e.fx.root ? e.fx.net : undefined;
    if(net && !net.paid) { net.paid=true; for(const h of this.live()) if(h.def.id==='drax_hunter') this.g.quirk(h,QUIRK.net); }
    const gear=by?.def.gear;
    if(by?.hp && gear?.killHeal) this.heal(by,by,by.maxHp*gear.killHeal,true);
    if(by?.hp && gear?.uKillCd) this.hasten(by,gear.uKillCd);
    const run=by?.def.run;
    if(by?.hp && run) {
      if(run.killHeal) this.heal(by,by,by.maxHp*run.killHeal,true);
      if(run.killHaste) this.hasten(by,RELIC.killHasteSec);
    }
    const soul=e.fx.soul;
    if(!soul) return;
    const h=this.g.heroes[soul.owner];
    if(h.hp) this.shadow(h,e);
  }
  landed(h:Hero) {
    const shock=unit(h)?.landShock;
    if(!shock) return;
    this.g.emit('magic',h,shock.radius*2,'#75ddff',undefined,'burst');
    this.g.area(pos(h,28),shock.radius,h,shock.damage*.44,true);
  }
  inside(p:Point,kind:FieldKind) {
    return this.fields.some(z=>z.kind===kind && gap2(z,p)<=z.radius) ||
      ((kind==='fire'||kind==='frost') && this.g.links.zones.some(z=>z.frost===(kind==='frost') && gap2(z.at,p)<=z.radius));
  }
  /** 立っている軍旗の中にいる仲間の、攻撃の倍率（重なっても強い方だけ。DECISIONS 770） */
  flagged(h:Point) { return this.fields.reduce((n,z)=>z.kind==='banner' && gap2(z,h)<=z.radius ? Math.max(n,z.damage) : n,1); }
  transform(h:Hero) {
    const form=unit(h)?.fieldForm;
    if(!form) return;
    const active=this.inside(h,form.element) || (form.element==='ice' && this.inside(h,'frost'));
    if(active===h.form) return;
    h.form=active;
    this.g.emit('magic',h,150,form.element==='ice'?'#6deaff':'#ff8940',undefined,form.element==='ice'?'frost':'burst');
  }
  protected place(h:Hero,m:ValleyMove,at:Point,kind:FieldKind,radius:number,time:number,damage=0) {
    const same=this.fields.filter(f=>f.h===h && f.kind===kind);
    const limit=kind==='keg'?3:kind==='gate'||kind==='banner'?2:kind==='fire'?8:3;
    const remove=same.find(f=>gap2(f,at)<16)??(same.length>=limit?same[0]:undefined);
    if(remove) this.fields.splice(this.fields.indexOf(remove),1);
    this.fields.push({...pos(at),h,kind,radius,damage,time,max:time,wait:0,move:m});
    for(const a of this.g.heroes) this.transform(a);
  }
  private detonate(z:Field,early:boolean) {
    this.g.emit('fire',z,z.radius*2,'#ff9845');
    const keg=z.move.w.warhead.keg!;
    const power=triggeredKeg({...keg,damage:z.damage},early).damage;
    this.g.area(pos(z,25),z.radius,z.h,power,true,undefined,false,e=>{
      if(keg.knockback) this.g.fling(e,Math.sign(e.x-z.x)||1,keg.knockback);
    });
    const fire=keg.zone;
    if(fire) this.place(z.h,z.move,z,fire.kind,fire.radius,fire.turns*TURN,fire.amount*z.move.flat*.36);
  }
  // 武器側の地形は持続時間と踏んでいる位置で判定。連鎖で付いた炎・氷も変身の対象。
  terrain(h:Hero,m:ValleyMove,at:Point,blast:number) {
    const wh=m.w.warhead;
    if(blast>0) for(const z of this.fields.filter(z=>z.kind==='keg' && gap2(z,at)<blast+22)) {
      this.fields.splice(this.fields.indexOf(z),1);
      if(z.h!==h && z.h.hp && z.h.def.id==='powder_alchemist') this.g.quirk(z.h,QUIRK.spark);
      this.detonate(z,true);
    }
    if(m.w.id==='big_magnet' && h.def.id==='magnet_tinker' && this.foes(at,wh.pull?.radius??0).length>=QUIRK.pull.foes) this.g.quirk(h,QUIRK.pull.gain);
    if(wh.keg) this.place(h,m,at,'keg',wh.keg.blastRadius,TURN*2,wh.keg.damage*m.scale*.44);
    if(wh.wall||wh.vineWall) this.place(h,m,at,'wall',wh.vineWall?74:m.w.wallRadius??57,TURN*2);
    if(wh.vineBridge) this.place(h,m,at,'bridge',wh.vineBridge.len/2,TURN*3);
    if(wh.gate) { this.place(h,m,h,'gate',48,TURN*4); this.place(h,m,at,'gate',48,TURN*4); }
    const z=wh.zone;
    if(z) this.place(h,m,at,z.kind,z.radius,z.turns*TURN,z.amount*m.flat*(z.kind==='heal'?this.casting||1:.36));
  }
  private pulse(z:Field) {
    const {h,kind:k,damage:n,radius:r}=z;
    if(k==='heal') {
      for(const a of this.live()) if(gap2(z,a)<=r) this.heal(h,a,n);
    } else if(k==='storm') {
      const targets=this.foes(h,r);
      for(let i=0;i<FIELD_PULSE.stormTargets && targets.length;i++) {
        const e=targets.splice(this.g.random.int(0,targets.length-1),1)[0];
        this.fx(z.move,e,100); this.g.strike(e,h,n,false,undefined,undefined,false,'thunder');
      }
    } else if(k==='sanctuary') {
      for(const a of this.live()) if(gap2(a,z)<=r) this.heal(h,a,FIELD_PULSE.sanctuaryHeal*z.move.flat);
      for(const e of this.foes(z,r)) this.g.strike(e,h,FIELD_PULSE.sanctuarySmite*z.move.flat);
    } else if(['miasma','fire','ice','frost','magnet'].includes(k)) {
      for(const e of this.foes(z,r)) {
        if(k==='ice'||k==='frost') this.g.links.slow(e,.5);
        if(k==='magnet') {
          this.g.links.pull(e,z,n);
          if(z.move.w.warhead.pullRoot) e.fx.root=Math.max(e.fx.root,TURN);
        }
        else if(n>0) {
          this.g.pure=k==='miasma' && h.def.id==='smoke_alchemist';
          const dot=k==='miasma' || k==='fire' ? h.def.gear?.dot ?? 0 : 0;
          this.g.strike(e,h,n*(1+dot),false,undefined,undefined,false,k==='miasma' ? 'poison' : k==='fire' ? 'fire' : 'ice');
          this.g.pure=false;
        }
      }
    }
  }
  /** からくりを操る英雄か（通常攻撃で使い魔を出す） */
  puppeteer(h:Hero) { return !!h.def.kit?.moves[0].w.warhead.turret; }
  /** からくりを同時に出せる数 */
  troupe(h:Hero) { return QUIRK.troupe[h.def.kit?.awakened ? 'awakened' : 'max']; }
  private home(h:Hero,post:number):Point {
    const [x,d]=QUIRK.troupe.post[post];
    return {x:h.x+x,depth:cap(h.depth+d,VALLEY.front,VALLEY.back),z:0};
  }
  protected addPet(h:Hero,m:ValleyMove,p:Point) {
    const t=m.w.warhead.turret!;
    const kind=t.kind??'cannon',lv=m.level-1,stat=unit(h)?.statSkill;
    const hp=t.hp*(m.flat/m.scale)*(1+.23*lv)+(stat?.kind==='summonHp'?h.maxHp*stat.mult:0);
    // 通常攻撃が召喚の英雄では、召喚した使い魔の攻撃に乗せる。
    const bonus=m===normal(h) ? h.def.gear?.basicDmg : h.def.gear?.skillDmg;
    const damage=t.damage*(m.w.petPower??1)*m.scale*(1+.18*lv)/(1+.1*lv)*.36*unit(h)!.firepower*(1+(bonus??0));
    const q=QUIRK.troupe, own=this.pets.filter(a=>a.h===h);
    if(!this.puppeteer(h)) { this.pet(h,p,kind,hp,damage,t.range,t.turns*TURN+(m.w.petLife??0),h.def.kit?.awakened?2:1); return; }
    const life=q.life*t.turns/3;
    if(own.length>=this.troupe(h)) {
      // そろったら、いちばん傷んだ1体を直して長く残す
      const worn=own.sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp || a.time-b.time)[0];
      worn.hp=worn.maxHp; worn.time=life;
      this.g.emit('holy',worn,70,h.def.color);
      return;
    }
    const post=q.post.findIndex((_,i)=>!own.some(a=>a.post===i));
    this.pet(h,this.home(h,post),kind,hp*q.hp,damage*q.power,t.range,life,99,post);
  }
  protected shadow(h:Hero,p:Point) {
    const s=unit(h)!.soulReap!;
    this.pet(h,p,'shadow',s.hpRate*h.maxHp,h.def.power*.6,580,(s.life??4)*TURN,s.max);
  }
  private pet(h:Hero,at:Point,kind:TurretKind,hp:number,damage:number,range:number,time:number,max:number,post?:number) {
    const own=this.pets.filter(p=>p.h===h);
    if(own.length>=max) this.pets.splice(this.pets.indexOf(own[0]),1);
    this.pets.push({...pos(at),h,kind,hp,maxHp:hp,damage,time,wait:.2+(post??0)*.13,range,post});
    this.g.emit('holy',at,80,h.def.color);
  }
  protected volley(p:Pet,mult:number,target?:Enemy) {
    const e=target??this.near(p,p.range);
    if(!e || !onField(e)) return;
    const aura=Math.max(0,...this.live().map(a=>unit(a)?.turretAura??0));
    this.g.emit('cut',pos(e,32),0,p.h.def.color,pos(p,31));
    this.g.strike(e,p.h,p.damage*(1+aura)*mult*p.h.fx.petBuff);
  }
  intercept(at:Point,power:number) {
    const wall=this.fields.find(z=>z.kind==='wall'&&gap2(z,at)<z.radius);
    if(wall) { wall.h.prevented+=power; this.g.emit('spark',at,62); return true; }
    const p=this.pets.find(q=>q.hp>0&&gap2(q,at)<23);
    if(!p) return false;
    p.hp-=power; this.g.emit('spark',p,62); return true;
  }
  tick() {
    const g=this.g;
    for(const e of g.enemies) if(onField(e)) {
      const f=e.fx;
      f.root=Math.max(0,f.root-DT*g.wear); f.bare=Math.max(0,f.bare-DT); f.sleep=Math.max(0,f.sleep-DT*g.wear);
      if(f.soul && (f.soul.time-=DT)<=0) f.soul=undefined;
    }
    for(const h of g.heroes) if(h.hp) {
      const f=h.fx;
      this.transform(h);
      if(h.form && h.def.id==='glen') g.quirk(h,DT/QUIRK.drake);
      if(f.barrier && (f.barrierTime-=DT)<=0) f.barrier=0;
      f.decoy=Math.max(0,f.decoy-DT); f.brace=Math.max(0,f.brace-DT);
      f.hidden=Math.max(0,f.hidden-DT); f.coverTime=Math.max(0,f.coverTime-DT);
      if(f.duel && ((f.duel.time-=DT)<=0||!f.duel.e.hp)) f.duel=undefined;
      if(f.petTime && (f.petTime-=DT)<=0) {f.petBuff=1; f.petTime=0;}
      const regen=lifeBonus(h.def.life,'regen');
      if(!regen) f.soupTicks=SOUP_TICKS;
      else if(--f.soupTicks<=0) {
        f.soupTicks=SOUP_TICKS;
        this.heal(h,h,h.maxHp*regen,true);
      }
      const bless=h.def.run?.regen;
      if(bless && (f.blessWait-=DT)<=0) { f.blessWait+=TURN; this.heal(h,h,h.maxHp*bless,true); }
      if(f.regen && (f.regen.wait-=DT)<=0) {
        const r=f.regen;
        this.heal(g.heroes[r.owner],h,h.maxHp*r.pct,true);
        r.wait+=TURN;
        if(--r.left<=0) f.regen=undefined;
      }
    }
    for(let i=this.fields.length-1;i>=0;i--) {
      const z=this.fields[i];
      if((z.time-=DT)<=0) {
        this.fields.splice(i,1);
        if(z.kind==='keg') this.detonate(z,false);
      } else if((z.wait-=DT)<=0) {z.wait+=TURN;this.pulse(z);}
      if(g.choosing||g.state!=='play') return;
    }
    for(let i=this.pets.length-1;i>=0;i--) {
      const p=this.pets[i];
      if(!p.hp||p.hp<0||(p.time-=DT)<=0) {
        this.pets.splice(i,1);
        if(p.h.hp && p.h.def.id==='zakar') this.g.quirk(p.h,QUIRK.legion);
        const burst=unit(p.h)?.familiarBurst;
        if(burst && p.hp>0) {
          this.g.emit('fire',p,burst.radius*2);
          this.g.area(pos(p,30),burst.radius,p.h,burst.damage*.44,true);
        }
      } else {
        const home=p.post===undefined ? undefined : this.home(p.h,p.post);
        if(home) { if(gap2(p,home)>26) { p.x+=(home.x-p.x)*DT*2.4; p.depth=(p.depth??0)+((home.depth??0)-(p.depth??0))*DT*2.4; } }
        else if(gap2(p,p.h)>240) {p.x+=(p.h.x-p.x)*DT*2; p.depth=(p.depth??0)+(p.h.depth-(p.depth??0))*DT*2;}
        if((p.wait-=DT)<=0) { p.wait=.95;this.volley(p,1); }
      }
      if(g.choosing||g.state!=='play') return;
    }
    for(let i=this.tasks.length-1;i>=0;i--) {
      const t=this.tasks[i];
      if((t.wait-=DT)<=0) {this.tasks.splice(i,1); t.run();}
      if(g.choosing||g.state!=='play') return;
    }
  }
}
