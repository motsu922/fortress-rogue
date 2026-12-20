/** node tools/summon/render-battle.cjs（render-films.cjs と同じ描画環境）。 */
const { createCanvas } = require('@napi-rs/canvas');
const fs = require('node:fs');
const { c, canvas, positions, orbit, wings, spark, stroke, bloom, stream, ramp, clamp, TAU } = require('./render-films.cjs');
const { cos, sin } = Math;

// ふくらむ火球の切り口を複数の周波数の乱流で崩す。芯から白、黄、橙、赤、煙の順に冷える。
function fire(t) {
  const s = 272;
  const cv = createCanvas(s,s), ctx = cv.getContext('2d');
  const pixels = ctx.createImageData(s,s), out=pixels.data;
  const radius=.26+.45*(1-(1-t)**4);
  for (let y=0;y<s;y++) for (let x=0;x<s;x++) {
    const u=(x*2/s-1)/radius,v=(y*2/s-1+.24*t*t)/radius;
    const d=Math.hypot(u,v);
    if(d>1.3) continue;
    const phi=Math.atan2(v,u);
    const flow=sin(u*8-2*t)*sin(9*v+8*t)+.46*sin(21*u+9*v-6*t)*cos(24*v+5*t)+.27*sin(37*u-19*v)*sin(43*v+7*t);
    const heat=1.32-d+.22*flow+.11*sin(9*phi+t*5)+.06*cos(17*phi)-.64*t;
    const idx=(y*s+x)*4;
    out[idx]=255*clamp(heat*4.8);
    out[idx+1]=24+231*clamp(heat*2.4-.32);
    out[idx+2]=42+213*clamp(heat*2.7-1.1);
    out[idx+3]=255*clamp(heat*8)*(1-ramp(t,.48,1));
  }
  ctx.putImageData(pixels,0,0);
  c.drawImage(cv,-360,-360,720,720);
  bloom(0,-34,320,320,'#ff6a12',.95*(1-t));
  bloom(0,-30,134,166,'#fffbd2',1-ramp(t,.13,.49));
  c.globalCompositeOperation='lighter';
  for(const [u,v,z,k] of positions.slice(0,92)) {
    const a=u*TAU, reach=100+z*220, q=1-(1-t)**(2+v);
    const r=reach*q, h=-100*t+124*t*t;
    const p=[r*cos(a),r*sin(a)+h];
    const tail=r*(.36+.64*q);
    c.globalAlpha=(1-ramp(t,.48,.98))*(.42+k*.58);
    stroke([[tail*cos(a),tail*sin(a)+h],p],v>.5?'#ffe088':'#ff8427',4+6*v);
    bloom(...p,9+8*v,9+8*v,'#ff8010');
  }
}

function shockwave(t) {
  c.globalCompositeOperation='lighter';
  for(const pulse of [0,1]) {
    const q=clamp((t-.13*pulse)/(1-.13*pulse));
    if (!q) continue;
    const wave=32+269*(1-(1-q)**2.45)*(pulse ? .82 : 1);
    const tone=pulse?'#ffd49b':'#eeeaff';
    c.globalAlpha=(1-ramp(q,.26,1))*(pulse ? .88 : 1);
    bloom(0,0,wave*1.18,wave*1.18,'#ffc973',.28*(1-q));
    for(let i=0;i<14;i++) {
      const a=i*TAU/14+.23*sin(i*19)+q*.6;
      const arc=Array.from({length:36},(_,j)=>{
        const angle=a+j*.016, r=wave+sin(angle*22+q*6)*5+cos(angle*41+4*q)*3+sin(angle*9+q*1.6)*11;
        return [r*cos(angle),r*sin(angle)];
      });
      stroke(arc,tone+'61',22*(1-q)+5);
      stroke(arc,'#fffbea',5+7*(1-q));
      stroke(arc.slice(2,24).map(([x,y])=>[x*.93,y*.93]),tone,3);
    }
    c.strokeStyle='#fff6c0'; c.lineWidth=2+4*(1-q);
    c.beginPath(); c.arc(0,0,wave+28,0,TAU); c.stroke();
    for(const [a,z,v] of positions.slice(0,70)) {
      const r=wave*(.88+.19*z), X=cos(a*TAU),Y=sin(a*TAU);
      const end=r+64*v*(1-q);
      stroke([[X*r,Y*r],[X*end,Y*end]],tone,2+5*z);
      if (v>.77) spark(X*end,Y*end,8+15*v,tone,.8);
    }
  }
  c.globalAlpha=1;
  bloom(0,0,362,27,'#fff7c9',1-ramp(t,0,.38));
}

