import type Phaser from 'phaser';

type Point = { x: number; y: number };
type Ring = readonly [number, number][];

// 角を丸めた矢の外周と、面取りの内側。右向き・軸は y=0。
const rim: Ring = [
  [0, -5], [3, -9], [42, -9], [37, -20], [40, -23], [46, -22],
  [80, -3], [82, 0], [80, 3], [46, 22], [40, 23], [37, 20],
  [42, 9], [3, 9], [0, 5],
];
const face: Ring = [
  [4, -4], [6, -6], [48, -6], [43, -16], [44, -18], [46, -17],
  [74, -2], [76, 0], [74, 2], [46, 17], [44, 18], [43, 16],
  [48, 6], [6, 6], [4, 4],
];
const gold = [0x40172c, 0xad3514, 0xf4680d, 0xffa619, 0xffdf30, 0xfffb92];
const ice = [0x16204c, 0x173da3, 0x087bdc, 0x26beff, 0x62edff, 0xd5ffff];

/** 長軸を中心に3Dモデルを傾け、正射影する。先端と軸の方向はパワーによらず一定。 */
export function projectArrow(power: number) {
  const roll = 0.25 + 0.23 * power;
  const c = Math.cos(roll), s = Math.sin(roll);
  const project = (x: number, y: number, z: number) => ({ x, y: y * c - z * s });
  const ring = (vertices: Ring, z: number) => vertices.map(([x, y]) => project(x, y, z));
  return { back: ring(rim, -9), edge: ring(rim, 0), top: ring(face, 4), project };
}

/** 縁・側面・面取り・天面を奥から重ねて一つの矢に。角度とズームは描き直さず全体の変換で追従。 */
export class AimArrow {
  private readonly g: Phaser.GameObjects.Graphics;
  private pose = -1;
  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(46).setName('aim-arrow').setVisible(false);
  }
  hide() { this.g.setVisible(false); }

  show(x: number, y: number, angle: number, facing: number, px: number, power: number, fine: boolean) {
    const g = this.g;
    const k = Math.round(12 * power);
    const scale = px * (fine ? 0.82 : 1);
    g.setVisible(true).setPosition(x, y).setRotation(-facing * angle * Math.PI / 180).setScale(facing * scale, scale);
    const pose = k + (fine ? 16 : 0);
    if (this.pose === pose) return;
    this.pose = pose;
    const { back, edge, top, project } = projectArrow(k / 12);
    const colors = fine ? ice : gold;
    const outline = (points: Point[]) => {
      g.beginPath().moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y);
      return g.closePath();
    };
    const plate = (points: Point[], color: number) => outline(points).fillStyle(color).fillPath();
    const band = (a: Point[], b: Point[], side: boolean) => {
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        const dx = a[j].x - a[i].x, dy = a[j].y - a[i].y;
        const light = (dx - dy * 0.4) / Math.hypot(dx, dy);
        const shade = side ? (dy > 0 ? 2 : 1) : light > 0.35 ? 5 : light < -0.35 ? 2 : 3;
        plate([a[i], a[j], b[j], b[i]], colors[shade]);
      }
    };
    g.clear();
    for (const ring of [back, edge]) {
      outline(ring).lineStyle(5.5, colors[0]).strokePath();
    }
    plate(back, colors[1]);
    band(back, edge, true);
    plate(edge, colors[3]);
    band(edge, top, false);
    plate(top, colors[4]);
    const ridge = project(50, 0, 6);
    plate([top[0], project(5, 0, 6), ridge, top[7], top[8], top[9], top[10], top[11], top[12], top[13], top[14]], colors[3]);
    plate([top[4], top[5], top[7], ridge], colors[5]);
    plate([project(6, -5, 4), project(42, -5, 4), project(39, -2, 5), project(6, -2, 5)], 0xfffef0);
    plate([top[4], top[5], project(63, -6, 5), project(48, -12, 5)], 0xffffff);
  }
}
