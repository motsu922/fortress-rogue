import type Phaser from 'phaser';
import { blend } from '../rendering/blend';
import { FX_ATLAS } from '../rendering/sprites';
import { audio } from '../audio/audio';
import type { TankDef, TankId } from '../data/tanks';
import { signatureOf } from '../data/evolutions';
import type { WeaponId } from '../data/weapons';

/** 地形と背景光（〜17）の手前、足元の陣営表示（18）・武器（19）・本体（20）の奥。 */
export const SPECIAL_BACKDROP_DEPTH = 17.5;

const TAU = Math.PI * 2;
const unit = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - (1 - unit(x)) ** 3;
type Graphics = Phaser.GameObjects.Graphics;
type Motif = 'sun' | 'gate' | 'lightning' | 'wings' | 'music' | 'flame' | 'strings' | 'stars';
type Accent = [number, number, Motif, boolean];
/** 主色、差し色、模様、白い光で開くか。シノ・ヒバナ・フローラには専用の演出がある。 */
const ACCENTS: Partial<Record<TankId, Accent>> = {
  abyss_knight: [0x8564ff, 0xf050d2, 'gate', false],
  marionetta: [0xff68cb, 0xffdda6, 'strings', false],
  harmonia: [0x80ffed, 0xffd365, 'music', true],
  flag_captain: [0xffb64e, 0xff5252, 'sun', true],
  storm_dragoon: [0x5dfaff, 0x9177ff, 'lightning', false],
  zakar: [0xda50ff, 0x58ffee, 'strings', false],
  life_mage: [0xff4535, 0xffbd3b, 'flame', false],
  star_princess: [0x74baff, 0xffdf72, 'stars', false],
  olga: [0x59f0ff, 0xb588ff, 'gate', true],
  seraph_knight: [0xffe781, 0xabfaff, 'wings', true],
};

export function signatureAccent(def: TankDef, weapon: WeaponId): Accent | undefined {
  return def.rarity === 'SSR' && signatureOf(def) === weapon ? ACCENTS[def.id] : undefined;
}

function sparkle(g: Graphics, x: number, y: number, r: number, c: number, a: number) {
  g.fillStyle(c, a).fillTriangle(x - r, y, x, y - r * 0.26, x + r, y)
    .fillTriangle(x - r, y, x, y + r * 0.26, x + r, y)
    .fillTriangle(x, y - r * 1.4, x - r * 0.27, y, x + r * 0.27, y)
    .fillTriangle(x, y + r * 1.4, x - r * 0.27, y, x + r * 0.27, y);
}

/** 一枚を使い回す。外側から順に開き、中心の金色が見える。 */
function petalKey(scene: Phaser.Scene) {
  const key = 'flora-special-petal';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 168, 244)!;
  const c = tex.context;
  const grad = c.createLinearGradient(0, 6, 0, 238);
  for (const [stop, color] of [[0, '#fffbe7'], [0.15, '#ffbee8'], [0.52, '#ff479c'], [0.77, '#aa1769'], [1, '#fff591']] as const) grad.addColorStop(stop, color);
  c.fillStyle = grad;
  c.strokeStyle = '#fff6ce';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(84, 240);
  c.bezierCurveTo(-24, 134, -4, 52, 73, 5);
  c.lineTo(84, 22);
  c.lineTo(95, 5);
  c.bezierCurveTo(172, 52, 192, 134, 84, 240);
  c.fill();
  c.stroke();
  c.strokeStyle = '#ffffff60';
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.moveTo(84, 236);
    c.quadraticCurveTo(84 + i * 28, 127, 84 + i * 15, 40 + i * i * 4);
    c.stroke();
  }
  tex.refresh();
  return key;
}

