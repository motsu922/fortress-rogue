import { PointLight, type Object3D, Vector3 } from 'three';
import { HAIL } from '../data/weapons';
import { basicPoint } from '../core/drawnAttack';
import { clamp, type Point, type ScrollBattle, type ScrollEvent } from '../core/scrollBattle';
import { EMPTY_TERRAIN, liftAt, surfaceHeight } from '../core/valleyTerrain';
import { particleBatches } from './threeBatches';

export type Mouth=(at:Point,dir:number,undead:boolean)=>Point;
type Fx=ScrollEvent & {age:number};
type Pattern=NonNullable<ScrollEvent['bossArt']>['pattern'];
const {sin,cos,PI,max,min}=Math;
const TAU=PI*2;
const color:Record<Pattern,number>={
  sweep:0xff8225, rain:0x85f82f, breath:0xc456ff, nova:0x4de9ff, fault:0xffa442,
  mirror:0x409eff, fangs:0xff2931, pillars:0x2effb7, judgement:0xffcf44, rupture:0xff4616,
  vortex:0xbdfe28, extinction:0xff3074,
};
const offset=(p:Vector3,x:number,y:number,z:number)=>new Vector3(p.x+x,p.y+y,p.z+z);
const ease=(t:number)=>1-(1-clamp(t,0,1))**3;
const tint=(s:string)=>parseInt(s.slice(1),16);

// 自由落下の後に減衰して一度だけ跳ねる。停止中は呼び出し回数に依存せず同じ姿勢。
export function fragmentHeight(t:number,flight:number,peak:number) {
  const q=t/flight;
  if (q<=1) return max(0,peak*4*q*(1-q));
  const bounce=(q-1)/.31;
  return max(0,peak*.096*4*bounce*(1-bounce));
}

export class BattleParticles {
  private terrain=EMPTY_TERRAIN;
  private at(p:Point) {
    return new Vector3(p.x,p.z+liftAt(this.terrain,p),-(p.depth??0));
  }
  private ground(p:Point) {
    return new Vector3(p.x,1+liftAt(this.terrain,p),-(p.depth??0));
  }
  private along(p:Vector3,x:number,y:number,z:number) {
    const dh=surfaceHeight(this.terrain,p.x+x,-p.z-z)-surfaceHeight(this.terrain,p.x,-p.z);
    return offset(p,x,y+dh,z);
  }

  private b;
  private batches;
  flash=0;
  constructor(scene:Object3D,private light:PointLight,private mouth:Mouth) {
    this.b=particleBatches(scene);
    this.batches=Object.values(this.b);
  }

  private shine(p:Vector3,col:number,k:number) {
    if(k<=this.flash) return;
    this.flash=k;
    this.light.position.copy(p);this.light.position.y+=72;
    this.light.color.setHex(col);
    this.light.intensity=18600*k;
  }

  private glow(p:Vector3,col:number,r:number,k=1) {
    this.b.bloom.at(p,col,r,r,1,0,0,0,k);
  }

  private arc(p:Vector3,col:number,r:number,w:number,start=0,span=TAU,tilt=0,rise=0) {
    if(w<=.04||r<=.2) return;
    const n=max(10,Math.ceil(5*span));
    let prev=p;
    for(let j=0;j<=n;j++) {
      const t=j/n,a=start+span*t;
      const q=tilt===0 ? this.along(p,cos(a)*r,rise*t,sin(a)*r)
        : offset(p,cos(a)*r,sin(a)*sin(tilt)*r+rise*t,sin(a)*cos(tilt)*r);
      if (j>0) this.b.line.link(prev,q,col,w*(span===TAU ? 1 : sin(PI*(j-.5)/n)**.63),1.6);
      prev=q;
    }
  }

