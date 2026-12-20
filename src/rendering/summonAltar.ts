import type Phaser from 'phaser';
import { RITUAL_MS } from '../data/summon';
import type { RitualPlan } from '../data/summon';
import { blend } from './blend';
import { FX_ATLAS } from './sprites';

type Ink = Phaser.GameObjects.Graphics;
const TAU = Math.PI * 2;
const GOLD = 0xe1ae60, IVORY = 0xffedac, ICE = 0xb6efff;
const tint = { azure: 0x32cbff, violet: 0xc265ff, amber: 0xffb322 };
const smooth = (n: number) => {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
};
function mix(a: number, b: number, k: number) {
  const channel = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** 虹の先バレだけに使う。連続した色を輪・柱・結晶の各面に渡す。 */
const SPECTRUM = [0xff214b, 0xff8414, 0xffea24, 0x22ff88, 0x12eaff, 0x4e6aff, 0xb44aff, 0xff37cc];
function rainbow(turn: number) {
  const f = (turn - Math.floor(turn)) * SPECTRUM.length;
  const i = Math.floor(f);
  return mix(SPECTRUM[i], SPECTRUM[(i + 1) % SPECTRUM.length], f - i);
}

function star(g: Ink, x: number, y: number, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha);
  g.fillTriangle(x - r * 0.25, y, x, y - r * 1.5, x + r * 0.25, y);
  g.fillTriangle(x - r * 0.25, y, x, y + r * 1.5, x + r * 0.25, y);
  g.fillTriangle(x, y - r * 0.24, x - r, y, x, y + r * 0.24);
  g.fillTriangle(x, y - r * 0.24, x + r, y, x, y + r * 0.24);
}

/** 黄金の天球儀。線と刻みは初回に描き、全体を回す。 */
function dial(g: Ink) {
  for (const r of [174, 182, 223, 230, 244]) g.lineStyle(r === 230 ? 4 : 1.5, GOLD, r === 244 ? 0.46 : 0.82).strokeCircle(0, 0, r);
  for (let i = 0; i < 120; i++) {
    const a = TAU * i / 120, x = Math.cos(a), y = Math.sin(a);
    const major = i % 10 === 0;
    const r = major ? 187 : i % 5 === 0 ? 199 : 214;
    g.lineStyle(major ? 3 : 1.5, IVORY, major ? 1 : 0.6).lineBetween(x * r, y * r, x * 222, y * 222);
    if (major) {
      const b = a + TAU / 3;
      g.lineStyle(1.5, GOLD, 0.35).lineBetween(x * 174, y * 174, Math.cos(b) * 174, Math.sin(b) * 174);
      g.fillStyle(0x1f1835).fillCircle(x * 230, y * 230, 11);
      g.lineStyle(2, GOLD).strokeCircle(x * 230, y * 230, 11);
      star(g, x * 230, y * 230, 8, IVORY);
    }
  }
}

