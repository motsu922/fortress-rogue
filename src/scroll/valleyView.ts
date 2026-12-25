import { clamp, type Point, type ScrollBattle, type Shot } from '../core/scrollBattle';
import { PARTY, TRIANGLE, VALLEY } from '../data/scroll';
import { triangleArc, triangleHit, type TriangleShot } from '../core/triangleShot';
import { MeadowView } from './view';
import { bank, meadowProps, NEAR, PERIOD, UNIT, valleyGround, type Prop } from './valleyArt';

const { PI, sin, cos, round } = Math;
const TAU = 2 * PI;
const TILT = .53, FOCAL = 1420, ZOOM = 1.19;
const scaleAt = (d: number) => ZOOM / (1 + d / FOCAL);
const depthAt = (dy: number) => dy / (ZOOM * TILT - dy / FOCAL);
export function project(p: Point, cx: number, ground: number) {
  const d = p.depth ?? 0, k = scaleAt(d);
  return { x: 640 + (p.x - cx) * k, y: ground - (TILT * d + p.z) * k, k };
}
export function unproject(x: number, y: number, cx: number, ground: number): Point {
  const depth = depthAt(ground - y);
  return { x: cx + (x - 640) / scaleAt(depth), z: 0, depth };
}

type Ctx = CanvasRenderingContext2D;
function spot(c: Ctx, x: number, y: number, r: number, ink: string) {
  const a = c.createRadialGradient(x, y, 0, x, y, r);
  a.addColorStop(0, ink); a.addColorStop(1, 'transparent');
  c.fillStyle = a; c.fillRect(x-r, y-r, r*2, r*2);
}

// 斜め上から投影した地面・ビルボード・照準はすべて同じカメラを使う。
export class ValleyView extends MeadowView {
  private groundArt = valleyGround();
  private village = meadowProps();
  private silhouettes = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  private focus = 572;
  private blurred = new Map<HTMLCanvasElement, HTMLCanvasElement>();

  override reset() {
    super.reset();
    this.focus = 572;
  }

  override screenToWorld(x: number, y: number) {
    return unproject(x, y, this.focus, this.ground);
  }

  override pick(g: ScrollBattle, x: number, y: number) {
    return g.heroes.filter(h => h.hp).sort((a,b) => a.depth-b.depth).find(h => {
      const p = project(h, this.focus, this.ground);
      return Math.abs(p.x-x) < 41*p.k && y > p.y-82*p.k && y < p.y+12*p.k;
    });
  }

  private floor(c: Ctx) {
    const w = c.canvas.width, h = c.canvas.height;
    c.fillStyle = '#829270'; c.fillRect(0,0,w,h);
    // 同じ奥行きの一列を横に貼る。遠景ほど1行あたりの地面が広くなる。
    for (let i = 0; i < h; i += 2) {
      const depth = depthAt(this.ground-i);
      const y = Math.floor((depth-NEAR)/UNIT);
      if (y >= this.groundArt.height || y < 0) continue;
      const k = scaleAt(depth);
      const rows = Math.max(1, round(1 / (k*TILT)));
      const left = this.focus - 640/k;
      const u = round(((left % PERIOD) + PERIOD) % PERIOD / UNIT);
      const width = Math.min(this.groundArt.width-u, Math.ceil(1280/k/UNIT));
      const span = round(width*k*UNIT);
      c.drawImage(this.groundArt,u,y,width,rows,0,i,span,2);
      if (span < w) c.drawImage(this.groundArt,0,y,Math.ceil((w-span)/k/UNIT),rows,span,i,w-span,2);
    }
    c.save(); c.globalCompositeOperation = 'screen';
    for (let j = Math.floor(this.focus/12)-100; j < this.focus/12+100; j++) {
      const x = j*12 + 14*sin(this.clock*.49+j*3.8);
      const depth = bank(x)+35+114*(1+sin(j*14))/2;
      const p = project({x, depth, z:0},this.focus,this.ground);
      c.fillStyle = 'rgba(255,249,187,' + (.42+.4*sin(this.clock*2.9+j)) + ')';
      c.fillRect(round(p.x),round(p.y),round(9+6*cos(j)),2);
      if (j%7===0) c.fillRect(round(p.x)+4,round(p.y)-3,2,8);
    }
    c.restore();
  }