  private spray(p:Vector3,col:number,u:number,seed:number,count:number,r:number,stone=false) {
    for(let j=0;j<count;j++){
      const a=j*2.4+seed,v=.5+.5*sin(seed*18+j*77),t=.49+v*.32;
      const height=fragmentHeight(u,t,r*(.42+v*.87));
      const d=r*(.15+min(1,u*1.36)*(.65+.33*sin(j*19)));
      const pos=this.along(p,d*cos(a),height,d*sin(a));
      const size=(stone ? 9 : 4.2)*(1+.83*v)*(1-u**3);
      const spin=min(u,t*1.3);
      if(j%3===1) {
        this.b.needle.link(offset(pos,-cos(a)*11,(u/t-.5)*32,-sin(a)*11),pos,col,size*.31,2);
        this.glow(pos,col,size*4,.61);
      } else {
        this.b.shadow.at(offset(pos,4,-height,2),0x170e22,size*3.8,size*2.4,1,-PI/2);
        this.b.rock.at(pos,stone ? 0x74463b : col,size,size*.85,size*.65,spin*12+a,a,spin*18);
      }
    }
  }

  private smoke(p:Vector3,u:number,count:number,r:number,ink:number) {
    const size=r*(.26+.76*ease(u*2))*(1-u**4);
    for(let i=0;i<count;i++) {
      const a=TAU*i/count+p.x, d=r*ease(u*2)*(.35+.2*sin(i*15));
      const pos=offset(p,cos(a)*d+u*22,4+u*(38+26*sin(i*74)),sin(a)*d);
      this.b.clouds.at(pos,ink,size,size*.76,1,0,0,a+u*.77,.56+u*.31);
    }
  }

  private charge(g:ScrollBattle) {
    const key=g.stage?.pattern ?? (g.sweep ? 'sweep' : 'rain');
    const ink=color[key],q=clamp(1-g.warning/1.55,0,1);
    const p=this.at(g.boss!);p.y+=114;
    const a=4*q+q*q*4;
    this.arc(p,ink,175,3*q,a,PI*1.32,.57);
    this.arc(p,ink,150,2*q,-a,PI*1.44,-.48);
    for(let i=0;i<15;i++) {
      const angle=i*TAU/15+a;
      const b=offset(p,171*cos(angle),105*sin(angle),83*sin(angle));
      this.b.crystal.at(b,ink,10*q,28*q,9*q,angle,angle,angle);
      this.glow(b,ink,38*q,.7);
    }
    const dir=Math.sign(g.marks[0].x-p.x);
    if (key==='breath'||key==='extinction') {
      const mouth=this.at(this.mouth(g.boss!,dir,key==='extinction'));
      this.glow(mouth,ink,154*q*q,2);
      this.shine(mouth,ink,q*.46);
    }
    for (const [i,m] of g.marks.entries()) {
      const b=this.ground(m);
      const ang=a+i*7;
      this.b.needle.link(offset(b,64*cos(ang),q*72,64*sin(ang)),offset(b,64*cos(ang),q*84,64*sin(ang)),ink,q*2);
    }
  }

  private jet(a:Vector3,b:Vector3,col:number,u:number,side:number) {
    const k=1-u;
    if (k<=0) return;
    this.b.needle.link(b,a,col,9*k,1.5);
    for(let i=0;i<3;i++) {
      let prev=a;
      for(let j=1;j<=17;j++) {
        const t=j/17, beta=t*19-u*18+TAU*i/3+side;
        const r=sin(t*PI)*(.43+.57*t)*33*k;
        const p=a.clone().lerp(b,t);
        p.y+=sin(beta)*r;p.z+=cos(beta)*r;
        this.b.line.link(prev,p,col,k*(1.38+i*.66),1.38);
        if(i===2 && j%3===0) this.glow(p,col,111*k,.71);
        prev=p;
      }
    }
  }

