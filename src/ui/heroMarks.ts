import type Phaser from 'phaser';
import type { TankId } from '../data/tanks';

// 代表技の図案、光源色、ハイライト、和音の基音。座標は発動者の足元を基準にする。
export const HERO_MARKS = {
  guardian: ['aegis', 0x349bff, 0xffe491, 147],
  storm: ['fan', 0x15d592, 0xeaff96, 392],
  vulcan: ['meteor', 0xfb462d, 0xffd35f, 110],
  phantom: ['veil', 0x7260eb, 0xc5fcff, 165],
  medic: ['cross', 0xffb938, 0xfffae0, 523],
  gambler: ['dice', 0xfe5175, 0xffef83, 370],
  porter: ['launch', 0xff943e, 0xffedac, 196],
  clock_tinker: ['windup', 0xe28c39, 0x87ffff, 247],
  vulcan_titan: ['flask', 0x28cfea, 0xd5ff8f, 330],
  phantom_mirage: ['duel', 0xf54560, 0xffcd77, 185],
  crimson_sword: ['cleave', 0xff3022, 0xffae40, 110],
  dragonblood: ['scales', 0xeb5727, 0xffe16b, 98],
  elf_archer: ['vines', 0x47c55e, 0xdfff7e, 440],
  shadow_hunter: ['bind', 0xa835eb, 0xe7c6ff, 165],
  frost_witch: ['snow', 0x27bbff, 0xf1ffff, 587],
  smoke_alchemist: ['venom', 0x873ce2, 0xabff53, 123],
  anemone: ['doll', 0xff68af, 0xffeda4, 494],
  iron_gunner: ['auger', 0x23aaff, 0xffd073, 123],
  cat_blades: ['paws', 0xff397e, 0xffe492, 440],
  sakura_miko: ['petals', 0xff629c, 0xffe5de, 554],
  twilight_priest: ['bell', 0x9162ff, 0xffdc83, 294],
  powder_alchemist: ['fuse', 0xff4b12, 0xffe868, 131],
  quick_gunner: ['flash', 0x6ee7ff, 0xffffff, 659],
  magnet_tinker: ['poles', 0xec3161, 0x57eeff, 196],
  drax_hunter: ['net', 0x24bab0, 0xffbf60, 147],
  baldo: ['gate', 0xde9635, 0xfff3a5, 110],
} as const;

export function heroMark(id: TankId) {
  return HERO_MARKS[id as keyof typeof HERO_MARKS] as (typeof HERO_MARKS)[keyof typeof HERO_MARKS] | undefined;
}

