import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Euler, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Material,
  MeshBasicMaterial, MeshPhongMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Scene, Vector3,
} from 'three';
import {Rng} from '../core/rng';

const {sin,cos,PI}=Math;
const up=new Vector3(0,1,0);
const rotation=new Euler(0,0,0,'ZXY');
const identity=new Euler();
const axis=new Vector3();
const place=new Object3D();
const tint=new Color();

// 形状ごとに1回だけ送る。上限に達したら余分な火花だけを間引く。
export class Batch {
  private mesh:InstancedMesh;
  constructor(scene:Scene,shape:BufferGeometry,material:Material,order:number,private limit:number) {
    const m=this.mesh=new InstancedMesh(shape,material,limit);
    m.frustumCulled=false;m.renderOrder=order;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.setColorAt(0,tint);m.instanceColor!.setUsage(DynamicDrawUsage);
    scene.add(m);
  }
  begin(){ this.mesh.count=0; }
  end(){
    this.mesh.visible=this.mesh.count>0;
    if(this.mesh.count) {
      this.mesh.instanceMatrix.needsUpdate=true;
      this.mesh.instanceColor!.needsUpdate=true;
    }
  }
  private put(color:number,gain:number) {
    const m=this.mesh;
    if (m.count>=this.limit) return;
    place.updateMatrix();
    m.setMatrixAt(m.count,place.matrix);
    m.setColorAt(m.count++,tint.setHex(color).multiplyScalar(gain));
  }
  at(p:Vector3, color:number, x:number, y=x, z=x, pitch=0, turn=0, roll=0, gain=1) {
    if(x<.02 || y<.02 || gain<=0) return;
    place.position.copy(p);place.scale.set(x,y,z);
    place.quaternion.setFromEuler(pitch||turn||roll ? rotation.set(pitch,turn,roll) : identity);
    this.put(color,gain);
  }
  link(a:Vector3,b:Vector3,color:number,width:number,gain=1) {
    if(width<.02 || gain<=0) return;
    axis.subVectors(b,a);
    const length=axis.length();
    if(length<.02) return;
    place.position.lerpVectors(a,b,.5);place.scale.set(width,length,width);
    place.quaternion.setFromUnitVectors(up,axis.divideScalar(length));
    this.put(color,gain);
  }
}

// 各頂点を同じ関数で歪ませる。隣の面と頂点が離れず、回転時も割れ目から背景が漏れない。
function fracture(gem:boolean) {
  const geometry=gem ? new CylinderGeometry(.03,.85,1,6,3,false).translate(0,.5,0) : new IcosahedronGeometry(1,1);
  const mesh=geometry.index ? geometry.toNonIndexed() : geometry;
  const v=mesh.getAttribute('position'), colors=[];
  for(let i=0;i<v.count;i++) {
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
    const noise=sin(12*x+5*z)*cos(22*y-4*x);
    const r=gem ? (y<.1 ? .68 : y<.5 ? 1.29 : 1.46) : 1+.25*noise+.12*sin(x*7-y*3);
    v.setXYZ(i,x*r+.14*y*y,gem ? y+.055*sin(z*5) : y*r,z*r);
    const k=.75+.18*noise;
    colors.push(k,k,Math.min(1,k+.07));
  }
  mesh.setAttribute('color',new Float32BufferAttribute(colors,3));mesh.computeVertexNormals();
  return mesh;
}

function cloud(smoke:boolean) {
  const img=document.createElement('canvas');
  img.width=img.height=96;
  const c=img.getContext('2d')!,r=new Rng(493);
  const n=smoke ? 90 : 1;
  for (let j=0;j<n;j++) {
    const a=r.range(0,PI*2),d=smoke ? r.range(0,29) : 0;
    const radius=smoke ? r.range(6,19) : 48;
    const x=48+cos(a)*d, y=48+sin(a)*d;
    const g=c.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,smoke ? '#ffffff49' : '#fff');
    g.addColorStop(.33,smoke ? '#eeeeee29' : '#ffffff73');
    g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  return new CanvasTexture(img);
}

// 花弁の根から先へ幅を変え、両端を巻き上げた曲面。開花は根を軸に回す。
function petal() {
  const shape=new PlaneGeometry(1,1,10,16);
  const p=shape.getAttribute('position');
  for(let i=0;i<p.count;i++) {
    const u=p.getX(i)*2,v=p.getY(i)+.5;
    const w=Math.pow(Math.max(0,sin(PI*v)),.58)*(.64+v*.55);
    p.setXYZ(i,u*w,.11*v*v+.26*u*u*w+.16*sin(v*PI*1.6),v);
  }
  shape.computeVertexNormals();
  return shape;
}

export function particleBatches(scene:Scene) {
  const glow=new MeshBasicMaterial({transparent:true,blending:AdditiveBlending,depthWrite:false});
  const lit=new MeshStandardMaterial({transparent:true,vertexColors:true,flatShading:true,metalness:.21,roughness:.72});
  const facets=new MeshPhongMaterial({transparent:true,vertexColors:true,flatShading:true,shininess:38,specular:0xd9f5ff});
  const polyline=new CylinderGeometry(1,1,1,4,1,true);
  const quad=new PlaneGeometry(),soft=cloud(false);
  return {
    petal:new Batch(scene,petal(),new MeshPhongMaterial({side:DoubleSide,shininess:38,
      transparent:true,opacity:.93,emissive:0x5a082c,specular:0xffe1f7}),-25,54),
    rock:new Batch(scene,fracture(false),lit,-27,114),
    crystal:new Batch(scene,fracture(true),facets,-26,99),
    coin:new Batch(scene,new CylinderGeometry(1,1,.18,14),new MeshPhongMaterial({transparent:true,shininess:75}),-25,40),
    arrow:new Batch(scene,new CylinderGeometry(.2,1,1,6),new MeshPhongMaterial({transparent:true}),-23,150),
    shadow:new Batch(scene,quad,new MeshBasicMaterial({map:soft,transparent:true,opacity:.72,depthWrite:false}),-32,130),
    clouds:new Batch(scene,quad,new MeshBasicMaterial({map:cloud(true),transparent:true,opacity:.66,depthWrite:false}),-21,112),
    bloom:new Batch(scene,quad,new MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,blending:AdditiveBlending}),-17,195),
    line:new Batch(scene,polyline,glow,-16,1550),
    needle:new Batch(scene,new CylinderGeometry(.03,1,1,5),glow,-15,420),
    shell:new Batch(scene,new IcosahedronGeometry(1,1),new MeshPhongMaterial({
      transparent:true,side:DoubleSide,opacity:.46,depthWrite:false,flatShading:true,shininess:65,
    }),-20,75),
  };
}
