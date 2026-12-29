import { TANKS, type TankId } from '../data/tanks';
import { HERO_TYPES, HERO_TYPE_LABEL, heroTypeOf, type HeroType } from '../data/heroTypes';
import { roleIcon } from '../rendering/roleSheet';
import type { ValleyHero } from '../data/scroll';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_W } from '../data/portraits';
import { url } from './assets';
import type { MeadowArt } from './assets';

export interface StorySession {
  chain:boolean;
  expanded?:boolean;
  books?:{uid:string; startLevel:number};
  tab:'journey'|'party'|'upgrade'|'gear'|'arena';
  slot:number;
  part:import('../data/pilots').GearSlot;
  cleared?:string;
}
export type DrawSkill = (canvas:HTMLCanvasElement, id:string)=>void;
export interface StoryRoster {
  session:StorySession;
  journey?:{
    read:()=>void;
    resume?:{battle:import('../core/scrollBattle').ScrollBattle;started:boolean};
    mount:(panel:HTMLElement,leave:(destination:()=>void)=>void)=>()=>void;
    suspend:(battle:import('../core/scrollBattle').ScrollBattle,started:boolean,destination:()=>void)=>void;
  };
  stageId:string;
  /** 選択中の枠の操作だけを画面に渡す。戦闘ロジックはセーブに触れない。 */
  camp:(panel:HTMLElement,hero:ValleyHero,refresh:()=>void,draw:DrawSkill)=>void;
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
  cancelGesture:()=>void;
  drawIcon:DrawSkill;
  lowHp:number;
  leave:(destination:()=>void)=>void;
  active:()=>readonly ValleyHero[];
  request:(index:number,id:TankId)=>void;
  develop:(index:number)=>void;
};