/** 石の段と金の縁。台座の奥と手前で楕円の深さを分ける。 */
function pedestal(g: Ink) {
  for (const [y, w, h] of [[245, 681, 124], [222, 586, 112], [191, 512, 101]]) {
    g.fillStyle(0x0a0719).fillEllipse(0, y + 23, w + 12, h + 16);
    g.fillStyle(0x69402b).fillEllipse(0, y + 18, w + 6, h + 10);
    g.lineStyle(2, GOLD).strokeEllipse(0, y + 18, w + 5, h + 10);
    g.fillStyle(0x271d45).fillEllipse(0, y + 11, w, h + 12);
    g.fillStyle(0x11152f).fillEllipse(0, y - 2, w, h);
    g.lineStyle(6, 0x955731).strokeEllipse(0, y, w, h);
    g.lineStyle(2, IVORY).strokeEllipse(0, y - 3, w, h);
    g.lineStyle(1, GOLD, 0.6).strokeEllipse(0, y - 3, w - 22, h - 6);
    for (let j = 1; j < 20; j++) {
      const a = Math.PI * j / 20, x = Math.cos(a) * w / 2, dy = Math.sin(a) * h / 2;
      g.lineStyle(2, GOLD, 0.75).lineBetween(x, y + dy + 4, x, y + dy + 20);
      if (j % 2 === 0) star(g, x, y + dy + 12, 5, IVORY);
    }
  }
  for (const side of [-1, 1]) {
    // 奥の祭壇と手前の祭壇を結ぶ壇。柱の足元に厚みを出す。
    for (const [d, y] of [[535, 222], [347, 235]]) {
      g.fillStyle(0x120d28).fillEllipse(side * d, y + 8, 170, 40);
      g.fillStyle(0x402043).fillEllipse(side * d, y, 152, 35);
      g.lineStyle(3, 0x9e7146, 0.96).strokeEllipse(side * d, y, 152, 35);
      g.fillStyle(0x211735).fillEllipse(side * d, y - 7, 137, 31);
      g.lineStyle(2, IVORY, 0.72).strokeEllipse(side * d, y - 7, 137, 31);
    }
    // 台座から外側に立ち上がる金の羽飾り
    for (let j = 0; j < 7; j++) {
      const x = side * (252 + j * 15), y = 163 - j * 17;
      const tx = side * (520 - j * 13), ty = 129 - j * 34;
      g.fillStyle(0x67402f).fillTriangle(x, y + 25, tx, ty, side * 405, y + 12);
      g.fillStyle(0xd2964e).fillTriangle(x, y + 24, tx, ty, side * 391, y - 5);
      g.fillStyle(IVORY).fillTriangle(x, y + 24, tx, ty, side * 391, y + 5);
    }
    for (const [d, y, k] of [[535, 212, 0.8], [347, 225, 1]]) {
      const x = d * side, top = y - 166 * k;
      g.fillStyle(0x261934).fillRect(x - 27, top, 54, y - top);
      g.fillStyle(0x412854).fillTriangle(x - 22, top, x + 22, top, x - 22, y);
      g.fillStyle(0x120c29).fillTriangle(x, top, x + 12, (top + y) / 2, x, y);
      for (const s of [-1, 1]) {
        g.lineStyle(4, GOLD).lineBetween(x + s * 22, y, x + s * 22, top);
        g.lineStyle(2, 0xa57142).lineBetween(x + s * 12, y, x + s * 12, top);
      }
      for (const yy of [y, y - 12, top, top + 12]) {
        g.fillStyle(0x51314a).fillRoundedRect(x - 38, yy - 6, 76, 12, 4);
        g.lineStyle(2, GOLD).strokeRoundedRect(x - 38, yy - 6, 76, 12, 4);
      }
      g.fillStyle(0x7a4b35).fillTriangle(x - 48, top - 32, x + 48, top - 32, x, top + 4);
      g.lineStyle(4, IVORY).lineBetween(x - 45, top - 32, x + 45, top - 32);
      star(g, x, (top + y) / 2, 11, GOLD);
    }
  }
}

type Vertex = { x: number; y: number; z: number };

/** 八角の水晶を縦軸の周りに回転。面ごとの奥行きと光源への向きで反射を変える。 */
function jewel(g: Ink, angle: number, color: number, prism: number | null) {
  const vertex = (i: number, radius: number, height: number): Vertex => {
    const a = angle + i * TAU / 8;
    const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
    const y = height * 0.99 + z * 0.14;
    const k = 690 / (690 - z * 0.99 + height * 0.14);
    return { x: x * k, y: y * k, z };
  };
  const peak = vertex(0, 0, -158), tip = vertex(0, 0, 161);
  const top = Array.from({ length: 8 }, (_, i) => vertex(i, 73, -62));
  const mid = Array.from({ length: 8 }, (_, i) => vertex(i + 0.5, 85, 11));
  const low = Array.from({ length: 8 }, (_, i) => vertex(i, 59, 74));
  const base = mix(0x130825, color, 0.22);
  const face = (a: Vertex, b: Vertex, c: Vertex, v: number) => {
    if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) <= 0) return;
    const hue = prism === null ? color : rainbow(prism + (a.x + b.x + c.x) / 760 + (a.y + b.y + c.y) / 1080);
    const shade = prism === null ? base : mix(0x160932, hue, 0.41);
    const fill = v <= 1 ? mix(shade, hue, v) : mix(hue, 0xffffff, Math.min(1, v - 1));
    g.fillStyle(fill).fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    g.lineStyle(1.4, 0xffffff, 0.4).strokeTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
  };
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, a = angle + (i + 0.5) * TAU / 8;
    const light = (k: number) => Math.max(0, Math.cos(a + k));
    const spec = Math.pow(light(0.5), 28);
    face(peak, top[j], top[i], 0.28 + light(1.2) * 1.33 + spec);
    face(top[i], top[j], mid[i], 0.28 + light(-1.3) * 0.98 + spec);
    face(mid[i], top[j], mid[j], 0.6 + light(0.92) * 1.19);
    face(mid[i], mid[j], low[j], 0.12 + light(-0.7) * 0.62);
    face(low[i], mid[i], low[j], 0.45 + light(1.36) * 1.22 + spec * 0.5);
    face(low[i], low[j], tip, 0.15 + light(-0.84) * 1.1 + spec * 1.45);
  }
}

