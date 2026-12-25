import { Rng } from '../core/rng';
import type { ValleyLand } from '../data/scroll';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI*2;

// 地面のテクスチャ上に一度だけ焼く。戦闘中の赤い予告と混ざらないよう、発光させない。
export function paving(c: Ctx, land: ValleyLand, unit: number, near: number, arena?: number) {
  const { width, height } = c.canvas;
  const rng = new Rng(924);
  const ice = land === 'ice', ash = land === 'ash';
  const stone = land === 'ruins' || ice || ash;
  const dark = ash ? '#190f1e' : ice ? '#233c61' : '#19152e';
  const edge = ash ? '#f88d5b' : ice ? '#d9faff' : '#b4b1ea';
  const axis = -near/unit;
  c.save();
  if (stone) {
    const size=32;
    for (let row=0;row<height/size;row++) {
      const y=row*size;
      if (y<axis-195 || y>axis+218) continue;
      for (let i=-1;i<=width/64;i++) {
        const x=i*64+(row%2)*32;
        c.fillStyle=dark; c.globalAlpha=.24;
        c.fillRect(x,y,64,1.5); c.fillRect(x,y,1.5,size);
        c.fillStyle=edge; c.globalAlpha=.19;
        c.fillRect(x+2,y+size-1,62,1); c.fillRect(x+2,y+2,1,size-4);
        c.globalAlpha=rng.range(.03,.13);
        c.fillStyle=rng.next()<.58 ? dark : edge;
        c.fillRect(x+2,y+2,61,size-3);
        if (rng.next()<.6) {
          c.globalAlpha=.42;
          c.fillStyle=dark;
          let u=x+1,v=y+1;
          for (let j=0;j<rng.int(4,11);j++) {
            c.fillRect(u,v,3,2);
            u+=rng.int(1,3); v+=rng.int(-1,3);
          }
        }
      }
    }
  }
  // 決戦の間には、石の方位盤をはめ込む。
  if (arena !== undefined) {
    const sandy = land==='autumn';
    const gold = sandy ? '#ffda8a' : ash ? '#edb378' : '#c1d9ed';
    const ink = sandy ? '#613222' : dark;
    // 警告範囲はゲーム側で描く。環は地面と同じ奥行きで左右の継ぎ目をまたぐ。
    for (let x=((arena/unit)%width+width)%width-width;x<width+250;x+=width) {
      if (x < -250) continue;
      c.save(); c.translate(x,axis);
      const ring = (r:number,w:number,stroke:string,alpha:number) => {
        c.globalAlpha=alpha; c.strokeStyle=stroke; c.lineWidth=w;
        c.beginPath(); c.arc(0,0,r,0,TAU); c.stroke();
      };
      c.globalAlpha=.25;
      c.fillStyle=ink; c.beginPath(); c.arc(0,0,208,0,TAU); c.fill();
      ring(188,36,ink,.36);
      for (let k=0;k<40;k++) {
        c.save(); c.rotate(k*TAU/40);
        c.globalAlpha=rng.range(.16,.31); c.fillStyle=gold;
        c.beginPath(); c.arc(0,0,204,-.070,.070);
        c.arc(0,0,175,.070,-.070,true); c.closePath(); c.fill();
        c.fillStyle=ink; c.globalAlpha=.69;
        c.translate(189,0); c.rotate(Math.PI/4);
        const s=k%5===0?9:4;
        c.fillRect(-s,-s,2*s,2*s);
        c.fillStyle=gold; c.fillRect(-s/2,-s/2,s,s); c.restore();
      }
      for (const r of [207,173,164,131,126,53,46]) {
        ring(r,3.2,ink,.69); ring(r+1,1.3,gold,.52);
      }
      for (let i=0;i<16;i++) {
        c.rotate(TAU/16);
        const r=i%2===0 ? 155 : 109;
        c.globalAlpha=.48; c.fillStyle=ink;
        c.beginPath(); c.moveTo(0,r); c.lineTo(-14,56); c.lineTo(14,56); c.closePath(); c.fill();
        c.globalAlpha=.31; c.fillStyle=gold;
        c.beginPath(); c.moveTo(0,r-10); c.lineTo(-11,58); c.lineTo(0,73); c.closePath(); c.fill();
      }
      c.restore();
    }
  }
  c.restore();
}
