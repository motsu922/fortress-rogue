import { Rng } from '../core/rng';
import type { Station } from '../scroll/campView';
import { fence, stone } from '../scroll/valleyArt';

/** 戦場に重ねる各仕事場の道具。作業者の足元を原点とする。 */
type Brush=CanvasRenderingContext2D;
const ink='#281f2b';
function rect(c:Brush,color:string,x:number,y:number,w:number,h:number) {
  c.fillStyle=color;
  c.fillRect(Math.round(x),Math.round(y),w,h);
}
function shape(c:Brush,color:string,...points:number[]) {
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(Math.round(points[i]),Math.round(points[i+1]));
  c.closePath();
  c.fill();
}
function line(c:Brush,color:string,w:number,...points:number[]) {
  c.strokeStyle=color;c.lineWidth=w;
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  c.stroke();
}
function wood(c:Brush,x:number,y:number,w:number,h:number) {
  rect(c,ink,x-1,y-1,w+2,h+2);
  rect(c,'#754030',x,y,w,h);
  rect(c,'#ac643a',x,y,w-2,h-2);
  rect(c,'#e9a85c',x,y,w,1);
  rect(c,'#713e2b',x+2,y+2,1,1);
}
function crystal(c:Brush,x:number,y:number,h:number,color:string) {
  const w=Math.round(h*.45);
  shape(c,ink,x-w-2,y-h*.6,x,y-h-2,x+w+2,y-h*.6,x+w,y+1,x-w,y+1);
  shape(c,color,x-w,y-h*.6,x,y-h,x+w,y-h*.6,x+w-1,y,x-w+1,y);
  shape(c,'#ffffffa8',x-w,y-h*.6,x,y-h,x-1,y-h*.4);
  shape(c,'#3c237388',x-1,y-h*.4,x+w,y-h*.6,x+w-1,y,x,y);
  rect(c,'#fff6d5',x-2,y-h+4,2,2);
}
function shadow(c:Brush,x:number,y:number,w:number,h:number) {
  c.fillStyle='#1e162d66';c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
}
function crate(c:Brush,x:number,y:number) {
  shadow(c,x+21,y,29,6);
  for(let i=0;i<4;i++) wood(c,x,y-6-i*6,38,5);
  for(const a of [x,x+34]) wood(c,a,y-27,4,28);
  line(c,'#e4a558',3,x+5,y-3,x+32,y-22);
}
// 新しい行き先では朝・夕・氷・月夜・天空の順に、水・実・結晶の色も変える。
const ore=['#78e4ff','#ffac45','#c4f5ff','#e897ff','#ffe66f'];
const fruit=['#fb8b2b','#e84e39','#fae6c3','#cb74de','#ffd151'];
function shore(c:Brush,rng:Rng,area:number) {
  const water=c.createLinearGradient(0,-45,0,90);
  water.addColorStop(0,['#75d0bd','#efa764','#a1e0ee','#aa8eda','#94ffe7'][area]);
  water.addColorStop(.38,['#2698ab','#86748b','#4da9d9','#5855a2','#388cd6'][area]);
  water.addColorStop(1,'#0f455a');
  c.save();
  c.beginPath();
  c.moveTo(-540,-52);c.lineTo(-312,-53);c.quadraticCurveTo(-96,-55,-29,-18);
  c.bezierCurveTo(20,4,-20,37,137,93);c.lineTo(-540,95);c.closePath();
  c.lineWidth=9;c.strokeStyle='#5a432b';c.stroke();
  c.lineWidth=5;c.strokeStyle='#edc981';c.stroke();c.fillStyle=water;c.fill();c.clip();
  for(let i=0;i<1050;i++) {
    const x=rng.int(-480,70),y=rng.int(-50,92);
    rect(c,rng.pick(['#e4ffff52','#0e324431','#79ddd854','#f4fff55e']),x,y,rng.int(3,21),rng.int(1,2));
  }
  c.restore();
  const rock=stone(rng);
  for(let i=0;i<17;i++) {
    const x=-365+i*17+rng.int(-6,4),y=-52+Math.pow(i/16,3)*17;
    const size=rng.int(9,32);
    shadow(c,x+size/2,y+4,size*.55,3);
    c.drawImage(rock,x,y-size*.56,size,size*.7);
    for(let n=0;n<6;n++) {
      const a=x+rng.int(-7,7);
      line(c,rng.pick(['#456734','#759c30','#b4bc54']),2,a,y,a+rng.int(-4,5),y-rng.range(6,17));
    }
    rect(c,'#e7fffd96',x-5,y+6,18,1);
  }
  rock.width=0;
  for(let i=0;i<16;i++) {
    const x=rng.int(-349,-205),y=rng.int(20,68);
    shadow(c,x,y,10,4);
    c.fillStyle=area===2?'#b8eaf3':'#82ac50';c.beginPath();c.ellipse(x,y-1,9,4,0,.7,Math.PI*2);c.fill();
    if(i%5===1) {rect(c,'#ffb8c8',x-3,y-6,7,4);rect(c,'#ffdb9a',x-1,y-7,2,2);}
  }
  shadow(c,18,10,61,10);
  for(const x of [-30,37]) wood(c,x,-10,6,32);
  for(let i=0;i<6;i++) wood(c,-37-i,-13+i*5,89+i*3,4);
  for(const x of [-39,55]) {
    wood(c,x,3,7,16);rect(c,'#ffe1a6',x,3,7,3);
    rect(c,'#d9b879',x,10,7,2);
  }
  for(let i=0;i<56;i++) {
    const x=rng.int(19,86),y=rng.int(28,49)+.44*(x-15);
    line(c,rng.pick(['#6b8b2d','#b9c74f','#35502e']),2,x,y,x+rng.int(-6,6),y-rng.int(5,20));
  }
  crate(c,74,-5);
}
function garden(c:Brush,rng:Rng,area:number) {
  const rail=fence();
  for(let x=-232;x<265;x+=90) c.drawImage(rail,x,-66);
  rail.width=0;
  for(let row=0;row<4;row++) {
    const y=-18+row*21;
    for(const side of [-1,1]) {
      const x=side===1?28:-212,w=178;
      shape(c,'#4e3126',x,y,x+w,y,x+w+6,y+13,x-6,y+13);
      shape(c,'#996141',x,y,x+w,y,x+w+4,y+8,x-4,y+8);
      for(let i=0;i<60;i++) rect(c,rng.pick(['#d8995e','#623b2b']),x+rng.int(1,w-5),y+rng.int(0,9),3,1);
      for(let i=0;i<8;i++) {
        const a=x+11+i*22,b=y+4;
        shadow(c,a+2,b,9,3);
        for(const dx of [-1,1]) {
          shape(c,'#2a512c',a,b,a+dx*11,b-5,a+dx*9,b-11,a+dx*4,b-10);
          shape(c,'#8ebf3e',a,b-3,a+dx*11,b-6,a+dx*7,b-12,a+dx*3,b-9);
        }
        rect(c,'#d1dd57',a-1,b-14,3,9);
        if(row!==1) {rect(c,'#a64019',a-5,b-3,9,6);rect(c,fruit[area],a-4,b-4,7,5);rect(c,'#ffe087',a-3,b-4,3,2);}
      }
    }
  }
  // 戸外の畑のかかし
  wood(c,-143,-85,5,81);wood(c,-171,-55,61,5);
  shape(c,'#a94432',-158,-54,-124,-54,-128,-29,-140,-24,-155,-26);
  line(c,'#6b3525',2,-158,-54,-139,-48,-125,-54);
  line(c,'#f7c861',2,-140,-48,-140,-29);
  rect(c,'#efbb70',-151,-76,21,20);
  line(c,'#8d4023',2,-146,-64,-141,-61,-136,-64);
  shape(c,'#408e81',-132,-54,-114,-59,-101,-57,-109,-52,-126,-51);
  for(const x of [-147,-137]) rect(c,ink,x,-69,3,3);
  rect(c,'#7a4122',-161,-80,41,5);rect(c,'#e9ad49',-153,-88,25,10);rect(c,'#ffda72',-161,-81,41,3);
}
function mine(c:Brush,rng:Rng,area:number) {
  const rock=stone(rng);
  for(let i=0;i<24;i++) {
    const x=77+i*10;
    const h=22+Math.round(Math.sin(i/23*Math.PI)*99)+rng.int(0,25);
    c.drawImage(rock,x-24,-h,86,h+12);
  }
  for(let i=0;i<4;i++) c.drawImage(rock,68+i*74,-49,81,62);
  rock.width=0;
  shape(c,'#181825',126,-2,133,-72,152,-93,202,-90,218,-65,227,-4);
  for(let i=3;i>0;i--) {
    const shade=14*i;
    line(c,'#302939',7,157-shade/2,-11,157-shade/2,-27-shade,196+shade/2,-27-shade,196+shade/2,-11);
  }
  for(const x of [124,217]) wood(c,x,-90,12,92);
  for(let i=0;i<2;i++) wood(c,116,-99+i*9,120,9);
  for(const dx of [-1,1]) {
    line(c,'#8b5034',8,176+dx*40,-54,176+dx*16,-81);
    line(c,'#352834',6,173+dx*11,-19,195+dx*36,59);
    line(c,'#adaa92',2,173+dx*11,-19,195+dx*36,59);
  }
  for(let i=0;i<6;i++) wood(c,158+i,-7+i*10,39+5*i,5);
  for(const x of [135,216]) {
    rect(c,ink,x,-81,2,19);
    const light=c.createRadialGradient(x,-55,1,x,-55,24);
    light.addColorStop(0,'#ffce54c0');light.addColorStop(1,'#ffb94500');c.fillStyle=light;c.fillRect(x-24,-79,48,48);
    rect(c,ink,x-5,-63,12,16);rect(c,'#fb9c37',x-4,-61,10,12);rect(c,'#ffffaa',x-2,-59,5,8);
  }
  for(const [x,y,h] of [[274,11,32],[298,12,20],[101,-10,26],[112,-10,18]]) crystal(c,x,y,h,ore[area]);
  crate(c,-127,10);
}
export function drawSite(c:Brush,key:Station,area:number) {
  const rng=new Rng(779+area);
  if(key==='fishing') return shore(c,rng,area);
  if(key==='mining') return mine(c,rng,area);
  if(key==='farming') return garden(c,rng,area);
  const rail=fence();
  for(let i=0;i<4;i++) c.drawImage(rail,-179+90*i,-66);
  rail.width=0;
  const rock=stone(rng);
  if(key==='cooking') {
    shadow(c,32,10,41,11);
    for(let i=0;i<12;i++) c.drawImage(rock,22+Math.cos(i*.52)*31,5+Math.sin(i*.52)*10,17,12);
    for(const x of [-132,-62]) wood(c,x,-58,6,63);
    wood(c,-142,-55,95,6);
    for(let x=-120;x<-73;x+=16) {
      line(c,'#fff0b5',1,x,-52,x,-33);
      shape(c,'#d6dada',x,-40,x-5,-31,x,-19,x+5,-31);
      rect(c,'#6082a2',x-3,-20,6,4);
    }
  } else {
    for(let i=0;i<7;i++) {
      c.drawImage(rock,85+i*13,-19,39,24);
      crystal(c,94+i*13,0,rng.int(12,37),rng.pick(['#57d6ec','#db6aea','#fbba57']));
    }
    crate(c,-116,10);crate(c,-77,8);crate(c,-98,-16);
  }
  rock.width=0;
  crate(c,117,11);
}

