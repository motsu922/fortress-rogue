import { Rng } from '../core/rng';
import type { ValleyLand } from '../data/scroll';

type Ctx=CanvasRenderingContext2D;
const { sin, cos, PI, round }=Math;
const TAU=2*PI;

export const BANK_DEPTH={ middle:250, front:-378 } as const;
// 岩の陰・側面・反射光・天面・縁の光。草地だけは土の上に葉をかぶせる。
const palette:Record<ValleyLand,string[]>={
  meadow:['#0a252a','#113d32','#266043','#468039','#94b74a','#f3dc72'],
  autumn:['#311f2b','#623231','#94472b','#bf6f35','#ebac4c','#ffda84'],
  ice:['#172a47','#2b5171','#508aaa','#84b9ce','#cde9ee','#f9ffff'],
  ruins:['#0d1426','#1d2340','#364264','#535e85','#888bb4','#b8c7df'],
  ash:['#180e22','#331528','#502339','#883341','#e45731','#ffb94f'],
};

function polygon(c:Ctx,fill:string,...points:number[]) {
  c.fillStyle=fill; c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(round(points[i]),round(points[i+1]));
  c.closePath(); c.fill();
}

/** 地形の縁を一度だけ描く。奥は草や岩の小さな段差、手前は縁に光が当たる大きな岩と草。 */
export function makeBank(land:ValleyLand, near:boolean) {
  const canvas=document.createElement('canvas');
  const w=canvas.width=1024, h=canvas.height=near ? 94 : 52;
  const c=canvas.getContext('2d')!, rng=new Rng(near ? 971 : 674);
  const pal=palette[land], grass=land==='meadow', snow=land==='ice', fire=land==='ash';
  const top=(x:number)=>{
    const a=TAU*x/w;
    return round(h-(near ? 22 : 23)-(near ? 9 : 3)*sin(5*a)-4*cos(11*a)-2*sin(23*a));
  };
  // 同じ物が帯の境界をまたいだ場合も途切れないように両側に描く。
  function wrap(x:number,draw:()=>void) {
    const seed=rng.state;
    draw();
    if(x>70 && x<w-70) return;
    c.save(); c.translate(x<70 ? w : -w,0);
    const before=rng.state;
    rng.state=seed; draw(); rng.state=before; c.restore();
  }
  for(let x=0;x<w;x++) {
    const y=top(x);
    c.fillStyle=pal[1]; c.fillRect(x,y,1,h-y);
    c.fillStyle=pal[3]; c.fillRect(x,y,1,rng.int(1,4));
  }
  for(let x=0;x<w;x+=rng.int(9,26)) {
    const y=top(x)+rng.int(-1,8), r=rng.int(9,30);
    const height=r*(near ? rng.range(.39,1.14) : rng.range(.18,.5));
    wrap(x,()=>{
      c.save();c.translate(x,y);c.scale(1,height/r);
      polygon(c,pal[0], -r,0, -.42*r,-r, .45*r,-.8*r, r,0, .8*r,r,-.84*r,r);
      polygon(c,pal[rng.int(1,2)], -r,0,-.42*r,-r,.07*r,-.56*r,-.28*r,.9*r,-.81*r,.75*r);
      polygon(c,pal[1], .08*r,-.55*r,.45*r,-.8*r,.84*r,-.3*r,.54*r,.3*r);
      polygon(c,pal[snow ? 5 : 3], -r,0,-.42*r,-r,.45*r,-.8*r,.07*r,-.56*r,-.58*r,-.28*r);
      polygon(c,pal[snow ? 4 : 2], -.8*r,-.2*r,-.45*r,-.88*r,.12*r,-.76*r);
      polygon(c,pal[fire ? 5 : 4], -r,0,-.42*r,-r,.45*r,-.8*r,-.39*r,-.87*r);
      if (snow) polygon(c,pal[4], -r,0,.07*r,-.56*r,.45*r,-.8*r,.28*r,-.44*r,-.19*r,-.22*r);
      c.restore();
    });
  }
  // 遠くの草は低く、近くは花と葉先の光で輪郭を出す。
  for(let x=0;x<w;x+=rng.int(3,11)){
    const y=top(x)+rng.int(-1,9);
    const height=(near ? 1.34 : .78)*rng.range(7,19);
    wrap(x,()=>{
      if (grass || land==='autumn') {
        const count=grass ? 9 : 2;
        for(let i=0;i<count;i++){
          const b=rng.range(-1,1), dx=b*height, dy=height*(1-.54*b*b)*rng.range(.5,1.3);
          polygon(c,pal[rng.int(1,4)],x-4,y, x+dx*.5,y-dy*.61,x+dx,y-dy,x+3,y);
          if(i%3===0) polygon(c,pal[4],x,y-1,x+dx*.56,y-dy*.66,x+dx,y-dy,x+dx*.68,y-dy*.6);
        }
        if (grass && rng.next()<.39) {
          for(let i=0;i<4;i++){
            const u=round(x+rng.range(-8,8)),v=round(y-rng.range(8,height+4));
            c.fillStyle=i%2 ? '#fff9cb' : '#ffd75e';
            c.fillRect(u-2,v,5,2);c.fillRect(u,v-2,2,5);
            c.fillStyle='#d58a31';c.fillRect(u,v,2,1);
          }
        }
      } else {
        const tone=fire ? 4 : snow ? 5 : 3;
        for (let i=0;i<8;i++) {
          c.fillStyle=pal[rng.int(tone-2,tone)];
          c.fillRect(x+rng.int(-8,8),y+rng.int(-6,6),rng.int(1,4),rng.int(1,2));
        }
      }
    });
  }
  const fade=c.createLinearGradient(0,near ? h*.51 : h*.58,0,h);
  if (near) {
    fade.addColorStop(0,'#09142600'); fade.addColorStop(1,'#071023ae');
  } else {
    c.globalCompositeOperation='destination-in';
    fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0');
  }
  c.fillStyle=fade; c.fillRect(0,0,w,h);
  return canvas;
}

/** 丸めた周期で一続きに貼る。画面左へ戻るときも同じ世界座標に同じ絵が来る。 */
export function bankOffset(focus:number, pixelsPerUnit:number, width:number) {
  const x=round(640-focus*pixelsPerUnit);
  return (x%width+width)%width-width;
}

export function drawBank(c:Ctx, image:HTMLCanvasElement, focus:number, k:number, y:number, scale:number) {
  const width=round(image.width*scale), height=round(image.height*scale);
  for (let x=bankOffset(focus,k,width);x<1280;x+=width) {
    c.drawImage(image,x,round(y)-height,width,height);
  }
}
