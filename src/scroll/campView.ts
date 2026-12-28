import type { Work } from '../data/life';
import type { Trade } from '../data/workshop';
import { TRIAL_FIELD } from '../data/valleySlopes';
import { onSurface } from '../core/valleyTerrain';
import { ThreeField, type Scenery } from './threeField';
import { meadowProps, valleyGround, NEAR, UNIT, PERIOD } from './valleyArt';
import { BANK_DEPTH, drawBank, makeBank } from './valleyLayers';
import { depthAt, panoramaFrame, project, scaleAt, unprojectTerrain } from './valleyCamera';

export type Station=Work|Trade;
type Ctx=CanvasRenderingContext2D;
export type CampSource={scenery:Scenery;field?:ThreeField;tint?:string};
const viewpoints={
  fishing:{focus:524,x:738},mining:{focus:1580,x:536},farming:{focus:2048,x:573},
  cooking:{focus:921,x:565},cutting:{focus:1320,x:572},
};
export const CAMP_W=1280,CAMP_H=454;
const ground=323, zoom=.94;

/** WebGL非対応時も戦場の遠景・地面・木々を同じ遠近で描く。 */
function lightweight(c:Ctx,s:Scenery,focus:number) {
  const band=ground-39,sky=s.sky;
  const f=panoramaFrame(sky.width,sky.height,band,focus,s.end,s.focalY);
  c.drawImage(sky,f.x,f.y,f.w,f.h,0,0,CAMP_W,band);
  c.imageSmoothingEnabled=false;
  for(let y=ground-175;y<CAMP_H;y+=2) {
    const d=depthAt(ground-y,zoom),k=scaleAt(d,zoom);
    const row=Math.floor(Math.abs(d-NEAR)/UNIT);
    const start=((focus-640/k)%PERIOD+PERIOD)%PERIOD/UNIT;
    const w=CAMP_W/k/UNIT,span=Math.min(w,s.ground.width-start);
    const px=Math.round(span*k*UNIT);
    c.drawImage(s.ground,start,row,span,2,0,y,px,2);
    if(px<CAMP_W) c.drawImage(s.ground,0,row,w-span,2,px,y,CAMP_W-px,2);
  }
  const k=scaleAt(BANK_DEPTH.middle,zoom);
  drawBank(c,s.middle,focus,k,ground-108*k,1.32*k);
  for(const obj of s.village.props) {
    if(obj.depth<0||Math.abs(obj.x-focus)>950) continue;
    const p=project({...obj,z:0},focus,ground,zoom);
    const w=obj.img.width*obj.scale*p.k*.64,h=obj.img.height*obj.scale*p.k*.64;
    c.drawImage(obj.img,p.x-w/2,p.y-h,w,h);
    if(obj.mill) c.drawImage(s.village.sails,p.x-w*.53,p.y-h*1.18,w*.94,w*.94);
  }
  drawBank(c,s.front,focus,scaleAt(BANK_DEPTH.front,zoom),CAMP_H,1.25);
}

export function drawCamp(c:Ctx,key:Station,source:CampSource,area:number,panorama?:HTMLImageElement) {
  const {scenery,field,tint}=source;
  const {x,focus:location}=viewpoints[key];
  const focus=Math.min(location+area*313,scenery.end+410);
  const rendered=field?.draw(c,undefined,[],focus,ground,0,zoom,panorama);
  if(!rendered) lightweight(c,panorama?{...scenery,sky:panorama}:scenery,focus);
  if(tint) {
    c.save();c.globalAlpha=.5;c.fillStyle=tint;c.fillRect(0,0,CAMP_W,CAMP_H);c.restore();
  }
  if(area) {
    c.fillStyle=['','#ee782423','#a4d9fd30','#642aa42f','#7aaee829'][area];
    c.fillRect(0,0,CAMP_W,CAMP_H);
  }
  // 戦場の斜面上で足を置ける位置と、その奥行きに対応する倍率を求める。
  const terrain=rendered?scenery.terrain:{walls:[],hills:[]};
  const foot=unprojectTerrain(x,314,focus,ground,terrain,zoom);
  const p=project(onSurface(terrain,foot),focus,ground,zoom);
  return {x:Math.round(p.x),y:Math.round(p.y),k:p.k*1.8,mode:rendered?'three':'canvas',land:scenery.land};
}

/** 編成・訓練から開いたときだけ草原を用意し、閉じたら描画資源を返す。 */
export async function homeCamp() {
  const sky=new Image();
  sky.src='./backgrounds/valley/dayMeadow.webp';
  await sky.decode();
  const scenery:Scenery={sky,ground:valleyGround(),village:meadowProps(),terrain:TRIAL_FIELD,land:'meadow',
    middle:makeBank('meadow',false),front:makeBank('meadow',true),focalY:.329,end:3600};
  const field=ThreeField.create(scenery);
  const release=()=>{
    field?.dispose();
    for(const img of [scenery.ground,scenery.middle,scenery.front,scenery.village.sails,...scenery.village.props.map(p=>p.img)])
      img.width=img.height=0;
  };
  return {scenery,field,release};
}