function sparks(c:Brush,x:number,y:number,time:number) {
  for(let i=0;i<7;i++) {
    const angle=i*.52;
    rect(c,i%2?'#fff9bf':'#ffb948',x+Math.cos(angle)*time*19,y-Math.sin(angle)*time*19+time*time*5,2,2);
  }
}

// 厚手の作業手袋。道具を握る部分は柄の手前に描く。
function glove(c:Brush,x:number,y:number) {
  rect(c,ink,x-4,y-3,8,7);
  rect(c,'#8a4a30',x-3,y-2,6,5);
  rect(c,'#f8ba73',x-3,y-2,5,2);
  rect(c,'#c06c3b',x-2,y,4,2);
}
export function fishing(c:Brush,t:number,working:boolean) {
  for(let i=0;i<56;i++) {
    const x=(i*77+Math.floor(t*14))%340-354;
    rect(c,i%3?'#c7f8e599':'#68c9de',x,83+i*31%105,2+i%11,1);
  }
  const x=13+Math.round(10*Math.sin(t*1.8));
  shape(c,'#104c65',x-5,116,x,113,x+5,116,x+8,114,x+8,119,x+4,117,x,118);
  rect(c,'#6db9bc',x-2,115,1,1);
  if(!working) return;
  const pull=Math.max(0,Math.sin(t*2.1)-.68)*28;
  const y=Math.round(100+Math.sin(t*5)*1.6-pull*.6);
  line(c,'#f8f5d4',1,12,49-pull,14,y);
  for(const [color,size] of [[ink,4],['#edb768',2]] as const)
    line(c,color,size,56,94,31,58-pull,22,49-pull,12,48-pull);
  glove(c,50,87);
  rect(c,'#fff9d3',12,y-5,4,6); rect(c,'#eb4730',11,y-3,6,3);
  const wave=4+Math.round(t*8)%7;
  rect(c,'#d2fff4',14-wave,y+2,4,1);rect(c,'#d2fff4',11+wave,y+2,4,1);
}