  private strike(f:Fx,u:number) {
    const key=f.bossArt?.pattern ?? (f.kind==='meteor' ? 'rupture' : 'nova');
    const ink=color[key],marks=f.bossArt?.marks ?? [f];
    const stone=key==='fault'||key==='rupture', dragon=key==='breath'||key==='extinction';
    const count=marks.length,r=f.kind==='meteor' ? 185 : f.n;
    const pulse=max(0,1-u*1.62),lift=ease(u*7)*(1-ease((u-.39)*1.85));
    const dir=Math.sign(marks[0].x-f.x)||-1;
    if(dragon && pulse>0) {
      const mouth=this.at(this.mouth(f,dir,key==='extinction'));
      for (const [i,m] of marks.slice(3,6).entries()) this.jet(mouth,this.ground(m),ink,u*1.62,i);
      this.glow(mouth,ink,139*pulse,2.1);
    }
    this.shine(this.ground(marks[Math.floor(count/2)]),ink,max(0,1-u*1.42));
    for(const [i,m] of marks.entries()) {
      const p=this.ground(m),a=i*7.14+u*7;
      const size=(96+sin(i*13)*37)*lift;
      const wide=min(168,r);
      this.glow(p,ink,wide*(1.23+pulse),pulse*1.64);
      this.arc(p,ink,r*(.23+.77*ease(u*2.4)),4*pulse,a);
      if (stone||dragon) {
        // 衝撃の中心から折れ曲がった亀裂が伸びる。
        for(let j=0;j<6;j++) {
          const angle=j*TAU/6+sin(i*44);
          const d=wide*ease(u*6);
          const elbow=this.along(p,cos(angle)*d*.58,1,sin(angle)*d*.58);
          const tip=this.along(p,cos(angle+.21)*d,1,sin(angle+.21)*d);
          this.b.needle.link(p,elbow,ink,2.8*lift,1.9);
          this.b.needle.link(elbow,tip,ink,1.9*lift,1.4);
        }
        for(let j=-1;j<=1;j++){
          const base=this.along(p,28*j,0,14*cos(i+j));
          const sign=sin(i+j*17);
          if(stone) {
            const length=size*(.43+sign*.18);
            const center=offset(base,0,length*.63,0);
            this.b.shadow.at(base,0x1e1220,120*lift,74*lift,1,-PI/2);
            this.b.rock.at(center,0x946651,30*lift,length,21*lift,j*.19,a*.13,sign*.28);
            this.b.needle.link(base,offset(base,sign*14,length*1.46,9),ink,5*lift,2.4);
          } else {
            this.b.shadow.at(base,0x190b28,95*lift,61*lift,1,-PI/2);
            this.b.crystal.at(base,ink,19*lift,size*(1+j*.33),18*lift,j*.23,i,-dir*.42+sign*.18);
            this.glow(offset(base,dir*size*.34,size*.7,0),ink,56*lift,.79);
          }
        }
        if(key==='extinction' && i>=6) this.b.needle.link(p,offset(p,-87,433,0),0xffa569,16*pulse,2);
      } else if(key==='sweep') {
        for(let j=0;j<4;j++) this.arc(offset(p,0,16+j*15,0),ink,r*(.95-j*.067),13*(1-u),a+j*1.6,4.23,.08*j);
      } else if(key==='nova') {
        for(const side of [-1,1]) this.arc(offset(p,0,62,0),ink,wide*lift,5*(1-u),a,TAU,side*.91);
        this.b.shell.at(p,ink,wide*lift,wide*lift,wide*lift,0,a*.3);
      } else if(key==='mirror'||key==='fangs') {
        const side=i<count/2 ? -1 : 1;
        for(let j=-1;j<=1;j++) {
          const pos=this.along(p,side*34,0,45*j);
          this.b.crystal.at(pos,ink,24*lift,(key==='mirror' ? 1.76 : 1.36)*size,21*lift,
            j*.2,a,side*(.22+u*.93));
          this.arc(offset(pos,0,65,0),ink,105*lift,3*pulse,a,PI*1.25,side*1.22);
        }
      } else if(key==='rain') {
        for(let j=0;j<7;j++) {
          const hit=this.along(p,55*cos(j*5),0,55*sin(j*5));
          this.b.needle.link(offset(hit,79,414,0),hit,ink,pulse*(j===0 ? 12 : 4),1.8);
          const droplet=offset(hit,cos(a+j)*32,fragmentHeight(u,.56,.7*wide),sin(a+j)*32);
          this.b.shell.at(droplet,ink,12*pulse);
        }
      } else if(key==='vortex') {
        this.arc(p,ink,92*(1-u),8*(1-u),a,TAU*1.65,.21,size*1.44);
        if(i>0) this.b.needle.link(p,this.ground(marks[0]),ink,10*pulse);
      } else {
        const width=key==='judgement'&&!i ? 48 : 18;
        this.b.needle.link(offset(p,0,550,0),p,ink,width*pulse,2.3);
        this.b.bloom.at(offset(p,0,190,0),ink,153*pulse,740,1,0,0,0,1.72);
        this.arc(p,ink,47*lift,5*(1-u),a,TAU*1.58,0,2.3*size);
        for(let j=0;j<4;j++) this.glow(offset(p,0,j*79,0),ink,120*pulse,.83);
      }
      this.spray(p,ink,u,i*5.7,Math.floor(36/count),wide,stone);
      this.smoke(p,u,min(11,Math.ceil(32/count)),wide*1.35,stone ? 0xd3b19a : ink);
    }
  }