export class SummonAltar {
  readonly root: Phaser.GameObjects.Container;
  private readonly wheel: Ink;
  private readonly beams: Ink;
  private readonly gem: Ink;
  private readonly lights: Ink;
  private readonly halo: Phaser.GameObjects.Image;
  private readonly core: Phaser.GameObjects.Image;
  private readonly lamps: Phaser.GameObjects.Image[] = [];
  private readonly illumination: Ink;

  constructor(scene: Phaser.Scene) {
    const root = this.root = scene.add.container(640, 330).setName('summon-altar');
    const layer = () => {
      const g = scene.add.graphics();
      root.add(g);
      return g;
    };
    const glow = (x: number, y: number, w: number, h = w) => {
      const im = scene.add.image(x, y, FX_ATLAS, 'fx_glow').setBlendMode(blend.glow).setDisplaySize(w, h);
      root.add(im);
      return im;
    };
    this.halo = glow(0, 0, 1170, 960);
    this.beams = layer();
    this.wheel = layer();
    dial(this.wheel);
    pedestal(layer());
    for (const s of [-1, 1]) {
      this.lamps.push(glow(s * 347, -4, 203), glow(s * 535, 19, 168));
    }
    this.lamps.push(glow(0, 187, 610, 128));
    this.illumination = layer().setVisible(false).setName('summon-alert');
    this.gem = layer().setName('summon-crystal');
    this.core = glow(0, 0, 220);
    this.lights = layer();
  }

