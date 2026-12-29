import type Phaser from 'phaser';
import { bindPortraitScroll } from './portraitScroll';

// 各画面で既に使っているカードの座標を保ち、表示とタッチ判定を同じカメラで縦に組む。
// 文字・スプライトを縦横別々に伸ばさず、各段は同じ比率で拡大縮小する。
type Area = readonly [left:number, top:number, right:number, bottom:number];
interface Row { parts: Area[]; width: number; pin?:'top'|'bottom' }
export type Page = Row[];
export const row = (...parts: Area[]): Row => ({parts, width: 1});
export const bottom = (line:Row):Row=>({...line,pin:'bottom'});
export const top = (line:Row):Row=>({...line,pin:'top'});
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

// 題名と所持数、行き先、説明は別の段。アイコンを指で押せる間隔にする。
export const header=[row([0,0,305,58],[1068,0,1280,58]),band(0,58,682,1068),band(3,55,305,682,.83)];
const back=bottom(band(640,720,6,215,.46));
export function inboxPage(mail:boolean, count:number, paginate:boolean, gift:boolean, refresh:boolean):Page {
  return [...header,...(count?[band(66,count>7?640:72+78*count,24,518)]:[]),band(66,386,519,1260),
    ...(paginate?[band(386,446,681,1095,.96)]:[]),
    ...(mail && count?[band(446,541,539,1237)]:[]),
    ...(gift?[band(541,635,699,1077,.81)]:[]),
    ...(refresh?[band(640,720,223,485,.62)]:[]),
    mail?bottom(row([6,640,221,720],[957,640,1260,720])):back];
}
const ranks=[band(71,638,12,338,.81),...grid(338,71,301,567,3,3,1).map(r=>({...r,width:.8}))];
const eventRow=(end:number)=>grid(28,196,408,end-196,3,3,1).map(r=>({...r,width:.9}));
const dailyFooter=[band(627,720,409,1276),back];
const shopHeader=[...header,...grid(20,62,310,74,4,4)];

export function shopPage(tab:string):Page {
  switch(tab){
    case 'daily':return [...shopHeader,band(-198,-64,418,862,.85),
      ...grid(28,140,316,236,3,6,1).map(r=>({...r,width:.88})),
      band(635,720,700,1240),band(635,720,238,690,.89),back];
    case 'packs':return [...shopHeader,...grid(50,140,390,236,3,6,1),back];
    case 'orb':return [...shopHeader,...grid(50,140,390,348,3,3,1),band(489,637,60,1210),back];
    default:return [...shopHeader,...grid(42,139,400,235,1,2,1),
      ...grid(440,140,400,236,2,4,1),band(604,640,12,424),band(604,640,435,864),band(610,649,865,1264),band(649,720,515,1160),back];
  }
}

export function rosterPage(count:number,edit:boolean,multiple:boolean):Page {
  const slots=grid(16,58,416,156,3,3,1).map(line=>({...line,width:.88}));
  return [...header,...slots,band(216,280,128,525),band(216,280,525,1158),
    band(593,643,19,460),band(593,643,460,779,.72),band(593,643,792,1258),
    ...grid(18,281,248,157,5,count,2),
    ...(multiple?[{...row([14,216,131,280],[1158,216,1266,280]),width:.62}]:[]),
    ...(edit?[band(643,720,230,705,.85),bottom(band(643,720,988,1276,.64))]:
      [band(643,720,223,919),bottom(row([8,643,223,720],[982,643,1276,720]))])];
}

export function summonPage(tickets:number,shortage:boolean):Page {
  return [...header,band(59,129,18,526),band(59,129,526,842,.82),band(59,129,934,1240,.7),
    ...(tickets?[band(606,699,281,565,.76),band(606,699,565,849,.76),band(606,699,850,1098,.69)]:
      [band(606,699,303,640,.91),band(606,699,640,977,.91)]),
    ...(shortage?[band(699,723,390,890)]:[]),
    band(130,605,20,436,.85),band(130,605,436,844,.85),band(130,605,844,1260,.85),
    bottom(row([10,608,234,713],[tickets?1098:1045,608,1270,713]))];
}

const pages:Record<string,Page>={
  Story:[...header, row([9,59,376,143],[376,59,732,143]),row([732,59,1088,143],[1088,59,1280,143]),
    ...grid(50,143,390,236,3,6,1).map(line=>({...line,width:.9})),
    row([283,638,640,720],[1048,638,1280,720]),back],
  EventHub:[...header,...grid(40,122,600,394,2,2,1),band(637,720,223,980),back],
  Event:[...header,band(59,196,22,1258),...eventRow(643),band(643,720,675,1270),back],
  DailyEvent:[...header,band(59,196,22,1258),...eventRow(627),...dailyFooter],
  Arena:[row([0,0,435,62],[1032,0,1280,62]),band(0,62,550,800,.57),...ranks,
    band(640,720,345,788,.91),band(640,720,788,1237,.91),bottom(band(640,720,18,330,.63))],
  Training:[row([0,0,284,59],[1020,0,1270,59]),band(59,152,365,915),...grid(16,152,416,477,3,3,1).map(r=>({...r,width:.82})),
    band(630,719,221,1030),bottom(row([0,630,221,719],[1030,630,1280,719]))],
  Expedition:[...header.slice(0,2),band(60,638,309,1280),band(60,638,0,309,.67),bottom(band(638,720,0,443,.94))],
};