  private prop(c: Ctx, obj: Prop, shadow: boolean) {
    const { img, scale } = obj;
    const p = project({ x:obj.x, depth:obj.depth, z:0 },this.focus,this.ground);
    const w = round(img.width * scale * p.k), h = round(img.height * scale * p.k);
    const x = round(p.x), y = round(p.y);
    if (x < -w || x > 1280+w || y < 0 || y-h > c.canvas.height) return;
    if (shadow) {
      let mask = this.silhouettes.get(img);
      if (!mask) {
        mask = document.createElement('canvas'); mask.width = img.width; mask.height = img.height;
        const t = mask.getContext('2d')!; t.drawImage(img,0,0); t.globalCompositeOperation = 'source-in';
        t.fillStyle = '#132531'; t.fillRect(0,0,img.width,img.height);
        this.silhouettes.set(img,mask);
      }
      c.save(); c.translate(x,y); c.transform(1,0,-.67,-.36,0,0);
      c.globalAlpha = .43;
      c.drawImage(mask,-round(w/2),-h,w,h);
      c.restore();
      return;
    }
    if (obj.depth < -225 || obj.depth > 718) {
      let soft = this.blurred.get(img);
      if (!soft) {
        soft = document.createElement('canvas'); soft.width = img.width; soft.height = img.height;
        const t = soft.getContext('2d')!;
        t.filter = 'blur(1.8px)'; t.drawImage(img,0,0);
        this.blurred.set(img,soft);
      }
      c.drawImage(soft,x-round(w/2),y-h,w,h);
    } else c.drawImage(img,x-round(w/2),y-h,w,h);
    if (obj.mill) {
      c.save(); c.translate(x-w*.058, y-h*.716);
      c.rotate(PI*.17+this.clock*.32);
      c.drawImage(this.village.sails,-w*.47,-w*.47,w*.94,w*.94);
      c.restore();
    }
  }

  private scenery(c: Ctx, front: boolean) {
    const h = c.canvas.height;
    if (!front) this.floor(c);
    const visible = this.village.props.filter(o => (front ? o.depth < 0 : o.depth > 0) && Math.abs(o.x-this.focus) < 1350);
    if (front) {
      // 画面下の植え込みが最前列の足元を隠さないよう、手前の帯だけを下げる。
      c.save();
      c.translate(0,Math.max(0, (724-h)*.26));
    }
    for (const obj of visible) this.prop(c,obj,true);
    for (const obj of visible) this.prop(c,obj,false);
    if (front) { c.restore(); return; }
    const light = c.createLinearGradient(0,0,0,h);
    light.addColorStop(0,'#ffe2b69e'); light.addColorStop(.21,'#ffeabd35');
    light.addColorStop(.42,'#f7fbdb00'); light.addColorStop(.72,'#1e523c0a'); light.addColorStop(1,'#09253395');
    c.fillStyle = light; c.fillRect(0,0,1280,h);
    // 林の切れ間から道を横切る木陰。
    c.save(); c.translate(-this.focus%1170,0); c.transform(1,0,.83,1,0,0);
    for(let x=-1170;x<2800;x+=1170) {
      const shade = c.createLinearGradient(x,0,x+750,0);
      shade.addColorStop(0,'#17343600'); shade.addColorStop(.23,'#18373f52');
      shade.addColorStop(.4,'#122b3f70'); shade.addColorStop(.52,'#10203720');
      shade.addColorStop(.65,'#16294339'); shade.addColorStop(1,'#16243200');
      c.fillStyle=shade; c.fillRect(x,0,750,h);
    }
    c.restore();
  }

