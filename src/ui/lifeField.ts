import { AREAS, LIFE, RAID_FOES, type Work } from '../data/life';
import { TANKS, type TankId } from '../data/tanks';
import { ARTISANS, RECIPES, type Product } from '../data/workshop';
import type { LifeState, Raid } from '../meta/life';
import { drawSite, drawTools } from '../rendering/lifeScenery';
import { drawUnitFrame, unitShadow } from '../scroll/unitFrame';
import type { CampSource, Station, drawCamp, homeCamp } from '../scroll/campView';
import type { SheetDef, SpriteManifest } from '../rendering/spriteSheets';
import { button, el } from './lifeParts';

type Sprite={sheet:SheetDef;image:HTMLImageElement};
let manifest:Promise<SpriteManifest>|undefined;
async function readSprite(id:TankId):Promise<Sprite> {
  manifest??=fetch('./sprites/manifest.json').then(r=>r.json()).catch(error=>{manifest=undefined;throw error;});
  const sheet=(await manifest).units![id];
  const image=new Image();
  image.src='./sprites/'+sheet.file;
  await image.decode();
  return {sheet,image};
}
function actor(c:CanvasRenderingContext2D,key:Station,sprite:Sprite,t:number,serve:number) {
  const {sheet,image}=sprite, idle=sheet.animations?.idle;
  if(!idle) return;
  const motion=serve>=0 && serve<1?sprite.sheet.animations?.skill1:undefined;
  const anim=motion??idle,cols=image.width/sheet.frameWidth;
  const frame=(anim.start??anim.row*cols)+(motion?Math.floor(serve*anim.frames):Math.floor(t*idle.fps)%idle.frames);
  c.save();
  unitShadow(c,0,2);
  const reach=(key==='mining'||key==='cutting')?Math.max(0,1-Math.abs(t%1-.65)*5):0;
  c.translate(Math.round(reach*3),Math.round(reach*2));
  if(key==='fishing') c.scale(-1,1);
  drawUnitFrame(c,image,sheet,frame);
  c.restore();
}

