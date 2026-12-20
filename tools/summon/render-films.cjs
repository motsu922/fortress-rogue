/**
 * 旧版（524）の召喚動画の素材を手元で作る。アプリの実行・ビルド時には不要。
 * Node + @napi-rs/canvas と libx264 対応の ffmpeg（環境変数 FFMPEG でも指定可）。
 * リポジトリのルートから node tools/summon/render-films.cjs [r|sr|ssr]
 * 既存の背景に、透視投影した結晶・天球儀・星の軌道・羽根を重ねる。文字・当選者・音はアプリ側。
 */
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const width = 1024, height = 576, fps = 30;
const films = {
  r:   { scene: 'ev_starspring', x: 866, y: 323, frames: 93,  tone: '#258bff', light: '#66eeff', dark: '#182b8f' },
  sr:  { scene: 'ev_relic_altar', x: 640, y: 266, frames: 108, tone: '#ab34ff', light: '#ff98fa', dark: '#46149a' },
  ssr: { scene: 'ev_ending2', x: 1006, y: 154, frames: 126, tone: '#ff8620', light: '#ffe897', dark: '#b53409' },
};
const canvas = createCanvas(width, height), c = canvas.getContext('2d');
const TAU = Math.PI * 2;
const { sin, cos, pow } = Math;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => (x = clamp(x), x*x*(3-2*x));
const ramp = (t,a,b) => smooth((t-a)/(b-a));
const bell = (t,m,w) => Math.exp(-(((t-m)/w)**2));
const positions = Array.from({length: 330}, (_,i) => {
  const noise = k => Math.abs((sin(i*68.39 + k*77.1) * 7870.17) % 1);
  return [noise(1),noise(2),noise(3),noise(4),noise(5)];
});