  // 吐息は扇の先端の到達時刻、雹は3波の着地、開花は花芯の発光が命中時刻。
  private breath(f:Fx) {
    const p=this.at(f.from!), q=this.at(f), dir=Math.atan2(q.z-p.z,q.x-p.x);
    const spread=f.cone!*PI/180,t=f.age/.52;
    for(let i=0;i<11;i++) {
      const a=dir+spread*(i-5)/5, dx=cos(a),dz=sin(a);
      for(let j=0;j<7;j++) {
        const v=t-(j+.13*sin(i*7))*.068;
        if(v<=0||v>1) continue;
        const d=v*f.n, height=sin(PI*v)*(8+sin(i*3+v*16)*9);
        const b=offset(p,dx*d,height+sin(i*5+d*.07)*7,dz*d);
        const size=(7+v*17)*(1-j/10);
        this.glow(b,j>3?0xffc13b:0xff3507,size*3.2,.73);
        const curl=sin(7*i+21*v+f.age*19);
        if((i+j)%2===0) {
          this.b.clouds.at(offset(b,0,14+curl*9,0),j>2?0xff9323:0xef4611,size*3.6,size*3.8,1,0,0,a+curl);
          this.b.needle.link(b,offset(b,-dx*18,8+curl*7,-dz*18),j>3?0xffdd38:0xff5d12,size*.28,.78);
        }
        if(j===1) this.b.clouds.at(offset(b,0,21,0),0x963013,size*3.7,size*2,1,0,0,a);
      }
    }
    const tip=p.clone().lerp(q,min(1,t));
    this.spray(tip,0xffa429,f.age/.76,2,12,48);
    this.shine(tip,0xff6a13,.87);
  }

  private flower(f:Fx) {
    const p=this.at(f),open=ease(f.age/.34),fade=clamp((.76-f.age)/.22,0,1);
    const pulse=max(0,1-Math.abs(f.age-.34)*7);
    for(let layer=0;layer<3;layer++) {
      const count=12-2*layer;
      for(let j=0;j<count;j++) {
        const a=j*TAU/count+layer*.45+f.age*.31;
        const pitch=-1.5+open*(1.52-layer*.29);
        const r=(f.n*.5-33*layer)*(.44+.56*open)*fade;
        this.b.petal.at(p,[0xee3686,0xff93c1,0xffeed1][layer],r*.34,r*.67,r,pitch,a,0,1+pulse*.65);
      }
    }
    this.glow(p,0xffacd1,(180+220*pulse)*fade,1+pulse);
    this.glow(offset(p,0,27,0),0xffec7a,(84+pulse*76)*fade,2.5);
    if(open>.9) for(let j=0;j<19;j++) {
      const t=max(0,(f.age-.26)*2),a=j*2.4,r=(100+150*t)*(.65+.4*cos(j*32));
      this.b.petal.at(offset(p,r*cos(a),t*(190+42*cos(j))-180*t*t,r*sin(a)),
        0xff7cbd,10*fade,18*fade,29*fade,j+t*9,j,t*6);
    }
    this.shine(p,0xff75ad,.52*fade+pulse);
  }

