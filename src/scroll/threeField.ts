import {
  BufferGeometry, Camera, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group,
  HemisphereLight, InstancedMesh, LinearFilter, Material, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  NearestFilter, Object3D, PlaneGeometry, PointLight, RepeatWrapping, Scene, SRGBColorSpace, Texture,
  WebGLRenderer,
} from 'three';
import { Rng } from '../core/rng';
import type { ScrollBattle, ScrollEvent } from '../core/scrollBattle';
import { surfaceHeight } from '../core/valleyTerrain';
import { VALLEY, type ValleyLand, type ValleyTerrain } from '../data/scroll';
import { EYE, TILT, ZOOM, ZOOM_NEAR, panoramaFrame, projection, scaleAt } from './valleyCamera';
import { NEAR, PERIOD, UNIT, type Prop } from './valleyArt';
import { BANK_DEPTH } from './valleyLayers';
import { BattleParticles, type Mouth } from './battleParticles';

export interface Scenery {
  sky:HTMLImageElement; ground:HTMLCanvasElement; middle:HTMLCanvasElement; front:HTMLCanvasElement;
  village:{props:Prop[];sails:HTMLCanvasElement}; terrain:ValleyTerrain; land:ValleyLand; end:number; focalY:number;
}
const {cos,sin,PI,abs,max}=Math;
const TILE=36;
/** 地形を戦場の左右の外まで延ばす長さ。いちばん引いた視界でも切れ目を見せない（DECISIONS 752） */
const SIDE=2000;
/** 立体の背景だけを粗く描いて拡大する。重い端末はコマの間隔を見て自動で一段ずつ下げる（DECISIONS 752） */
const DETAIL=[.8,.6,.45];
const SLOW=.024;
type PropBatch = { layer:InstancedMesh; items:Prop[]; front:boolean };
const edgeColors:Record<ValleyLand,number[]> = {
  meadow:[0x53812b,0xaec950,0x2d7145],autumn:[0xea9934,0xa45721,0xc5a34a],
  ash:[0x382030,0x5c363f,0xb34c24],ruins:[0x4f4567,0x736486,0x414066],ice:[0x8cbbd6,0xdbf7ff,0x688fac],
};

function texture(source:HTMLCanvasElement|HTMLImageElement,sharp=false) {
  const t=source instanceof HTMLCanvasElement ? new CanvasTexture(source) : new Texture(source);
  t.colorSpace=SRGBColorSpace;
  t.magFilter=sharp ? NearestFilter : LinearFilter;
  t.needsUpdate=true;
  return t;
}

