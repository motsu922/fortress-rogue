import { TANKS, type TankId } from '../data/tanks';
import { HERO_TYPE_LABEL, heroTypeOf } from '../data/heroTypes';
import type { ValleyHero } from '../data/scroll';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_W } from '../data/portraits';
import { url } from './assets';
import type { CampSource } from './campView';
import type { MeadowArt } from './assets';

export interface StorySession {
  chain:boolean;
  tab:'party'|'upgrade'|'gear'|'life'|'arena';
  slot:number;
  part:import('../data/pilots').GearSlot;
  cleared?:string;
}
type ApplyLife=(buffs:ValleyHero['life'][],message:string)=>void;
export interface StoryRoster {
  session:StorySession;
  stageId:string;
  /** 選択中の枠の操作だけを画面に渡す。戦闘ロジックはセーブに触れない。 */
  camp:(panel:HTMLElement,hero:ValleyHero,refresh:()=>void)=>void;
  recall:(id:TankId)=>boolean;
  life:(panel:HTMLElement,active:readonly ValleyHero[],apply:ApplyLife,source?:CampSource)=>void;
  arena:{
    mount(panel:HTMLElement,active:readonly ValleyHero[],art:MeadowArt):()=>void;
    tick(dt:number):void;
    readonly state:'fighting'|'result'|'idle';
  };
  members: { id:TankId; level:number }[];
  build:(id:TankId,index:number)=>ValleyHero|undefined;
}

type Options = {
  world:HTMLElement;
  art:MeadowArt;
  roster:StoryRoster;
  active:()=>readonly ValleyHero[];
  request:(index:number,id:TankId)=>void;
  develop:(index:number)=>void;
  applyLife:ApplyLife;
  source?:CampSource;
};