/** 表示中の仕事場だけ描く。戦闘中は同じThreeFieldを借り、拠点側からは破棄しない。 */
export function lifeField(open:(key:Station)=>void,source?:CampSource) {
  const field=el('div','','life-field'),canvas=el('canvas'),base=el('canvas');
  canvas.setAttribute('aria-hidden','true');
  const c=canvas.getContext('2d')!,ground=base.getContext('2d')!;
  let key:Station='fishing',area=0,panorama:HTMLImageElement|undefined;
  const seen=new Map<Work,number>();
  let encounter:{foe:Sprite;start:number;record:Raid;name:string}|undefined;
  const alert=el('span','','raid');
  alert.hidden=true;field.append(alert);
  const b=button('',()=>open(key),'station');
  field.append(canvas,b);
  let home:Awaited<ReturnType<typeof homeCamp>>|undefined;
  let layout:ReturnType<typeof drawCamp>|undefined;
  let repaint:(()=>void)|undefined;
  async function prepare() {
    const {CAMP_W,CAMP_H,drawCamp,homeCamp}=await import('../scroll/campView');
    if(!field.isConnected) return;
    const art=source??(home=await homeCamp());
    if(!field.isConnected) { home?.release();return; }
    canvas.width=base.width=CAMP_W;canvas.height=base.height=CAMP_H;
    c.imageSmoothingEnabled=false;
    repaint=()=>{
      ground.save();
      layout=drawCamp(ground,key,art,area,panorama);
      ground.translate(layout.x,layout.y);
      ground.scale(layout.k,layout.k);
      drawSite(ground,key,area);
      ground.restore();
      canvas.dataset.renderer=layout.mode;
      canvas.dataset.land=layout.land;
      canvas.dataset.site=key;
      canvas.dataset.area=String(area);
      b.style.setProperty('--at',layout.x/CAMP_W*100+'%');
    };
    repaint();
  }
  // 登録元がshadow rootに追加してから読み始める。
  queueMicrotask(()=>void prepare().catch(()=>{field.classList.add('no-field');}));
  let worker:Sprite|undefined,served=-10,gem:string=RECIPES.sapphire.color;
  function update(next:Station,state:LifeState,find:(uid:string|null)=>TankId|undefined) {
    const job=next==='cooking'||next==='cutting'?undefined:state[next];
    const id=next==='cooking'||next==='cutting'?ARTISANS[next]:find(state[next].uid);
    const full=!!job && job.stock>=LIFE.storage;
    const status=full?'full':id?'active':'empty';
    if(next!=='cooking' && next!=='cutting' && job?.raid && seen.get(next)!==job.raid.at) {
      const record=job.raid,foeId=RAID_FOES[next][record.area-1];
      seen.set(next,record.at);
      void readSprite(foeId).then(foe=>{
        if(field.isConnected && key===next && b.dataset.actor===id && seen.get(next)===record.at)
          encounter={foe,start:performance.now()/1000,record,name:TANKS[foeId].name};
      }).catch(()=>{ /* 結果の文面は収穫欄でも確認できる */ });
    }
    if(!job?.raid && encounter) {encounter=undefined;alert.hidden=true;}
    const destination=job?.area??0;
    if(destination===area && b.dataset.station===next && b.dataset.actor===(id??'') && b.dataset.state===status) return;
    const changed=key!==next;
    key=next;
    if(changed || destination!==area) {
      if(changed) {encounter=undefined;alert.hidden=true;}
      served=-10;
      if(destination!==area) {
        area=destination;panorama=undefined;
        if(area) {
          const image=new Image(),location=area;
          image.src='./backgrounds/valley/'+AREAS[area].sky+'.webp';
          void image.decode().then(()=>{
            if(field.isConnected && area===location) {panorama=image;repaint?.();}
          }).catch(()=>{ /* 切替先の遠景がなくても戦場の背景で続ける */ });
        }
      }
      repaint?.();
    }
    const label=next==='cooking'?'料理':next==='cutting'?'宝石加工':LIFE[next].name;
    b.dataset.state=status;b.dataset.station=next;
    b.setAttribute('aria-label',label+'・'+(id?TANKS[id].name:'担当を選ぶ')+(full?' 満杯':''));
    b.replaceChildren(el('span',full?'満杯':id?TANKS[id].name:'＋ 仲間を選ぶ','sign'));
    if(!changed && b.dataset.actor===(id??'')) return;
    b.dataset.actor=id??'';
    delete b.dataset.loaded;
    worker=undefined;
    if(id) void readSprite(id).then(sprite=>{
      if(!field.isConnected || key!==next || b.dataset.actor!==id) return;
      worker=sprite;
      b.dataset.loaded='true';
    }).catch(()=>{if(b.dataset.actor===id) b.dataset.loaded='false';});
  }
  function finish(station:Station,n:number,product?:Product) {
    if(station!==key) return;
    if(key==='cooking') served=performance.now()/1000;
    if(key==='cutting' && product) gem=RECIPES[product].color;
    b.querySelector('.result')?.remove();
    const name=product?RECIPES[product].name:key==='cooking'||key==='cutting'?'完成':LIFE[key].product;
    const result=el('span',name+' ＋'+n,'result');
    if(product) result.style.borderColor=RECIPES[product].color;
    b.append(result);
    setTimeout(()=>result.remove(),1450);
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=true;
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});
  observer.observe(field);
  function draw() {
    if(!field.isConnected) {
      observer.disconnect();home?.release();canvas.width=base.width=0;
      return;
    }
    const paused=document.hidden || !visible || !!(field.getRootNode() as ShadowRoot).host.closest('[inert]');
    setTimeout(draw,paused?500:reduced.matches?250:100);
    if(paused || !layout) return;
    const time=reduced.matches?0:performance.now()/1000;
    c.drawImage(base,0,0);
    c.save();c.translate(layout.x,layout.y);c.scale(layout.k,layout.k);
    const working=!!worker && b.dataset.state==='active';
    const age=encounter?performance.now()/1000-encounter.start:Infinity;
    if(worker && encounter && age<3.5) {
      const win=encounter.record.power>=encounter.record.enemy;
      alert.hidden=false;
      alert.textContent=age<1.8?encounter.name+' が襲撃！':win?'撃退！':'初級へ退避';
      if(!reduced.matches) clash(c,worker,encounter.foe,age,win);
      else actor(c,key,worker,0,-1);
    } else {
      alert.hidden=true;
      if(age>=3.5) encounter=undefined;
      if(worker) actor(c,key,worker,working?time:0,key==='cooking'?time-served:-1);
      drawTools(c,key,time,working,gem);
    }
    c.restore();
  }
  setTimeout(draw,0);
  return {field,update,finish};
}

/** 実際の収穫判定のリプレイ。戦闘の乱数や時刻には触れない。 */
function clash(c:CanvasRenderingContext2D,hero:Sprite,monster:Sprite,t:number,won:boolean) {
  const retreat=Math.min(1,Math.max(0,t-1.85)),hit=Math.max(0,1-Math.abs(t-1.4)*3);
  function pose(sprite:Sprite,x:number,face:number,loss:boolean,moving:boolean) {
    const {sheet,image}=sprite;
    const action=t<1.15||t>1.85?moving?'walk':'idle':'attack';
    const anim=sheet.animations?.[action]??sheet.animations?.idle;
    if(!anim) return;
    const frame=(anim.start??anim.row*image.width/sheet.frameWidth)+(action==='attack'?
      Math.min(anim.frames-1,Math.floor((t-1.15)*anim.frames/.7)):Math.floor(t*anim.fps)%anim.frames);
    c.save();c.translate(Math.round(x),0);
    if(loss) c.globalAlpha=1-retreat;
    const k=Math.min(1,110/sheet.frameHeight);
    c.scale(face*k,k);unitShadow(c,0,2);
    if(loss && hit>.75) c.filter='brightness(2)';
    drawUnitFrame(c,image,sheet,frame);
    c.restore();
  }
  pose(hero,hit*12-(won?0:retreat*75),1,!won,false);
  pose(monster,63+Math.max(0,1-t)*137-hit*9+(won?retreat*85:0),-1,won,t<1);
  if(hit>.2) {
    c.save();c.translate(31,-26);c.strokeStyle='#fff4b2';c.lineWidth=3;c.globalAlpha=hit;
    for(let i=0;i<8;i++) {
      c.rotate(Math.PI/4);c.beginPath();c.moveTo(5,0);c.lineTo(12+hit*14,0);c.stroke();
    }
    c.restore();
  }
}