  private hail(f:Fx) {
    const p=this.ground(f),r=f.n*.5;
    for(let j=0;j<66;j++) {
      const a=2.39996*j,d=r*Math.sqrt(((j*17)%66+.5)/66);
      const time=f.age-(1+j%HAIL.waves)*HAIL.interval-.035*sin(j*31);
      if(time<-.24 || time>.14) continue;
      const q=this.along(p,d*cos(a),0,d*sin(a));
      if(time<0) {
        const y=-time*(810-time*1830);
        const ice=offset(q,y*.24,y,y*.13);
        this.b.crystal.at(ice,0xb6faff,9,35,9,.14,j,-.23);
        this.b.needle.link(ice,offset(ice,14,58,8),0x5ecbff,6,1.6);
        this.glow(ice,0x7ddfff,48,.8);
        this.b.shadow.at(q,0x263f91,28,22,1,-PI/2);
      } else {
        const k=1-time/.14;
        this.glow(q,0xd3ffff,98*k,2*k);
        this.b.crystal.at(q,0x83ceff,14*k,48*k,13*k,sin(j)*.6,j);
      }
    }
    this.arc(p,0x50bbff,r,3*(1-f.age/.76),f.age*6);
    this.shine(p,0x89ddff,.65);
  }

  private firework(f:Fx) {
    const p=this.at(f),u=f.age/.76,k=1-u, ink=[0xff4463,0xffff80,0x6dfffb,0xff80e3][Math.abs(Math.floor(f.x/31))%4];
    const center=offset(p,0,131+44*sin(f.x),0);
    const radius=(65+40*cos(f.x*2))*ease(u*1.8);
    this.b.needle.link(p,center,ink,5*k**4);
    for(let j=0;j<30;j++) {
      const y=(j+.5)/15-1,d=Math.sqrt(1-y*y),a=j*2.4;
      const point=(v:number)=>offset(center,cos(a)*d*radius*v,radius*y*v-112*u*u*v*v,sin(a)*d*radius*v);
      const tip=point(1);
      this.b.needle.link(tip,point(.69),ink,2*k,2);
      this.glow(tip,ink,21*k,1.4);
    }
    this.arc(this.ground(f),ink,54*ease(u*4),3*k);
    this.glow(p,ink,154*k,1.5);
    this.shine(center,ink,k);
  }

  private lightning(f:Fx) {
    const p=this.at(f),from=f.from?this.at(f.from):offset(p,0,260,0),k=max(0,1-f.age*3.2);
    if(!k) return;
    let last=from;
    for(let j=1;j<=12;j++) {
      const t=j/12,q=from.clone().lerp(p,t);
      const a=sin(t*PI)*23,b=j*76+Math.floor(f.age*24);
      q.x+=a*sin(b);q.z+=a*cos(b);q.y+=a*sin(3*b);
      this.b.line.link(last,q,0x759aff,6*k);
      this.b.line.link(last,q,0xe2ffff,2*k,2);
      this.glow(q,0x568fff,53*k);
      last=q;
    }
    this.spray(p,0xc2faff,1-k,4,13,68);
    this.shine(p,0x66ccff,k);
  }