// モーダルとカットインは最前面だけを操作可能にする。閉じると元の段組みに戻す。
interface State {
  backdrop?: {img:string; objects: Phaser.GameObjects.GameObject[]};
  base?: Page;
  stack: {owner:Phaser.GameObjects.GameObject; page:Page; offset:number}[];
  offset:number;
  scroll?:ReturnType<typeof bindPortraitScroll>;
  redraw?:()=>void;
  tip?: Row;
  dirty:boolean;
}
const states=new WeakMap<Phaser.Scene,State>();
function state(scene:Phaser.Scene) {
  let s=states.get(scene);
  if (!s) {
    s={stack:[],dirty:true,offset:0};
    states.set(scene,s);
    scene.events.once('shutdown',()=>states.delete(scene));
  }
  return s;
}
/** 連続強化や装備操作で同じ画面を描き直しても、読んでいた行を保つ。 */
export function portraitOffset(scene:Phaser.Scene,value?:number) {
  const s=state(scene);
  const active=s.stack.at(-1)??s;
  if(value!==undefined) {
    active.offset=value;
    s.dirty=true;
  }
  return active.offset;
}
/** 一覧で選んだ内容が末尾に表示される場合、その場で詳細と操作ボタンを見せる。 */
export function revealPortraitDetail(scene:Phaser.Scene) {
  if(scene.scale.height>=scene.scale.width) portraitOffset(scene,Infinity);
}
export function portraitPage(scene:Phaser.Scene, page:Page, owner?:Phaser.GameObjects.GameObject) {
  const s=state(scene);
  s.dirty=true;
  if (!owner) {s.base=page;return;}
  const current=s.stack.find(item=>item.owner===owner);
  if(current){current.page=page;return;}
  s.stack.push({owner,page,offset:0});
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
  s.scroll=bindPortraitScroll(scene,offset=>{
    (s.stack.at(-1)??s).offset=offset;
    s.redraw?.();
  });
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
  const page=content && [...(s.tip?[top(s.tip)]:[]),...(heading?[top(band(-264,-158,300,980))]:[]),...content];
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
    s.scroll?.();
    s.redraw=undefined;
    manager.main.inputEnabled=true;
    manager.main.setVisible(true).setViewport(0,0,w,h).setZoom(1).centerOn(640,360);
    return;
  }
  // 縦に長い一覧は操作寸法を画面幅から決め、見えている部分だけを描画する。
  const unit=h/window.innerHeight;
  const [safeTop,safeBottom]=safeInsets().map(px=>Math.max(8,px)*unit);
  const usable=h-safeTop-safeBottom, gap=7*unit;
  const current=overlay??s;
  const width=Math.min(w*.96,520*unit);
  const metrics=page.map(line=>{
    const zoom=width*line.width/line.parts.reduce((sum,[x,,r])=>sum+r-x,0);
    const height=zoom*Math.max(...line.parts.map(([,y,,b])=>b-y));
    return {line,zoom,height};
  });
  // 1枚絵・カットインと短いダイアログは全体を見せる。
  const fixed=metrics.filter(m=>m.line.pin).reduce((n,m)=>n+m.height+gap,0);
  const body=metrics.filter(m=>!m.line.pin);
  if(body.length===1 && body[0].height>usable-fixed) {
    const m=body[0];
    const fit=Math.max(unit*120,usable-fixed)/m.height;
    m.zoom*=fit; m.height*=fit;
  }
  const bodyHeight=body.reduce((sum,m)=>sum+m.height+gap,-gap);
  const limit=Math.max(0,(bodyHeight+fixed-usable)/unit);
  current.offset=Math.min(limit,current.offset);
  // タイトルと閉じる・戻る・決定を固定し、その間だけ動かす。
  let start=safeTop, end=h-safeBottom;
  const rows=metrics.map(m=>({...m,y:0}));
  for(const r of rows) if(r.line.pin==='top'){r.y=start;start+=r.height+gap;}
  for(const r of [...rows].reverse()) if(r.line.pin==='bottom'){end-=r.height;r.y=end;end-=gap;}
  let y=start+Math.max(0,(end-start-bodyHeight)/2);
  const views:{camera:Phaser.Cameras.Scene2D.Camera;left:number;width:number;top:number;height:number;zoom:number;mid:number;t:number;pin?:Row['pin']}[]=[];
  for(const {line,height,zoom,y:pinned} of rows){
    let x=(w-line.parts.reduce((sum,[l,,r])=>sum+r-l,0)*zoom)/2;
    for(let j=0;j<line.parts.length;j++){
      const [l,t,right,b]=line.parts[j];
      let r=right;
      while(j+1<line.parts.length){
        const next=line.parts[j+1];
        if(next[0]!==r||next[1]!==t||next[3]!==b) break;
        r=next[2]; j++;
      }
      const left=Math.round(x), top=(line.pin?pinned:y)+(height-(b-t)*zoom)/2;
      x+=(r-l)*zoom;
      const camera=cameras[views.length]??manager.add();
      views.push({camera,left,width:Math.round(x)-left,top,height:(b-t)*zoom,zoom,mid:(l+r)/2,t,pin:line.pin});
    }
    if(!line.pin) y+=height+gap;
  }
  if(cameras.length>views.length) manager.remove(cameras.slice(views.length));
  s.redraw=()=>{
    for(const v of views){
      const original=v.top-(v.pin?0:current.offset*unit);
      const clipped=Math.round(v.pin?original:Math.max(start,original));
      const last=Math.round(v.pin?original+v.height:Math.min(end,original+v.height));
      const visible=last>clipped;
      v.camera.inputEnabled=visible;
      v.camera.setVisible(visible);
      if(!visible) continue;
      v.camera.setViewport(v.left,clipped,v.width,last-clipped).setZoom(v.zoom)
        .centerOn(v.mid,v.t+((clipped+last)/2-original)/v.zoom);
    }
    s.scroll?.({offset:current.offset,limit,top:start/unit,bottom:end/unit,roster:!overlay && scene.scene.key==='Select'});
  };
  s.redraw();
}