export function kitchen(c:Brush,t:number) {
  for(let i=0;i<7;i++) {
    const x=143+i*4, h=5+Math.round(3*Math.sin(t*13+i));
    rect(c,'#f9571d',x,87-h,4,h);rect(c,'#ffd750',x,89-h,2,h);
  }
  wood(c,139,90,34,4);
  rect(c,'#f96e2b',143,87,25,3);
  rect(c,'#ffe877',147,87,18,2);
  shape(c,ink,138,64,173,64,170,78,165,83,146,83,141,77);
  shape(c,'#4c4053',140,68,169,68,166,76,162,80,149,80,144,76);
  rect(c,'#bba3a2',144,70,3,5);
  rect(c,ink,135,62,41,7);
  rect(c,'#de9559',137,63,37,2);
  rect(c,'#f3b342',141,64,28,3);
  const stir=Math.sin(t*3);
  line(c,'#4f2e25',5,136+stir*2,53,155+stir*7,66);
  line(c,'#d89b61',2,136+stir*2,52,155+stir*7,65);
  glove(c,139+stir*2,56);
  for(let i=0;i<4;i++) {
    const rise=(t*19+i*7)%28;
    rect(c,rise<15?'#fff6d0bb':'#fff6d066',154+i*4+Math.sin(i+t*5)*2,61-rise,3+i%2,3);
  }
}
function hammer(c:Brush,x:number,y:number,length:number,phase:number,pick:boolean) {
  const strike=Math.min(1,phase*1.5),a=-1.13+1.51*(phase<.67?strike*strike:(1-phase)*3);
  c.save();c.translate(x,y);c.rotate(a);
  wood(c,-6,-2,length+9,4);
  c.translate(length,0);
  if(pick) {
    shape(c,ink,-10,-17,1,-12,5,-4,5,5,1,12,-10,17,-2,4,-2,-4);
    shape(c,'#cbe0ed',-7,-14,2,-8,4,3,-1,10,-6,13,0,3,-1,-5);
  } else {
    rect(c,ink,-5,-9,11,18);rect(c,'#8793af',-4,-8,9,14);rect(c,'#d6e6f6',-4,3,9,3);
  }
  c.restore();
  glove(c,x,y);
  if(phase>.62 && phase<.92) sparks(c,x+length-5,y+length*.38+4,(phase-.62)/.3);
}
export function workbench(c:Brush,t:number,gem:string) {
  for(const x of [232,263]) wood(c,x,71,6,19);
  wood(c,232,80,36,4);
  wood(c,228,65,44,9);
  rect(c,ink,236,62,24,4);
  crystal(c,248,61,9,gem);
  crystal(c,265,64,6,'#f286ad');
  hammer(c,231,54,18,t%1,false);
}
export function mining(c:Brush,t:number,working:boolean) {
  shape(c,ink,333,117,343,99,365,94,382,104,384,119);
  shape(c,'#71607c',336,115,344,100,364,96,381,105,377,116);
  shape(c,'#bd9d86',343,104,346,100,364,96,360,103,347,108);
  crystal(c,365,109,15,'#90e4ff');
  if(working) hammer(c,325,89,31,t%1,true);
}

