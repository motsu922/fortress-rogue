import { VALLEY, type ValleyTerrain } from '../data/scroll';
import { surfaceHeight } from '../core/valleyTerrain';
import { Matrix4 } from 'three';
import { clamp, type Point } from '../core/scrollBattle';

const {round}=Math;
export const TILT = .53, FOCAL = 1420;
/** 倍率の基準。これより引いた分だけ、描く範囲を広げる */
export const ZOOM_NEAR = 1.1;
/** 仲間の間の距離に合わせた寄り引きの範囲（DECISIONS 726）。視野を広げるため前の約0.65倍まで引いた（DECISIONS 752） */
export const FIT = { min: .58, max: .8 };
/** 先頭の仲間が画面の中央、最後尾が左のエネルギーの柱の右に入る倍率。ahead は先頭から前の、必ず見せる物までの距離 */
export const fitZoom = (spread: number, ahead = 0) => clamp(Math.min(REAR / (spread + 45), 570 / Math.max(1, ahead + 40)), FIT.min, FIT.max);
export let ZOOM = ZOOM_NEAR;
/** 毎フレーム、視界の切り替えとコンボのズームを合わせた倍率を入れる。 */
export function setZoom(z: number) { ZOOM = z; }
export const scaleAt = (d: number, zoom=ZOOM) => zoom / (1 + d / FOCAL);
export const depthAt = (dy: number,zoom=ZOOM) => dy / (zoom * TILT - dy / FOCAL);
export function project(p: Point, cx: number, ground: number, zoom=ZOOM) {
  const d = p.depth ?? 0, k = scaleAt(d,zoom);
  return { x: 640 + (p.x - cx) * k, y: ground - (TILT * d + p.z) * k, k };
}
export function unproject(x: number, y: number, cx: number, ground: number, zoom=ZOOM): Point {
  const depth = depthAt(ground - y,zoom);
  return { x: cx + (x - 640) / scaleAt(depth,zoom), z: 0, depth };
}

/** 画面上の同じ横位置を通る視線と、歩ける地面の交点を探す。 */
export function unprojectTerrain(x:number,y:number,cx:number,ground:number,t:ValleyTerrain,zoom=ZOOM):Point {
  if(!t.slope) return unproject(x,y,cx,ground,zoom);
  let lo=VALLEY.front,hi=VALLEY.back;
  for(let i=0;i<16;i++) {
    const d=(lo+hi)/2,k=scaleAt(d,zoom),wx=cx+(x-640)/k;
    const sy=ground-(TILT*d+surfaceHeight(t,wx,d))*k;
    if(sy>y) lo=d;
    else hi=d;
  }
  const depth=(lo+hi)/2;
  return {x:cx+(x-640)/scaleAt(depth,zoom),depth,z:0};
}

/** 下に並ぶ顔と技に隠れないよう、手前の足元を画面の下からこれだけ離す（DECISIONS 723） */
const DOCK = 108;
/** 最後尾の仲間を、左のエネルギーの柱より右に置く画面上の距離（中央から） */
export const REAR = 440;

/** 見せたい所（足元の高さ up）を、画面の上下中央に置く地面の線。low は最も手前の仲間で、下の顔の札に隠さない（DECISIONS 726） */
export function midLine(height:number,up:number,low=up) {
  const foot=height*.5+42*ZOOM;
  return Math.min(foot+up*ZOOM, height-DOCK-76+low*ZOOM);
}

/** 手前の谷底でも足元を画面に残し、奥の風景はゆっくり追従させる。 */
export function groundLine(t:ValleyTerrain,focus:number,height:number,approach:number) {
  const base=height*.49+27+approach*62;
  if(!t.slope) return round(base);
  const k=scaleAt(VALLEY.front);
  let low=Infinity;
  for(let dx=-640;dx<=640;dx+=128) {
    low=Math.min(low,surfaceHeight(t,focus+dx/k,VALLEY.front));
  }
  const limit=height-DOCK+approach*62+(TILT*VALLEY.front+low)*k;
  return round(Math.min(limit,base+surfaceHeight(t,focus,0)*.42));
}

// 横長の遠景の中央に見せ場を保ち、画面全幅を一枚で覆う。端の反転・継ぎ目を避ける。
export function panoramaFrame(width:number, height:number, band:number, focus:number, end:number, centerY:number) {
  const progress = clamp((focus-465)/Math.max(1,end-630),0,1);
  const visibleW = Math.min(width*.87, height*1280/band);
  const visibleH = Math.min(height,visibleW*band/1280);
  return {
    x:round((width-visibleW)*progress),
    y:round(clamp(height*centerY-visibleH/2,0,height-visibleH)),
    w:Math.floor(visibleW),h:Math.floor(visibleH),
  };
}

// Three.js は +Y が高さ、+Z が手前。カメラの手前から見た射影を照準と一致させる。
export const EYE = FOCAL;
export function projection(height:number, ground:number, out=new Matrix4(), zoom=ZOOM) {
  const b=2*zoom/height;
  return out.set(
    zoom/640,0,0,0,
    0,b,-TILT*b-(1-2*ground/height)/FOCAL,-TILT*b*FOCAL,
    0,-.00026,-.00075,-.00075*FOCAL,
    0,0,-1/FOCAL,0,
  );
}
