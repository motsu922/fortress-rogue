import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, type Point, type ScrollBattle, type ScrollEvent } from '../core/scrollBattle';

type Pattern = NonNullable<ScrollEvent['bossArt']>['pattern'];
type Ink = readonly [string,string,string,string,string];
const colors: Record<Pattern,Ink> = {
  sweep:      ['#56212c','#b74319','#ff811c','#ffdc63','#fffbe5'],
  rain:       ['#223a33','#268841','#7df338','#cafc43','#faffe4'],
  breath:     ['#32115e','#7320b7','#cb49ff','#f494ff','#fffaff'],
  nova:       ['#164170','#0c95cc','#49efff','#ffdf74','#ffffee'],
  fault:      ['#391e21','#92432a','#ef7e32','#ffcf54','#fff6c0'],
  mirror:     ['#10152e','#3a3d88','#367ffa','#71ffea','#e1ffff'],
  fangs:      ['#4f0e28','#a01123','#ff2e39','#ff9262','#fffadd'],
  pillars:    ['#092949','#096e7d','#16dfd1','#83ffc4','#e6ffff'],
  judgement:  ['#1b4153','#238880','#6bf6b8','#ffce4f','#fffef1'],
  rupture:    ['#270e16','#690f1c','#ff3609','#ffb125','#fffb9a'],
  vortex:     ['#412348','#812282','#a1ea21','#bdff3c','#feffc2'],
  extinction: ['#260927','#700b40','#ef1247','#ffc48b','#fffcef'],
};
const { cos, sin, PI, min } = Math;
const TAU = PI * 2;
type Screen = { x:number; y:number; k:number };
type Project = (p:Point) => Screen;
type Fx = ScrollEvent & { age:number };

const light = new Vector3(-.65,.72,.32).normalize();
// 右手系の x=左右、y=高さ、z=手前。地面・当たり判定と同じ投影を使う。
const world = (p:Point, x:number, y:number, z:number):Point =>
  ({ x:p.x+x, z:p.z+y, depth:(p.depth??0)-z });
const facets = Array.from({length:5},(_,i)=>[i+1,(i+1)%5+1]);
const model = [new Vector3(.12,1,0), ...facets.map((_,i)=>
  new Vector3(cos(i*TAU/5),.24+.05*sin(i*5),sin(i*TAU/5))), new Vector3(0,0,0)];
const faces = facets.flatMap(([i,j])=>[[0,j,i],[6,i,j]]);
interface Shard {
  pos:Point; width:number; height:number; pitch:number; turn:number; roll:number;
}

/** 既存の画面に小メッシュを直接投影。別のWebGLバッファや深度テクスチャを確保しない。 */
export class ValleyMagic {
  private readonly vertices = model.map(v=>v.clone());
  private readonly normal = new Vector3();
  private readonly edge = new Vector3();
  private readonly rotation = new Euler();
  private readonly spin = new Quaternion();
  private readonly shards:Shard[] = [];
  constructor(private c:CanvasRenderingContext2D, private project:Project,
    private dragonMouth:(origin:Point,dir:number,undead:boolean)=>Point) {}

  private mesh(s:Shard, ink:Ink) {
    const { c, vertices:v, rotation:r } = this;
    this.spin.setFromEuler(r.set(s.pitch,s.turn,s.roll,'ZXY'));
    for (let i=0;i<v.length;i++) {
      const p=model[i];
      v[i].set(p.x*s.width,p.y*s.height,p.z*s.width).applyQuaternion(this.spin);
    }
    const screen=v.map(p=>this.project(world(s.pos,p.x,p.y,p.z)));
    for (const [i,j,k] of faces) {
      const a=screen[i], b=screen[j], d=screen[k];
      if ((b.x-a.x)*(d.y-a.y) >= (b.y-a.y)*(d.x-a.x)) continue;
      const n=this.normal.subVectors(v[j],v[i]).cross(this.edge.subVectors(v[k],v[i])).normalize();
      const f=clamp(Math.floor(1.65+2.5*n.dot(light)),0,4);
      c.fillStyle=ink[f]; c.strokeStyle=ink[min(f+1,4)]; c.lineWidth=.8;
      c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.lineTo(d.x,d.y); c.closePath();
      c.fill(); c.stroke();
    }
  }