// 一枚の地形メッシュ。道、草原、対岸を同じ断面でつなぎ、土手の小さな凹凸は外周だけに足す。
function landscape(end:number,terrain:ValleyTerrain) {
  const width=Math.ceil((end+2*SIDE)/TILE);
  const p:number[]=[], uv:number[]=[], indices:number[]=[], shade:number[]=[];
  // 広い視界の手前にも8列延長。画面下の草地だけを折り返し、テクスチャの追加を避ける。
  const extra=8,rows=36;
  for (let j=-extra;j<=rows;j++) {
    const d=NEAR+j*27;
    for (let i=0;i<=width;i++) {
      const x=i*TILE-SIDE;
      const hill=Math.min(1,max(0,d-VALLEY.back,VALLEY.front-d)/105);
      const wave=sin(x*.023+d*.041)+sin(x*.013-d*.02)+.76*cos(x*.084+d*.026);
      const rise=surfaceHeight(terrain,x,d);
      const height=rise+hill*(6+wave*3.5);
      p.push(x,height,-d);
      uv.push(x/PERIOD,1-abs(d-NEAR)/UNIT/1024);
      const value=.81+.0021*rise+.085*sin(x*.007+d*.004)+.035*wave;
      shade.push(value,value,value);
      if (i && j>-extra) {
        const k=(j+extra)*(width+1)+i, a=k-width-2;
        indices.push(a,a+1,k, a,k,k-1);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new Float32BufferAttribute(shade,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

export class ThreeField {
  private readonly scene=new Scene();
  private readonly camera=new Camera();
  private readonly renderer:WebGLRenderer;
  private readonly sky:Texture;
  private readonly fx?:BattleParticles;
  private readonly particles=new Group();
  private readonly sun=new DirectionalLight(0xffeabf,2.1);
  private readonly fill=new HemisphereLight(0xd8eaff,0xac8c99,1.88);
  private readonly flare=new PointLight(0xff9966,0,505,1.65);
  private readonly sails:Mesh[]=[];

  private readonly banks:Mesh[]=[];
  private readonly props:PropBatch[]=[];
  private readonly plane=new PlaneGeometry();
  private readonly surfaces=new Map<HTMLCanvasElement,MeshBasicMaterial>();
  private readonly shadow:InstancedMesh;
  private readonly temp=new Object3D();
  private lost=false;
  private sized=false;
  private level=0;
  private pace=0;
  private late=0;

  /** 設定の画質「低」なら、はじめから一段粗く */
  lighten() { this.level=DETAIL.length-1; }

  /** 実際のコマの間隔（秒）。遅いコマが2秒ほど続いたら一段粗くする。上げ直しはしない（見た目がちらつくため） */
  measure(dt:number,target:number) {
    this.pace+=(dt-this.pace)*.06;
    this.late=this.pace>max(SLOW,target*1.35) ? this.late+dt : 0;
    if(this.late<2||this.level>=DETAIL.length-1) return;
    this.level++;this.late=this.pace=0;
  }

  static create(art:Scenery,mouth?:Mouth) {
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power',stencil:false});
    if (!gl) return;
    try { return new ThreeField(art,mouth,gl); }
    catch (error) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      console.warn('立体表示を初期化できなかったため軽量描画に切り替えました',error);
    }
  }

  /** ここで作った絵。片付けるときに返す */
  private readonly made:HTMLCanvasElement[]=[];

  private constructor(private art:Scenery,mouth:Mouth|undefined,gl:WebGL2RenderingContext) {
    const canvas=gl.canvas as HTMLCanvasElement;
    this.renderer=new WebGLRenderer({canvas,context:gl,alpha:false,antialias:false});
    canvas.addEventListener('webglcontextlost',()=>{this.lost=true;});
    canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;});
    this.camera.position.z=EYE;
    this.sky=texture(art.sky);
    this.scene.background=this.sky;
    this.sun.position.set(-470,810,265);
    if (art.land==='ash') {
      this.sun.color.set(0xff997c);
      this.fill.color.set(0xf9ccfa);
    } else if (art.land==='ice'||art.land==='ruins') this.sun.color.set(0xdbe7ff);
    this.scene.add(this.sun,this.fill,this.flare);
    const ground=texture(art.ground);
    ground.wrapS=RepeatWrapping;
    const surface=new Mesh(landscape(art.end,art.terrain),new MeshLambertMaterial({
      map:ground,vertexColors:true,transparent:true,depthWrite:false,
    }));
    surface.renderOrder=-100; this.scene.add(surface);
    this.shadow=this.makeShadows();
    this.makeBorder();
    for (const [image,d,size] of [[art.middle,BANK_DEPTH.middle,1.32],[art.front,BANK_DEPTH.front,1.83]] as const) {
      const mat=this.paint(image);
      mat.map!.wrapS=RepeatWrapping;
      if (d>0) {
        // 奥の草むらも地面と同じワールド座標に固定。ズームや移動で斜面上を滑らせない。
        const width=art.end+2*SIDE;
        const bank=new PlaneGeometry(width,image.height*size,Math.ceil(width/24),1);
        const pos=bank.getAttribute('position');
        for(let i=0;i<pos.count;i++) {
          const x=pos.getX(i)+width/2-SIDE;
          pos.setXY(i,x,pos.getY(i)+image.height*size/2+surfaceHeight(art.terrain,x,d)-23);
        }
        mat.map!.repeat.x=width/(image.width*size);
        const rim=new Mesh(bank,mat);
        rim.position.z=-d;rim.renderOrder=-80;
        this.scene.add(rim);
        continue;
      }
      const bank=new Mesh(this.plane,mat);
      bank.position.z=-d; bank.renderOrder=-54;
      bank.scale.set(1284/scaleAt(d),image.height*size/scaleAt(d),1);
      bank.userData.tall=image.height*size;
      mat.map!.repeat.x=1284/(image.width*size);
      this.scene.add(bank);this.banks.push(bank);
    }
    // 同じ木や岩を1回の描画にまとめる。近景と中景は別のグループにする。
    for(const front of [false,true]) {
      const groups=new Map<HTMLCanvasElement,Prop[]>();
      for(const o of art.village.props) {
        if ((o.depth<0)!==front) continue;
        if (!groups.has(o.img)) groups.set(o.img,[]);
        groups.get(o.img)!.push(o);
        if (o.mill) {
          const w=o.img.width*o.scale*.48,h=o.img.height*o.scale*.48;
          const rotor=new Mesh(this.plane,this.paint(art.village.sails));
          rotor.position.set(o.x-w*.058,h*.716+surfaceHeight(art.terrain,o.x,o.depth),1-o.depth);rotor.scale.setScalar(w*.94);
          rotor.renderOrder=-69;this.scene.add(rotor);this.sails.push(rotor);
        }
      }
      for(const [img,items] of groups) {
        let map=img;
        if(front){
          map=document.createElement('canvas');map.width=img.width;map.height=img.height;this.made.push(map);
          const c=map.getContext('2d')!;
          c.filter='blur(1.35px)';c.drawImage(img,0,0);
        }
        const mat=this.paint(map);
        if(front) mat.color.setHex(0xbbc1ce);
        const layer=new InstancedMesh(this.plane,mat,items.length);
        layer.renderOrder=front ? -58 : -70;layer.frustumCulled=false;
        this.scene.add(layer);this.props.push({layer,items,front});
      }
    }
    if(mouth) {
      this.scene.add(this.particles);
      this.fx=new BattleParticles(this.particles,this.flare,mouth);
    }
  }

  private paint(image:HTMLCanvasElement) {
    let mat=this.surfaces.get(image);
    if (!mat) {
      mat=new MeshBasicMaterial({map:texture(image,true),transparent:true,depthWrite:false,alphaTest:.02});
      this.surfaces.set(image,mat);
    }
    return mat;
  }

  private makeShadows() {
    const disk=document.createElement('canvas');disk.width=disk.height=64;
    const c=disk.getContext('2d')!;
    const color=c.createRadialGradient(32,32,0,32,32,32);
    color.addColorStop(0,'#0a1120aa');color.addColorStop(.57,'#11142465');color.addColorStop(1,'#0a112000');
    c.fillStyle=color;c.fillRect(0,0,64,64);
    const batch=new InstancedMesh(this.plane,this.paint(disk),120);
    batch.renderOrder=-75;batch.frustumCulled=false;this.scene.add(batch);return batch;
  }

  private makeBorder() {
    const shape=new BufferGeometry();
    shape.setAttribute('position',new Float32BufferAttribute([
      -1,0,0,1,0,0,.35,1,0, 0,0,-1,0,0,1,.35,1,0,
    ],3));shape.computeVertexNormals();
    const count=Math.ceil((this.art.end+1800)*.34);
    const batch=new InstancedMesh(shape,new MeshLambertMaterial({side:DoubleSide,transparent:true}),count);
    batch.frustumCulled=false;batch.renderOrder=-67;
    const rng=new Rng(1730);
    const grass=this.art.land==='meadow'||this.art.land==='autumn';
    const transforms=this.temp;
    for(let i=0;i<count;i++) {
      const d=i%2 ? rng.range(208,256) : rng.range(-314,-245);
      const x=rng.range(-700,this.art.end+1100);
      transforms.position.set(x,surfaceHeight(this.art.terrain,x,d)+2,-d);
      transforms.scale.setScalar(rng.range(1,4));
      transforms.scale.y=rng.range(3,grass ? 19 : 7);
      transforms.rotation.set(0,rng.range(0,PI),rng.range(-.48,.48));
      transforms.updateMatrix();batch.setMatrixAt(i,transforms.matrix);
      batch.setColorAt(i,new Color(rng.pick(edgeColors[this.art.land])));
    }
    this.scene.add(batch);return batch;
  }

  /** 生活の拠点は同じ地形を別の視点で一度だけ描く。戦闘のズーム値には書き込まない。 */
  draw(c:CanvasRenderingContext2D,g:ScrollBattle|undefined,fx:readonly (ScrollEvent & {age:number})[],
    focus:number,ground:number,clock:number,zoom=ZOOM,panorama?:HTMLImageElement) {
    if (this.lost) return false;
    const height=c.canvas.height,band=ground-95;
    const canvas=this.renderer.domElement;
    const w=Math.round(1280*DETAIL[this.level]),h=Math.round(height*DETAIL[this.level]);
    // 戦闘と共用するときはバッファの拡縮を避ける。最終転写で拠点の縦横比に戻る。
    if(g || !this.sized) {
      if(canvas.width!==w||canvas.height!==h) this.renderer.setSize(w,h,false);
      this.sized=true;
    }
    this.camera.position.x=focus;
    projection(height,ground,this.camera.projectionMatrix,zoom);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    const {end,focalY}=this.art;
    const sky=panorama??this.art.sky, backdrop=panorama?texture(panorama):this.sky;
    const f=panoramaFrame(sky.width,sky.height,band,focus,end,focalY);
    backdrop.repeat.set(f.w/sky.width,f.h*height/(sky.height*band));
    backdrop.offset.set(f.x/sky.width,1-f.y/sky.height-backdrop.repeat.y);
    for(const mesh of this.banks) {
      const d=-mesh.position.z, k=scaleAt(d,zoom);
      // 視界の広さが変わっても画面の横幅いっぱいを覆う。
      mesh.scale.set(1284/k,(mesh.userData.tall as number)/k,1);
      const base=height;
      mesh.position.x=focus;
      mesh.position.y=mesh.scale.y/2+(ground-base)/k-TILT*d;
      const map=(mesh.material as MeshBasicMaterial).map!;
      map.offset.x=(focus*k-642)*map.repeat.x/1284;
    }
    for(const mesh of this.sails) mesh.rotation.z=-PI*.17-clock*.32;
    this.shadow.count=0;
    const obj=this.temp;
    for(const {layer,items,front} of this.props) {
      layer.count=0;
      for(const o of items) {
        if (abs(o.x-focus)>(front ? 660 : 870)*ZOOM_NEAR/zoom) continue;
        const k=o.scale*(front ? 1 : o.mill ? .48 : .64);
        const w=o.img.width*k,h=o.img.height*k;
        obj.position.set(o.x,h/2+(front ? (ground+(g?236:132)-height)/scaleAt(o.depth,zoom) : surfaceHeight(this.art.terrain,o.x,o.depth)),-o.depth);
        obj.rotation.set(0,0,0);obj.scale.set(w,h,1);obj.updateMatrix();
        layer.setMatrixAt(layer.count++,obj.matrix);
        if (front||this.shadow.count>=120) continue;
        const len=h*.9;
        const x=o.x+len*.24,d=o.depth-len*.31;
        obj.position.set(x,1+surfaceHeight(this.art.terrain,x,d),-d);
        obj.scale.set(w*.94,len+.1,1);obj.rotation.set(-PI/2,0,.66);obj.updateMatrix();
        this.shadow.setMatrixAt(this.shadow.count++,obj.matrix);
      }
      layer.visible=layer.count>0;
      if(layer.count) layer.instanceMatrix.needsUpdate=true;
    }
    this.shadow.instanceMatrix.needsUpdate=true;
    this.particles.visible=!!g;
    if(g) this.fx?.draw(g,fx,clock);
    else this.flare.intensity=0;
    const weight=g && this.fx?this.fx.flash:0;
    this.sun.intensity=2.1*(1-weight*.66);
    this.fill.intensity=1.88*(1-weight*.55);
    this.scene.backgroundIntensity=1-weight*.62;
    this.scene.background=backdrop;
    try { this.renderer.render(this.scene,this.camera); }
    finally {
      if(panorama) { this.scene.background=this.sky;backdrop.dispose(); }
    }
    c.imageSmoothingEnabled=true;
    c.drawImage(canvas,0,0,1280,height);
    c.imageSmoothingEnabled=false;
    return true;
  }

  dispose() {
    for (const canvas of this.made) canvas.width=canvas.height=0;
    const resources=new Set<Material|Texture|BufferGeometry>([this.sky]);
    this.scene.traverse(obj=>{
      if (!(obj instanceof Mesh)) return;
      if (obj instanceof InstancedMesh) obj.dispose();
      resources.add(obj.geometry);
      const mat=obj.material;
      resources.add(mat);
      if (mat.map) resources.add(mat.map);
    });
    resources.forEach(r=>r.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