  private ring(at: Point, r: number, color: string, stroke: string, weight: number) {
    const c = this.ctx;
    c.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = i * TAU / 64;
      const p = project({ x:at.x+cos(a)*r, depth:(at.depth ?? 0)+sin(a)*r, z:0 },this.focus,this.ground);
      c.lineTo(p.x,p.y);
    }
    c.closePath(); c.fillStyle=color; c.fill();
    c.lineWidth=weight; c.strokeStyle=stroke; c.stroke();
  }

  /** 陣は足元、弓なりの予測線はキャラの手前に描く。 */
  private formation(s: TriangleShot, opacity: number, impact = false) {
    const c = this.ctx;
    const vertices = [s.to, ...s.anchors].map(p => project(p, this.focus, this.ground));
    const [end] = vertices;
    c.save();
    c.globalAlpha = opacity;
    const light = c.createLinearGradient(vertices.at(-1)!.x,0,end.x+1,0);
    light.addColorStop(0, '#49deca77');
    light.addColorStop(1, '#ffdf704d');
    c.fillStyle = impact ? '#fff29b99' : light;
    c.lineJoin = 'round';
    c.beginPath();
    for (const v of vertices) c.lineTo(v.x,v.y);
    c.closePath();
    c.fill();
    c.lineWidth = 7; c.strokeStyle = '#16395499'; c.stroke();
    c.lineWidth = 3; c.strokeStyle = impact ? '#fffbc4' : '#8affea'; c.stroke();
    for (const v of vertices.slice(1)) {
      spot(c,v.x,v.y,55,'#53ffdcce');
      c.save(); c.translate(v.x,v.y); c.scale(1,.55); c.rotate(PI/4);
      c.fillStyle='#c5fff6'; c.fillRect(-8,-8,16,16); c.strokeRect(-14,-14,28,28);
      c.restore();
    }
    this.ring(s.to,TRIANGLE.directRadius,'#ffc11d52','#5c32199c',8);
    this.ring(s.to,TRIANGLE.directRadius,'#ffaf181b','#ffe77a',4);
    c.restore();
  }

  private trajectory(s: TriangleShot, progress?: number) {
    const c = this.ctx;
    const at = (t: number) => project(triangleArc(s,t),this.focus,this.ground);
    const end = progress ?? 1, start = progress === undefined ? 0 : Math.max(0, end-.36);
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i <= 36; i++) {
      const p = at(start + (end-start)*i/36);
      c.lineTo(p.x,p.y);
    }
    c.strokeStyle = '#593216c4'; c.lineWidth = 8; c.stroke();
    c.strokeStyle = '#ffbc27'; c.lineWidth = 5; c.stroke();
    c.strokeStyle = '#fff8cb'; c.lineWidth = 2; c.stroke();
    const p = at(end);
    spot(c,p.x,p.y,57,'#ffd146ee');
    c.translate(p.x,p.y);
    if (progress === undefined) {
      c.fillStyle = '#fffde3';
      for (let i=0;i<4;i++) {
        c.rotate(PI/2);
        c.fillRect(6,-2,12,4);
      }
    } else {
      const prev = at(end-.02);
      c.rotate(Math.atan2(p.y-prev.y,p.x-prev.x));
      c.drawImage(this.art.images.arrow,-54,-9,72,18);
    }
    c.restore();
  }

  private actors(g: ScrollBattle) {
    const c = this.ctx;
    const list = [...g.heroes, ...g.enemies].filter(b => b.dead < .62 && Math.abs(b.x-this.focus)<890)
      .sort((a,b) => b.depth-a.depth);
    for (const b of list) {
      const p = project({ ...b,z:0 },this.focus,this.ground);
      const boss = 'boss' in b && b.boss, r = p.k*(boss ? 99 : 42);
      c.save(); c.translate(p.x,p.y); c.rotate(.31); c.scale(1,.35);
      spot(c,r*.37,0,r*1.27,'#0b151ed6'); c.restore();
      if ('index' in b && b.hp) {
        this.ring(b,34,'#142d3d36',PARTY[b.index].color+'a9',2);
      }
    }
    if (g.warning) for (const mark of g.marks) {
      const radius = g.gate ? VALLEY.flame : VALLEY.sweep;
      this.ring(mark,radius,'#c308254a','#ffceb2',6);
      this.ring(mark,radius,'#ef19232e','#fa4436',3);
      this.ring(mark,radius*(1-g.warning/1.55),'#ff35263a','#ffc773',2);
    }
    if (g.sight) {
      c.fillStyle = '#0c0c2691';
      c.fillRect(0,0,1280,c.canvas.height);
      this.formation(g.sight,1);
      for (const e of g.enemies) {
        if (!e.awake || !e.hp) continue;
        const hit = triangleHit(g.sight,e);
        if (hit) this.ring(e,e.boss ? 79 : 33,'#fff4c53b',hit === 'direct' ? '#ffdc5b' : '#a2ffe4',4);
      }
    }
    if (g.flight) this.formation(g.flight.shot,.68);
    for (const f of this.fx) if (f.formation && f.age < .44) {
      this.formation(f.formation,1-f.age/.44,true);
    }
    for (const b of list) {
      const hero = 'index' in b;
      const p = project({...b,z:0},this.focus,this.ground);
      c.save(); c.translate(round(p.x),round(p.y)); c.scale(p.k,p.k); c.translate(-round(b.x),-this.ground);
      const anim = this.anim(b, hero ? !b.grounded : b.tell > 0 || !!(b.boss && g.warning));
      this.unit(b,hero ? PARTY[b.index].id : b.id,anim,hero,g.manual && b===g.hero,!hero && b.boss,b.x*.003);
      c.restore();
    }
  }

  private projectile(s: Shot) {
    const c = this.ctx;
    const p = project(s,this.focus,this.ground);
    const next = project({x:s.x+s.vx*.05,depth:s.depth+s.vd*.05,z:s.z+s.vz*.05},this.focus,this.ground);
    const arrow = s.kind !== 'bomb' && s.kind !== 'bolt';
    const img = this.art.images[arrow ? 'arrow' : s.kind === 'bomb' ? 'bomb' : 'orb'];
    c.save(); c.translate(p.x,p.y); c.scale(p.k,p.k);
    c.rotate(Math.atan2(next.y-p.y,next.x-p.x));
    const trail = c.createLinearGradient(-90,0,0,0);
    const ink = s.owner < 0 ? '#ff8334' : s.kind === 'bolt' ? '#d783ff' : '#a7ffda';
    trail.addColorStop(0,'transparent'); trail.addColorStop(1,ink);
    c.fillStyle = trail; c.fillRect(-90,-3,90,6);
    c.globalCompositeOperation='lighter'; spot(c,0,0,40,ink); c.globalCompositeOperation='source-over';
    if (arrow) c.drawImage(img,-27,-6,54,12);
    else c.drawImage(img,-17,-17,34,34);
    c.restore();
  }

  private lighting(c: Ctx) {
    const h = c.canvas.height;
    c.save(); c.globalCompositeOperation = 'screen';
    spot(c,322,25,580,'#ffcd7e77');
    const x = 205 + sin(this.focus * .002)*196;
    c.save(); c.transform(1,0,.58,1,x-100,0);
    for (const i of [0,215,262,767]) {
      const ray = c.createLinearGradient(i,0,i+147,0);
      ray.addColorStop(0,'#ffefa300'); ray.addColorStop(.48,'#ffdfa31c'); ray.addColorStop(1,'#ffefa300');
      c.fillStyle = ray; c.fillRect(i,0,147,h*.76);
    }
    c.restore();
    for (let i = 0; i < 57; i++) {
      const u = ((i*227 - this.clock*12-this.focus*.82)%1380+1380)%1380-50;
      const v = h*.12+(i*167%Math.floor(h*.77))+sin(this.clock*.7+i)*18;
      const t = .5 + .48*sin(this.clock*1.9+i*5);
      c.globalAlpha = t; spot(c,u,v,6+t*6,'#ffb241c9'); c.fillStyle='#ffebb1'; c.fillRect(u,v,3,3);
    }
    c.restore();
    c.save(); c.translate(640,h*.47); c.scale(1,h/1050);
    const vignette = c.createRadialGradient(0,0,343,0,0,840);
    vignette.addColorStop(0,'#19112400'); vignette.addColorStop(.7,'#12112a45'); vignette.addColorStop(1,'#0d0d1bba');
    c.fillStyle=vignette; c.fillRect(-640,-550,1280,1140); c.restore();
  }

  override draw(g: ScrollBattle, dt: number, aim?: Point) {
    const c = this.ctx;
    this.clock += dt;
    this.ground = round(c.canvas.height*.49+69);
    const rear = Math.min(...g.heroes.filter(h=>h.hp).map(h=>h.x));
    const center = clamp(g.manual ? g.hero.x+186 : Math.min(g.travel+186,rear+433),465,g.edge-165);
    this.focus += (center-this.focus)*(1-Math.exp(-dt*6));
    this.camera = this.focus-640;
    c.imageSmoothingEnabled = false;
    this.scenery(c,false);
    this.actors(g);
    for (const s of g.shots) this.projectile(s);
    if (g.flight) this.trajectory(g.flight.shot,g.flight.elapsed / g.flight.shot.duration);
    for (const s of g.impacts) {
      this.ring(s,s.radius,'#f6872c36','#ffec8e',2);
      const p = project(s,this.focus,this.ground);
      const x=p.x+320*s.delay, y=p.y-1050*s.delay;
      spot(c,x,y,88,'#ff7321ee');
      c.fillStyle='#ff9c38'; c.beginPath(); c.moveTo(x+62,y-172); c.lineTo(x-25,y-8); c.lineTo(x+28,y+5); c.fill();
      c.fillStyle='#ffffab'; c.beginPath(); c.arc(x,y,28,0,TAU); c.fill();
    }
    for (const f of this.fx) {
      const p = project(f,this.focus,this.ground);
      if (f.kind === 'blast') {
        if (f.age<.45) this.ring(f,f.n*Math.min(1,f.age*4),'#ffe66942','#fff0ab',16*(.47-f.age));
      } else {
        c.save();
        c.translate(round(p.x),round(p.y)); c.scale(p.k,p.k); c.translate(-round(f.x),-round(this.ground-f.z));
        const start = f.from && project(f.from,this.focus,this.ground);
        const from = start ? {x:f.x+(start.x-p.x)/p.k,z:f.z-(start.y-p.y)/p.k} : undefined;
        this.effect({...f,from},g);
        c.restore();
      }
      f.age+=dt;
    }
    this.fx=this.fx.filter(f=>f.age<.76);
    this.scenery(c,true);
    if (aim) {
      const start = project({...g.hero,z:g.hero.z+35},this.focus,this.ground);
      const p = project({...aim,z:0},this.focus,this.ground);
      this.ring(aim,g.hero.index===2 ? 185 : 45,'#ffe97938','#fff6bd',3);
      c.strokeStyle='#fffaaf'; c.lineWidth=4;
      c.beginPath(); c.moveTo(start.x,start.y); c.lineTo(p.x,p.y); c.stroke();
      c.fillStyle='#fff'; c.fillRect(p.x-12,p.y-2,24,4); c.fillRect(p.x-2,p.y-12,4,24);
    }
    this.lighting(c);
    this.numbers.draw(c,dt,p=>project(p,this.focus,this.ground));
    if (g.sight) this.trajectory(g.sight);
    if (g.combo >= 5) this.text(g.combo + ' HIT', 1173, 170, 30, '#ffed90', '#722339');
  }
}