type G = Phaser.GameObjects.Graphics;
const { sin, cos, PI } = Math;
const tau = 2 * PI;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// 1発動につき Graphics は1個。各フレームで画像やパーティクルのオブジェクトを作らない。
export function drawHeroMark(g: G, mark: NonNullable<ReturnType<typeof heroMark>>, t: number, beat: number) {
  const [kind, c, h] = mark;
  const rise = 1 - (1 - clamp(t / beat)) ** 3;
  const p = clamp((t - beat) / (1 - beat));
  const fly = 1 - (1 - p) ** 2;
  const flash = Math.max(0, 1 - Math.abs(t - beat) * 7);
  const shade = 0x120e2d;
  g.clear().setAlpha(clamp(t * 12) * (1 - clamp((t - .62) / .38)));
  function line(x: number, y: number, u: number, v: number, w = 3, color: number = h, a = 1) {
    g.lineStyle(w, color, a).lineBetween(x, y, u, v);
  }
  function ray(x: number, y: number, a: number, len: number, w: number, color: number = c) {
    const u = cos(a), v = sin(a);
    g.fillStyle(color).fillTriangle(x - w*v, y + w*u, x + w*v, y - w*u, x + len*u, y + len*v);
    g.fillStyle(h).fillTriangle(x, y, x + w*v*.6, y - w*u*.6, x + len*u, y + len*v);
  }
  function ring(x: number, y: number, r: number, w = 3, color: number = h, a = 1) {
    g.lineStyle(w, color, a).strokeCircle(x, y, r);
  }
  function disk(x: number, y: number, r: number, color: number, a = 1) {
    g.fillStyle(color, a).fillCircle(x, y, r);
  }
  function radial(count: number, angle: number, draw: (u:number,v:number,a:number,i:number)=>void) {
    for (let i=0; i<count; i++) {
      const a = angle + tau*i/count;
      draw(cos(a), sin(a), a, i);
    }
  }
  function wheel(x:number, y:number, r:number, a:number) {
    ring(x,y,r,8,c);
    ring(x,y,r-6,2);
    radial(10,a,(u,v)=>line(x+u*(r-2), y+v*(r-2), x+u*(r+9), y+v*(r+9), 7, h));
    radial(5,a,(u,v)=>line(x,y,x+u*(r-5),y+v*(r-5),4,c));
    disk(x,y,6,h);
  }
  const y = -66 * rise - 18 * fly;
  g.lineStyle(3,c,.8).strokeEllipse(0,5,172*rise+80*fly,35*rise+18*fly);
  // 発動時の放射線と、散っていく星屑。
  radial(12,.17,(u,v,a,i)=>{
    const r = (66 + i%4*12)*rise + (60+i%3*36)*fly;
    const x = u*r, yy = y+v*r*.55;
    if (flash > 0) ray(x,yy,a,flash*(32+i%3*24),2);
    const s = 2 + 3 * (1-p);
    g.fillStyle(i%2 ? h : 0xffffff,.8).fillRect(x-s/2,yy-s/2,s,s);
  });
  switch (kind) {
    case 'aegis': {
      const x = 67*fly;
      for (const side of [-1,1]) {
        g.fillStyle(side<0 ? c : 0x284a95).fillTriangle(x,y-55,x+side*52,y-37,x,y+49);
        line(x,y-55,x+side*52,y-37,4);
        line(x+side*52,y-37,x,y+49,4);
        for(let i=0;i<3;i++) ray(x+side*39,y+i*10-26,side<0 ? PI+.3 : -.3,65-i*12,7);
      }
      line(x,y-39,x,y+24,6); line(x-24,y-15,x+24,y-15,6);
      break;
    }
    case 'fan':
      for(let i=-2;i<=2;i++){
        const a=-PI/2+i*(.14+.37*rise), u=cos(a),v=sin(a),r=40+23*rise+85*fly;
        line(u*(r-64),v*(r-64),u*r,v*r,7,c);
        line(u*(r-63),v*(r-63),u*r,v*r,2);
        ray(u*r,v*r,a,32,10);
      }
      break;
    case 'meteor': {
      const x = -126+211*fly, z = -165+142*fly;
      for(let i=-2;i<=2;i++) ray(x+i*8,z-i*8,3.8+i*.12,126-20*Math.abs(i),12);
      disk(x,z,32,c); disk(x+4,z+4,23,h); disk(x+9,z+8,13,0xffffff);
      break;
    }
    case 'veil':
      for(let i=0;i<3;i++){
        const x=(i-1)*(30+117*fly);
        disk(x,y,21,shade); g.fillStyle(shade,.9).fillTriangle(x,y-16,x-32,y+40,x+32,y+40);
        line(x-12,y-3,x-3,y,3);line(x+12,y-3,x+3,y,3);
        ray(x-12,y+14,PI+.1*i,86,6);
      }
      break;
    case 'cross':
      ring(0,y,48*rise+24*fly,4,c);
      for (const s of [-1,1]) for(let i=0;i<4;i++) ray(s*22,y+11*i,s<0?PI+.48:-.48,102-17*i,8);
      line(0,y-56,0,y+54,14);line(-33,y-16,33,y-16,14);
      break;
    case 'dice':
      for(const s of [-1,1]){
        const x=s*(38+74*fly), z=y-32*sin(PI*fly);
        g.fillStyle(c).fillRoundedRect(x-29,z-29,58,58,9);
        g.lineStyle(3,h).strokeRoundedRect(x-29,z-29,58,58,9);
        for(const col of [-1,1]) for(let j=-1;j<=1;j++) disk(x+col*14,z+j*15,5,h);
      }
      break;
    case 'launch':
      for(let i=0;i<10;i++){
        const u=(i+fly)/10;
        ray(296*u-100, -22-122*4*u*(1-u), Math.atan2(488*(2*u-1),296),28,6);
      }
      ray(196,-22,1,38,18);
      break;
    case 'windup':
      wheel(-42,y,37,t*4);wheel(26,y-24,23,-t*6);
      line(0,0,0,y,8,h);ring(-15,y,15,6);ring(15,y,15,6);
      break;
    case 'flask':
      g.fillStyle(c,.8).fillTriangle(-37,y+25,37,y+25,0,y-30);
      line(0,y-26,0,y-42,15);line(-14,y-40,14,y-40,5);
      for(let i=-1;i<=1;i++){
        const x=i*(33+86*fly),z=y-49-52*fly+21*Math.abs(i);
        disk(x,z,13,c);ring(x,z,13,2);disk(x-4,z-4,4,0xffffff);
      }
      break;
    case 'duel':
      ring(0,y,92-48*rise+16*fly,5,c);ring(0,y,35,2);
      radial(4,1.6*(1-rise),(u,v,a)=>ray(u*80,v*80,a+PI,57,8));
      ray(-173,y,0,382*rise,3,h);disk(0,y,4,0xffffff);
      break;
    case 'cleave':
      for(let i=0;i<3;i++){
        const a=PI+.24+i*.24+fly*1.8;
        g.lineStyle(11-i*3,i===1?h:c).beginPath().arc(0,20,114+i*16,a,a+2.2).strokePath();
        ray(cos(a+2.2)*(114+i*16),20+sin(a+2.2)*(114+i*16),a+3.77,80,7);
      }
      break;
    case 'scales':
      for(let i=-2;i<=2;i++)for(let j=0;j<3;j++){
        const x=i*37+(j%2)*18,z=-131*rise+Math.abs(i)*13+j*35;
        ray(x,z,PI/2,40,18);line(x-18,z,x+18,z,2,h);
      }
      break;
    case 'vines':
      for(const s of [-1,1]) for(let i=0;i<9;i++){
        const pos=(n:number)=>s*(47+23*sin(n*.85+t*3));
        const z=-17*i*rise;
        line(pos(i),z,pos(i+1),z-17*rise,6,c);
        ray(pos(i),z,(i%2?PI+.68:-.68),26+8*sin(t*7+i),7);
      }
      break;
    case 'bind':
      for(let i=-1;i<=1;i++){
        const x=i*62;
        ray(x,-145+fly*112,PI/2,53,12);
        line(x,-180+fly*100,x,-130+fly*112,4);
        g.lineStyle(3,c).strokeEllipse(x,0,82*rise,21);
        for(const s of [-1,1])ray(x,0,-PI/2+s*.97,51*fly,6);
      }
      break;
    case 'snow':
      radial(6,t*.6,(u,v,a)=>{
        const r=94*rise;ray(0,y,a,r,8);
        for(const s of [-1,1])ray(u*r*.55,y+v*r*.55,a+s*.72,33,4);
      });
      ring(0,y,55*rise,2);
      break;
    case 'venom':
      for(let i=0;i<12;i++){
        const x=sin(i*37)*112*rise,z=10-((i*.23+t)%1)*143;
        disk(x,z,9+i%4*5,c,.42);ring(x,z,9+i%4*5,2,h,.8);
      }
      disk(0,y,33,h);disk(-12,y,8,shade);disk(12,y,8,shade);
      for(let i=-1;i<=1;i++)line(i*10,y+22,i*10,y+40,7);
      break;
    case 'doll':
      for(const s of [-1,1]){
        const x=s*52,z=y+12+sin(t*9)*s*20;
        line(x,z,s*72,-170,2);line(0,y-17,s*24,-170,2);
        line(x,z,0,y+24,8,c);disk(x,z,9,h);
      }
      disk(0,y,26,c);disk(-9,y,5,h);disk(9,y,5,h);ray(0,y+22,PI/2,40,22);
      break;
    case 'auger':
      for(let i=0;i<9;i++){
        const x=-65+i*18+86*fly;
        g.lineStyle(4,i%2?c:h).strokeEllipse(x,y,16,(103-i*10)*rise);
        disk(x,y+(48-i*5)*sin(19*t-i),4,h);
      }
      break;
    case 'paws':
      for(const s of [-1,1]){
        const x=s*(100-185*fly), z=y+32*s;
        disk(x,z,21,c);
        for(let i=0;i<4;i++) disk(x+31*cos(3.48+i*.82),z+31*sin(3.48+i*.82),8,h);
        ray(x,z,s>0?0:PI,92,7);
      }
      break;
    case 'petals':
      radial(5,t,(u,v,a)=>{
        ray(u*69*rise,y+v*69*rise,a+PI,64,20);
        for(const s of [-1,1])disk(u*62*rise+s*v*10,y+v*62*rise-s*u*10,12,h);
      });
      disk(0,y,13,0xffe49c);
      break;
    case 'bell': {
      const x=sin(12*t)*26;
      disk(x,y-24,32,c);g.fillStyle(c).fillTriangle(x,y-76,x-53,y+18,x+53,y+18);
      line(x-53,y+18,x+53,y+18,7);disk(x,y+28,10,h);
      for(let i=0;i<3;i++)g.lineStyle(3,h,.8-i*.18).strokeEllipse(x,y+24,112+65*i+88*fly,25+12*i);
      break;
    }
    case 'fuse':
      g.fillStyle(0x7c261a).fillRoundedRect(-38,y-35,76,80,14);
      for(const j of [-1,1])line(-39,y+25*j,39,y+25*j,8,h);
      line(0,y-35,26,y-67,4);
      radial(9,t*3,(_u,_v,a)=>ray(26,y-67,a,30+flash*45,5));
      break;
    case 'flash':
      radial(8,t*.5,(u,v,a,i)=>ray(u*6,y+v*6,a,(i%2?68:155)*(rise-.35*fly),i%2?4:9));
      ray(-245,y,0,490,4,h);disk(0,y,15+flash*24,0xffffff);
      break;
    case 'poles':
      for(const s of [-1,1]){
        const col=s<0?c:h,x=s*(133-93*rise);
        disk(x,y,19,col);
        for(let i=1;i<=3;i++)ring(x,y,20+(i*19+76*t)%68,2,col,.68);
        line(x-10,y,x+10,y,4,shade);
        if(s<0)line(x,y-10,x,y+10,4,shade);
      }
      break;
    case 'net':
      for(let i=0;i<=6;i++)for(const s of [-1,1]){
        const a=i/6;
        line(-130*rise*a,y+s*71*rise*(1-a),130*rise*(1-a),y-s*71*rise*a,3,s>0?c:h);
      }
      radial(4,0,(u,v)=>disk(130*rise*u,y+71*rise*v,9,h));
      break;
    case 'gate':
      for(let i=-2;i<=2;i++){
        const x=i*32, z=-(117-15*Math.abs(i))*rise;
        line(x,0,x,z,26,c);ray(x,z,-PI/2,28,13);
      }
      for(const z of [-24,-72])line(-85,z*rise,85,z*rise,6);
      break;
  }
}