function portal(t) {
  const grow=.36+.62*(1-(1-t)**4);
  c.scale(grow,grow);
  c.globalAlpha=1-ramp(t,.36,1);
  c.globalCompositeOperation='lighter';
  for (const face of [false,true]) {
    orbit(245,.99,Math.PI/2,2*t,'#f5faff',face,true);
    orbit(191,1.22,Math.PI/2,-2*t,'#aceaff',face,false);
  }
  bloom(0,0,150,290,'#bddeff',.85-.7*t);
  spark(0,0,116*(1-t),'#ffffff');
  for(const [a,z,v] of positions.slice(0,56)) {
    const x=-72+380*t*z,y=sin(a*TAU)*v*225;
    stroke([[x,y],[x+138*(1-t),y*.86]],'#ffffe7ab',4);
  }
}

function starfall(t) {
  c.globalAlpha=1-ramp(t,.57,1);
  c.globalCompositeOperation='lighter';
  const r=1-(1-t)**3;
  const size=.45+.55*r;
  c.scale(size,size);
  for (const side of [false,true]) orbit(222,.46,.52,t*2.7,'#bddbff',side,true);
  for (let i=0;i<8;i++) {
    const a=i*TAU/8+t*.78, d=85+216*r, w=i%2===0?32:20;
    c.save();
    c.rotate(a);
    stroke([[d,0],[d*.56,-w],[56,0],[d*.56,w]],'#d3edffb0',1,true);
    stroke([[d,0],[d*.56,w],[56,0]],'#ffffff',1,true);
    spark(d,0,w,'#cbebff');
    c.restore();
  }
  for(const a of [0,Math.PI]) stream(q=>[258*cos(a+q),229*sin(a+q)],t*4,1.85,'#e7faff',14);
  bloom(0,0,189,189,'#ddf5ff',.88);
}
function grace(t) {
  c.scale(.68,.68);
  c.globalAlpha=1-ramp(t,.61,1);
  c.globalCompositeOperation='lighter';
  wings(t,ramp(t,0,.49));
  for (const half of [false,true]) orbit(162,.27,.1,1.4*t,'#ffdb83',half,true);
  bloom(0,0,250,290,'#ffb63e',.5);
  spark(0,0,172*(1-t),'#ffe490');
  for(const [a,z,v] of positions.slice(0,36)) {
    spark(780*(a-.5),180-430*t*v,14+12*z,'#ffecab',.76);
  }
}
function comet(t) {
  c.globalCompositeOperation='lighter';
  for(const phase of [0, Math.PI]){
    const curve = q=>[-324+q*606, sin(phase+q*10+TAU*t)*48*(1-q)];
    stream(curve,1,1,'#bdffff',26);
  }
  bloom(105,0,214,47,'#d7eaff',.8);
  for(const [a,z,v] of positions.slice(0,30)) {
    const u=(a+t)%1;
    spark(245-510*u,(z-.5)*124*u,7+12*v,'#ffffff',1-u);
  }
}

// 12コマ×5種＋飛翔用の4コマ。高画質と低負荷用は同じ位置に格納する。
for(const side of [176,96]) {
  const sheet=createCanvas(side*8,side*8),ctx=sheet.getContext('2d');
  ctx.imageSmoothingQuality='high';
  for (let i=0;i<64;i++) {
    c.save();
    c.clearRect(0,0,1024,576);
    c.translate(512,288);
    c.scale(.765,.765);
    c.lineCap=c.lineJoin='round';
    const action=[portal,shockwave,fire,starfall,grace,comet][Math.floor(i/12)];
    action(i<60?(i%12+.62)/12:(i-60)/4);
    c.restore();
    ctx.drawImage(canvas,224,0,576,576,(i%8)*side,Math.floor(i/8)*side,side,side);
  }
  fs.writeFileSync('public/fields/astral_'+side+'.webp',sheet.toBuffer('image/webp',93));
}