/** 戦場の上、操作盤とダメージ数字の下。粒ごとのタイマーや画像は作らない。 */
export class HeroSpecial {
  private readonly root: Phaser.GameObjects.Container;
  private readonly shade: Graphics;
  private readonly light: Graphics;
  private readonly halo: Phaser.GameObjects.Image;
  private readonly petals: Phaser.GameObjects.Image[] = [];
  private elapsed = 0;
  private release = 0;
  private sound = false;
  constructor(scene: Phaser.Scene, readonly kind: 'flower' | 'night' | Accent, private readonly low: boolean) {
    this.root = scene.add.container(0, 0).setDepth(SPECIAL_BACKDROP_DEPTH).setScrollFactor(0).setName('hero-special');
    this.shade = scene.add.graphics();
    this.light = scene.add.graphics().setBlendMode(blend.glow);
    this.halo = scene.add.image(0, 0, FX_ATLAS, 'fx_glow').setBlendMode(blend.glow);
    this.root.add(this.shade);
    if (kind === 'flower') {
      const key = petalKey(scene);
      for (let i = 0; i < 24; i++) this.petals.push(scene.add.image(0, 0, key).setOrigin(0.5, 0.98));
      this.root.add(this.petals);
      audio.bloomChime();
    } else if (kind === 'night') audio.fireworkWhistle();
    else audio.specialOpen(kind[3]);
    this.root.add([this.halo, this.light]);
  }

  get hudAlpha() {
    if (this.kind === 'flower') return this.release > 0 ? 1 : unit(1 - this.elapsed / 110);
    if (this.kind === 'night') return Math.max(unit(1 - this.elapsed / 125), unit((this.elapsed - 935) / 190));
    return 1;
  }

  destroy() { this.root.destroy(true); }

  update(cam: Phaser.Cameras.Scene2D.Camera, delta: number, bloom: number | null): boolean {
    this.elapsed += delta;
    this.root.setPosition(cam.width / 2, cam.height / 2).setScale(1 / cam.zoom);
    this.shade.clear();
    this.light.clear();
    if (this.kind === 'flower') {
      if (bloom === null) this.release += delta;
      this.flower(bloom ?? 1, unit(this.release / 320));
      return this.release < 320;
    }
    if (this.kind === 'night') {
      this.fireworks(this.elapsed / 1000);
      return this.elapsed < 1460;
    }
    this.crest(this.kind, unit(this.elapsed / 600));
    return this.elapsed < 600;
  }

  private veil(color: number, alpha: number) {
    this.shade.fillStyle(color, alpha).fillRect(-1600, -900, 3200, 1800);
  }

  private flower(t: number, fade: number) {
    const g = this.light;
    const open = ease((t - 0.1) / 0.8);
    const k = 1 - fade;
    this.veil(0x140523, 0.93 * unit(t * 6) * k * k);
    this.petals.forEach((petal, i) => {
      const layer = Math.floor(i / 8);
      const spread = ease((t - 0.11 - layer * 0.11) * 1.8);
      const angle = i * TAU / 8 + layer * 0.39 + (1 - spread) * 0.86 + 0.16 * t;
      const r = (0.08 + spread * 0.81) * (1 - 0.26 * layer);
      const fly = fade * fade * (340 + i * 15);
      petal.setRotation(angle + fade * 0.6).setPosition(Math.sin(angle) * fly, -Math.cos(angle) * fly)
        .setScale(r * (0.28 + spread * 0.72), r).setAlpha(spread * k).setTint(layer === 0 ? 0xff93da : layer === 1 ? 0xffd3d5 : 0xfff6bb);
    });
    const r = 240 * open + fade * 370;
    this.halo.setTint(0xffb42c).setAlpha(k * open).setDisplaySize(r, r);
    for (let i = 0; i < 32; i++) {
      const a = i * TAU / 32 + t / 2;
      const l = open * (i % 2 ? 36 : 51);
      const x = Math.cos(a) * l, y = Math.sin(a) * l;
      g.lineStyle(1.6, 0xffdc65, k).lineBetween(0, 0, x, y).fillStyle(0xfffac0, k).fillCircle(x, y, 3);
      const d = r + (i % 5) * 21 + Math.sin(i + t * 6) * 14;
      sparkle(g, d * Math.cos(a), d * Math.sin(a), 3 + i % 8, i % 2 ? 0xffdc65 : 0xffb7ee, open * k);
    }
    g.lineStyle(2, 0xffcea7, open * k * 0.75).strokeCircle(0, 0, r);
    sparkle(g, 0, 0, 12 + 48 * t ** 6, 0xfffae0, k);
    if (fade > 0) this.veil(0xffdfef, 0.34 * k ** 4);
  }

