import * as T from 'three';

// 遠景は固定の頂点色で陰影を焼き込み、風車の羽根以外を一度に描く。
class Scenery {
  private vertices: number[] = [];
  private colors: number[] = [];
  private tint = new T.Color();
  triangle(a: number[], b: number[], c: number[], color: number, light = 1) {
    this.vertices.push(...a, ...b, ...c);
    const v = this.tint.setHex(color).multiplyScalar(light);
    for (let i = 0; i < 3; i++) this.colors.push(v.r, v.g, v.b);
  }
  quad(a: number[], b: number[], c: number[], d: number[], col: number, light = 1) {
    this.triangle(a, b, c, col, light);
    this.triangle(a, c, d, col, light);
  }
  solid(
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    roll = 0,
    yaw = 0,
  ) {
    const p = shape.getAttribute('position'),
      idx = shape.index;
    const m = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(0, yaw, roll))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      n = new T.Vector3(),
      e = new T.Vector3();
    const at = (v: T.Vector3, i: number) => v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m);
    for (let i = 0; i < (idx?.count ?? p.count); i += 3) {
      at(a, i);
      at(b, i + 1);
      at(c, i + 2);
      n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
      const k = 0.55 + 0.15 * n.y + 0.56 * Math.max(0, -0.57 * n.x + 0.76 * n.y + 0.31 * n.z);
      this.triangle(a.toArray(), b.toArray(), c.toArray(), col, k);
    }
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  }
}

function sky() {
  const cv = document.createElement('canvas');
  cv.width = 1800;
  cv.height = 800;
  const g = cv.getContext('2d')!;
  const gradient = g.createLinearGradient(0, 0, 0, 430);
  gradient.addColorStop(0, '#409dde');
  gradient.addColorStop(0.45, '#87d8f6');
  gradient.addColorStop(0.84, '#fff2c8');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 1800, 800);
  const glow = g.createRadialGradient(318, 32, 0, 318, 32, 530);
  glow.addColorStop(0, '#fffddd');
  glow.addColorStop(0.32, '#ffecb57c');
  glow.addColorStop(1, '#fff9cc00');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1800, 800);
  let seed = 35;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 29; j++) {
    const x = rnd() * 1900 - 50,
      y = 35 + rnd() * 234,
      r = 18 + rnd() * (y < 145 ? 92 : 46);
    const puffs = Array.from({ length: 22 }, () => {
      const a = rnd() * 4 - 2;
      return [
        x + a * r,
        y - rnd() * r * 0.52 * (1 - Math.abs(a) * 0.42),
        r * (0.16 + rnd() * 0.51) * (1 - Math.abs(a) * 0.35),
      ];
    });
    for (let k = 0; k < 3; k++) {
      g.fillStyle = ['#bbdff4b0', '#fff1dcd9', '#fffef3d9'][k];
      for (const [u, v, s] of puffs) {
        g.beginPath();
        g.ellipse(u - k * s * 0.14, v - k * s * 0.16, s * 1.42, s * 0.73, 0, 0, 7);
        g.fill();
      }
    }
  }
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