  private fields(g:ScrollBattle,t:number) {
    for(const f of g.powers.fields) {
      const p=this.ground(f),r=f.radius, fade=clamp(f.time*4,0,1);
      if(f.kind==='keg') continue;
      if(f.kind==='banner') {
        // 軍旗：範囲の中から金の光が立ちのぼる
        for(let i=0;i<14;i++) {
          const a=i*2.4,d=r*Math.sqrt((i+.5)/14),u=(t*.8+i*.371)%1;
          this.glow(offset(this.along(p,d*cos(a),0,d*sin(a)),0,u*80,0),0xffd23f,30*fade,1-u);
        }
        continue;
      }
      if(f.kind==='gate') {
        const q=offset(p,0,55,0);
        this.arc(q,0xaf87ff,r,5,t*3,TAU,PI*.5);
        this.arc(q,0xffec8d,r*.73,2,-t*4,TAU,PI*.5);
        this.b.shell.at(q,0x6534af,r*.84,r*.84,9,0,t*.22);
      } else if(f.kind==='wall'||f.kind==='bridge') {
        for(let i=-3;i<=3;i++) {
          const wall=f.kind==='wall',l=i*r*.3;
          this.b.rock.at(this.along(p,wall?0:l,wall?18:2,wall?l:0),wall?0x927565:0x75ad49,14,wall?32*fade:6,14,.12,i*.7);
        }
      } else if(f.kind==='sanctuary'||f.kind==='magnet'||f.kind==='storm') {
        const storm=f.kind==='storm';
        const q=storm?offset(this.at(f.h),0,164,0):p;
        const col=storm?0x83ddff:f.kind==='magnet'?0xed3f7e:0xffdc73;
        this.arc(q,col,storm?65:r,3*fade,t*2,TAU,.12,23);
        if(storm) this.smoke(q,(t*.52)%1,5,97,0x546895);
        else if(f.kind==='sanctuary') this.b.shell.at(q,col,r,r*.58,r,0,t*.42,0,.4*fade);
      } else for(let i=0;i<12;i++) {
        const a=i*2.4+t*.19, d=r*Math.sqrt((i+.5)/12);
        const q=this.along(p,d*cos(a),0,d*sin(a)),u=(t+i*.371)%1;
        if(f.kind==='ice'||f.kind==='frost') {
          this.b.crystal.at(q,0x60c6ff,12,fade*(18+9*cos(i)),10,sin(i)*.45,i);
        } else if(f.kind==='fire') {
          this.b.needle.link(q,offset(q,6,27+u*31,4*sin(i+t)),0xff6124,9*fade*(1-u),1.6);
          this.glow(offset(q,0,u*28,0),0xff4c0a,55*fade,1-u);
        } else {
          const heal=f.kind==='heal';
          this.glow(offset(q,0,u*65,0),heal?0xafffc1:0x8df048,43*fade,1-u);
          if(heal) this.b.petal.at(offset(q,0,u*66,0),0xffb1d5,5,8,12,i,t,i+t);
          else this.b.clouds.at(offset(q,0,28*u,0),0x718f22,80*fade,51*fade,1,0,0,i+t);
        }
      }
    }
    for(const h of g.heroes) if(h.hp && h.fx.barrier>0) {
      this.b.shell.at(offset(this.at(h),0,34,0),0x63b5ef,51,57,51,0,t*.34,0,.58);
    }
  }