  private fireworks(t: number) {
    const g = this.light;
    const k = unit((1.35 - t) / 0.52);
    // 二枚を重ねても地形の輪郭を少し透かし、キャラが宙に浮かないようにする。
    this.veil(0x04051a, 0.64 * unit(t * 8) * unit((1.29 - t) / 0.38));
    this.shade.fillGradientStyle(0x030318, 0x030318, 0x271557, 0x091950, 0.8 * k * unit(t * 5)).fillRect(-1400, -420, 2800, 840);
    for (let i = 1; i < (this.low ? 50 : 105); i++) {
      g.fillStyle(0xaec7ff, k * (0.56 + 0.4 * Math.sin(i * 15 + 6 * t)))
        .fillCircle((i * 347) % 1580 - 790, (i * 191) % 646 - 350, 1 + i % 3 * 0.38);
    }
    if (t >= 0.35 && !this.sound) { audio.fireworkBoom(); this.sound = true; }
    this.halo.setTint(0xff7954).setPosition(0, -48).setDisplaySize(540, 480).setAlpha(k * unit((t - 0.34) * 10) * 0.63);
    // 火薬の燃え切りと重力。中心の大玉に続き左右の小玉が時間差で咲く。
    this.shell(t - 0.35, 0, -48, 246, 0xff416a, 0xffbb38);
    this.shell(t - 0.53, -333, -63, 148, 0x4effe4, 0x7696ff);
    this.shell(t - 0.66, 333, -26, 158, 0xff5fc5, 0xffcd58);
    for (let i = -3; i <= 3; i++) {
      const p = unit((t - 0.73 - Math.abs(i) * 0.04) / 0.54);
      if (!p || p === 1) continue;
      const x = i * (104 + p * 45), y = -145 + 640 * p * p;
      g.lineStyle(7, 0xff9945, k * 0.38).lineBetween(x - i * 9, y - 195 * p, x, y);
      g.lineStyle(2, 0xfff093, k).lineBetween(x - i * 6, y - 130 * p, x, y);
      sparkle(g, x, y, 8 + p * 15, 0xfffcdd, k);
    }
  }

