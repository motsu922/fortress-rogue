import * as T from 'three';

// 遠景は固定の頂点色で陰影を焼き込み、風車の羽根以外を一度に描く。
export class Scenery {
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