  private effect(f:Fx,g:ScrollBattle) {
    const u=clamp(f.age/.76,0,1),k=1-u,a=u*TAU;
    const p=this.at(f),base=this.ground(f);
    if(f.cone && f.from) return this.breath(f);
    if(f.flower) return this.flower(f);
    const tech=f.technique;
    if(tech==='blizzard') return this.hail(f);
    if(tech==='night_fireworks'||tech==='starmine'||tech==='firework') return this.firework(f);
    if(tech==='thunder'||tech==='thunder_spear'||tech==='storm_cloud') return this.lightning(f);
    if(tech==='smoke_flash') {
      const v=clamp(f.age/.27,0,1),fade=max(0,1-(f.age-.27)*3);
      const dir=offset(p,186,56,31),start=offset(p,-186,-56,-31);
      this.b.needle.link(start,start.clone().lerp(dir,ease(v)),0xf71763,12*fade,2);
      this.b.line.link(start,start.clone().lerp(dir,ease(v)),0xffebe7,3*fade,2);
      if(f.age>=.27) this.spray(p,0xff4d82,(f.age-.27)/.49,3,22,135);
      this.shine(p,0xff2255,v*fade);
      return;
    }
    if(f.linkName) {
      if(u>.55) return;
      const ink=tint(f.color), t=u/.55;
      this.arc(p,ink,28+32*t,5*(1-t),a,TAU,.65);
      this.glow(p,ink,90,1-t);
      this.spray(p,ink,t,1,8,56);
      return;
    }
    if(f.kind==='meteor'||f.kind==='blast'){
      this.strike(f,u);
      return;
    }
    if(f.kind==='coin') {
      const to=this.at(g.hero);to.y+=34;
      const q=p.lerp(to,clamp((f.age-.23)*2,0,1)**2);
      q.y+=26+sin(PI*min(1,u*3.15))*68;
      this.b.coin.at(q,0xffc136,10,10,10,1.2,a*3,0);
      this.glow(q,0xffac23,47,.59);
    } else if(f.kind==='cut'||f.kind==='slash'||f.kind==='evade') {
      if(u>.54) return;
      const col=f.kind==='evade' ? 0x98faff : f.kind==='cut' ? tint(f.color) : 0xffcb59;
      const from=f.from ? this.at(f.from) : offset(p,f.n*56,24,0);
      if (f.kind==='cut') {
        for(let j=-1;j<=1;j++) {
          this.b.needle.link(offset(from,0,23*j,0),offset(p,0,-23*j,0),col,11*(.54-u),2);
        }
        this.spray(p,col,u*1.8,0,11,78);
      }
      const center=f.kind==='slash' ? p : from.lerp(p,.5);
      const width=f.from ? max(63,p.distanceTo(this.at(f.from))*.57) : 80;
      this.arc(center,col,width,17*(.54-u),a*.71-1.48,PI*1.05,.56);
      this.glow(p,col,113,.76-u);
    } else if(f.kind==='holy'||f.kind==='level'||f.kind==='perk'||f.kind==='boss') {
      const shield=f.heroArt==='shield';
      const ink=shield ? 0x5fdfff : f.heroArt==='heal' ? 0x5effab : 0xffcb48;
      if(shield) this.b.shell.at(base,ink,56*k,73*k,56*k,0,a*.35);
      const r=f.kind==='boss' ? 127 : 48;
      this.arc(base,ink,r,4*k,a,TAU,0,u*73);
      for(let j=0;j<9;j++) {
        const d=a+j*TAU/9;
        const q=offset(p,cos(d)*r,16+u*(103+sin(5*j)*44),sin(d)*r);
        this.glow(q,ink,41*k,.96);
        this.b.crystal.at(q,ink,6*k,25*k,7*k,.16,a);
      }
    } else if(f.kind==='magic' && f.heroArt) {
      const ice=f.heroArt==='frost',ink=ice ? 0x50cfff : tint(f.color);
      for(let j=0;j<12;j++) {
        const b=j*TAU/12;
        const q=offset(base,f.n*.4*cos(b),0,f.n*.4*sin(b));
        if(ice) this.b.crystal.at(q,ink,23*k,151*sin(PI*Math.sqrt(u)),21*k,.35*sin(b),j,-.35*cos(b));
        else if (f.from) {
          q.lerp(this.at(f.from),ease(u));q.y+=sin(PI*u)*(73+cos(j*14)*37);
          this.glow(q,ink,54*k,2);
        }
      }
      this.arc(base,ink,max(32,f.n*.5)*ease(u*2),6*k,a);
      this.shine(base,ink,k*.85);
    } else if (f.kind==='dirt') {
      this.smoke(p,u,5,69,0x987e68);
    } else if (f.kind==='moon') {
      this.arc(offset(p,0,45,0),0xff6879,94,5*k,a,4,1.2);
    } else {
      const fire=f.kind==='fire', energy=f.kind==='magic';
      const ink=fire ? 0xff6922 : energy ? 0xb162ff : f.heroArt==='fan' ? 0x52ffbf : 0xffdb6e;
      const r=energy ? max(48,f.n*.42) : fire ? 87 : 46;
      this.glow(p,ink,r*2*k,1.65*k);
      this.arc(p,ink,r*ease(u*3),3*k,a,TAU,energy ? .24 : 1.02);
      this.spray(p,ink,u,1,fire||energy ? 12 : 6,r,fire);
      if (fire) this.smoke(p,u,5,83,0x98736a);
      this.shine(p,ink,k*(energy||fire ? .58 : .23));
    }
  }