  private shell(t: number, x: number, y: number, radius: number, c: number, alt: number) {
    const g = this.light;
    if (t < -0.35 || t >= 0.88) return;
    const h = 300 - y;
    if (t < 0) {
      const p = unit((t + 0.35) / 0.35);
      const cx = x * (0.38 + p * 0.62), cy = 300 - h * p * (1.42 - 0.42 * p);
      for (let i = 1; i <= 8; i++) g.fillStyle(alt, 1 - i / 9).fillCircle(cx - x * i * 0.016, cy + i * 10, 5 - i * 0.5);
      sparkle(g, cx, cy, 10, 0xfff8cc, 1);
      return;
    }
    const n = (this.low ? 36 : 60) * (x === 0 ? 2 : 1);
    const dist = 1 - Math.exp(-t * 5);
    const tail = dist * (0.14 + 0.75 * unit(t / 0.9) ** 2);
    const mid = (dist + tail) / 2;
    const f = unit((0.88 - t) * 2.6);
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + 0.06;
      const len = radius * (i % 3 === 0 ? 0.56 : i % 3 === 1 ? 0.82 : 1);
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      const u = x + dx * dist, v = y + dy * dist + 168 * t * t;
      const color = i % 3 === 1 ? c : alt;
      const sx = x + dx * tail, sy = y + dy * tail + 52 * t * t;
      const mx = x + dx * mid, my = y + dy * mid + 75 * t * t;
      g.lineStyle(9, color, 0.18 * f).beginPath().moveTo(sx, sy).lineTo(mx, my).lineTo(u, v).strokePath();
      g.lineStyle(1.8, color, 0.6 * f).lineBetween(sx, sy, mx, my);
      g.lineStyle(3.6, color, f).lineBetween(mx, my, u, v);
      g.lineStyle(1.4, 0xffedb0, f).lineBetween(mx, my, u, v);
      g.fillStyle(0xfff2ae, f).fillCircle(u, v, 3.1 + Math.sin(i + t * 21));
      if (i % 6 === 2) sparkle(g, u, v, 7, color, f);
    }
    // 先端の光が広がった後、内側に細い金のしだれと残り火。
    for (let i = 0; i < 24; i++) {
      const a = i * TAU / 24 + t * 0.14;
      const r = radius * dist * (i % 2 ? 0.42 : 0.30);
      const u = Math.cos(a) * r, v = Math.sin(a) * r;
      g.lineStyle(1.8, 0xffc669, 0.78 * f).lineBetween(x, y, x + u, y + v + t * t * 70);
      g.fillStyle(0xffec85, f).fillCircle(x + u, y + v + t * t * 70, 2.8);
    }
    g.fillStyle(alt, f * 0.23).fillCircle(x, y, 26);
    sparkle(g, x, y, 17 + 46 * unit(1 - t * 4), 0xfff9dc, f);
  }

  private crest([c, alt, shape, white]: Accent, t: number) {
    const g = this.light;
    const e = ease(t * 1.5), f = unit((1 - t) * 2.1);
    const a = unit(t * 8) * f;
    this.veil(white ? 0xfff9ed : 0x0a041e, a * (white ? 0.54 : 0.7));
    const r = 40 + 166 * e;
    this.halo.setTint(c).setDisplaySize(r * 1.8, r * 1.8).setAlpha(a * 0.6);
    const lines = this.low ? 18 : 32;
    for (let i = 0; i < lines; i++) {
      const angle = (i + 0.5) * TAU / lines + t * 0.18;
      const x = Math.cos(angle), y = Math.sin(angle);
      const d = r + (i % 4) * 78 + t * 104;
      const color = i % 2 ? alt : c;
      g.lineStyle(i % 3 + 1, color, a * 0.85).lineBetween(x * d, y * d, x * d * 1.45, y * d * 1.45);
      if (shape === 'wings' || shape === 'flame') {
        const side = i % 2 ? -1 : 1, q = i / lines;
        const u = shape === 'wings' ? side * (1.7 - q) * r : x * r;
        const v = shape === 'wings' ? (q * 1.44 - 1) * r : y * r - r;
        g.fillStyle(color, a * 0.65).fillTriangle(side * 40, 15, u * 0.64, v * 0.48 + 21, u, v);
      } else if (shape === 'lightning') {
        if (i % 4 === 0) g.lineStyle(5, c, a).beginPath().moveTo(x * 50, y * 50).lineTo(x * r, y * r)
          .lineTo(x * r + 52, y * r - 30).lineTo(x * 520, y * 520).strokePath();
      } else if (shape === 'strings' || shape === 'music') {
        const sx = (i / lines - 0.5) * 960;
        const sy = Math.sin(i * 0.66 + t * 6) * 140;
        g.lineStyle(1.6, color, a * 0.82).lineBetween(sx, sy, sx + (shape === 'music' ? 12 : -80), shape === 'music' ? sy - 58 : -420);
        g.fillStyle(color, a).fillEllipse(sx - 8, sy, 19, 14);
      } else if (shape === 'sun') {
        g.fillStyle(color, a * 0.7).fillTriangle(x * r - y * 14, y * r + x * 14, x * r + y * 14, y * r - x * 14, x * d, y * d);
      } else sparkle(g, x * d, y * d, 8 + i % 13, color, a);
    }
    if (shape === 'gate' || shape === 'stars' || shape === 'sun') {
      g.lineStyle(3, alt, a).strokeCircle(0, 0, r).lineStyle(1.5, c, a).strokeCircle(0, 0, r + 14);
      for (let i = 0; i < 8; i++) {
        const theta = i * TAU / 8 - t * 0.72;
        sparkle(g, r * Math.cos(theta), r * Math.sin(theta), 16, c, a);
      }
    }
  }
}