function stroke(points, color, w=1, fill=false) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i=1; i<points.length; i++) c.lineTo(...points[i]);
  if (fill) { c.fillStyle=color; c.fill(); }
  else { c.strokeStyle=color; c.lineWidth=w; c.stroke(); }
}
function wash(color, alpha=1) {
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.fillStyle=color;
  c.fillRect(-640,-360,1280,720);
  c.restore();
}
const sprites = new Map();
function bloom(x,y,rx,ry,color,alpha=1) {
  if (rx < 0.1 || ry < 0.1 || alpha < 0.003) return;
  if (!sprites.has(color)) {
    const cv = createCanvas(256,256), ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(128,128,0,128,128,128);
    for (const [p,a] of [[0,'ff'],[0.18,'ae'],[0.45,'4a'],[0.76,'0e'],[1,'00']]) g.addColorStop(p,color+a);
    ctx.fillStyle=g;
    ctx.fillRect(0,0,256,256);
    sprites.set(color,cv);
  }
  const prev = c.globalAlpha;
  c.globalAlpha = prev*clamp(alpha);
  c.drawImage(sprites.get(color), x-rx,y-ry,2*rx,2*ry);
  c.globalAlpha=prev;
}
function spark(x,y,r,color,alpha=1) {
  if (r<0.3) return;
  bloom(x,y,r*1.7,r*1.7,color,alpha*0.58);
  const prev = c.globalAlpha;
  c.globalAlpha *= clamp(alpha);
  stroke([[x-r,y],[x-r*.12,y-.13*r],[x,y-r*1.35],[x+.13*r,y-r*.12],[x+r,y],[x+.13*r,y+.12*r],[x,y+r*1.35],[x-.13*r,y+.12*r]],'#fffcf3',0,true);
  c.globalAlpha = prev;
}
// 3次元の点を回し、奥行きに応じて縮小。正のzが手前。
function rotate(x,y,z,ax,ay,az) {
  const X=x*cos(ay)+z*sin(ay), Z=z*cos(ay)-x*sin(ay);
  const Y=y*cos(ax)-Z*sin(ax);
  return [X*cos(az)-Y*sin(az), X*sin(az)+Y*cos(az), Z*cos(ax)+y*sin(ax)];
}
function project([x,y,z]) {
  const k=1200/(1200-z);
  return [k*x,k*y];
}
// 天球儀。奥半分を先、手前半分を結晶の後に描く。
function orbit(r, tilt, roll, angle, color, front, ornate) {
  const point = (a,radius) => rotate(radius*cos(a),radius*sin(a),0,tilt,0,roll);
  const path = (a,radius) => project(point(a,radius));
  const start=front ? 0 : Math.PI;
  for (const off of ornate ? [0,5,25] : [0,4]) {
    const arc = Array.from({length:101},(_,i)=>path(start+Math.PI*i/100,r+off));
    stroke(arc, color+'35',6);
    stroke(arc, off ? color+'ab' : '#fffde7', off ? 1.1 : 1.9);
  }
  for (let i=0;i<96;i++) {
    const a=angle+TAU*i/96;
    if ((point(a,r)[2]>0)!==front) continue;
    if (ornate) stroke([path(a,r+8),path(a,r+(i%4===0?21:13))],color,1.6);
    if (i%8) continue;
    stroke([path(a,r-9),path(a-0.034,r+1),path(a,r+15),path(a+0.034,r+1),path(a,r-9)],'#fff6c9',1.5);
    if (i%24===0) spark(...path(a,r),14,color);
    if (ornate) {
      const b=a+TAU/24;
      stroke([path(b-.07,r+12),path(b,r+44),path(b+.07,r+12)],color,2);
      stroke([path(b-.02,r+30),path(b,r+55),path(b+.02,r+30),path(b,r+24)],'#fffada',1,true);
    }
  }
}
// 回転する両錐の宝石。帯を少しずつねじって三角形を作り、奥から順に面を描く。
function jewel(t, f) {
  const rings=[[0,-150],[55,-72],[78,0],[55,72],[0,150]];
  const vertex=(i,j)=>{
    const [r,y]=rings[i], a=j*TAU/8+(i%2)*TAU/16;
    return rotate(r*cos(a),y,r*sin(a),0.13*cos(t*4),t*3.6,0.1*sin(t*4));
  };
  const faces=[];
  for(let i=0;i<4;i++) for(let j=0;j<8;j++) {
    const a=vertex(i,j), b=vertex(i,j+1), d=vertex(i+1,j), e=vertex(i+1,j+1);
    if (i!==0) faces.push([a,b,i%2?e:d]);
    if (i!==3) faces.push([d,e,i%2?a:b]);
  }
  const depth=tri=>tri.reduce((sum,v)=>sum+v[2],0);
  faces.sort((a,b)=>depth(a)-depth(b));
  c.save();
  c.globalCompositeOperation='source-over';
  for (const tri of faces) {
    const [a,b,d]=tri.map(project);
    const cross=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);
    if (Math.abs(cross)<0.1) continue;
    const gradient=c.createLinearGradient(...a,...d);
    const light=sin(0.026*(a[0]+b[0]+d[0])+t*2+a[1]*0.045);
    gradient.addColorStop(0,light>0.64?'#fffde8':light<0?f.dark:f.light);
    gradient.addColorStop(.6,light>0.31?f.light:f.tone);
    gradient.addColorStop(1,light<-.24?'#efffff':f.dark);
    stroke([a,b,d],gradient,0,true);
    stroke([a,b,d,a],'#fffdeb9b',1.3);
  }
  c.restore();
  bloom(0,0,68,145,f.light,.4);
  spark(-22, -51,24+9*sin(t*13),f.light);
  spark(17,63,14+7*cos(t*15),f.light);
}
function stream(point, time, length, tone, w) {
  const curve=Array.from({length:54},(_,i)=>point(time-length*(1-i/53)));
  for (let i=1;i<curve.length;i++) {
    const t=i/53;
    stroke([curve[i-1],curve[i]],tone+'42',w*2*t);
    stroke([curve[i-1],curve[i]],t>.6?'#fffcec':tone,w*t*.4);
  }
  const [x,y]=point(time);
  bloom(x,y,w*5,w*5,tone,.88);
  spark(x,y,w*1.6,'#fffbea');
}
function wings(t, open) {
  for(const sign of [-1,1]) {
    c.save();
    c.scale(sign,1);
    c.globalAlpha *= .47 * (.14 + .86*open);
    c.rotate((1-open)*.85+.047*sin(t*6));
    for(let row=0;row<3;row++) for(let i=0;i<12;i++) {
      const u=i/11, l=(1-row*.18)*(1-u*.43);
      const x=490*l, y=(-255+510*u-54*row)*l;
      const rootY=20+u*48;
      const shade=c.createLinearGradient(70,rootY,x,y);
      shade.addColorStop(0,'#ffc33e04');
      shade.addColorStop(.37,'#ff912757');
      shade.addColorStop(.95,'#fff3aece');
      c.beginPath();
      c.moveTo(60,rootY);
      c.bezierCurveTo(144,-86+u*126, x*.72, y+158*l, x,y);
      c.bezierCurveTo(x*.7,y+212*l, 154,-28+u*130, 60,rootY);
      c.fillStyle=shade; c.fill();
      c.strokeStyle='#ffe6919c'; c.lineWidth=1.6; c.stroke();
      if (!row && i%3===0) spark(x,y,10+6*sin(t*9+i),'#ffdf63');
    }
    c.restore();
  }
}