  private flush(ink:Ink) {
    this.shards.sort((a,b)=>(b.pos.depth??0)-(a.pos.depth??0));
    for (const s of this.shards) this.mesh(s,ink);
    this.shards.length=0;
  }

  private glow(at:Point, radius:number, ink:Ink) {
    const {c}=this, p=this.project(at), r=p.k*radius;
    const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
    g.addColorStop(0,ink[4]); g.addColorStop(.2,ink[3]+'cb');
    g.addColorStop(.49,ink[2]+'82'); g.addColorStop(1,ink[2]+'00');
    c.fillStyle=g; c.fillRect(p.x-r,p.y-r,2*r,2*r);
  }

  // 傾いた光輪、螺旋、風圧の刃を同じ空間で描く。
  private arc(at:Point, r:number, tilt:number, angle:number, span:number, rise:number, width:number, ink:Ink) {
    const { c }=this;
    c.beginPath();
    const n=Math.ceil(span*6);
    for (let i=0;i<=n;i++) {
      const a=angle+span*i/n;
      const p=this.project(world(at,cos(a)*r,sin(a)*r*sin(tilt)+rise*i/n,sin(a)*r*cos(tilt)));
      c.lineTo(p.x,p.y);
    }
    c.strokeStyle=ink[2]+'92'; c.lineWidth=width*2.6; c.stroke();
    c.strokeStyle=ink[3]; c.lineWidth=width; c.stroke();
    c.strokeStyle=ink[4]; c.lineWidth=width*.42; c.stroke();
  }

  private beam(from:Point, to:Point, size:number, ink:Ink) {
    const {c}=this, a=this.project(from), b=this.project(to);
    const g=c.createLinearGradient(a.x,a.y,b.x,b.y);
    g.addColorStop(0,ink[2]+'00'); g.addColorStop(.42,ink[2]+'99'); g.addColorStop(1,ink[4]);
    c.strokeStyle=g; c.lineWidth=size*2.5; c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke();
    c.lineWidth=size; c.stroke();
    c.strokeStyle=ink[4]+'db'; c.lineWidth=size*.24; c.stroke();
  }

  private charge(boss:Point, pattern:Pattern, warning:number, dir:number) {
    const u=clamp(1-warning/1.55,0,1), ink=colors[pattern];
    const axis=world(boss,0,96,0);
    this.c.globalAlpha=min(1,u*3);
    if ((pattern==='breath'||pattern==='extinction') && u>.55) {
      this.glow(world(boss,dir*77,154,0),138*(u-.55),ink);
    }
    this.arc(axis,161+22*(1-u),.64,u*5,PI*1.45,0,2+u*2,ink);
    for (let i=0;i<9;i++) {
      const a=i*TAU/9+u*5;
      const pos=world(axis,171*cos(a),91*sin(a),100*sin(a));
      this.shards.push({pos,width:6+u*6,height:19+u*16,pitch:a,turn:u*7,roll:a});
    }
    this.flush(ink);
    this.c.globalAlpha=1;
  }

  private debris(at:Point, u:number, count:number, radius:number, seed:number, stone:boolean) {
    for (let i=0;i<count;i++) {
      const a=i*2.4+seed, v=.5+.5*sin(i*71+seed);
      const altitude=(.57+.43*v)*530*u*(1-u);
      const pos=world(at,cos(a)*radius*(.14+u*.93),altitude,sin(a)*radius*(.14+u*.93));
      const w=(stone ? 8+12*v : 4+8*v)*(1-u*u);
      this.shards.push({pos,width:w,height:w*(stone ? 1.45 : 2.7),pitch:u*8+a,turn:u*12,roll:u*5-a});
    }
  }

