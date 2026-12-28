import { paving } from './valleyPaving';
import type { ValleyLand, ValleyBackdrop } from '../data/scroll';
import { Rng } from '../core/rng';
import { clamp } from '../core/scrollBattle';

type Ctx = CanvasRenderingContext2D;
const { abs, floor, cos, sin, PI, round } = Math;
const TAU = 2 * PI;
export const PERIOD = 4096;
export const WATER = 520;
export const NEAR = -580;
export const UNIT = 2;
export const bank = (x: number) => WATER + 55 * sin(x * TAU / 1024) + 19 * sin(x * TAU / 256);
const road = (x: number) => 56 * sin(x * TAU / 2048) - 39 * cos(x * TAU / 1024);

function surface(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

function colour(hex: string) {
  return [0, 2, 4].map(n => parseInt(hex.slice(n, n + 2), 16));
}
function hash(a: number, b: number) {
  let k = Math.imul(a, 0x6e624eb7) + Math.imul(b, 0x1b873593);
  k = Math.imul(k ^ (k >>> 15), 0x85ebca6b);
  return ((k ^ (k >>> 13)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, width: number) {
  const u = x / width, v = y / width;
  const i = floor(u), j = floor(v), s = u - i, t = v - j;
  const next = (i + 1) % (PERIOD / width);
  return ((1 - s) * hash(i, j) + s * hash(next, j)) * (1 - t) +
    ((1 - s) * hash(i, j + 1) + s * hash(next, j + 1)) * t;
}

// 地面は繰り返しの境界まで座標をそろえ、一度だけ描く。1画素 = 2ワールド単位。
// 同じ透視投影で、街道の色と水辺・草木・建物の組み合わせを変える。
const landColors = {
  meadow: ['1a403e','275f46','49774a','658c49','83a84c','a6bc52','becf60','ced570','e6e78d'],
  autumn: ['402533','684039','8d5035','a9663a','c5843a','d89946','ecb659','ffd467','ffe594'],
  ruins: ['191927','262639','363750','474965','545971','636883','75839d','92a2b2','b0c9d0'],
  ice: ['294162','426584','688aa8','89aabe','a4c4d5','b2d5e0','c3e0ed','dbedf2','f5feff'],
  ash: ['190f21','251829','342232','422c3d','56364a','734552','96564d','c26844','f89e53'],
};
export function valleyGround(land: ValleyLand = 'meadow', arena?: number) {
  const w = PERIOD / UNIT, h = 1024;
  const ctx = surface(w, h), pixels = ctx.createImageData(w, h);
  const grass = landColors[land].map(colour);
  const stone = land === 'ruins' || land === 'ash' || land === 'ice';
  const earth = ['74583b','886440','996e41','a97c47','bb8f51','cba15c','d9b06d','e8c282','f0d595'].map(colour);
  const landColorsRoad = (land === 'ash' ? landColors.ash : land === 'ice' ? landColors.ice : landColors.ruins).map(colour);
  const water = ['163d49','175363','1d6a72','24858a','38a398','50bab0','63d0b9','8cd9bd','b4edd2'].map(colour);
  for (let i = 0; i < w; i++) {
    const x = i * UNIT, path = road(x), river = bank(x);
    for (let j = 0; j < h && NEAR+j*UNIT<480; j++) {
      const d = NEAR + j * UNIT;
      const broad = noise(x, d, 128);
      const mottled = noise(x, d, 32);
      const grit = hash(i, j);
      const n = broad * .41 + mottled * .24 + noise(x, d, 8) * .20 + grit * .15;
      const toSand = abs(d - path) + 175 * (n - .5) + 35 * (grit - .5);
      const toWater = Math.min(d - river, 795 - river * .08 - d) + (n - .5) * 36;
      let palette = grass, brightness = 10 * n - 1.05;
      if (toWater > 0) {
        palette = land === 'ash' ? earth : water;
        brightness = 1 + broad * 2 + 4.5 * (1 - Math.min(1, toWater / 100)) + (noise(x, d * 6, 32) - .5) * 3;
        if (toWater < 7 || hash(floor(i / 7), j) > .982) brightness += 3;
      } else if (toSand < 81 || toWater > -15) {
        palette = stone ? landColorsRoad : earth;
        brightness = stone ? n * 7 + .55 : n * 12 - .72 - abs(toSand - 31) / 28;
        if (abs(abs(d - path) - 41) < 7) brightness -= 1;
      } else if (toSand < 101) brightness -= .8;
      const tone = palette[clamp(floor(brightness), 0, palette.length - 1)];
      const k = 4 * (j * w + i);
      for (let ch = 0; ch < 3; ch++) pixels.data[k + ch] = tone[ch];
      pixels.data[k + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const rng = new Rng(837);
  // 短い草、野花、古い街道の敷石。道の縁は少し草に埋める。
  for (let i = 0; i < 33800; i++) {
    const x = rng.int(0, w - 1), y = rng.int(70, 555), dx = x * UNIT;
    const d = NEAR + y * UNIT;
    if (d > bank(dx) - 8) continue;
    const a = abs(d - road(dx));
    if (a < rng.int(38, 99)) {
      if (rng.next() > .17) continue;
      const size = rng.pick([2, 3, 3, 4, 5, 8, 12]);
      ctx.fillStyle = '#5a40296b'; ctx.fillRect(x - 1, y - 2, size + 2, floor(size / 2) + 2);
      ctx.fillStyle = stone ? '#dcdde424' : rng.pick(['#c49d6c','#f2ce88','#d4af74','#ac8a56']);
      ctx.fillRect(x, y - 1, size, floor(size / 2) + 1);
      ctx.fillStyle = stone ? '#e6faff24' : '#ffe5a8bb'; ctx.fillRect(x + 1, y + floor(size / 2), size - 1, 1);
      continue;
    }
    if (stone) {
      ctx.fillStyle = rng.next() < .7 ? '#09042035' : land === 'ash' ? '#ff932e' : '#d9edff6b';
      ctx.fillRect(x,y,rng.int(1,5),rng.int(1,3));
      continue;
    }
    const h = rng.int(1, 4);
    ctx.fillStyle = '#2539136e'; ctx.fillRect(x, y - 1, h + 3, 2);
    ctx.fillStyle = rng.pick(['#eced886c','#cadd7094','#fbef9a99','#9cbd48','#48672e']);
    ctx.fillRect(x + 1, y, 1, h); ctx.fillRect(x - 1, y, 1, h - 1);
    if (rng.next() < .15 && noise(dx, d, 64) > .5) {
      ctx.fillStyle = rng.pick(['#fffbd4','#ffe26c','#fffbe9','#f6a64b','#f5c6a2']);
      ctx.fillRect(x, y + h, 4, 2); ctx.fillRect(x + 1, y + h - 1, 2, 4);
    }
  }
  paving(ctx,land,UNIT,NEAR,arena);
  // 透視投影で遠くの草が点滅しないよう、高周波成分だけを抑える。
  const small = surface(w/2, h/2);
  small.drawImage(ctx.canvas,0,0,w/2,h/2);
  ctx.globalAlpha=.42;
  ctx.drawImage(small.canvas,0,0,w,h);
  small.canvas.width=small.canvas.height=0;
  // 道の奥を遠景になじませる。フレームごとのグラデーション作成を避ける。
  ctx.globalCompositeOperation='destination-in'; ctx.globalAlpha=1;
  const fade = ctx.createLinearGradient(0,(210-NEAR)/UNIT,0,(360-NEAR)/UNIT);
  fade.addColorStop(0,'white'); fade.addColorStop(1,'transparent');
  ctx.fillStyle=fade; ctx.fillRect(0,0,w,h);
  return ctx.canvas;
}

function poly(c: Ctx, ink: string, ...points: number[]) {
  c.fillStyle = ink; c.beginPath();
  for (let n = 0; n < points.length; n += 2) c.lineTo(points[n], points[n + 1]);
  c.closePath(); c.fill();
}
function line(c: Ctx, ink: string, width: number, x: number, y: number, u: number, v: number) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(u, v);
  c.lineWidth = width; c.strokeStyle = ink; c.stroke();
}
function blob(c: Ctx, ink: string, x: number, y: number, rx: number, ry: number) {
  c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
}

const foliage = [
  ['#102e2c','#164237','#285632','#426c2e','#638731','#8ca632','#bdd04c','#f1dd6c'],
  ['#142b33','#174136','#225643','#31714c','#4c9054','#71a54a','#b3cd54','#dfeb80'],
  ['#302c33','#4a3928','#80452b','#a76221','#be8030','#e3a32c','#fad153','#ffeb8a'],
];
function crown(c: Ctx, rng: Rng, x: number, y: number, r: number, pal: string[], shade: number) {
  // 各葉の塊は左上の太陽を向いた縁だけを明るくする。
  for (let i = 0; i < 15; i++) {
    const a = rng.next() * TAU, t = rng.next() * r * .75;
    const u = x + cos(a) * t, v = y + sin(a) * t * .76;
    const b = rng.range(.34, .62) * r;
    blob(c, pal[shade], u, v, b, b * .85);
  }
  for (let i = 0; i < r * 7; i++) {
    const a = rng.next() * TAU, t = Math.sqrt(rng.next());
    const u = cos(a) * t, v = sin(a) * t;
    const px = round(x + u * r), py = round(y + v * r * .78);
    const k = clamp(round(shade + 2 - (v + .55 * u) * 2.4 + rng.range(-1, 1)), 0, 7);
    const w = rng.int(2, Math.max(3, round(r / 3)));
    c.fillStyle = pal[k]; c.fillRect(px, py, w, 2); c.fillRect(px - 1, py - 1, w - 1, 2);
    c.fillStyle = pal[Math.min(7, k + 1)]; c.fillRect(px + 1, py - 2, 2, 1);
  }
}
function oak(rng: Rng, tint: number, bush = false) {
  const c = surface(124, 144), p = foliage[tint];
  if (!bush) {
    poly(c, '#35252b', 44,142, 56,134, 60,91, 38,59, 64,81, 90,49, 75,85, 68,98, 71,133, 84,142);
    poly(c, '#805537', 49,140, 58,132, 61,91, 50,74, 65,91, 64,132);
    line(c, '#c58c48', 2, 61,96,57,134);
  }
  const y = bush ? 120 : 68, r = bush ? 20 : 26;
  for (const [dx, dy, k] of [[-26,7,0],[7,9,0],[30,-2,0],[-29,-10,1],[5,-9,1],[19,-23,1],[-18,-28,2],[0,-40,2]]) {
    crown(c, rng, 62 + dx * (bush ? .7 : 1), y + dy * (bush ? .42 : 1), r * rng.range(.74, 1.1), p, k);
  }
  return c.canvas;
}

function pine(rng: Rng) {
  const c = surface(88, 158);
  c.fillStyle = '#392a27'; c.fillRect(41, 88, 6, 70);
  for (let i = 0; i < 9; i++) {
    const y = 138 - i * 13, w = 40 - 3.8 * i;
    poly(c, '#152f34', 44, y-34, 44-w,y-2, 44,y+6,44+w,y-3);
    for (let k = 0; k < 38; k++) {
      const dx = rng.range(-w, w);
      const py = y - (1 - abs(dx) / w) * 12 + rng.range(-8, 5);
      const pal = foliage[1], colour = pal[clamp(round(2 - dx / w * 1.6 + rng.range(-1, 1) + i * .16), 0, 6)];
      poly(c, colour, 44 + dx, py, 44 + dx * .7, py - 9, 47 + dx, py + 5);
    }
  }
  return c.canvas;
}

export function stone(rng: Rng) {
  const c = surface(46, 36);
  poly(c,'#302f30',1,28,5,12,19,4,34,6,44,20,41,32,13,35);
  poly(c,'#7a7770',3,27,6,12,19,5,33,6,27,16,24,29,12,32);
  poly(c,'#545357',25,30,28,16,34,7,42,20,40,31);
  poly(c,'#bbb291',5,13,17,4,33,6,29,12,15,16);
  for (let n = 0; n < 60; n++) {
    c.fillStyle = rng.pick(['#505239','#707434','#acaf56','#ebce86']);
    c.fillRect(rng.int(7, 30), rng.int(6, 13), 3, 2);
  }
  return c.canvas;
}

export function fence() {
  const c = surface(91, 39);
  for (const y of [11, 24]) {
    c.fillStyle = '#412b21'; c.fillRect(0, y, 91, 6);
    c.fillStyle = '#966136'; c.fillRect(0, y, 91, 4);
    c.fillStyle = '#ffc87a'; c.fillRect(0, y, 91, 1);
  }
  for (const x of [5,49,84]) {
    c.fillStyle = '#3b2923'; c.fillRect(x, 3, 7, 36);
    c.fillStyle = '#a36a3f'; c.fillRect(x, 2, 4, 35);
    c.fillStyle = '#efd293'; c.fillRect(x, 1, 6, 3);
    c.fillStyle = '#492f2b'; c.fillRect(x + 2, 11, 2, 2); c.fillRect(x + 2, 24, 2, 2);
  }
  return c.canvas;
}

function cottage(rng: Rng, mill: boolean) {
  const c = surface(150, 145);
  const base = mill ? 58 : 91;
  const width = mill ? 69 : 119;
  const l = round((150 - width) / 2), r = l + width;
  c.fillStyle = '#352832'; c.fillRect(l - 2, base - 2, width + 4, 145 - base);
  c.fillStyle = '#cd9f66'; c.fillRect(l, base, width, 139 - base);
  c.fillStyle = '#5b4036'; c.fillRect(l + 50, base, width - 50, 140 - base);
  for (let y = base; y < 143; y += 5) for (let x = l; x < r - 6; x += 8) {
    c.fillStyle = rng.pick(['#ffe8a536','#592d212e','#39232b3c']);
    c.fillRect(x + ((y % 2) * 2), y, 7, 4);
  }
  for (const x of [l,l+48,r-3]) {
    c.fillStyle = '#462d29'; c.fillRect(x, base, 4, 141 - base);
  }
  for (let y = base+6; y < 130; y += 29) {
    c.fillStyle = '#573c2e'; c.fillRect(l, y, width, 4);
    if (!mill) {
      for (const x of [l+53,l+79,l+105]) line(c,'#392630',2,x,y+4,Math.min(x+18,r-3),y+28);
    }
    for (const x of [l+6,l+35,...(mill ? [] : [l+63, l+87])]) {
      c.fillStyle = '#301e27'; c.fillRect(x, y+8, 10, 14);
      for (let j = 0; j < 2; j++) {
        c.fillStyle = '#ffd078'; c.fillRect(x+2+j*4, y+10, 3, 9);
        c.fillStyle = '#ff8e37'; c.fillRect(x+2+j*4, y+16, 3, 3);
      }
    }
  }
  c.fillStyle = '#2b2024'; c.fillRect(l+17, 117, 15, 26);
  for (let j = 0; j < 3; j++) { c.fillStyle = '#70402c'; c.fillRect(l+18+j*4, 119, 3, 23); }
  const high = base - 43;
  const rise = mill ? 6 : 23;
  poly(c,'#52362b',l+48,base-8,r,base-40,r,base+4,l+48,base+4);
  poly(c,'#281c2a',l-10,base+5,l+26,high-3,r-20,high-3-rise,r+10,base+5-rise);
  // 屋根を奥へ傾け、棟と軒の間に瓦の列を重ねる。
  c.save(); c.translate(l+26,0); c.transform(1,-rise/(width-46),0,1,0,0); c.translate(-l-26,0);
  for (let j = 0; j < 9; j++) {
    const left = l+26-j*3.6;
    const y = high + j*5, right = r-20+3*j;
    c.fillStyle = '#6f2d23'; c.fillRect(left,y,right-left+4,6);
    for (let x = left; x < right; x += 6) {
      c.fillStyle = rng.pick(['#ac4725','#cd622e','#984126','#bd5027','#dd7b3d']);
      c.fillRect(round(x),y,5,4);
    }
  }
  c.restore();
  line(c,'#f8b756',2,l+25,high-1,r-19,high-1-rise);
  if (!mill) {
    c.fillStyle='#4f3630'; c.fillRect(r-39,high-30,13,23);
    c.fillStyle='#925038'; c.fillRect(r-39,high-30,9,23);
    c.fillStyle='#e7b07a'; c.fillRect(r-41,high-31,17,4);
    c.fillStyle='#3c2420'; c.fillRect(r-39,high-31,13,2);
  }
  poly(c,'#8a5833',l-3,base,l+25,high,l+56,base);
  poly(c,'#efc785',l+4,base,l+25,high+8,l+48,base);
  line(c,'#523022',4,l+25,high,l+25,base);
  line(c,'#4a2922',5,l-6,base+3,l+25,high);
  line(c,'#4a2922',5,l+25,high,l+56,base+3);
  line(c,'#f3af54',2,l-7,base+1,l+25,high-2);
  return c.canvas;
}

function sails() {
  const c = surface(150, 150);
  c.translate(75,75);
  for (let i = 0; i < 4; i++) {
    c.rotate(PI/2);
    c.fillStyle = '#402824'; c.fillRect(0,-3,71,5); c.fillRect(19,-15,52,15);
    c.fillStyle = '#fce5af'; c.fillRect(20,-14,50,11);
    c.fillStyle = '#976441';
    for (let x = 24; x < 70; x+=7) c.fillRect(x,-14,1,12);
    c.fillStyle = '#d39a64'; c.fillRect(5,-3,65,2);
  }
  blob(c,'#372223',0,0,9,9); blob(c,'#ca8345',0,0,6,6);
  return c.canvas;
}

// 先端・明るい面・反射光を描き分けた鉱脈。各群を使い回す。
function crystals(land: ValleyLand, green: boolean, mirror: boolean) {
  const c = surface(100,112);
  const [shadow,side,face,shine,tip] = land === 'ash'
    ? ['#331535','#9f264b','#ff6235','#ffba52','#fff3a8']
    : land === 'ice' ? ['#1a4075','#388cc3','#73e6ef','#b4f9ff','#fcffff']
    : green ? ['#0d2330','#13586a','#32ae99','#9de6b0','#edffe0']
    : ['#221737','#462283','#8a49df','#e38aff','#baffff'];
  if (mirror) { c.translate(100,0); c.scale(-1,1); }
  const shard = (x:number,y:number,angle:number,size:number) => {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(size,size);
    poly(c,shadow, -14,1,-18,-60,-2,-93,13,-68,17,-5,8,1);
    poly(c,side, -14,0,-16,-59,-6,-51,2,-1);
    poly(c,face, -6,-51,11,-67,15,-12,2,-1);
    poly(c,shine, -16,-59,-2,-90,-6,-51);
    poly(c,tip, -2,-90,11,-67,-6,-51);
    poly(c,side, -2,-88,11,-67,2,-70);
    line(c,shine,2,-6,-50,1,-5); line(c,tip,1,-16,-59,-12,-22);
    poly(c,shine, -3,-24,13,-44,13,-36,-3,-18);
    c.restore();
  };
  blob(c,shadow,49,102,42,8);
  shard(63,103,.38,.79); shard(52,104,-.14,1.04);
  shard(39,106,-.57,.66); shard(64,106,.74,.41); shard(48,109,.17,.51);
  for (let i=0;i<14;i++) {
    const x=12+((i*23)%72), y=101+(i*11)%8;
    c.fillStyle=shadow; c.fillRect(x,y,9,5);
    c.fillStyle=i%3===0 ? face : side; c.fillRect(x,y,5,2);
  }
  return c.canvas;
}

// 風に流れる裂け旗を付けた、石造りの標柱。
function sentinel(land: ValleyLand, banner: boolean) {
  const c=surface(106,142);
  const ash = land==='ash', sand = land==='autumn';
  const [deep,shade,wall,sun]=sand ? ['#371e31','#753e36','#bb6c43','#f5b968'] :
    ash ? ['#170f22','#2f1c35','#5a3345','#d27658'] :
    land==='ice' ? ['#263157','#52678e','#91b3d0','#e7fafb'] :
    ['#15132c','#292344','#4f4677','#a297c5'];
  const block=(x:number,y:number,w:number,h:number) => {
    c.fillStyle=deep; c.fillRect(x-1,y-1,w+2,h+2);
    c.fillStyle=shade; c.fillRect(x,y,w,h);
    c.fillStyle=wall; c.fillRect(x,y,Math.round(w*.66),h-1);
    c.fillStyle=sun; c.fillRect(x,y,w,2); c.fillRect(x,y,2,h-1);
  };
  if (banner) {
    line(c,deep,5,32,19,97,19);
    line(c,'#cca865',2,32,17,94,17);
    poly(c,'#311626',45,18,89,18,89,87,81,80,78,100,69,101,66,90,62,106,45,86);
    poly(c,'#932843',47,19,87,19,87,79,78,74,77,92,71,93,66,83,60,99,47,84);
    poly(c,'#d74543',48,21,59,21,57,90,48,83);
    c.fillStyle='#f4b65d'; c.fillRect(50,19,2,62); c.fillRect(83,19,2,52);
    poly(c,'#ffce68',55,47,64,43,67,30,71,43,81,47,70,53,67,70,63,53);
    poly(c,'#6f223e',64,47,67,40,71,47,67,56);
  }
  block(4,129,56,10); block(8,120,48,9); block(11,111,42,9);
  for (let i=0;i<(banner ? 5 : 3);i++) {
    const y=92-i*19;
    block(16,y,32,18);
    c.fillStyle=shade; c.fillRect(24,y+2,3,16); c.fillRect(31,y+2,3,16);
    if (i%2===0) line(c,deep,1,42,y+1,35,y+9);
  }
  const y=banner ? 4 : 42;
  block(12,y+4,40,7); block(7,y,50,6);
  if (banner) { c.fillStyle='#e9b664'; c.fillRect(14,16,36,2); }
  else poly(c,wall,10,41,15,28,27,37,31,26,50,41);
  return c.canvas;
}

export interface Prop { img: HTMLCanvasElement; x: number; depth: number; scale: number; mill?: boolean }
export function meadowProps(land: ValleyLand = 'meadow', theme: ValleyBackdrop = 'dayMeadow', end?:number) {
  const rng = new Rng(157);
  const props: Prop[] = [];
  const stones = [stone(rng),stone(rng),stone(rng)];
  let mill: HTMLCanvasElement | undefined;
  const add = (img: HTMLCanvasElement, x: number, depth: number, scale: number) => {
    // 奥の木や家は土手の上に接地。もとの遠近の順番は保つ。
    const foot=depth>0 ? 228+(depth-221)*.16 : depth;
    props.push({ img, x, depth:foot, scale, mill:img===mill });
  };
  const banner = sentinel(land,true), broken = sentinel(land,false);
  if (land !== 'meadow') {
    const gems = [crystals(land,theme==='graveyard',false),crystals(land,theme==='graveyard',true)];
    const frosty = theme==='snowField';
    const amber = land==='autumn';
    const oakTree = amber ? oak(rng,2) : undefined;
    const pineTree = frosty ? pine(rng) : undefined;
    for (let x=-260;x<9400;x+=127) {
      const base = rng.range(248,310);
      const withinArena = end && Math.abs(x-(end-224)) < 627;
      if (!withinArena && x%4===2) add(broken,x,base+28,rng.range(.9,1.45));
      if (oakTree && x%4===1 && !withinArena) add(oakTree,x,base+67,1.23);
      if (pineTree && x%4===1) add(pineTree,x,base+81,1.25);
      if (!amber && x%3!==0 && rng.next()<(withinArena ? .32 : .55)) add(rng.pick(gems),x+41,base,rng.range(.46,1));
      if (!withinArena && x%7===1) add(banner,x-48,base+8,1.17);
      if (rng.next()<.48) add(rng.pick(stones),x-4,base-7,rng.range(.43,.84));
      if (x%3===0) add(amber ? broken : rng.pick(gems),x+50,rng.range(-385,-332),rng.range(.65,1.12));
      if (x%4!==0) add(rng.pick(stones),x,rng.range(-319,-285),rng.range(.75,1.55));
    }
    if (end) for (const side of [-1,1]) {
      const x=end-224+side*516;
      add(banner,x,277,1.46);
      add(amber ? broken : gems[0],x+side*86,261,1.08);
      add(amber ? broken : gems[1],x-side*49,241,.56);
    }
    return { props:props.sort((a,b)=>b.depth-a.depth), sails:sails() };
  }

  const trees = [oak(rng,0),oak(rng,1),pine(rng),pine(rng),oak(rng,2)];
  const bushes = [oak(rng,0,true),oak(rng,1,true)];
  const rail = fence(), house = cottage(rng, false);
  mill = cottage(rng, true);
  for (let x=750;x<9400;x+=1530) add(banner,x,255,1.06);
  for (let x = -1400; x < 9460; x += 52) {
    if (rng.next() < .63) add(rng.pick(stones), x, rng.range(326,363), rng.range(.35,.72));
    if (rng.next() < .48 && (x < 390 || x > 860)) add(rng.pick(bushes), x,rng.range(300,338), rng.range(.35,.93));
  }
  for (let x = -1100; x < 9300; x += 188) {
    if (x>150 && x<890) continue;
    if (rng.next() < .45) add(rail, x, rng.range(251,284), 2.08);
    if (rng.next() < .67) add(rng.pick(stones), x+28, rng.range(221,261), rng.range(.45,1.13));
    if (rng.next() < .72) add(rng.pick(bushes), x-33, rng.range(260,338), rng.range(.6,1.12));
    if (rng.next() < .55) add(rng.pick(trees), x, rng.range(338,431), rng.range(1.15,2.1));
  }
  add(mill,167,272,1.32);
  add(trees[2],209,340,1.39);
  add(trees[1],114,346,1.66);
  add(bushes[1],360,254,.95);
  add(rail,464,268,1.79);
  add(rail,629,275,1.79);
  add(bushes[0],727,247,.9);
  add(trees[0],852,357,1.62);
  for (const x of [2240,4140,6390,8270]) {
    add(mill, x, 319, 1.58);
    add(house, x-198, 382, 1.35);
    add(rng.pick(bushes), x+50, 298, .95);
  }
  for (const x of [1040,2950,5510,7030]) {
    add(house,x,372,1.62); add(house,x+221,405,1.22);
    add(trees[2],x-136,320,1.55);
  }
  for (let x = -630; x < 9300; x += 72) {
    add(rng.pick(bushes),x,rng.range(-339,-270),rng.range(.66,1.4));
    if (rng.next()<.58) add(rng.pick(stones),x-31,rng.range(-314,-247),rng.range(.65,1.83));
    if (rng.next()<.27) add(rng.pick(trees),x,rng.range(-490,-448),rng.range(.74,1.3));
  }
  return { props: props.sort((a,b) => b.depth-a.depth), sails: sails() };
}
