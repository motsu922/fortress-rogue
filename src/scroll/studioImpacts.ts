import type { Point, ScrollEvent } from '../core/scrollBattle';
import type { ValleySkill } from '../data/scroll';
import trails from './impactTrails.json';

type Ribbon = 'slice'|'hook'|'wave'|'vine'|'coil'|'wing'|'bolt';
type Motes = 'stars'|'rays'|'prisms'|'embers';
type Style = ValleySkill | 'thunder' | 'flower' | 'firework';
type Screen = {x:number;y:number;k:number};
type Ctx = CanvasRenderingContext2D;
type Project = (p:Point)=>Screen;
type Hit = { point:Point; style:Style; size:number; age:number; ink:string; mirror:number };
const forms:Record<Style,[Ribbon,Ribbon,Motes]> = {
  cut:['slice','hook','rays'], fan:['hook','wave','rays'], burst:['wave','coil','embers'],
  frost:['wing','wave','prisms'], meteor:['wave','vine','embers'], thunder:['bolt','wave','rays'],
  shield:['wing','wing','prisms'], heal:['vine','vine','stars'], rally:['wave','wing','stars'],
  drain:['coil','coil','rays'], flower:['vine','wing','prisms'], firework:['wave','wave','rays'],
};
const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const accent:Partial<Record<Style,string>>={
  frost:'#68ddff',thunder:'#a194ff',meteor:'#ff7634',flower:'#ff8ec9',
  shield:'#7dccff',heal:'#6dffc9',firework:'#ffb549',
};

function impact(e:ScrollEvent) {
  const hit=e.damage?.impact;
  if(hit && e.n>0) {
    const {technique:id,art,color}=hit;
    const style:Style=id==='thunder'||id==='moon_thunder'||id==='thunder_spear'||e.damage?.tone==='thunder'?'thunder':
      id==='night_fireworks'?'firework':id==='bloom'?'flower':
      id==='frost_bolt'||id==='frozen_ground'||e.damage?.tone==='ice'?'frost':art;
    const target=e.damage!.target;
    const boss='boss' in target && target.boss;
    return {style,ink:accent[style]??color,size:boss?152:id==='smoke_flash'?146:style==='meteor'?132:103};
  }
  if(e.kind==='holy' && e.technique && (e.heroArt==='shield'||e.heroArt==='heal'||e.heroArt==='rally'))
    return {style:e.heroArt,ink:accent[e.heroArt]??e.color,size:93};
  return undefined;
}

