import { LIFE, type Work } from '../data/life';
import { TANKS, type TankId } from '../data/tanks';
import { ARTISANS, RECIPES, type Product, type Trade } from '../data/workshop';
import type { LifeState } from '../meta/life';
import { CAMP_H, CAMP_W, campGround, fishing, kitchen, mining, workbench } from '../rendering/lifeScenery';
import type { SheetDef, SpriteManifest } from '../rendering/spriteSheets';
import { button, el } from './lifeParts';

type Station=Work|Trade;
const stations=['fishing','cooking','cutting','mining'] as const;
const spots={
  fishing:{x:62,y:113,label:'釣り'}, cooking:{x:123,y:81,label:'料理'},
  cutting:{x:214,y:81,label:'宝石加工'}, mining:{x:306,y:113,label:'採掘'},
};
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
  const {x,y}=spots[key];
  const {sheet,image}=sprite;
  const idle=sheet.animations?.idle;
  if(!idle) return;
  const motion=serve>=0 && serve<1 ? sheet.animations?.skill1:undefined;
  const anim=motion??idle;
  const w=sheet.frameWidth,h=sheet.frameHeight,cols=image.width/w;
  const frame=(anim.start??anim.row*cols)+(motion?Math.floor(serve*anim.frames):Math.floor(t*idle.fps)%idle.frames);
  c.save();
  c.fillStyle='#21162770'; c.beginPath(); c.ellipse(x,y,19,4,0,0,Math.PI*2);c.fill();
  const reach=(key==='mining'||key==='cutting') && t>0?Math.max(0,1-Math.abs(t%1-.65)*5):0;
  c.translate(x+Math.round(reach*3),y+Math.round(reach*2));
  if(key==='fishing') c.scale(-1,1);
  c.drawImage(image,frame%cols*w,Math.floor(frame/cols)*h,w,h,-w/2,-Math.round(h*(sheet.anchorY??1)),w,h);
  c.restore();
}

/** 担当と完成結果だけ受け取る。再生中に収穫や製作は進めない。 */
export function lifeField(open:(key:Station)=>void) {
  const field=el('div','','life-field'),canvas=el('canvas'),base=el('canvas');
  canvas.width=base.width=CAMP_W;
  canvas.height=base.height=CAMP_H;
  canvas.setAttribute('aria-hidden','true');
  const c=canvas.getContext('2d')!, ground=base.getContext('2d')!;
  c.imageSmoothingEnabled=false;
  field.append(canvas);
  campGround(ground);
  const scene=new Image();
  scene.onload=()=>{ if(field.isConnected) campGround(ground,scene); };
  scene.src='./ui/menu_bg_day.webp';
  const sprites:Partial<Record<Station,Sprite>>={};
  const buttons=new Map<Station,HTMLButtonElement>();
  for(const key of stations) {
    const b=button('',()=>open(key),'station');
    b.dataset.station=key;
    buttons.set(key,b);
    field.append(b);
  }
  function place(key:Station,id?:TankId,full=false) {
    const b=buttons.get(key)!;
    const state=full?'full':id?'active':'empty';
    if(b.dataset.actor===(id??'') && b.dataset.state===state) return;
    b.dataset.state=state;
    const label=spots[key].label;
    b.setAttribute('aria-label',label+'・'+(id?TANKS[id].name:'担当を選ぶ')+(full?' 満杯':''));
    b.replaceChildren(el('span',(full?'満杯':id?label:'＋ '+label),'sign'));
    if(b.dataset.actor===(id??'')) return;
    b.dataset.actor=id??'';
    delete b.dataset.loaded;
    delete sprites[key];
    if(id) void readSprite(id).then(sprite=>{
      if(!field.isConnected || b.dataset.actor!==id) return;
      sprites[key]=sprite;
      b.dataset.loaded='true';
    }).catch(()=>{ if(b.dataset.actor===id) b.querySelector('.sign')!.textContent=TANKS[id].name; });
  }
  place('cooking',ARTISANS.cooking);
  place('cutting',ARTISANS.cutting);
  const update=(state:LifeState,find:(uid:string|null)=>TankId|undefined)=>{
    for(const key of ['fishing','mining'] as const) place(key,find(state[key].uid),state[key].stock>=LIFE.storage);
  };
  let served=-10,gem:string=RECIPES.sapphire.color;
  function finish(key:Station,n:number,product?:Product) {
    const b=buttons.get(key)!;
    if(key==='cooking') served=performance.now()/1000;
    if(key==='cutting' && product) gem=RECIPES[product].color;
    b.querySelector('.result')?.remove();
    const result=el('span',(product?RECIPES[product].name:key==='fishing'?'魚':'鉱石')+' ＋'+n,'result');
    if(product) result.style.borderColor=RECIPES[product].color;
    b.append(result);
    setTimeout(()=>result.remove(),1450);
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=true;
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});
  observer.observe(field);
  function draw() {
    if(!field.isConnected) { observer.disconnect();return; }
    const paused=document.hidden || !visible || !!(field.getRootNode() as ShadowRoot).host.closest('[inert]');
    setTimeout(draw,paused?500:reduced.matches?250:100);
    if(paused) return;
    const time=reduced.matches?0:performance.now()/1000;
    c.drawImage(base,0,0);
    for(const key of stations) {
      const worker=sprites[key], working=!!worker && buttons.get(key)!.dataset.state==='active';
      const t=working?time:0;
      if(worker) actor(c,key,worker,t,key==='cooking'?t-served:-1);
      if(key==='cooking') kitchen(c,t);
      if(key==='cutting') workbench(c,t,gem);
      if(key==='fishing') fishing(c,time,working);
      if(key==='mining') mining(c,t,working);
    }
  }
  setTimeout(draw,0);
  return {field,update,finish};
}