/** 出撃中の3人と控えをタップで組にする。控えから上へ引いて、仲間に重ねてもよい。 */
export class StoryBench {
  private readonly tray=document.createElement('section');
  private readonly list=document.createElement('div');
  private readonly camp=document.createElement('div');
  private readonly nav=document.createElement('nav');
  private readonly hint=document.createElement('span');
  private readonly choices=new Map<TankId,HTMLButtonElement>();
  private slots:HTMLButtonElement[]=[];
  private from?:number;
  private to?:TankId;
  private pending=false;
  private drag?:{ x:number; y:number; pointer:number; ghost?:HTMLElement };
  private notice='';
  private leaveArena?:()=>void;
  private arenaButton?:HTMLButtonElement;
  constructor(private o:Options) {
    this.tray.id='bench';
    this.list.className='reserves';
    const label=document.createElement('header'), title=document.createElement('b');
    title.textContent='控え';
    label.append(title,this.hint);
    this.hint.setAttribute('aria-live','polite');
    this.camp.className='camp';
    const session=o.roster.session;
    for(const [key,caption] of [['party','編成'],['upgrade','強化'],['gear','装備'],['life','生活'],['arena','闘技場'],['chain','連戦']] as const) {
      const b=document.createElement('button');
      if(key==='arena') this.arenaButton=b;
      b.dataset.tab=key;
      b.textContent=caption;
      b.onclick=()=>{
        if(this.pending) return;
        if(key==='chain') {
          session.chain=!session.chain;
          this.refresh();
        } else {
          session.tab=key;
          this.cancel();
        }
      };
      this.nav.append(b);
    }
    this.tray.append(label,this.list,this.camp,this.nav);
    o.world.querySelector('#hud')!.append(this.tray);
  }
  get busy() { return this.pending; }
  get picking() { return this.to!==undefined; }
  /** 横持ちのときは控えの画像を読み込まない。 */
  show(on:boolean) {
    this.cancel();
    if(!on || this.choices.size) return;
    if(this.o.roster.members.length<=this.o.active().length) return;
    for(const {id,level} of this.o.roster.members) {
      const el=document.createElement('button'), face=document.createElement('div');
      const type=heroTypeOf(id);
      el.dataset.unit=id;
      el.dataset.type=type;
      const role=type ? HERO_TYPE_LABEL[type] : '';
      const name=TANKS[id].name;
      el.setAttribute('aria-label',name+' Lv.'+level+' '+role+'を選ぶ');
      el.innerHTML='<b></b><small></small><em></em>';
      el.querySelector('b')!.textContent=name;
      el.querySelector('small')!.textContent='Lv.'+level;
      el.querySelector('em')!.textContent=role;
      const [x,y]=PORTRAIT_FOCUS[id]??[240,160];
      const img=document.createElement('img');
      img.alt=''; img.draggable=false; img.loading='lazy';
      img.style.width='170%';
      img.style.left=(50-x*170/PORTRAIT_W)+'%';
      img.style.top='calc(36% - '+(y*1.70/PORTRAIT_W*100)+'cqw)';
      img.src=url('portraits/'+id+'.webp');
      face.append(img); el.prepend(face);
      el.onclick=()=>{
        if(this.pending) return;
        this.to=this.to===id?undefined:id;
        this.notice='';
        this.choose();
      };
      el.onpointerdown=e=>{
        if(this.pending || !e.isPrimary) return;
        el.setPointerCapture(e.pointerId);
        this.drag={x:e.clientX,y:e.clientY,pointer:e.pointerId};
      };
      el.onpointermove=e=>{
        const d=this.drag;
        if(!d || d.pointer!==e.pointerId) return;
        if(!d.ghost && d.y-e.clientY>12) {
          const ghost=img.cloneNode() as HTMLImageElement;
          ghost.id='relay-ghost';
          ghost.removeAttribute('style');
          ghost.loading='eager';
          this.o.world.append(ghost); d.ghost=ghost;
        }
        if(!d.ghost) return;
        d.ghost.style.transform='translate('+(e.clientX-42)+'px,'+(e.clientY-68)+'px)';
        const dest=this.dropAt(e);
        this.slots.forEach((s,i)=>s.parentElement!.classList.toggle('drop',i===dest));
      };
      el.onpointerup=e=>{
        if(this.drag?.pointer!==e.pointerId) return;
        const dropped=!!this.drag.ghost;
        this.endDrag();
        if(!dropped) return;
        // 押下元で発生する追加の click が次の交代に混ざらないようにする。
        this.suppressClick(el);
        const index=this.dropAt(e);
        this.from=index<0?undefined:index;
        this.to=index<0?undefined:id;
        this.choose();
      };
      el.onpointercancel=()=>this.endDrag();
      this.list.append(el);
      this.choices.set(id,el);
    }
    this.refresh();
  }
  private suppressClick(el:HTMLElement) {
    const stop=(e:Event)=>e.stopImmediatePropagation();
    el.addEventListener('click',stop,{once:true,capture:true});
    setTimeout(()=>el.removeEventListener('click',stop,true),300);
  }
  private dropAt(e:PointerEvent) {
    return this.slots.findIndex(s=>{
      const r=s.parentElement!.getBoundingClientRect();
      return !s.disabled && e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom;
    });
  }
  private endDrag() {
    this.drag?.ghost?.remove(); this.drag=undefined;
    for(const s of this.slots) s.parentElement?.classList.remove('drop');
  }
  bind() {
    this.slots=Array.from(this.o.world.querySelectorAll<HTMLElement>('#command .command'),(box,i)=>{
      for(const name of box.querySelectorAll<HTMLElement>('.order small.long')) {
        if(name.textContent?.includes('・')) name.dataset.short=name.textContent.split('・').pop();
      }
      const btn=document.createElement('button');
      btn.className='relay';
      btn.textContent='交代';
      btn.setAttribute('aria-label',this.o.active()[i].name+'と交代');
      btn.onclick=()=>this.slot(i);
      box.append(btn);
      return btn;
    });
    this.refresh();
  }
  slot(i:number) {
    if(this.pending) return;
    const session=this.o.roster.session;
    if(session.tab==='life'||session.tab==='arena') session.tab='party';
    if(session.tab!=='party') {
      session.slot=i;
      this.refresh();
      return;
    }
    this.from=this.from===i?undefined:i;
    this.notice='';
    this.choose();
  }
  private choose() {
    if(this.to!==undefined && this.from!==undefined) {
      this.pending=true;
      this.o.request(this.from,this.to);
    }
    this.refresh();
  }
  cancel() { this.finish(''); }
  dispose() {
    this.leaveArena?.();
    this.leaveArena=undefined;
  }
  finish(message:string) {
    this.endDrag();
    this.from=undefined; this.to=undefined; this.notice=message; this.pending=false;
    this.refresh();
  }
  private refresh() {
    const active=this.o.active();
    const {tab,slot,chain}=this.o.roster.session;
    for(const el of this.nav.querySelectorAll('button')) {
      const toggle=el.dataset.tab==='chain';
      el.setAttribute('aria-pressed',String(toggle?chain:el.dataset.tab===tab));
      if(toggle) el.textContent=chain?'連戦 ON':'連戦 OFF';
    }
    this.tray.dataset.view=tab;
    this.dispose();
    this.camp.replaceChildren();
    if(tab==='life'||tab==='arena') {
      this.slots.forEach((el,i)=>{
        el.setAttribute('aria-pressed','false');
        el.setAttribute('aria-label',active[i].name+'と交代');
        el.textContent='交代';
        el.classList.remove('waiting');
      });
      if(this.o.world.classList.contains('vertical')) {
        if(tab==='arena') this.leaveArena=this.o.roster.arena.mount(this.camp,active,this.o.art);
        else this.o.roster.life(this.camp,active,this.o.applyLife,this.o.source);
      }
      return;
    }
    if(tab!=='party') {
      this.slots.forEach((el,i)=>{
        el.setAttribute('aria-pressed',String(i===slot));
        el.setAttribute('aria-label',active[i].name+(tab==='upgrade'?'を強化':'の装備'));
        el.textContent=i===slot?'選択中':tab==='upgrade'?'強化':'装備';
        el.classList.remove('waiting');
      });
      if(this.o.world.classList.contains('vertical'))
        this.o.roster.camp(this.camp,active[slot],()=>this.o.develop(slot));
      return;
    }
    let count=0;
    for(const [id,el] of this.choices) {
      el.querySelector('small')!.textContent='Lv.'+this.o.roster.members.find(m=>m.id===id)!.level;
      el.hidden=active.some(a=>a.id===id);
      if(!el.hidden) count++;
      el.setAttribute('aria-pressed',String(id===this.to));
    }
    this.slots.forEach((el,i)=>{
      el.setAttribute('aria-label',active[i].name+'と交代');
      el.setAttribute('aria-pressed',String(this.from===i));
      el.textContent=this.from===i?'取消':'交代';
      el.classList.toggle('waiting',this.to!==undefined);
    });
    this.hint.textContent=this.pending?'交代準備中…':this.notice || (!count?'控えの仲間がいません':
      this.to!==undefined?TANKS[this.to].name+'と交代する仲間を選択':
      this.from!==undefined?active[this.from].name+'と交代する控えを選択':'タップで選択・上の仲間にドラッグでも交代');
  }
  update(ready:boolean,alive:(i:number)=>boolean) {
    const {tab}=this.o.roster.session;
    const party=tab==='party'||tab==='life'||tab==='arena';
    const state=this.o.roster.arena.state;
    if(this.arenaButton && this.arenaButton.dataset.state!==state) this.arenaButton.dataset.state=state;
    const empty=this.o.roster.members.length<=this.slots.length;
    this.slots.forEach((btn,i)=>{
      const disabled=this.pending||!ready||(party && (empty||!alive(i)));
      if(btn.disabled!==disabled) btn.disabled=disabled;
    });
    const locked=!ready||this.pending;
    if(this.tray.inert!==locked) this.tray.inert=locked;
    this.tray.classList.toggle('locked',locked);
    if(!this.pending && this.from!==undefined && !alive(this.from)) this.cancel();
  }
}