/** AssetStudioのリボンと粒子の座標を、地形・カメラと同じ射影で描く。戦闘の乱数は使わない。 */
export class StudioImpacts {
  private hits:Hit[]=[];
  light=false;
  constructor(private readonly reduce=typeof matchMedia!=='undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {}
  reset() { this.hits.length=0; }
  get active() { return this.hits.length; }
  receive(events:readonly ScrollEvent[]) {
    if(this.reduce) return;
    for(const e of events) {
      const fx=impact(e);
      if(!fx) continue;
      const point={x:e.x,depth:e.depth??0,z:0};
      // 密集した集団はひとつの演出にまとめ、数字と予告を隠さない。
      if(this.hits.some(a=>a.style===fx.style && a.age<.17 && Math.hypot(a.point.x-e.x,(a.point.depth??0)-point.depth)<145)) continue;
      if(this.hits.length>=(this.light?2:5)) {
        if(this.hits[0].age<.12) continue;
        this.hits.shift();
      }
      this.hits.push({...fx,point,age:0,mirror:e.from && e.from.x>e.x?-1:1});
    }
  }
  draw(c:Ctx, project:Project, dt:number) {
    if(!this.hits.length) return;
    c.save();
    c.globalCompositeOperation='lighter';
    c.lineCap='round';
    for(const hit of this.hits) {
      const {point,style,size,ink,age,mirror}=hit;
      hit.age+=dt;
      const u=age/.8;
      const base=project(point);
      if(base.x< -260||base.x>c.canvas.width+260) continue;
      const [front,back,bits]=forms[style];
      const grow=1-(1-clamp(u*2.5))**3;
      const spin=(style==='drain'?-1:1)*u*(style==='cut'||style==='thunder'?.15:1.8);
      const fade=1-clamp((u-.13)/.82);
      const radius=size*base.k;
      const center=base.y-radius*.53;
      const glow=c.createRadialGradient(base.x,center,0,base.x,center,radius*1.25);
      glow.addColorStop(0,'#fff4c6');glow.addColorStop(.18,ink+'c2');glow.addColorStop(1,ink+'00');
      c.fillStyle=glow;c.globalAlpha=.72*fade*fade;
      c.fillRect(base.x-radius*1.25,center-radius*1.25,radius*2.5,radius*2.5);
      // コンパイルした座標の単位は千分の一メートル。X 横、Y 高さ、Z 手前。
      const place=(x:number,y:number,z:number,scale:number,angle:number,flip:number)=>{
        const a=Math.sin(angle), b=Math.cos(angle), k=size*.001*scale;
        return project({x:point.x+flip*k*(b*x-a*z),z:Math.max(1,k*y),depth:(point.depth??0)-k*(a*x+b*z)});
      };
      const ribbon=(kind:Ribbon, second:boolean, offset=0)=>{
        const bolt=kind==='bolt', wave=kind==='wave', blade=kind==='slice'||kind==='hook';
        const phase=u-(second?.083:0);
        if(phase<0 || (bolt&&phase>.43)) return;
        const reach=bolt||wave?1:clamp(.19+phase*(blade?5.8:2.7));
        const scale=wave ? .25+(style==='firework'&&second?.54:.81)*grow : bolt?1:.72+.32*grow;
        const flip=mirror*(second&&front===back?-1:1);
        const thin=second?.62:1;
        const opacity=fade*(bolt?.76+.24*Math.cos(u*40):1);
        const angle=offset+(bolt?0:spin*(second?-1:1));
        for(const path of trails[kind]) {
          const end=Math.min(path.length/4,Math.ceil(path.length/4*reach));
          const first=blade?Math.floor(clamp((phase-.19)*1.7)*end):0;
          if(end-first<2) continue;
          const pts:Screen[]=[], widths:number[]=[];
          for(let i=first*4;i<end*4;i+=4) {
            const p=place(path[i],path[i+1],path[i+2],scale,angle,flip);
            pts.push(p);
            widths.push((2+path[i+3]*size*p.k*.001)*thin*opacity);
          }
          // 外側の色面と、細く白い刃先を別々に描く。
          c.beginPath();
          for(const side of [-1,1]) for(let j=0;j<pts.length;j++) {
            const i=side<0?j:pts.length-j-1;
            const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
            const k=side*widths[i]/Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
            c.lineTo(p.x-(b.y-a.y)*k,p.y+(b.x-a.x)*k);
          }
          c.closePath();c.fillStyle=ink;c.globalAlpha=opacity*.56;c.fill();
          c.beginPath();for(const p of pts) c.lineTo(p.x,p.y);
          c.strokeStyle='#fff7e7';c.lineWidth=Math.max(1,4.5*base.k*thin*opacity);
          c.globalAlpha=opacity*.94;c.stroke();
          if(!this.light) {
            c.globalAlpha=opacity*.3;c.strokeStyle=ink;c.lineWidth=13*base.k*thin;c.stroke();
          }
        }
      };
      ribbon(front,false);
      if(!this.light) {
        ribbon(back,true);
        if(style==='frost') ribbon('wing',true,Math.PI*.73);
        if(style==='flower') for(let i=1;i<5;i++) ribbon('wing',true,i*Math.PI*.4);
      }
      const frame=u*24;
      const tracks=trails[bits];
      for(let i=0;i<tracks.length;i+=this.light?3:1) {
        const track=tracks[i];
        if(frame<track[0]||frame>=track[1]) continue;
        const f=6*(frame-track[0])/(track[1]-track[0]);
        const start=2+4*Math.floor(f), mix=f%1;
        const value=(j:number)=>track[start+j]*(1-mix)+track[start+4+j]*mix;
        const p=place(value(0),value(1),value(2),1,0,mirror);
        const width=Math.max(1,value(3)*size*p.k*.001);
        const len=width*(style==='frost'?4.7:bits==='stars'?1.7:2.6);
        const a=bits==='prisms'?(p.x-base.x)*.006:bits==='stars'?0:Math.atan2(p.y-base.y+size*.4*base.k,p.x-base.x)+Math.PI*.5;
        const hue=style==='firework'?['#fc89ae','#f9e262','#8fcdff'][i%3]:ink;
        if(style==='firework'||bits==='embers'||bits==='rays') {
          const tail=style==='firework'?.62:.32;
          c.globalAlpha=.65*fade;c.fillStyle=hue;
          c.beginPath();c.moveTo(p.x-width*.45,p.y);
          c.lineTo(p.x+(base.x-p.x)*tail,p.y+(center-p.y)*tail);
          c.lineTo(p.x+width*.45,p.y+width*.5);c.fill();
        }
        c.save(); c.translate(p.x,p.y); c.rotate(a);
        c.globalAlpha=fade*.92;c.fillStyle=hue;
        c.beginPath();c.moveTo(0,-len);c.lineTo(width,0);c.lineTo(0,len);c.lineTo(-width,0);c.closePath();c.fill();
        c.fillStyle='#fff9ea';c.beginPath();c.moveTo(0,-len);c.lineTo(width*.56,0);c.lineTo(0,len*.56);c.fill();
        c.restore();
      }
    }
    c.restore();
    while(this.hits.length && this.hits[0].age>=.8) this.hits.shift();
  }
}