  private shots(g:ScrollBattle,clock:number) {
    for(const s of g.shots) {
      const p=this.at(s),v=new Vector3(s.vx,s.vz,-s.vd).normalize();
      const ink=s.flight?.color ? tint(s.flight.color) : s.owner<0 ? 0xff8032 : s.kind==='bolt' ? 0xc85aff : 0x65ffd1;
      const back=p.clone().addScaledVector(v,-37);
      this.b.needle.link(back,p.clone().addScaledVector(v,-95),ink,3,.67);
      this.glow(back,ink,32,.82);
      if(s.flight && (s.flight.by.length||s.flight.pad>=5)) {
        this.glow(p,ink,55+s.flight.pad*4,1.5);
        this.b.needle.link(back,p,ink,6+s.flight.pad,.84);
      }
      if(s.kind==='bomb'||s.kind==='stone') {
        this.b.rock.at(p,0x864335,15,14,15,clock*5,clock*7);
        this.glow(back,0xff7812,34);
      } else if(s.kind==='bolt') {
        this.b.shell.at(p,ink,16);
        this.glow(p,ink,66,2);
      } else if(s.kind==='bullet') {
        this.b.needle.link(p.clone().addScaledVector(v,-70),p,0xfff2b0,4,1.4);
        this.glow(p,0xffe08a,26,1.4);
      } else {
        this.b.arrow.link(back,p,0xa86528,4.2);
        this.b.arrow.link(back,p.clone().addScaledVector(v,-26),0xffc25b,7.5);
        this.b.arrow.link(p,p.clone().addScaledVector(v,16),0xe4eef7,8);
      }
    }
    for(const s of g.impacts) {
      if(s.orb) {
        const t=1-s.delay/s.orb.duration;
        const point=(v:number)=>{
          const q=basicPoint(s.orb!,max(0,v));
          return new Vector3(q.x,q.z,-q.depth);
        };
        const p=point(t);
        if(s.orb.kind==='arrow') {
          // 山なりの矢：進む向きに矢を向ける（DECISIONS 717）。
          const ink=s.flight?.color ? tint(s.flight.color) : 0x65ffd1;
          const tail=point(t-.05);
          for(let j=0;j<6;j++) this.b.needle.link(point(t-.03*(j+1)),point(t-.03*j),ink,(7-j)*.8);
          this.b.arrow.link(tail,p,0xa86528,4.2);
          this.b.arrow.link(p,p.clone().addScaledVector(p.clone().sub(tail).normalize(),16),0xe4eef7,8);
          if(s.flight?.color) this.glow(p,ink,60,1.5);
        } else {
          const ink=s.flight?.color ? tint(s.flight.color) : 0xd787ff;
          for(let j=0;j<9;j++) this.b.needle.link(point(t-.032*(j+1)),point(t-.032*j),ink,(10-j)*.97);
          this.glow(p,ink,100,2);
          this.b.shell.at(p,0xf7aaff,16);
        }
      } else {
        const p=offset(this.ground(s),304*s.delay,1040*s.delay,0);
        this.arc(this.ground(s),0xffb650,s.radius,2);
        this.b.rock.at(p,0xbd5222,37,42,36,clock*9,clock*4);
        this.b.needle.link(p,offset(p,62,191,0),0xff690e,36,1.6);
        this.glow(p,0xff7524,171,1.85);
        this.shine(p,0xff7524,.72);
      }
    }
  }

  draw(g:ScrollBattle,fx:readonly Fx[],clock:number) {
    this.terrain=g.terrain;
    this.flash=0;this.light.intensity=0;
    for(const batch of this.batches) batch.begin();
    if(g.boss&&g.warning) this.charge(g);
    // 優先順位は予告、ボス技、飛翔体、味方の大技、通常ヒットの順。
    for(const f of fx) if(f.bossArt) this.effect(f,g);
    this.shots(g,clock);
    this.fields(g,clock);
    for(const f of fx) if(f.heroArt||(!f.bossArt&&(f.kind==='blast'||f.kind==='meteor'))) this.effect(f,g);
    for(const f of fx) if(!f.bossArt&&!f.heroArt&&f.kind!=='blast'&&f.kind!=='meteor') this.effect(f,g);
    for(const batch of this.batches) batch.end();
  }
}
