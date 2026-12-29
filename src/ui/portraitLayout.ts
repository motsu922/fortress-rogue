import type Phaser from 'phaser';

// 各画面で既に使っているカードの座標を保ち、表示とタッチ判定を同じカメラで縦に組む。
// 文字・スプライトを縦横別々に伸ばさず、各段は同じ比率で拡大縮小する。
type Area = readonly [left:number, top:number, right:number, bottom:number];
interface Row { parts: Area[]; width: number }
export type Page = Row[];
export const row = (...parts: Area[]): Row => ({parts, width: 1});
export const band = (top:number, bottom:number, left=0, right=1280, width=1):Row =>
  ({parts:[[left,top,right,bottom]],width});

export function grid(x:number, y:number, dx:number, dy:number, cols:number, count:number, across=2):Page {
  const lines:Page=[];
  if(!count) return lines;
  for (let i=0; i<count; i++) {
    if (i%across===0) lines.push(row());
    const l=x+(i%cols)*dx, t=y+Math.floor(i/cols)*dy;
    lines[lines.length-1].parts.push([l,t,l+dx,t+dy]);
  }
  lines[lines.length-1].width=lines[lines.length-1].parts.length/across;
  return lines;
}

export const header=[band(0,58,0,682),band(0,58,682,1280)];
const back=band(640,720,6,215,.39);
export function inboxPage(mail:boolean, count:number):Page {
  return [...header,...(count?[band(66,count>7?640:72+78*count,24,518,.9)]:[]),band(66,640,519,1260),
    mail?row([6,640,485,720],[957,640,1260,720]):back];
}
const ranks=[row([12,71,338,638],[338,71,640,638]),row([640,71,940,638],[940,71,1240,638])];
const eventRow=(bottom:number)=>grid(28,196,408,bottom-196,3,3);
const dailyFooter=[band(627,720,409,1276),back];
const shopHeader=[...header,...grid(20,62,310,74,4,4)];

export function shopPage(tab:string):Page {
  switch(tab){
    case 'daily':return [...shopHeader,band(-198,-64,418,862,.72),...grid(28,140,316,235,3,6),band(635,720,700,1240,.92),row([5,635,221,720],[238,635,690,720])];
    case 'packs':return [...shopHeader,...grid(50,140,390,236,3,6),back];
    case 'orb':return [...shopHeader,...grid(50,140,390,348,3,3),band(489,637,60,1210),back];
    default:return [...shopHeader,row([42,139,442,374],[42,374,442,609]),
      ...grid(440,140,400,236,2,4),row([12,604,424,640],[435,604,864,640]),band(610,649,865,1264,.74),band(649,720,515,1160),back];
  }
}

export function rosterPage(count:number,edit:boolean):Page {
  const slots=grid(16,58,416,156,3,3,1).map(line=>({...line,width:.76}));
  return [...header,...slots,band(216,280,128,525,.8),band(216,280,525,1158),band(593,643,12,792),
    ...grid(18,281,248,157,5,count,3),row([14,216,131,280],[1158,216,1266,280],[792,593,1280,643]),
    edit?row([230,643,705,720],[988,643,1276,720]):band(643,720,15,927),
    ...(edit?[]:[band(643,720,983,1276,.55)])];
}

export function summonPage(tickets:number):Page {
  return [...header,band(59,129,18,842),band(130,605,20,436,.68),
    row([436,130,844,605],[844,130,1260,605]),band(59,129,934,1240,.52),
    ...(tickets?[band(606,719,280,850),band(606,719,850,1098,.52)]:[band(606,719,303,977)]),
    row([10,608,234,713],[tickets?1098:1045,608,1270,713])];
}

const pages:Record<string,Page>={
  Story:[...header, row([9,59,376,143],[376,59,732,143]),row([732,59,1088,143],[1088,59,1280,143]),
    ...grid(50,143,390,236,3,6),row([0,638,222,720],[283,638,640,720],[1048,638,1280,720])],
  Daily:[...header,band(63,641,26,546,.81),band(63,641,550,1263),back],
  Settings:[...header,band(66,502,282,998),row([11,194,279,516],[1003,92,1270,518]),
    band(502,715,282,998)],
  EventHub:[...header,...grid(40,122,600,394,2,2,1),band(637,720,0,980)],
  Event:[...header,band(59,196,22,1258),...eventRow(643),row([0,643,215,720],[675,643,1270,720])],
  DailyEvent:[...header,band(59,196,22,1258),...eventRow(627),...dailyFooter],
  Arena:[row([0,0,435,62],[550,0,800,62],[1032,0,1280,62]),...ranks,band(640,720,345,1237),band(640,720,18,330,.47)],
  Training:[row([0,0,284,59],[1020,0,1270,59]),band(59,152,365,915),...grid(16,152,416,477,3,3),
    band(630,719,221,1030),row([0,630,221,719],[1030,630,1280,719])],
  Expedition:[...header,band(60,638,309,1280),band(60,638,0,309,.53),band(638,720,0,443,.8)],
};