// 見出しは日本語フォントを使うためゲーム側で描画。ここでは透過の紋章だけ作る。
function emblem(victory) {
  const cv=createCanvas(1120,360), g=cv.getContext('2d');
  g.translate(560,180);
  const grad=(x,y,u,v,stops)=>{
    const ramp=g.createLinearGradient(x,y,u,v);
    stops.forEach((color,i)=>ramp.addColorStop(i/(stops.length-1),color));
    return ramp;
  };
  const gold=grad(0,-155,0,135,['#fff6b0','#ffd354','#ab5826','#fff2b2','#de8826','#78332b','#fffcc1']);
  const plate=(points,fill,edge='#261428',w=2)=>{
    g.beginPath();
    for(const p of points) g.lineTo(...p);
    g.closePath();g.fillStyle=fill;g.fill();
    if(w>0) {g.strokeStyle=edge;g.lineWidth=w;g.stroke();}
  };
  const gem=(x,y,r,tone)=>{
    plate([[x,y-r],[x+.68*r,y],[x,y+r],[x-.68*r,y]],tone,'#ffdc76',3);
    plate([[x,y-r*.8],[x+.48*r,y],[x,y+r*.55]],'#fff7a588',null,0);
    plate([[x-r*.34,y],[x,y-.65*r],[x+r*.29,y]],'#fffccc',null,0);
  };
  for (const side of [-1,1]) {
    g.save();
    g.scale(side,1);
    const tone=victory?'#da8d24':side<0?'#2ac8ff':'#ff524e';
    // 金の縁から羽を1枚ずつ広げる
    for (let row=0;row<2;row++) for (let i=0;i<8;i++) {
      const q=i/7, k=1-row*.17;
      const x=(victory?540:490)*k-(victory?200:106)*q;
      const y=(victory?-133:-56)+q*(victory?246:137)-row*19;
      const path=[[165,24],[x*.74,y*.62+23],[x,y],[x-27,y+30],[x-92,y+52],[197,73]];
      plate(path,grad(187,58,x,y,['#422437',tone,'#fffcca']),'#59283b',4);
      plate([[176,36],[x*.74,y*.62+24],[x-4,y+3],[x-40,y+19]],'#fff9d4',null,0);
      plate([[208,42],[x-40,y+23],[x-76,y+37]],'#fff1a655',null,0);
    }
    if (victory) {
      for(let i=0;i<10;i++) {
        const a=-.68+i*.14;
        g.save(); g.translate(243*cos(a)+50,128*sin(a));g.rotate(.32+a*.7);
        plate([[0,0],[4,-14],[33,-31],[28,-12],[19,-2]],gold,'#6a2c18',1.4);
        g.restore();
      }
    }
    g.restore();
  }
  // 王冠 / 交差した剣
  if(victory){
    plate([[-72,-61],[-98,-134],[-46,-108],[0,-163],[46,-108],[98,-134],[72,-61]],gold,'#40201e',5);
    plate([[-65,-69],[-78,-109],[-40,-91],[0,-143],[40,-91],[78,-109],[65,-69]],'#ae302d','#ffe592',3);
    gem(0,-101,32,'#ff1a34');
    for(const sign of [-1,1]) gem(57*sign,-86,13,'#31e2ff');
  } else {
    for(const sign of [-1,1]){
      g.save();g.rotate(sign*.76);
      plate([[-16,-159],[0,-191],[16,-159],[12,99],[-12,99]],'#e2f5ff','#603d42',5);
      plate([[0,-185],[14,-156],[11,86],[0,99]],'#7292bd',null,0);
      plate([[-10,85],[10,85],[10,148],[0,161],[-10,148]],'#7b3337','#ffdb91',4);
      plate([[-55,102],[-42,79],[0,90],[42,79],[55,102],[0,113]],gold);
      gem(0,103,18,sign<0?'#27a3ff':'#f9344f');
      g.restore();
    }
  }
  const rim=[[-345,0],[-286,-40],[-261,-65],[-89,-65],[0,-84],[89,-65],[261,-65],[286,-40],[345,0],[286,40],[261,65],[89,65],[0,84],[-89,65],[-261,65],[-286,40]];
  plate(rim,gold,'#271327',6);
  const scaled=(sx,sy)=>rim.map(([x,y])=>[x*sx,y*sy]);
  const fill=victory?grad(0,-65,0,65,['#521a39','#b03339','#691534','#391234']):grad(-280,0,280,0,['#167ac4','#171634','#141327','#301128','#ce3238']);
  plate(scaled(.956,.89),fill,'#ffed8b',3);
  plate(scaled(.909,.79),'#120c330f','#ffd88099',1);
  for(const sign of [-1,1]) gem(sign*263,0,26,victory?'#ff6730':sign<0?'#2fc9ff':'#dc2843');
  gem(0,81,17,'#e54e2a');
  fs.writeFileSync('public/fields/banner_'+(victory?'victory':'clash')+'.webp',cv.toBuffer('image/webp',96));
}
emblem(true);
emblem(false);