function village(scene: T.Scene) {
  let seed = 417;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list: number[]) => list[Math.floor(rand() * list.length)];
  const s = new Scenery(),
    cube = new T.BoxGeometry(),
    sphere = new T.IcosahedronGeometry(1),
    drum = new T.CylinderGeometry(1, 1, 1, 10),
    cone = new T.CylinderGeometry(0.02, 1, 1, 10);
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, rz = 0, ry = 0) =>
    s.solid(cube, x, y, z, w, h, d, c, rz, ry);
  const round = (x: number, y: number, z: number, r: number, h: number, c: number) =>
    s.solid(drum, x, y, z, r, h, r, c);
  const peak = (x: number, y: number, z: number, r: number, h: number, c: number) => s.solid(cone, x, y, z, r, h, r, c);
  const puff = (x: number, y: number, z: number, r: number, h: number, c: number) =>
    s.solid(sphere, x, y, z, r, h, r, c, rand() * 0.8, rand() * 6);
  const river = (z: number) => 17 + Math.sin(z * 0.018) * 39 + Math.cos(z * 0.04) * 8;
  const hill = (x: number, z: number) =>
    8 +
    Math.sin(x * 0.032 + z * 0.011) * 4 +
    Math.cos(z * 0.048) * 3 +
    27 * Math.exp(-((x - 72) ** 2 + (z + 360) ** 2) / 5800) +
    26 * Math.exp(-((x + 154) ** 2 + (z + 154) ** 2) / 2450) -
    21 * Math.exp(-(((x - river(z)) / 23) ** 2));
  // 山腹と雪の稜線
  for (let i = 0; i < 45; i++) {
    const x = rand() * 1620 - 810,
      z = -610 - rand() * 270,
      h = 74 + rand() * 74;
    const color = pick([0x456fa0, 0x5497b1, 0x727db3]);
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6,
        b = a + Math.PI / 6;
      const base = (u: number) => [x + 167 * Math.sin(u), -20, z + 157 * Math.cos(u)];
      const snow = (u: number) => {
        const q = 0.17 + 0.13 * Math.sin(u * 5 + i);
        return [x + 167 * q * Math.sin(u), h - (h + 20) * q, z + 157 * q * Math.cos(u)];
      };
      const m = 0.8 - 0.32 * Math.sin(a);
      s.quad(base(a), snow(a), snow(b), base(b), color, m);
      s.triangle(snow(a), [x, h, z], snow(b), 0xfffafa, m + 0.14);
    }
  }
  const land = (x: number, z: number) => [x, hill(x, z), z];
  for (let x = -620; x < 620; x += 10)
    for (let z = -600; z < 152; z += 10) {
      const a = land(x, z),
        b = land(x + 10, z),
        c = land(x + 10, z + 10),
        d = land(x, z + 10);
      const meadow = Math.sin(0.025 * x + 0.027 * z) + Math.sin(z * 0.09 - x * 0.035);
      const col =
        z < -390
          ? 0x4c9992
          : meadow > 0.97
            ? 0xf4c14a
            : meadow > 0.26
              ? 0xc4d952
              : meadow > -0.45
                ? 0x97c853
                : 0x6eb260;
      const light = 0.92 + (b[1] - a[1]) * 0.055 + rand() * 0.07;
      s.triangle(a, b, c, col, light);
      s.triangle(a, c, d, col, light + 0.024);
    }
  box(0, -0.35, -230, 1150, 0.7, 750, 0x53dbe4);
  for (let k = 0; k < 235; k++) {
    const z = rand() * 490 - 380;
    box(river(z) + rand() * 27 - 13, 0.11, z, rand() * 5 + 0.4, 0.06, 0.22, 0xcaffff);
  }
  function shadow(x: number, y: number, z: number, r: number) {
    s.solid(drum, x + r * 0.33, y + 0.12, z, r, 0.25, r * 0.68, 0x477d50);
  }
  function tree(x: number, z: number, r: number) {
    const y = hill(x, z);
    if (y < 2) return;
    shadow(x, y, z, 1.4 * r);
    box(x, y + 0.72 * r, z, 0.32 * r, 1.85 * r, 0.3 * r, 0x794635);
    if (rand() < 0.34) {
      peak(x, y + 1.58 * r, z, 0.83 * r, 2.4 * r, 0x226859);
      peak(x, y + 2.58 * r, z, 0.61 * r, 2.24 * r, 0x419056);
    } else {
      const gold = rand() < 0.13;
      puff(x, y + 1.5 * r, z, r, r, gold ? 0xea9035 : 0x287a52);
      puff(x - 0.35 * r, y + 2 * r, z + 0.12 * r, r * 0.91, r * 0.83, gold ? 0xffbe37 : 0x70b545);
      puff(x + 0.54 * r, y + 1.7 * r, z + 0.37 * r, r * 0.72, r * 0.69, gold ? 0xfba74a : 0x449741);
      puff(x - 0.5 * r, y + 2.3 * r, z + 0.25 * r, r * 0.65, r * 0.61, gold ? 0xffe576 : 0xa5d943);
    }
  }
  for (let k = 0; k < 500; k++) {
    const x = rand() * 890 - 445,
      z = rand() * 570 - 480;
    if (Math.abs(x - river(z)) < 21 || (z > -180 && Math.abs(x) < 85) || Math.hypot(x + 153, z + 157) < 38) continue;
    tree(x, z, 2 + rand() * 7);
  }
  // 橋と欄干
  const bridge = river(-98);
  box(bridge, 13, -98, 76, 2, 10, 0xf9cc88);
  for (let k = -3; k <= 3; k++) {
    box(bridge + k * 11, 5, -98, 2, 15, 9, 0xa98776);
    box(bridge + k * 11, 15, -93, 1, 4, 1, 0xf4c888);
  }
  box(bridge, 16, -93, 69, 0.6, 0.8, 0x94452f);
  const flag = (x: number, y: number, z: number) => {
    round(x, y + 4, z, 0.35, 9, 0x673623);
    s.triangle([x, y + 9, z], [x + 10, y + 7, z], [x, y + 5, z], 0xe13b3b);
  };
  function tower(x: number, z: number, r: number, h: number) {
    const y = hill(x, z) + h;
    round(x, y - h * 0.6, z, r, h * 1.2, 0xffe8bd);
    for (const u of [0, -h * 0.42]) round(x, y + u, z, r * 1.12, 2, 0xcf966b);
    for (let j = 0; j < 3; j++)
      for (let a = -1; a <= 1; a++) {
        const t = a * 0.69;
        box(x + r * Math.sin(t), y - 6 - j * 10, z + r * Math.cos(t), 1.8, 5, 0.7, 0x475278, 0, t);
      }
    for (let j = 0; j < 3; j++)
      peak(x, y + r * (1.12 + j * 0.62), z, r * (1.3 - j * 0.31), r * 2.25, j === 0 ? 0x164579 : 0x367ab5);
    peak(x, y + 3.4 * r, z, 1.7, 5, 0xffb53a);
    if (h > 31) flag(x, y + 3.45 * r, z);
  }
  // 丘の城と家並み
  box(67, 39, -356, 83, 27, 29, 0xffdfa4);
  for (let j = -6; j <= 6; j++) box(67 + j * 6, 54, -341, 3, 5, 3, 0xffeac9);
  for (const [x, z, r, h] of [
    [66, -388, 13, 53],
    [47, -372, 9, 43],
    [90, -374, 8, 36],
    [30, -339, 7, 30],
    [104, -339, 7, 28],
    [72, -339, 8, 34],
    [52, -337, 6, 25],
  ])
    tower(x, z, r, h);
  for (let j = 0; j < 37; j++) {
    const z = -286 + rand() * 118,
      x = rand() * 259 - 95;
    const y = hill(x, z);
    if (y < 4) continue;
    const roof = pick([0xea5d37, 0xca4934, 0xf78239, 0x3385a1]);
    box(x, y + 5, z, 13, 12, 10, 0xffe2ab);
    for (const a of [-1, 1]) {
      box(x + a * 3.7, y + 13, z, 10, 1.3, 13, roof, -a * 0.64);
      box(x + a * 4, y + 6, z + 5.1, 2, 3, 0.4, 0x513c51);
    }
    box(x, y + 3, z + 5.1, 2.6, 6, 0.5, 0x764e37);
    box(x + 4, y + 14, z - 1, 1.7, 7, 1.7, 0xc08362);
  }
  const rotors: T.Mesh[] = [];
  function mill(x: number, z: number, k: number) {
    const y = hill(x, z);
    s.solid(new T.CylinderGeometry(0.62, 1, 1, 12), x, y + 17 * k, z, 10 * k, 38 * k, 10 * k, 0xffefc7);
    peak(x, y + 43 * k, z, 9.5 * k, 16 * k, 0xc83a2d);
    round(x, y + 35 * k, z, 9.5 * k, 2 * k, 0x8c3525);
    round(x, y + 16 * k, z, 9 * k, 1.8 * k, 0x814532);
    round(x, y + 14 * k, z, 12 * k, 1.4 * k, 0x884128);
    for (let i = -2; i <= 2; i++)
      box(x + 4 * i * k, y + 12 * k, z + (9 - Math.abs(i)) * k, 0.65 * k, 9 * k, 0.8 * k, 0x663224);
    box(x, y + 5 * k, z + 9.5 * k, 4 * k, 10 * k, 1 * k, 0x653626);
    for (const i of [-1, 1]) box(x + 3 * i * k, y + 24 * k, z + 7.1 * k, 2 * k, 5 * k, 1 * k, 0x35506d);
    const wheel = new Scenery();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const plank = (u: number, v: number, w: number, h: number, c: number, d = 0) =>
        wheel.solid(cube, u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), d, w, h, 0.52, c, a);
      plank(0, 12, 1.3, 26, 0x713a26);
      plank(2.8, 16, 5, 18, 0xfff0c1, -0.55);
      plank(2.8, 23, 5, 1.7, 0xd94726, 0.1);
      for (let j = 0; j < 6; j++) plank(2.8, 7 + j * 3.5, 5.4, 0.38, 0xb06939, 0.2);
      plank(5.35, 16, 0.42, 18, 0x783e28);
    }
    wheel.solid(sphere, 0, 0, 1, 3, 3, 2, 0xa94420);
    const sails = wheel.mesh();
    sails.position.set(x, y + 34 * k, z + 11 * k);
    sails.scale.setScalar(k);
    sails.rotation.z = 0.62;
    scene.add(sails);
    rotors.push(sails);
  }
  mill(-153, -157, 1.12);
  mill(169, -204, 0.8);
  scene.add(s.mesh());
  return rotors;
}