// モーダルとカットインは最前面だけを操作可能にする。閉じると元の段組みに戻す。
interface State {
  backdrop?: {img:string; objects: Phaser.GameObjects.GameObject[]};
  base?: Page;
  stack: {owner:Phaser.GameObjects.GameObject; page:Page}[];
  tip?: Row;
  dirty:boolean;
}
const states=new WeakMap<Phaser.Scene,State>();
function state(scene:Phaser.Scene) {
  let s=states.get(scene);
  if (!s) {
    s={stack:[],dirty:true};
    states.set(scene,s);
    scene.events.once('shutdown',()=>states.delete(scene));
  }
  return s;
}
export function portraitPage(scene:Phaser.Scene, page:Page, owner?:Phaser.GameObjects.GameObject) {
  const s=state(scene);
  s.dirty=true;
  if (!owner) {s.base=page;return;}
  const current=s.stack.find(item=>item.owner===owner);
  if(current){current.page=page;return;}
  s.stack.push({owner,page});
  owner.once('destroy',()=>{
    s.stack=s.stack.filter(item=>item.owner!==owner);
    s.dirty=true;
  });
}

// 複数の段にまたがるお知らせは、札の縁で切れないように画面の中央に重ねる。
export function portraitNotice(scene:Phaser.Scene, text:string, color:number) {
  if(scene.scale.height<scene.scale.width) return false;
  const notice=document.createElement('div');
  notice.id='menu-notice';
  notice.setAttribute('role','status');
  notice.textContent=text;
  notice.style.color='#'+color.toString(16).padStart(6,'0');
  document.getElementById(notice.id)?.remove();
  scene.game.canvas.parentElement?.append(notice);
  const close=()=>{
    notice.remove();
    scene.events.off('shutdown',close);
  };
  scene.events.once('shutdown',close);
  scene.time.delayedCall(2000,close);
  return true;
}

// 初回案内は、指している札を隠さずに説明を先頭に一段足す。
export function portraitTip(scene: Phaser.Scene, height?:number) {
  const s=state(scene);
  s.tip=height?band(800,810+height,394,886):undefined;
  s.dirty=true;
}

// 段ごとに同じ背景を描くと境目ができるため、縦画面では全体に一度だけ敷く。
export function portraitBackdrop(scene: Phaser.Scene, img="ui/menu_bg_guild.webp") {
  state(scene).backdrop={img,objects:[...scene.children.list]};
}

export function watchLayout(scene:Phaser.Scene) {
  const s=state(scene);
  const update=()=>{if(s.dirty) fitPage(scene);};
  scene.events.on('postupdate',update);
  scene.events.once('shutdown',()=>scene.events.off('postupdate',update));
  fitPage(scene);
}

function safeInsets() {
  const style=getComputedStyle(document.documentElement);
  return ['--top','--bottom'].map(k=>parseFloat(style.getPropertyValue(k))||0);
}

export function fitPage(scene:Phaser.Scene) {
  const manager=scene.cameras;
  if(!manager?.main) return;
  const {width:w,height:h}=scene.scale;
  const s=state(scene);
  s.dirty=false;
  const overlay=s.stack.at(-1);
  const heading=overlay?.owner.getData('portrait-heading');
  const content=overlay?.page??s.base??pages[scene.scene.key];
  const page=content && [...(s.tip?[s.tip]:[]),...(heading?[band(-264,-158,300,980)]:[]),...content];
  const parent=scene.game.canvas.parentElement;
  const vertical=h>=w || !!heading;
  if(parent){
    parent.style.backgroundImage=vertical && s.backdrop?
      'linear-gradient(#10112add,#181224ab 52%,#0a0d21ed),url("./'+s.backdrop.img+'")':"";
    parent.style.backgroundSize="cover";
    parent.style.backgroundPosition="center";
  }
  for(const obj of s.backdrop?.objects??[]) {
    if("visible" in obj) obj.visible=!vertical;
  }
  const cameras=manager.cameras;
  if (!vertical || !page) {
    if(cameras.length>1)manager.remove(cameras.slice(1));
    manager.main.setViewport(0,0,w,h).setZoom(1).centerOn(640,360);
    return;
  }
  // CSSの安全域を描画バッファの単位へ換算。
  const [top,bottom]=safeInsets().map(px=>Math.max(8,px)*h/window.innerHeight);
  const usable=h-top-bottom;
  const natural=page.map(({parts,width})=>{
    const zoom=width/parts.reduce((sum,[x,,r])=>sum+r-x,0);
    return {zoom,height:zoom*Math.max(...parts.map(([,y,,b])=>b-y))};
  });
  const sum=natural.reduce((n,r)=>n+r.height,0);
  const gap=Math.min(w*.014,Math.max(w*.004,(usable-sum*w)/Math.max(1,page.length-1)));
  const space=(page.length-1)*gap;
  const width=Math.min(w*.96,(usable-space)/sum);
  let y=top+(usable-sum*width-space)/2, index=0;
  for(const [i,line] of page.entries()){
    const zoom=natural[i].zoom*width;
    const height=natural[i].height*width;
    let x=(w-line.width*width)/2;
    // 隣り合う札が元の座標でも連続している場合は一度で描く。
    for(let j=0;j<line.parts.length;j++){
      const [l,t,right,b]=line.parts[j];
      let r=right;
      while(j+1<line.parts.length){
        const next=line.parts[j+1];
        if(next[0]!==r||next[1]!==t||next[3]!==b) break;
        r=next[2]; j++;
      }
      const a=Math.round(x),d=Math.round(y+(height-(b-t)*zoom)/2);
      x+=(r-l)*zoom;
      const cam=cameras[index++]??manager.add();
      cam.setViewport(a,d,Math.round(x)-a,Math.round((b-t)*zoom))
        .setZoom(zoom).centerOn((l+r)/2,(t+b)/2);
    }
    y+=height+gap;
  }
  if(cameras.length>index)manager.remove(cameras.slice(index));
}