/** 出撃中の3人と控えをタップで組にする。控えから上へ引いて、仲間に重ねてもよい。 */
export class StoryBench {
  private readonly tray=document.createElement('section');
  private readonly list=document.createElement('div');
  private readonly filters=document.createElement('div');
  private filter?:HeroType;
  private readonly camp=document.createElement('div');
  private readonly nav=document.createElement('nav');
  private readonly hint=document.createElement('span');
  private readonly choices=new Map<TankId,HTMLButtonElement>();
  private slots:HTMLButtonElement[]=[];
  private health:HTMLDivElement[]=[];
  private readonly drawer=document.createElement('aside');
  private readonly lineup=document.createElement('div');
  private readonly toggle=document.createElement('button');
  private portrait=false;
  private from?:number;
  private to?:TankId;
  private pending=false;
  private drag?:{ x:number; y:number; pointer:number; ghost?:HTMLElement };
  private notice='';
  private leavePanel?:()=>void;
  private arenaButton?:HTMLButtonElement;
  constructor(private o:Options) {
    this.tray.id='bench';
    this.list.className='reserves';
    this.filters.className='party-filters';
    this.filters.setAttribute('role','group');
    this.filters.setAttribute('aria-label','控えを役割で絞り込む');
    for(const role of [undefined,...HERO_TYPES]){
      const b=document.createElement('button');
      b.dataset.role=role??'all';
      b.textContent=role?HERO_TYPE_LABEL[role]:'全員';
      if(role) b.prepend(roleIcon(role));
      b.onclick=()=>{
        if(this.pending) return;
        this.filter=role;
        this.to=undefined;
        this.notice='';
        this.list.scrollLeft=0;
        this.refresh();
      };
      this.filters.append(b);
    }
    const label=document.createElement('header'), title=document.createElement('b');
    title.textContent='控え';
    label.append(title,this.hint);
    this.hint.setAttribute('aria-live','polite');
    this.camp.className='camp';
    const session=o.roster.session;
    for(const [key,caption] of [['journey','冒険'],['party','編成'],['upgrade','強化'],['gear','装備'],['arena','闘技場'],['chain','連戦']] as const) {
      if(key==='journey' ? !o.roster.journey : key==='chain' && o.roster.journey) continue;
      const b=document.createElement('button');
      if(key==='arena') this.arenaButton=b;
      b.dataset.tab=key;
      b.textContent=caption;
      if(o.roster.journey && key!=='chain'){
        const image=document.createElement('img');
        const icons={journey:'ui_compass',party:'menu_party',upgrade:'menu_potion',gear:'menu_shield',arena:'menu_battle'};
        image.src='sprites/icons/icon_'+icons[key]+'.png';
        image.alt='';
        b.prepend(image);
      }
      b.onclick=()=>{
        if(this.pending) return;
        if(key==='chain') {
          session.chain=!session.chain;
          this.refresh();
        } else {
          session.books=undefined;
          session.tab=key;
          this.cancel();
        }
      };
      this.nav.append(b);
    }
    this.lineup.className='lineup';
    this.tray.append(this.lineup,label,this.filters,this.list,this.camp,this.nav);
    this.drawer.id='adventure-drawer';
    this.drawer.className='vertical';
    this.drawer.hidden=true;
    this.drawer.setAttribute('aria-label','冒険の操作');
    const close=document.createElement('button');
    close.className='fold';
    close.setAttribute('aria-label','戦場に戻る');
    close.textContent='›';
    close.onclick=()=>this.close();
    const backdrop=document.createElement('button');
    backdrop.className='return-field';
    backdrop.textContent='戦場に戻る';
    backdrop.onclick=()=>this.close();
    this.drawer.append(this.tray,close,backdrop);
    this.drawer.onclick=e=>{if(e.target===this.drawer) this.close();};
    this.toggle.id='journey-toggle';
    this.toggle.setAttribute('aria-label','冒険メニューを開く');
    this.toggle.innerHTML='<img alt="" src="sprites/icons/icon_ui_compass.png"><span>冒険</span>'+
      '<svg aria-hidden="true" viewBox="0 0 32 32"><path d="M2 4h28v5H2zM2 14h28v5H2zM2 24h28v5H2z"/></svg>';
    this.toggle.setAttribute('aria-controls',this.drawer.id);
    this.toggle.onclick=()=>{
      if(!this.drawer.hidden) { this.close(); return; }
      this.open();
    };
    o.world.querySelector('#tools')!.prepend(this.toggle);
    o.world.append(this.drawer);
  }
  open(){
    if(this.portrait) return;
    this.o.cancelGesture();
    this.drawer.hidden=false;
    this.o.world.classList.add('browsing');
    this.o.roster.session.expanded=true;
    this.toggle.setAttribute('aria-expanded','true');
    this.populate();
  }
  close(){
    if(this.portrait || this.drawer.hidden) return;
    this.drawer.hidden=true;
    this.o.world.classList.remove('browsing');
    this.toggle.setAttribute('aria-expanded','false');
    this.o.roster.session.expanded=false;
    this.endDrag();
    this.dispose();
  }
  get isOpen() { return !this.drawer.hidden; }
  get busy() { return this.pending; }
  get picking() { return this.to!==undefined; }
  show(portrait:boolean) {
    this.portrait=portrait;
    const wrap=portrait?this.o.world.querySelector('#hud')!:this.drawer;
    if(this.tray.parentElement!==wrap) wrap.append(this.tray);
    this.toggle.hidden=portrait;
    this.drawer.hidden=portrait || !this.o.roster.session.expanded;
    this.o.world.classList.toggle('browsing',!this.drawer.hidden);
    this.toggle.setAttribute('aria-expanded',String(!this.drawer.hidden));
    this.bind();
    if(portrait || !this.drawer.hidden) this.populate();
  }
  /** 初めて開いた時に控えの絵を読む。 */
  private populate(){
    this.cancel();
    if(this.choices.size) return;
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
      if(type) el.querySelector('em')!.append(roleIcon(type));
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
    this.lineup.replaceChildren();
    this.health=[];
    this.o.world.querySelectorAll('#command .relay').forEach(el=>el.remove());
    this.slots=Array.from(this.o.world.querySelectorAll<HTMLElement>('#command .command'),(box,i)=>{
      for(const name of box.querySelectorAll<HTMLElement>('.order small.long')) {
        if(name.textContent?.includes('・')) name.dataset.short=name.textContent.split('・').pop();
      }
      const btn=document.createElement('button');
      btn.className='relay';
      btn.textContent='交代';
      btn.setAttribute('aria-label',this.o.active()[i].name+'と交代');
      btn.onclick=()=>this.slot(i);
      if(this.portrait) box.append(btn);
      else {
        const unit=this.o.active()[i], wrapper=document.createElement('div');
        const avatar=document.createElement('div'), image=document.createElement('img'), name=document.createElement('b');
        const [x,y]=PORTRAIT_FOCUS[unit.id]??[240,160];
        image.alt='';image.src=url('portraits/'+unit.id+'.webp');
        image.style.left=(50-x*170/PORTRAIT_W)+'%';
        image.style.top='calc(40% - '+(y*170/PORTRAIT_W)+'cqw)';
        avatar.append(image);
        const role=heroTypeOf(unit.id);
        if(role) wrapper.append(roleIcon(role));
        name.textContent=unit.name+' Lv.'+(unit.level??1);
        const hp=document.createElement('div');
        hp.className='lineup-hp';
        this.health.push(hp);
        wrapper.append(avatar,name,hp,btn);
        this.lineup.append(wrapper);
      }
      return btn;
    });
    this.refresh();
  }
  slot(i:number) {
    if(this.pending) return;
    const session=this.o.roster.session;
    if(session.tab==='journey'||session.tab==='arena') {
      session.tab=this.o.roster.members.length<=this.slots.length ? 'upgrade' : 'party';
    }
    if(session.tab!=='party') {
      session.books=undefined;
      this.camp.scrollTop=0;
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
    this.leavePanel?.();
    this.leavePanel=undefined;
  }
  finish(message:string) {
    this.endDrag();
    this.from=undefined; this.to=undefined; this.notice=message; this.pending=false;
    this.refresh();
  }
  private refresh() {
    if(!this.portrait && this.drawer.hidden) return;
    const active=this.o.active();
    const {tab,slot,chain}=this.o.roster.session;
    for(const el of this.nav.querySelectorAll('button')) {
      const toggle=el.dataset.tab==='chain';
      el.setAttribute('aria-pressed',String(toggle?chain:el.dataset.tab===tab));
      if(toggle) el.textContent=chain?'連戦 ON':'連戦 OFF';
    }
    if(this.tray.dataset.view!==tab) this.camp.scrollTop=0;
    this.tray.dataset.view=tab;
    this.dispose();
    this.camp.replaceChildren();
    if(tab==='journey'||tab==='arena') {
      this.slots.forEach((el,i)=>{
        el.setAttribute('aria-pressed','false');
        el.setAttribute('aria-label',active[i].name+'と交代');
        el.textContent='交代';
        el.classList.remove('waiting');
      });
      if(tab==='journey') this.leavePanel=this.o.roster.journey?.mount(this.camp,this.o.leave);
      else this.leavePanel=this.o.roster.arena.mount(this.camp,active,this.o.art);
      return;
    }
    if(tab!=='party') {
      this.slots.forEach((el,i)=>{
        el.setAttribute('aria-pressed',String(i===slot));
        el.setAttribute('aria-label',active[i].name+(tab==='upgrade'?'を強化':'の装備'));
        el.textContent=i===slot?'選択中':tab==='upgrade'?'強化':'装備';
        el.classList.remove('waiting');
      });
      this.o.roster.camp(this.camp,active[slot],()=>this.o.develop(slot),this.o.drawIcon);
      return;
    }
    const onField=new Set(active.map(a=>a.id));
    const available=new Set<HeroType>();
    for(const {id} of this.o.roster.members) {
      const type=heroTypeOf(id);
      if(type && !onField.has(id)) available.add(type);
    }
    // 最後の1人を出したら、新しく控えに入った仲間も選べる一覧に戻る。
    if(this.filter && !available.has(this.filter)) this.filter=undefined;
    let count=0;
    for(const {id,level} of this.o.roster.members) {
      const el=this.choices.get(id);
      if(!el) continue;
      const type=heroTypeOf(id);
      el.querySelector('small')!.textContent='Lv.'+level;
      el.setAttribute('aria-label',TANKS[id].name+' Lv.'+level+' '+(type?HERO_TYPE_LABEL[type]:'')+'を選ぶ');
      el.hidden=onField.has(id) || (!!this.filter && type!==this.filter);
      if(!el.hidden) count++;
      el.setAttribute('aria-pressed',String(id===this.to));
    }
    this.list.dataset.count=String(count);
    this.filters.hidden=!available.size;
    for(const b of this.filters.querySelectorAll('button')){
      const k=b.dataset.role!;
      b.disabled=k!=='all'&&!available.has(k as HeroType);
      b.setAttribute('aria-pressed',String(k===(this.filter??'all')));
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
  update(ready:boolean,health:(i:number)=>number) {
    const {tab}=this.o.roster.session;
    const party=tab==='journey'||tab==='party'||tab==='arena';
    const state=this.o.roster.arena.state;
    if(this.arenaButton && this.arenaButton.dataset.state!==state) {
      this.arenaButton.dataset.state=state;
      this.toggle.dataset.state=state;
    }
    this.toggle.disabled=!ready;
    const empty=this.o.roster.members.length<=this.slots.length;
    this.slots.forEach((btn,i)=>{
      const ratio=health(i);
      const disabled=this.pending||!ready||(party && (empty||ratio<=0));
      if(this.isOpen && tab!=='journey' && tab!=='arena') {
        const amount=Math.round(100*ratio)+'%';
        const hp=this.health[i];
        if(hp && hp.style.width!==amount) {
          hp.style.width=amount;
          hp.classList.toggle('low',ratio<=this.o.lowHp);
        }
      }
      if(btn.disabled!==disabled) btn.disabled=disabled;
    });
    const locked=!ready||this.pending;
    if(this.tray.inert!==locked) this.tray.inert=locked;
    this.tray.classList.toggle('locked',locked);
    if(!this.pending && this.from!==undefined && health(this.from)<=0) this.cancel();
  }
}