function watering(c:Brush,t:number) {
  const pour=Math.max(0,Math.sin(t*2));
  c.save();
  c.translate(18,-20);c.rotate(pour*.45);
  rect(c,ink,-4,-6,20,16);
  rect(c,'#6694a3',-3,-5,18,13);
  rect(c,'#cae9de',-3,-5,18,2);
  line(c,ink,6,13,5,29,-7);
  line(c,'#87c6ca',3,13,5,29,-7);
  rect(c,'#c1e0c8',27,-12,5,9);
  if(pour>.3) for(let i=0;i<9;i++) {
    const p=(i/9+t*2)%1;
    rect(c,'#9bffff',31+p*12,-8+23*p*p+i%3,1,3);
  }
  c.restore();
  glove(c,15,-22);
}

/** 道具と手の位置は各作業のスプライト座標で合わせる。 */
export function drawTools(c:Brush,key:Station,time:number,working:boolean,gem:string) {
  c.save();
  switch(key) {
    case 'fishing':c.translate(-62,-113);fishing(c,time,working);break;
    case 'mining':c.translate(-306,-113);mining(c,time,working);break;
    case 'cooking':c.translate(-123,-81);kitchen(c,time);break;
    case 'cutting':c.translate(-214,-81);workbench(c,time,gem);break;
    case 'farming':if(working) watering(c,time);break;
  }
  c.restore();
}