export class Meadow3D {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(36, 2, 1, 1400);
  private sky = sky();
  private sails = village(this.scene);
  private renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  private last = -Infinity;
  private active = false;

  constructor(private bg: import('./pixelBackground').Backdrop | null) {
    this.scene.background = this.sky;
    this.scene.fog = new T.Fog(0xbfe4fd, 85, 960);
    this.sky.repeat.x = 0.9;
    const canvas = this.renderer.domElement;
    canvas.id = 'meadow3d';
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:0;display:none';
    document.getElementById('bg')?.after(canvas);
    canvas.addEventListener('webglcontextlost', this.onLoss);
  }
  private onLoss = () => this.show(false);
  private show(on: boolean) {
    if (this.active === on) return;
    this.active = on;
    this.renderer.domElement.style.display = on ? 'block' : 'none';
    if (on) this.bg?.pause?.();
    else this.bg?.start();
  }
  draw(nx: number, ny: number, zoom: number, wind: number, enabled: boolean, rich: boolean) {
    const r = this.renderer,
      c = this.camera;
    if (!enabled || r.getContext().isContextLost()) {
      this.show(false);
      return;
    }
    const now = performance.now();
    if (this.active && now - this.last < (rich ? 50 : 100)) return;
    const dt = Math.min(0.15, (now - this.last) * 0.001);
    this.last = now;
    const aspect = innerWidth / Math.max(1, innerHeight);
    const h = Math.max(1, Math.round(Math.min(rich ? 540 : 360, 1440 / aspect)));
    const w = Math.max(1, Math.round(h * aspect));
    if (r.domElement.width !== w || r.domElement.height !== h) r.setSize(w, h, false);
    const x = T.MathUtils.clamp((nx - 0.5) * 100, -75, 75);
    c.position.set(x, 58, 180);
    c.rotation.x = -0.125 + T.MathUtils.clamp((0.65 - ny) * 0.2, -0.1, 0.15);
    c.aspect = aspect;
    c.zoom = Math.max(1, aspect / 2.35) * (1 + (zoom - 1.25) * 0.06);
    c.updateProjectionMatrix();
    this.sky.offset.x = 0.05 + x * 0.00035 + 0.025 * Math.sin(now * 0.000035);
    for (const sail of this.sails) sail.rotation.z -= dt * (0.16 + 0.035 * Math.abs(wind));
    r.render(this.scene, c);
    this.show(true);
  }
  destroy() {
    this.show(false);
    const r = this.renderer;
    r.domElement.removeEventListener('webglcontextlost', this.onLoss);
    r.domElement.remove();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.sky.dispose();
    r.dispose();
    r.forceContextLoss();
  }
}