function frame(key,f,landscape,temple,t) {
  const gold=key==='ssr', twin=key==='sr';
  const rush=ramp(t,.28,.445), inside=ramp(t,.37,.45);
  const charge=ramp(t,.74,.87), burst=ramp(t,.875,.965);
  const sec=t*f.frames/fps;
  c.save();
  c.scale(width/1280,width/1280);
  c.translate(640,360);
  c.lineJoin=c.lineCap='round';
  if (inside<1) {
    const zoom=1.03+t*.39+1.33*rush*rush;
    const ox=(640-f.x)*(zoom-1+t*.1+rush*.95), oy=(360-f.y)*(zoom-1+t*.1+rush*.95);
    c.drawImage(landscape, ox-640*zoom,oy-360*zoom,1280*zoom,720*zoom);
    wash('#040724',.32-rush*.15);
    c.save();
    c.translate((f.x-640)*zoom+ox,(f.y-360)*zoom+oy);
    c.globalCompositeOperation='lighter';
    const p=clamp(t/.383);
    if (twin) {
      for(const sign of [-1,1]) {
        const motion=q=>[sign*(1-q)*(450*cos(q*7.4)+75),sign*160*sin(q*7.4)*(1-q)+120*(1-q)];
        stream(motion,p,.26,sign>0?'#ff70d3':'#349cff',15);
      }
    } else if (gold) {
      for(let i=0;i<6;i++) {
        const a=TAU*i/6;
        const motion=q=>[620*(1-q)*cos(a+q*1.65),460*(1-q)*sin(a+q*1.65)];
        stream(motion,p,.21,i%2?'#fead2a':'#ffee93',9);
      }
      orbit(90+144*rush,.2,0,sec*.55,'#ffa827',true,true);
      orbit(90+144*rush,.2,0,sec*.55,'#ffa827',false,true);
    } else {
      const motion=q=>[930*(q-1),-420*(1-q)+115*sin(q*3.14)];
      stream(motion,p,.38,f.light,15);
    }
    bloom(0,0,65+450*rush,55+400*rush,f.tone,.68);
    spark(0,0,10+50*rush,f.light);
    c.restore();
  }
  if (inside>0) {
    c.save();
    c.globalAlpha=inside;
    const zoom=1+.16*(1-t)+.19*burst;
    c.drawImage(temple,-640*zoom,-360*zoom,1280*zoom,720*zoom);
    wash('#070520',.37);
    c.restore();
  }
  const vignette=c.createRadialGradient(0,-50,130,0,0,745);
  vignette.addColorStop(0,'#02011c00');
  vignette.addColorStop(1,'#01021ab9');
  wash(vignette);
  c.globalCompositeOperation='lighter';
  // カメラに向かって抜ける星屑。速さは奥行きとともに変わる。
  for (const [u,v,z,k,h] of positions) {
    const a=u*TAU;
    const speed=1+t*.13+1.6*rush+1.4*burst;
    const r=90+720*((v*speed+z*.12*t)%1);
    const x=cos(a)*r,y=sin(a)*r*.72-90*z*t;
    const s=.6+pow(k,6)*6;
    const alpha=(.44+.38*cos(h*21+sec*3))*(1-burst);
    if (s>2.2) spark(x,y,s,f.light,alpha);
    else bloom(x,y,3,3,f.light,alpha);
  }
  if (inside>0) {
    c.save();
    c.translate(0,-26-12*sin(t*15));
    c.globalAlpha=inside*(1-burst);
    const grow=ramp(t,.38,.66);
    const size=.2+.8*grow-.1*charge+.9*burst;
    c.scale(size,size);
    bloom(0,0,395,290,f.tone,.45);
    if (gold) wings(sec,ramp(t,.53,.75));
    if (twin) {
      for (const dir of [-1,1]) {
        const ribbon=q=>[300*sin(q+Math.PI*dir*.5),124*cos(q+Math.PI*dir*.5)*sin(q*1.3)];
        stream(ribbon,sec*4.6,2.4,dir>0?'#ff58c6':'#478bff',9);
      }
    }
    const globe=(front)=>{
      orbit(178,.28+.35*sin(sec*1.2),0,sec*.71,f.light,front,true);
      orbit(218,1.24+.26*sin(sec*2.3),.39+sec*.25,sec*1.5,f.light,front,false);
      if (twin||gold) orbit(239,1.37,-sec*.33,-sec*1.2,twin?'#6ee0ff':f.light,front,false);
    };
    globe(false);
    jewel(sec+charge*.6,f);
    globe(true);
    bloom(0,0,65+150*charge,55+180*charge,f.light,.25+charge*.43);
    c.restore();
    // 集まった光を星の破片として放つ。
    for (const [u,v,z,k] of positions.slice(0,gold?154:94)) {
      const q=clamp((t-.82-v*.08)*7.5);
      const radius=35+(.86+z*.32)*760*q;
      const a=u*TAU;
      const r=radius-42*k-70*q;
      c.globalAlpha=sin(Math.PI*q)*.82;
      stroke([[r*cos(a),r*sin(a)-26],[radius*cos(a),radius*sin(a)-26]],f.light,1+3*z);
    }
    c.globalAlpha=1;
  }
  const flash=bell(t,.407,.042)+bell(t,.951,.038);
  bloom(0,-22,850,24,f.light,flash+charge*.42);
  bloom(0,-22,275,570,f.tone,flash*.7);
  c.globalCompositeOperation='source-over';
  wash('#fffbe8',flash*.76);
  c.restore();
}