  private strike(origin:Point, pattern:Pattern, marks:readonly Point[], radius:number, u:number) {
    const { c }=this, ink=colors[pattern];
    const spread=1-(1-min(1,u*2.6))**3;
    const pulse=1-min(1,u*1.6);
    const extent=min(1,.25+u*6)*(1-u*u);
    const stone=pattern==='fault'||pattern==='rupture'||pattern==='sweep';
    const count=Math.floor(32/marks.length);
    const dir=Math.sign(marks[0].x-origin.x)||-1;
    c.globalAlpha=min(1,(1-u)*2);
    for (const [i,m] of marks.entries()) {
      const phase=i*2.4+u*8;
      const h=(108+29*sin(i*13))*extent;
      if (pulse>0) {
        this.glow(m,min(169,radius*1.35)*(.48+pulse),ink);
        this.arc(m,radius*(.28+.72*spread),0,0,TAU,0,6*pulse,ink);
      }
      switch (pattern) {
        case 'sweep':
          for (let j=0;j<3;j++) {
            this.arc(world(m,0,28+j*16,0),radius*(.9-j*.07),.08*j,phase+j*2,4.2,0,15*(1-u),ink);
          }
          break;
        case 'rain':
          for (let j=0;j<4;j++) {
            const hit=world(m,cos(j*4)*46,0,sin(j*4)*42);
            if (pulse>0) this.beam(world(hit,75,400,0),hit,pulse*(j===0 ? 21 : 6),ink);
          }
          break;
        case 'nova':
          for (const side of [-1,1]) this.arc(world(m,0,57,0),110*extent,side*.94,phase,TAU,0,4*(1-u),ink);
          break;
        case 'pillars':
        case 'judgement':
          if (pulse>0) this.beam(world(m,0,510,0),m,(pattern==='judgement'&&!i ? 68 : 23)*pulse,ink);
          this.arc(m,43*extent,0,phase,TAU*1.45,h*2.25,5*(1-u),ink);
          break;
        case 'vortex':
          this.arc(m,72*(1-u),.15,phase,TAU*1.3,h*1.42,8*(1-u),ink);
          if (i && pulse>0) this.beam(m,marks[0],7*pulse,ink);
          break;
        case 'mirror':
        case 'fangs': {
          // 両側から内向きに交差する鏡片と牙。
          const side=i<marks.length/2 ? -1 : 1;
          for (let j=-1;j<=1;j++) this.shards.push({
            pos:world(m,side*29,0,j*44),width:17*extent,height:(pattern==='mirror' ? 1.66 : 1.23)*h,
            pitch:j*.23,turn:phase,roll:side*(.18+u*1.16),
          });
          break;
        }
        default:
          // 隆起は太く角張った岩、竜の息は扇の先へ伸びる細い稜線。
          for (const side of [-1,1]) this.shards.push({
            pos:world(m,side*27,0,side*18),width:(stone ? 35 : 18)*extent,height:h*(side===1 ? 1.2 : .77),
            pitch:side*.2,turn:i+u*1.7,roll:stone ? -side*.25 : -dir*(.36+side*.21),
          });
          break;
      }
      this.debris(m,u,count,radius,i*2.4,stone);
    }
    this.flush(ink);
    if (pulse>0 && (pattern==='breath' || pattern==='extinction')) {
      // 口元から扇の外周まで、立ち上がった結晶より手前を走る三筋の奔流。
      const mouth=this.dragonMouth(origin,dir,pattern==='extinction');
      c.globalAlpha=Math.sqrt(pulse);
      for (const m of marks.slice(3,6)) {
        this.beam(mouth,m,30*pulse,ink);
        for (const side of [-1,1]) {
          c.beginPath();
          for (let i=0;i<=32;i++) {
            const t=i/32, wave=side*sin(t*PI)*21;
            const q=this.project(world(mouth,(m.x-mouth.x)*t,
              -mouth.z*t+wave*cos(14*t-u*24),((mouth.depth??0)-(m.depth??0))*t+wave*sin(14*t-u*24)));
            c.lineTo(q.x,q.y);
          }
          c.strokeStyle=ink[2]; c.lineWidth=8*pulse; c.stroke();
          c.strokeStyle=ink[4]; c.lineWidth=3*pulse; c.stroke();
        }
      }
      this.glow(mouth,84*pulse,ink);
      if (pattern==='extinction') {
        for (const m of marks.slice(6)) this.beam(world(m,-55,360,0),m,18*pulse,ink);
      }
    }
    c.globalAlpha=1;
  }