  draw(ms: number, plan: RitualPlan) {
    const t = ms * 0.001;
    const rise = smooth(ms / 800);
    const pulse = Math.sin(t * 4) * 0.5 + 0.5;
    const charge = smooth((ms - 2700) / 1450);
    const burst = smooth((ms - RITUAL_MS + 420) / 420);
    const alarm = plan.alertAt !== null && ms >= plan.alertAt;
    const elapsed = alarm ? ms - (plan.alertAt ?? 0) : 0;
    const flash = alarm ? Math.max(0, 1 - elapsed / 400) : 0;
    const first = mix(ICE, 0x41adff, smooth((ms - 700) / 620));
    const color = mix(first, tint[plan.tint], smooth((ms - 1730) / 850));
    // 虹色は発動した瞬間から。初めに色や動きで結果を知らせない。
    const prism = alarm && plan.alertColor === 'rainbow' ? elapsed / 3200 : null;
    const light = prism !== null ? rainbow(prism + 0.59) : alarm ? 0xff193e : color;
    this.halo.setTint(light).setAlpha(0.33 + 0.18 * pulse + charge * 0.26 + flash * 0.21);
    this.wheel.setRotation(0.11 * t + 0.68 * charge);
    const rays = this.beams.clear();
    for (let i = 0; i < 36; i++) {
      const a = i * TAU / 36 - t * 0.065, r = (i % 3 ? 340 : 690) * (0.76 + charge * 0.38 + pulse * 0.11);
      rays.fillStyle(prism === null ? light : rainbow(i / 36 - prism), (i % 3 ? 0.055 : 0.1) + 0.08 * charge).fillTriangle(0, 0, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + 0.048) * r, Math.sin(a + 0.048) * r);
    }
    for (let i = 0; i < 55; i++) {
      const x = (i * 739 % 1733) - 866, y = 295 - ((i * 89 + t * (22 + i % 9 * 8) + charge * 110) % 650);
      star(rays, x, y, 2 + i % 5, i % 3 ? IVORY : color, 0.6 + Math.sin(i + t * 3) * 0.38);
    }
    const g = this.lights.clear();
    for (const lamp of this.lamps) {
      const lampHue = prism === null ? light : rainbow(lamp.x / 1400 + prism);
      lamp.setTint(lampHue).setAlpha(0.66 + 0.26 * pulse);
      if (lamp.x === 0) continue;
      const { x, y } = lamp;
      const dy = y + Math.sin(t * 3 + x) * 4;
      g.fillStyle(lampHue).fillTriangle(x, dy - 40, x + 16, dy, x, dy + 24);
      g.fillStyle(mix(lampHue, 0xffffff, 0.7)).fillTriangle(x, dy - 40, x - 16, dy, x, dy + 24);
      star(g, x, dy, 12, 0xffffff);
    }
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.64 + i / 3) % 1, w = 100 + k * 383;
      g.lineStyle(3, prism === null ? light : rainbow(prism + k), 1 - k).strokeEllipse(0, 188, w, w * 0.182);
    }
    // 先バレで輪と両脇の照明を一斉点灯。虹の時は輪に沿って七色の光を流す。
    const ring = this.illumination.setVisible(alarm);
    if (alarm) {
      ring.clear().setName(prism === null ? 'summon-alert' : 'summon-rainbow');
      ring.lineStyle(10, prism === null ? 0x9d0629 : 0x6950cc, 0.92).strokeCircle(0, 0, 251);
      ring.lineStyle(3, prism === null ? 0xffbdac : 0xfff9da).strokeCircle(0, 0, 250);
      for (let i = 0; i < 48; i++) {
        const a = TAU * i / 48, x = 258 * Math.cos(a), y = 258 * Math.sin(a);
        const k = 0.5 + Math.cos(a * 4 - elapsed * 0.009) * 0.5;
        const hue = prism === null ? 0xff2740 : rainbow(i / 48 - prism);
        ring.fillStyle(prism === null ? 0xff0029 : hue, 0.32 + k * 0.28).fillCircle(x, y, 12 + k * 5);
        ring.fillStyle(hue).fillCircle(x, y, 8);
        ring.fillStyle(0xffebc8, 0.5 + k * 0.5).fillCircle(x, y, 3 + k * 2);
        if (prism !== null) {
          const b = a + TAU / 48;
          ring.lineStyle(6, hue).lineBetween(x, y, 258 * Math.cos(b), 258 * Math.sin(b));
          if (i % 4 === 0) {
            const r = 1.105 + k * 0.04;
            star(ring, x * r, y * r, 5 + k * 9, hue);
            star(ring, x * r, y * r, 3 + k * 5, 0xffffff);
          }
        }
      }
      for (const s of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const x = s * (340 + j * 84), end = s * (185 + j * 230);
          const hue = prism === null ? 0xff0826 : rainbow(prism + s * (j + 0.5) / 8);
          ring.fillStyle(hue, 0.17 + flash * 0.3).fillTriangle(x, 155, end - 65, -390, end + 65, -390);
          ring.lineStyle(4, prism === null ? 0xff2443 : hue, 0.85).lineBetween(x, 155, end, -390);
        }
      }
      ring.lineStyle(6, prism === null ? 0xff4864 : rainbow(prism), 0.85).strokeEllipse(0, 190, 509, 102);
    }
    const y = (1 - rise) * 98 + Math.sin(t * 3.8) * 9 - charge * 9;
    const scale = (0.48 + rise * 0.52) * (1 - 0.11 * charge + 0.62 * burst);
    this.gem.clear().setPosition(0, y).setScale(scale);
    jewel(this.gem, 0.52 + t * 0.77 + charge * 3.4 + burst, mix(color, 0xffffff, burst), prism);
    this.core.setPosition(0, y).setTint(0xfffaff).setAlpha(0.28 + pulse * 0.22 + flash * 0.5 + charge * 0.3);
    // 屈折光は結晶の回転に合わせて表面を横切る。
    for (let i = 0; i < 6; i++) {
      const a = t * 2.35 + i * 2.51;
      const p = (i * 0.37 + t * 0.44) % 1;
      const x = Math.cos(a) * 64 * (1 - Math.abs(p - 0.48));
      star(g, x * scale, y + (0.5 - p) * 237 * scale, (6 + 7 * Math.sin(a) ** 8) * scale, 0xffffff, Math.sin(p * Math.PI));
    }
    star(g, 0, y, (16 + pulse * 12 + flash * 88 + burst * 130) * scale, 0xffffff);
    star(g, 0, y - 150 * scale, 12 + pulse * 9, IVORY);
    if (burst) g.fillStyle(0xfff7e3, burst * 0.91).fillRect(-1280, -720, 2560, 1440);
  }
}