async function render(key) {
  const f=films[key];
  const [land,temple]=await Promise.all([loadImage('public/story/'+f.scene+'.webp'),loadImage('public/summon/bg_'+key+'.webp')]);
  const encoder=spawn(process.env.FFMPEG || 'ffmpeg',[
    '-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',width+'x'+height,'-r',String(fps),'-i','pipe:0',
    '-an','-vcodec','libx264','-threads','3','-preset','fast','-crf','20','-pix_fmt','yuv420p','-profile:v','main',
    '-movflags','+faststart','tools/summon/films/astral_'+key+'.mp4',
  ],{stdio:['pipe','inherit','inherit']});
  const finished=once(encoder,'close');
  for(let i=0;i<f.frames;i++) {
    frame(key,f,land,temple,i/(f.frames-1));
    if(!encoder.stdin.write(canvas.data())) await once(encoder.stdin,'drain');
  }
  encoder.stdin.end();
  const [code]=await finished;
  if(code!==0) throw Error('ffmpeg exit '+code);
  console.log(key, f.frames+' frames');
}
async function main() {
  for(const key of process.argv[2] ? [process.argv[2]] : Object.keys(films)) await render(key);
}
module.exports={ c, canvas, positions, orbit, wings, spark, stroke, bloom, stream, ramp, clamp, TAU };
if (require.main === module) main().catch(error=>{console.error(error);process.exitCode=1});