  // 紫晶竜は翼が口より手前にある。翼と重なる根元だけをボスと味方の間に戻す。
  mouthFlare(fx:readonly Fx[]) {
    const hit=fx.find(f=>f.bossArt?.pattern==='breath');
    if (!hit?.bossArt || hit.age>=.47) return;
    const marks=hit.bossArt.marks, ink=colors.breath;
    const mouth=this.dragonMouth(hit,Math.sign(marks[0].x-hit.x),false);
    const pulse=1-hit.age/.47;
    this.c.globalAlpha=Math.sqrt(pulse);
    for (const m of marks.slice(3,6)) {
      const p=world(mouth,.32*(m.x-mouth.x),-.32*mouth.z,.32*((mouth.depth??0)-(m.depth??0)));
      this.beam(p,mouth,13*pulse,ink);
    }
    this.glow(mouth,31*pulse,ink);
    this.c.globalAlpha=1;
  }

  private skill(f:Fx) {
    const u=f.age/.76, a=u*TAU, fade=1-u;
    this.c.globalAlpha=fade;
    switch (f.heroArt) {
      case 'frost':
        for (let i=0;i<9;i++) {
          const b=i*TAU/9;
          const pos=world({...f,z:0},120*cos(b),0,120*sin(b));
          this.shards.push({pos,width:17,height:111*sin(PI*Math.sqrt(u)),pitch:.25*sin(b),turn:a,roll:-.25*cos(b)});
        }
        this.flush(colors.mirror);
        break;
      case 'drain':
        if (f.from) {
          const p=f.from;
          for (let i=0;i<6;i++) {
            const t=min(1,u*1.6+i*.065);
            const pos=world(f,(p.x-f.x)*t,(p.z-f.z)*t+sin(PI*t)*(45+i*14),
              ((f.depth??0)-(p.depth??0))*t+sin(i*4)*48*sin(PI*t));
            this.glow(pos,21,colors.breath);
          }
        }
        break;
      case 'cut':
        if (f.from) {
          const from=f.from;
          const center=world(f,(from.x-f.x)*.5,0,((f.depth??0)-(from.depth??0))*.5);
          this.arc(center,Math.max(80,Math.abs(from.x-f.x)*.5),.3,2*a,PI*1.36,0,11*fade,colors.fangs);
        }
        break;
      case 'fan':
        this.arc(f,29+62*u,1.12,2*a,PI*1.7,0,4*fade,colors.pillars);
        break;
      case 'shield':
        for (let i=0;i<6;i++) {
          const b=i*TAU/6+a;
          this.shards.push({pos:world(f,80*cos(b),16+12*sin(a),80*sin(b)),
            width:11,height:38,pitch:0,turn:b,roll:0});
        }
        this.flush(colors.nova);
        break;
      case 'heal':
      case 'rally':
        this.arc(f,34,0,a,TAU,89*u,3*fade,f.heroArt==='heal' ? colors.pillars : colors.sweep);
        break;
    }
    this.c.globalAlpha=1;
  }

  draw(g:ScrollBattle, fx:readonly Fx[]) {
    const {c}=this;
    const impact=fx.find(f=>f.bossArt);
    if (g.boss && g.warning) this.charge(g.boss,g.stage?.pattern ?? (g.sweep ? 'sweep' : 'rain'),g.warning,Math.sign(g.marks[0].x-g.boss.x));
    if (impact?.bossArt) {
      const u=impact.age/.76;
      c.fillStyle='rgba(14,5,32,'+.47*(1-u)**2+')';
      c.fillRect(0,0,c.canvas.width,c.canvas.height);
      this.strike(impact,impact.bossArt.pattern,impact.bossArt.marks,impact.n,u);
    }
    for (const f of fx) {
      if (f.bossArt) continue;
      if (f.heroArt) this.skill(f);
      if (f.kind==='meteor' || f.kind==='blast') {
        const m={...f,z:0};
        this.strike(m,f.kind==='meteor' ? 'rupture' : 'nova',[m],f.kind==='meteor' ? 185 : f.n,f.age/.76);
      }
    }
  }
}
