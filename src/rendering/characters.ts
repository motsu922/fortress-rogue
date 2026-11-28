import type { BarrelStyle, TankDef, TankId } from '../data/tanks';
import { OUTLINE } from './palette';
import type { TeamPalette } from './palette';

/**
 * キャラクター・モンスターのドット絵（高解像度版）。
 * 戦闘座標の1pxを RES×RES ドットで描き、表示時に 1/RES 倍する（既定ズーム2倍で画面1px＝1ドット）。
 * 「パーツ」単位で塗り、各パーツに自動で陰影（左上から光）と色付きの輪郭（セレクティブアウトライン）を付ける。
 */
export const RES = 2;
/** キャラクターキャンバス（戦闘座標）。原点は下端中央（足元） */
export const UNIT_W = 40;
export const UNIT_H = 36;
const CW = UNIT_W * RES;
const CH = UNIT_H * RES;
const OX = CW / 2;
const G = CH;

// ---------- 色ユーティリティ ----------
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((1 << 24) | (cl((n >> 16) & 255) << 16) | (cl((n >> 8) & 255) << 8) | cl(n & 255)).toString(16).slice(1)}`;
}
/** 明るく（白方向へ寄せる） */
function lift(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v + (255 - v) * t);
  return `#${((1 << 24) | (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1)}`;
}
/** 暗部は少し青紫に寄せると立体感が出る */
function deepen(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) * f;
  const g = ((n >> 8) & 255) * f;
  const b = Math.min(255, (n & 255) * f + 14 * (1 - f));
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) | (cl(r) << 16) | (cl(g) << 8) | cl(b)).toString(16).slice(1)}`;
}

// ---------- キャンバス ----------
export class Pix {
  readonly w: number;
  readonly h: number;
  readonly px: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  /** シルエットの外周を輪郭色に置き換える（太らせない） */
  outlineEdge(c = OUTLINE) {
    const edge: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (!this.get(x, y)) continue;
        if (!this.get(x - 1, y) || !this.get(x + 1, y) || !this.get(x, y - 1) || !this.get(x, y + 1)) edge.push(y * this.w + x);
      }
    for (const i of edge) this.px[i] = c;
  }
  map(fn: (c: string) => string) {
    for (let i = 0; i < this.px.length; i++) if (this.px[i]) this.px[i] = fn(this.px[i]!);
  }
  toCanvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext('2d')!;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    return cv;
  }
}

/** 1パーツの形（マスク） */
class Shape {
  readonly m: Uint8Array;
  constructor(readonly w: number, readonly h: number) {
    this.m = new Uint8Array(w * h);
  }
  has(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.m[y * this.w + x] === 1;
  }
  dot(x: number, y: number, on = true) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.m[y * this.w + x] = on ? 1 : 0;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, on = true) {
    for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) this.dot(i, j, on);
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, on = true) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.dot(x, y, on);
      }
    return this;
  }
  /** 凸でなくてもよい多角形（偶奇規則） */
  poly(pts: [number, number][], on = true) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) {
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const sy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) xs.push(x0 + ((sy - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.dot(x, y, on);
    }
    return this;
  }
  /** 太さ付きの線（手足・武器の柄など） */
  line(x0: number, y0: number, x1: number, y1: number, r: number, on = true) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      if (r <= 0.6) this.dot(x, y, on);
      else this.ellipse(x, y, r, r, on);
    }
    return this;
  }
}

interface PaintOpts {
  /** 輪郭を描かない（髪の房・模様など） */
  noEdge?: boolean;
  /** 光沢（金属・宝石） */
  gloss?: boolean;
  /** 陰影なしのベタ塗り */
  flat?: boolean;
}

/** 描画コンテキスト：パーツを奥から順に塗り重ねる */
class Painter {
  readonly p: Pix;
  constructor(w = CW, h = CH) {
    this.p = new Pix(w, h);
  }
  shape() {
    return new Shape(this.p.w, this.p.h);
  }
  /** パーツを陰影付きで塗る */
  paint(s: Shape, base: string, o: PaintOpts = {}) {
    const light = lift(base, o.gloss ? 0.32 : 0.22);
    const dark = deepen(base, 0.72);
    const edge = deepen(base, 0.42);
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        if (!s.has(x, y)) continue;
        if (o.flat) {
          this.p.set(x, y, base);
          continue;
        }
        const isEdge = !s.has(x - 1, y) || !s.has(x + 1, y) || !s.has(x, y - 1) || !s.has(x, y + 1);
        let c = base;
        if (isEdge && !o.noEdge) c = edge;
        else if (!s.has(x, y - 2) || !s.has(x - 2, y)) c = light;
        else if (!s.has(x + 2, y) || !s.has(x, y + 2) || !s.has(x + 3, y)) c = dark;
        if (o.gloss && !isEdge && !s.has(x - 3, y - 3) && s.has(x - 1, y - 1)) c = lift(base, 0.6);
        this.p.set(x, y, c);
      }
    return this;
  }
  fill(build: (s: Shape) => void, base: string, o?: PaintOpts) {
    const s = this.shape();
    build(s);
    return this.paint(s, base, o);
  }
  dot(x: number, y: number, c: string) {
    this.p.set(x, y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    this.p.rect(x, y, w, h, c);
  }
}

// ---------- 共通パーツ ----------
const SKIN = '#f6cfa8';
const EYE = '#1c1830';
const LEATHER = '#8a5634';
const BOOT = '#4a3022';
const STEEL = '#8a93aa';
const GOLD = '#f0c040';
const WHITE = '#f4f2ff';
const FLESH_SHADOW = '#d89a80';

export interface HumanLook {
  hat: 'hood' | 'wizard' | 'ninja' | 'helmet' | 'beret' | 'ranger' | 'crown' | 'tall' | 'veil' | 'hoodDark' | 'none';
  hair: string;
  /** 髪型 */
  hairStyle?: 'short' | 'long' | 'spiky' | 'pony';
  skin?: string;
  robe?: boolean;
  cape?: string | 'team';
  quiver?: boolean;
  beard?: boolean | string;
  halo?: boolean;
  lute?: boolean;
  scarf?: boolean;
  armor?: boolean;
  shield?: boolean;
  pants?: string;
  /** 服の差し色（革・布） */
  trim?: string;
  eyes?: string;
}

/** 3/4向き（右向き）の顔 */
function face(d: Painter, hx: number, hy: number, eyeCol = EYE, glow = false, skin = SKIN) {
  // 目（2つ。奥の目は細め）
  const ey = hy + 1;
  for (const [x, w] of [
    [hx + 1, 2],
    [hx + 5, 2],
  ] as const) {
    d.rect(x, ey - 1, w, 4, eyeCol);
    if (!glow) {
      d.dot(x, ey - 1, WHITE);
      d.dot(x + 1, ey + 2, lift(eyeCol, 0.45));
    }
  }
  if (!glow) {
    d.rect(hx + 1, ey - 3, 2, 1, shade(eyeCol, 1.4)); // まゆ
    d.rect(hx + 5, ey - 3, 3, 1, shade(eyeCol, 1.4));
    d.dot(hx + 7, ey + 4, FLESH_SHADOW); // 鼻
    d.rect(hx + 4, ey + 6, 2, 1, '#b05a50'); // 口
    d.rect(hx - 1, ey + 4, 2, 1, shade(skin, 0.9)); // 頬
    d.rect(hx + 7, ey + 4, 1, 1, '#f0a090');
  }
}

/** 人間（冒険者）。右向き、足元 (OX, G) */
function drawHuman(d: Painter, c: TeamPalette, frame: number, look: HumanLook) {
  const skin = look.skin ?? SKIN;
  const step = frame % 2;
  const body = c.mid;
  const trim = look.trim ?? LEATHER;
  const pants = look.pants ?? shade(c.dark, 0.9);
  const capeCol = look.cape === 'team' ? c.dark : look.cape;
  const bx = OX - 7; // 胴の左端
  const neckY = G - 32;
  // マント（背中）
  if (capeCol) {
    const flap = step ? 2 : 0;
    d.fill((s) => s.poly([[bx + 3, neckY + 1], [bx + 8, neckY + 2], [bx + 3, G - 6], [bx - 6 - flap, G - 4 + flap], [bx - 4, G - 14]]), capeCol);
  }
  if (look.quiver) {
    d.fill((s) => s.poly([[bx - 1, G - 33], [bx + 3, G - 35], [bx + 6, G - 19], [bx + 2, G - 18]]), LEATHER);
    for (let i = 0; i < 3; i++) d.fill((s) => s.line(bx + 1 + i * 1.5, G - 34 - i, bx - 1 + i * 1.5, G - 39 - i, 0.5), i === 1 ? c.accent : '#e8e0d0', { flat: true });
  }
  if (look.lute) {
    d.fill((s) => s.ellipse(bx - 1, G - 20, 5, 6), '#c08848');
    d.fill((s) => s.line(bx, G - 26, bx + 3, G - 38, 1), '#6a4024');
    d.dot(bx - 1, G - 20, '#3a2414');
  }
  // 奥の腕
  d.fill((s) => s.line(bx + 3, neckY + 4, bx + 1, G - 17, 2.2), shade(body, 0.72));
  d.fill((s) => s.ellipse(bx + 1, G - 16, 2, 2), shade(skin, 0.85));
  // 脚（歩行で前後）
  if (!look.robe) {
    const legs: [number, number][] = step ? [[bx + 4, bx + 6], [bx + 8, bx + 9]] : [[bx + 3, bx + 1], [bx + 9, bx + 12]];
    legs.forEach(([top, foot], i) => {
      const col = i === 0 ? shade(pants, 0.8) : pants;
      d.fill((s) => s.poly([[top, G - 14], [top + 5, G - 14], [foot + 4, G - 5], [foot, G - 5]]), col);
      d.fill((s) => s.poly([[foot - 1, G - 7], [foot + 4, G - 7], [foot + 6, G - 2], [foot + 7, G], [foot - 1, G]]), i === 0 ? shade(BOOT, 0.8) : BOOT);
    });
  }
  // 胴
  if (look.robe) {
    const sway = step ? 1 : 0;
    d.fill((s) => s.poly([[bx + 1, neckY], [bx + 13, neckY], [bx + 16 + sway, G - 1], [bx - 3 + sway, G - 1]]), body);
    d.fill((s) => s.rect(bx - 2 + sway, G - 4, 18, 3), c.dark, { noEdge: true });
    d.rect(bx + 6, neckY + 2, 2, 26, c.accent); // 前立ての刺繍
    d.rect(bx + 1 + sway * 2, G - 1, 4, 1, BOOT);
    d.rect(bx + 9 - sway, G - 1, 5, 1, BOOT);
  } else {
    d.fill((s) => s.poly([[bx + 1, neckY], [bx + 13, neckY], [bx + 15, G - 12], [bx - 1, G - 12]]), body);
    d.fill((s) => s.poly([[bx + 3, neckY], [bx + 11, neckY], [bx + 7, neckY + 6]]), lift(body, 0.35), { noEdge: true }); // 襟
  }
  // ベルト
  d.fill((s) => s.rect(bx, G - 17, 15, 3), trim);
  d.fill((s) => s.rect(bx + 9, G - 17, 3, 3), GOLD, { gloss: true });
  if (look.armor) {
    d.fill((s) => s.poly([[bx, neckY - 1], [bx + 14, neckY - 1], [bx + 15, G - 20], [bx - 1, G - 20]]), STEEL);
    d.fill((s) => s.ellipse(bx + 2, neckY + 2, 5, 3.5), lift(STEEL, 0.15), { gloss: true }); // 肩当て
    d.fill((s) => s.poly([[bx + 6, neckY + 3], [bx + 9, neckY + 3], [bx + 7.5, neckY + 9]]), c.accent, { noEdge: true });
  }
  // 頭
  const hx = OX - 5;
  const hy = G - 45;
  // 後ろ髪
  if (look.hairStyle === 'long') d.fill((s) => s.poly([[hx - 3, hy], [hx + 6, hy - 2], [hx + 4, hy + 18], [hx - 4, hy + 17]]), look.hair);
  if (look.hairStyle === 'pony') d.fill((s) => s.poly([[hx - 2, hy + 1], [hx - 8, hy + 6 + step], [hx - 7, hy + 12 + step], [hx - 1, hy + 6]]), look.hair);
  d.fill((s) => s.ellipse(hx + 4, hy + 6, 8.5, 8), skin);
  d.fill((s) => s.ellipse(hx - 2, hy + 7, 2, 2.5), shade(skin, 0.9)); // 耳
  // 前髪
  const hairShape = (s: Shape) => {
    s.ellipse(hx + 3, hy + 2, 8.5, 5.5);
    s.rect(hx - 4, hy + 2, 5, 7);
    s.rect(hx - 4, hy + 6, 3, 3, false);
    if (look.hairStyle === 'spiky') {
      s.poly([[hx - 3, hy], [hx - 6, hy - 6], [hx + 1, hy - 3]]);
      s.poly([[hx + 1, hy - 3], [hx + 2, hy - 9], [hx + 5, hy - 3]]);
      s.poly([[hx + 5, hy - 3], [hx + 9, hy - 8], [hx + 10, hy - 1]]);
    }
    // 前髪の房（額にかかる）
    s.poly([[hx + 4, hy + 2], [hx + 12, hy + 1], [hx + 11, hy + 5]]);
  };
  d.fill(hairShape, look.hair);
  d.dot(hx + 2, hy - 2, lift(look.hair, 0.55)); // 天使の輪
  d.rect(hx + 3, hy - 3, 3, 1, lift(look.hair, 0.4));
  face(d, hx + 3, hy + 5, look.eyes ?? EYE, false, skin);
  // 帽子
  switch (look.hat) {
    case 'hood': {
      const col = capeCol ?? c.dark;
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 3, 10, 8);
        s.rect(hx + 4, hy + 4, 12, 12, false);
        s.poly([[hx - 5, hy + 1], [hx - 11, hy + 8], [hx - 4, hy + 11]]);
      }, col);
      break;
    }
    case 'hoodDark':
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 4, 10.5, 9.5);
        s.rect(hx + 1, hy + 4, 14, 6, false);
      }, '#22223a');
      d.fill((s) => s.rect(hx + 1, hy + 9, 12, 5), '#2a2a44'); // 口元の布
      d.rect(hx + 4, hy + 6, 2, 2, '#ff3d6a');
      d.rect(hx + 8, hy + 6, 3, 2, '#ff3d6a');
      d.dot(hx + 5, hy + 6, '#ffc0d0');
      d.dot(hx + 9, hy + 6, '#ffc0d0');
      break;
    case 'ninja':
      d.fill((s) => s.rect(hx - 4, hy + 10, 17, 5), '#2a2a3a'); // 口布
      d.fill((s) => s.rect(hx - 4, hy + 1, 17, 3), c.accent);
      d.fill((s) => s.poly([[hx - 4, hy + 2], [hx - 13, hy + 4 + step * 2], [hx - 12, hy + 6 + step * 2], [hx - 4, hy + 4]]), c.accent);
      d.fill((s) => s.rect(hx + 11, hy + 1, 3, 3), STEEL, { gloss: true }); // 額当て
      break;
    case 'wizard':
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 1, 13, 3);
        s.poly([[hx - 3, hy], [hx + 10, hy], [hx + 4, hy - 10], [hx - 5, hy - 15], [hx + 1, hy - 9]]);
      }, c.dark);
      d.fill((s) => s.poly([[hx - 2, hy - 2], [hx + 9, hy - 2], [hx + 8, hy - 4], [hx - 1, hy - 4]]), c.accent, { noEdge: true });
      d.fill((s) => s.ellipse(hx + 3, hy - 3, 1.6, 1.6), GOLD, { gloss: true });
      break;
    case 'tall':
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 1, 13, 3);
        s.poly([[hx - 4, hy], [hx + 11, hy], [hx + 6, hy - 18], [hx + 1, hy - 21], [hx + 2, hy - 14]]);
      }, c.dark);
      for (const [x, y] of [[hx + 3, hy - 4], [hx + 6, hy - 10], [hx + 1, hy - 8]] as const) {
        d.dot(x, y, GOLD);
        d.dot(x + 1, y, '#fff6c0');
      }
      break;
    case 'helmet':
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 4, 9.5, 9);
        s.rect(hx + 6, hy + 8, 8, 6, false);
      }, STEEL, { gloss: true });
      d.fill((s) => s.rect(hx + 6, hy + 6, 8, 2), '#3a3a52', { flat: true }); // スリット
      d.fill((s) => s.poly([[hx + 1, hy - 4], [hx - 7, hy - 9 + step], [hx - 9, hy - 3 + step], [hx - 1, hy - 1]]), c.accent);
      break;
    case 'beret':
      d.fill((s) => s.ellipse(hx + 2, hy, 9, 3.5), c.light);
      d.fill((s) => s.line(hx - 4, hy - 1, hx - 10, hy - 9, 1), WHITE);
      break;
    case 'ranger':
      d.fill((s) => {
        s.ellipse(hx + 3, hy, 9, 4);
        s.poly([[hx + 6, hy + 1], [hx + 16, hy + 2], [hx + 7, hy + 4]]);
      }, '#3f6a3a');
      d.fill((s) => s.line(hx - 3, hy - 1, hx - 9, hy - 10, 1), '#e84a3a');
      break;
    case 'crown':
      d.fill((s) => {
        s.rect(hx - 2, hy, 13, 3);
        s.poly([[hx + 2, hy], [hx + 4, hy - 4], [hx + 6, hy]]);
      }, GOLD, { gloss: true });
      d.fill((s) => s.ellipse(hx + 4, hy + 1, 1.5, 1.5), '#ff4d6a', { gloss: true });
      break;
    case 'veil':
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 3, 10, 8);
        s.rect(hx + 2, hy + 2, 14, 14, false);
        s.rect(hx - 7, hy + 3, 8, 16);
      }, WHITE);
      d.fill((s) => s.rect(hx - 6, hy - 1, 15, 2), GOLD, { noEdge: true });
      break;
    case 'none':
      break;
  }
  if (look.halo) d.fill((s) => {
    s.ellipse(hx + 3, hy - 7, 8, 2.5);
    s.ellipse(hx + 3, hy - 7, 5.5, 1.2, false);
  }, '#ffe14d', { gloss: true });
  if (look.beard) d.fill((s) => s.poly([[hx + 1, hy + 10], [hx + 13, hy + 10], [hx + 9, hy + 22], [hx + 5, hy + 19]]), typeof look.beard === 'string' ? look.beard : '#e8e8f4');
  if (look.scarf) {
    d.fill((s) => s.rect(hx - 1, hy + 14, 14, 4), '#d03040');
    d.fill((s) => s.poly([[hx - 1, hy + 14], [hx - 12, hy + 16 + step * 2], [hx - 11, hy + 19 + step * 2], [hx - 1, hy + 18]]), '#d03040');
  }
  // 手前の腕（武器を持つ手＝照準の回転中心）
  const handX = OX + 8;
  const handY = G - 24;
  d.fill((s) => s.line(bx + 10, neckY + 3, handX - 1, handY + 1, 2.4), look.armor ? STEEL : shade(body, 1.08), look.armor ? { gloss: true } : {});
  d.fill((s) => s.ellipse(handX, handY, 2.2, 2.2), skin);
  if (look.shield) {
    d.fill((s) => s.poly([[OX + 6, G - 34], [OX + 18, G - 34], [OX + 18, G - 16], [OX + 12, G - 9], [OX + 6, G - 16]]), c.light, { gloss: true });
    d.fill((s) => s.poly([[OX + 8, G - 32], [OX + 16, G - 32], [OX + 16, G - 17], [OX + 12, G - 12], [OX + 8, G - 17]]), c.mid, { noEdge: true });
    d.fill((s) => {
      s.rect(OX + 11, G - 30, 2, 15);
      s.rect(OX + 9, G - 26, 6, 2);
    }, GOLD, { gloss: true });
  }
}

// ---------- モンスター ----------
interface GoblinLook {
  kind: 'archer' | 'bomber' | 'shaman';
}
const GOBLIN = '#7cb444';
function drawGoblin(d: Painter, c: TeamPalette, frame: number, look: GoblinLook) {
  const step = frame % 2;
  const bx = OX - 6;
  const skin = look.kind === 'shaman' ? '#8ab060' : GOBLIN;
  if (look.kind === 'archer') {
    d.fill((s) => s.poly([[bx - 1, G - 26], [bx + 2, G - 27], [bx + 5, G - 13], [bx + 2, G - 12]]), LEATHER);
    d.fill((s) => s.line(bx + 1, G - 27, bx - 1, G - 32, 0.5), '#d8d0b0', { flat: true });
  }
  if (look.kind === 'bomber') {
    d.fill((s) => s.ellipse(bx, G - 17, 5, 5), '#4a4058'); // 背中の爆弾袋
    d.fill((s) => s.line(bx - 1, G - 22, bx - 3, G - 26, 0.6), '#d8b070', { flat: true });
    d.dot(bx - 3, G - 27, '#ffb030');
  }
  // 奥の腕
  d.fill((s) => s.line(bx + 3, G - 20, bx + 1, G - 12, 1.8), shade(skin, 0.75));
  // 脚（がに股）
  const lx = step ? 1 : 0;
  d.fill((s) => s.poly([[bx + 2, G - 9], [bx + 6, G - 9], [bx + 3 - lx, G - 1], [bx - 1 - lx, G - 1]]), shade(skin, 0.8));
  d.fill((s) => s.poly([[bx + 6, G - 9], [bx + 10, G - 9], [bx + 13 + lx, G - 1], [bx + 9 + lx, G - 1]]), skin);
  d.rect(bx - 2 - lx, G - 1, 6, 1, '#3a2a1a');
  d.rect(bx + 9 + lx, G - 1, 6, 1, '#3a2a1a');
  // 胴（ずんぐり）
  d.fill((s) => s.ellipse(bx + 6, G - 15, 7, 7), skin);
  // 腰布（チーム色のぼろ布）
  d.fill((s) => s.poly([[bx - 1, G - 13], [bx + 13, G - 13], [bx + 12, G - 6], [bx + 9, G - 8], [bx + 6, G - 5], [bx + 3, G - 8], [bx, G - 6]]), c.mid);
  d.fill((s) => s.rect(bx - 1, G - 14, 14, 2), LEATHER);
  if (look.kind === 'shaman') {
    // 骨の首飾り
    for (let i = 0; i < 5; i++) d.fill((s) => s.ellipse(bx + 2 + i * 2.5, G - 20 + Math.abs(i - 2) * -0.6, 1.2, 1.2), '#efe6c8');
  }
  // 頭（大きめ、とがった耳、大きな鼻）
  const hx = OX - 5;
  const hy = G - 34;
  d.fill((s) => s.poly([[hx - 1, hy + 5], [hx - 11, hy + 1], [hx - 2, hy + 9]]), shade(skin, 0.9)); // 奥の耳
  d.fill((s) => s.ellipse(hx + 4, hy + 7, 8.5, 7.5), skin);
  d.fill((s) => s.poly([[hx + 9, hy + 5], [hx + 18, hy + 1], [hx + 11, hy + 9]]), skin); // 手前の耳
  d.fill((s) => s.ellipse(hx + 11, hy + 9, 3, 2.5), shade(skin, 0.92)); // 鼻
  // 目（黄色く光る）・口
  d.rect(hx + 3, hy + 5, 3, 2, '#ffe14d');
  d.dot(hx + 5, hy + 5, '#201810');
  d.rect(hx + 8, hy + 5, 2, 2, '#ffe14d');
  d.dot(hx + 9, hy + 5, '#201810');
  d.rect(hx + 2, hy + 3, 4, 1, shade(skin, 0.55)); // しかめた眉
  d.rect(hx + 3, hy + 11, 7, 2, '#4a1a1a');
  d.dot(hx + 4, hy + 11, WHITE);
  d.dot(hx + 8, hy + 11, WHITE);
  switch (look.kind) {
    case 'archer':
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 2, 8, 3.5);
        s.poly([[hx - 4, hy + 2], [hx - 10, hy + 5 + step], [hx - 4, hy + 5]]);
      }, c.light);
      break;
    case 'bomber':
      d.fill((s) => s.rect(hx - 4, hy + 3, 16, 2), LEATHER);
      d.fill((s) => s.ellipse(hx + 7, hy + 5, 3, 3), '#9ad0e0', { gloss: true });
      d.fill((s) => s.ellipse(hx + 2, hy + 1, 7, 3), shade(c.mid, 0.8));
      break;
    case 'shaman':
      // 頭蓋骨の仮面と羽根飾り
      for (let i = 0; i < 3; i++) d.fill((s) => s.poly([[hx + i * 3, hy + 1], [hx - 4 + i * 4, hy - 9 + i], [hx + 2 + i * 3, hy]]), i === 1 ? c.accent : c.light);
      d.fill((s) => s.ellipse(hx + 5, hy + 2, 7, 4), '#efe6c8');
      d.rect(hx + 4, hy + 2, 2, 2, '#2a1a1a');
      d.rect(hx + 8, hy + 2, 2, 2, '#2a1a1a');
      break;
  }
  // 手前の腕
  const handX = OX + 8;
  const handY = G - 18;
  d.fill((s) => s.line(bx + 9, G - 20, handX - 1, handY + 1, 1.9), skin);
  d.fill((s) => s.ellipse(handX, handY, 2, 2), skin);
}

interface OrcLook {
  chief?: boolean;
}
const ORC = '#6f9a58';
function drawOrc(d: Painter, c: TeamPalette, frame: number, look: OrcLook) {
  const step = frame % 2;
  const skin = look.chief ? '#5f8a50' : ORC;
  const bx = OX - 11;
  if (look.chief) {
    // 毛皮のマント
    d.fill((s) => s.poly([[bx + 2, G - 44], [bx + 14, G - 44], [bx + 6, G - 10], [bx - 6 - step, G - 6], [bx - 4, G - 30]]), '#7a5a3a');
    d.fill((s) => s.ellipse(bx + 6, G - 43, 9, 4), '#c8b090');
  }
  // 奥の腕（太い）
  d.fill((s) => s.line(bx + 4, G - 38, bx + 1, G - 20, 3.6), shade(skin, 0.72));
  d.fill((s) => s.ellipse(bx + 1, G - 18, 3.4, 3.4), shade(skin, 0.72));
  // 脚
  const lx = step ? 2 : 0;
  d.fill((s) => s.poly([[bx + 4, G - 16], [bx + 11, G - 16], [bx + 9 - lx, G - 4], [bx + 2 - lx, G - 4]]), shade('#5a4a3a', 0.8));
  d.fill((s) => s.poly([[bx + 12, G - 16], [bx + 19, G - 16], [bx + 22 + lx, G - 4], [bx + 15 + lx, G - 4]]), '#5a4a3a');
  d.fill((s) => s.rect(bx + 1 - lx, G - 5, 9, 5), '#3a2a20');
  d.fill((s) => s.rect(bx + 14 + lx, G - 5, 10, 5), '#3a2a20');
  // 胴（筋肉質）
  d.fill((s) => s.poly([[bx - 1, G - 43], [bx + 24, G - 43], [bx + 19, G - 16], [bx + 4, G - 16]]), skin);
  d.fill((s) => s.ellipse(bx + 12, G - 43, 7, 3), shade(skin, 0.8), { noEdge: true }); // 首の付け根
  d.fill((s) => s.ellipse(bx + 15, G - 34, 5, 4), lift(skin, 0.1), { noEdge: true }); // 胸筋
  d.fill((s) => s.line(bx + 15, G - 29, bx + 15, G - 20, 0.5), shade(skin, 0.7), { flat: true }); // 腹筋
  d.fill((s) => s.line(bx + 12, G - 25, bx + 18, G - 25, 0.5), shade(skin, 0.7), { flat: true });
  // 革の胴当て・ベルト・腰布（チーム色）
  d.fill((s) => s.poly([[bx + 2, G - 42], [bx + 7, G - 42], [bx + 20, G - 20], [bx + 15, G - 20]]), LEATHER);
  d.fill((s) => s.rect(bx + 1, G - 20, 22, 4), '#5a3a24');
  d.fill((s) => s.ellipse(bx + 12, G - 18, 3, 2.5), STEEL, { gloss: true });
  d.fill((s) => s.poly([[bx + 6, G - 16], [bx + 18, G - 16], [bx + 16, G - 6], [bx + 12, G - 9], [bx + 8, G - 6]]), c.mid);
  // 肩当て（とげ付き）
  d.fill((s) => {
    s.ellipse(bx + 5, G - 41, 7, 5);
    s.poly([[bx + 1, G - 44], [bx - 1, G - 51], [bx + 4, G - 45]]);
    s.poly([[bx + 6, G - 45], [bx + 7, G - 52], [bx + 10, G - 44]]);
  }, STEEL, { gloss: true });
  // 頭（受け口と牙）
  const hx = OX - 3;
  const hy = G - 56;
  d.fill((s) => s.ellipse(hx + 4, hy + 8, 8.5, 8), skin);
  d.fill((s) => s.poly([[hx - 3, hy + 6], [hx - 9, hy + 3], [hx - 4, hy + 10]]), shade(skin, 0.9)); // 耳
  d.fill((s) => s.poly([[hx + 1, hy + 11], [hx + 14, hy + 10], [hx + 13, hy + 17], [hx + 2, hy + 17]]), shade(skin, 0.95)); // あご
  d.fill((s) => s.rect(hx + 1, hy + 4, 13, 2), shade(skin, 0.6), { flat: true }); // 太い眉
  d.rect(hx + 3, hy + 6, 3, 2, '#ff4030');
  d.rect(hx + 9, hy + 6, 3, 2, '#ff4030');
  d.dot(hx + 4, hy + 6, '#ffd0a0');
  d.dot(hx + 10, hy + 6, '#ffd0a0');
  d.rect(hx + 10, hy + 9, 3, 2, shade(skin, 0.7)); // 鼻
  d.fill((s) => s.poly([[hx + 4, hy + 13], [hx + 6, hy + 13], [hx + 5, hy + 9]]), '#f4ecd0');
  d.fill((s) => s.poly([[hx + 10, hy + 13], [hx + 12, hy + 13], [hx + 11, hy + 9]]), '#f4ecd0');
  d.rect(hx + 3, hy + 14, 10, 1, '#3a1a1a');
  if (look.chief) {
    // 角付きの兜
    d.fill((s) => {
      s.ellipse(hx + 4, hy + 3, 9.5, 5.5);
      s.rect(hx - 6, hy + 3, 22, 6, false);
    }, '#6a6a80', { gloss: true });
    d.fill((s) => s.poly([[hx - 4, hy + 2], [hx - 10, hy - 8], [hx - 7, hy - 11], [hx - 1, hy - 1]]), '#efe6c8');
    d.fill((s) => s.poly([[hx + 10, hy + 1], [hx + 14, hy - 9], [hx + 17, hy - 9], [hx + 13, hy + 2]]), '#efe6c8');
    d.fill((s) => s.rect(hx - 4, hy + 2, 17, 2), c.accent, { noEdge: true });
  } else {
    // モヒカン（チーム色）
    d.fill((s) => s.poly([[hx - 2, hy + 2], [hx + 1, hy - 6], [hx + 6, hy - 7], [hx + 9, hy - 1], [hx + 4, hy + 1]]), c.light);
  }
  // 手前の腕
  const handX = OX + 12;
  const handY = G - 28;
  d.fill((s) => s.line(bx + 18, G - 38, handX - 1, handY + 1, 3.6), skin);
  d.fill((s) => s.rect(handX - 5, handY - 1, 5, 4), '#5a3a24'); // 腕輪
  d.fill((s) => s.ellipse(handX, handY, 3, 3), skin);
}

const TROLL = '#8a9cae';
function drawTroll(d: Painter, c: TeamPalette, frame: number) {
  const step = frame % 2;
  const bx = OX - 14;
  // 奥の腕（地面に届くほど長い）
  d.fill((s) => s.line(bx + 6, G - 44, bx, G - 10, 4.2), shade(TROLL, 0.7));
  d.fill((s) => s.ellipse(bx, G - 7, 4.5, 4), shade(TROLL, 0.7));
  // 脚（短く太い）
  const lx = step ? 2 : 0;
  d.fill((s) => s.ellipse(bx + 9 - lx, G - 7, 6, 7.5), shade(TROLL, 0.78));
  d.fill((s) => s.ellipse(bx + 21 + lx, G - 7, 6.5, 7.5), TROLL);
  d.rect(bx + 3 - lx, G - 1, 12, 1, '#4a5260');
  d.rect(bx + 15 + lx, G - 1, 13, 1, '#4a5260');
  // 胴（猫背の大きな塊）
  d.fill((s) => s.ellipse(bx + 15, G - 29, 15, 17), TROLL);
  d.fill((s) => s.ellipse(bx + 19, G - 23, 8, 9), lift(TROLL, 0.25), { noEdge: true }); // 腹
  // 背中の苔と岩のこぶ
  d.fill((s) => s.ellipse(bx + 7, G - 43, 7, 4), '#5a8a4a');
  d.fill((s) => s.ellipse(bx + 3, G - 37, 3, 3), '#7a7a70');
  d.fill((s) => s.ellipse(bx + 11, G - 46, 2.5, 2.5), '#7a7a70');
  // 腰布（チーム色）
  d.fill((s) => s.poly([[bx + 6, G - 18], [bx + 27, G - 18], [bx + 25, G - 9], [bx + 18, G - 12], [bx + 10, G - 9]]), c.mid);
  d.fill((s) => s.rect(bx + 5, G - 20, 23, 3), LEATHER);
  // 頭（胴に埋まって前に突き出す）
  const hx = OX + 5;
  const hy = G - 58;
  d.fill((s) => s.ellipse(hx + 4, hy + 8, 9, 8.5), lift(TROLL, 0.12));
  d.fill((s) => s.poly([[hx - 4, hy + 6], [hx - 10, hy + 2], [hx - 5, hy + 11]]), TROLL); // 耳
  d.fill((s) => s.rect(hx, hy + 4, 12, 2), shade(TROLL, 0.5), { flat: true }); // 眉
  d.rect(hx + 2, hy + 6, 3, 3, '#ffd84d');
  d.rect(hx + 8, hy + 6, 3, 3, '#ffd84d');
  d.dot(hx + 3, hy + 7, '#2a2010');
  d.dot(hx + 9, hy + 7, '#2a2010');
  d.fill((s) => s.ellipse(hx + 11, hy + 11, 3.5, 3), shade(TROLL, 0.85)); // 大きな鼻
  d.fill((s) => s.rect(hx + 1, hy + 14, 10, 3), '#3a2a3a');
  d.fill((s) => s.poly([[hx + 2, hy + 17], [hx + 4, hy + 17], [hx + 3, hy + 12]]), '#f4ecd0', { flat: true });
  d.fill((s) => s.poly([[hx + 8, hy + 17], [hx + 10, hy + 17], [hx + 9, hy + 12]]), '#f4ecd0', { flat: true });
  d.fill((s) => s.poly([[hx - 5, hy + 3], [hx + 1, hy - 2], [hx + 10, hy], [hx + 4, hy + 3]]), '#5a8a4a'); // 苔の髪
  // 手前の腕
  const handX = OX + 14;
  const handY = G - 26;
  d.fill((s) => s.line(bx + 20, G - 36, handX - 1, handY + 1, 4.2), TROLL);
  d.fill((s) => s.ellipse(handX, handY, 3.8, 3.6), TROLL);
}

/** 羽根を扇状に並べた翼。root から角度 a0→a1（ラジアン、画面座標）に長さ len、羽根 n 枚 */
function featherWing(d: Painter, rx: number, ry: number, a0: number, a1: number, len: number, n: number, col: string, tip: string) {
  const at = (i: number) => a0 + ((a1 - a0) * i) / (n - 1);
  const lenOf = (i: number) => len * (1 - (0.5 * i) / (n - 1)); // 前縁側（初列風切）が最も長い
  // 翼全体のシルエット（羽根先はギザギザ）
  const pts: [number, number][] = [[rx, ry]];
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const l = lenOf(i);
    pts.push([rx + Math.cos(a) * l, ry + Math.sin(a) * l]);
    if (i < n - 1) {
      const m = (a + at(i + 1)) / 2;
      const ml = (l + lenOf(i + 1)) / 2 - 4;
      pts.push([rx + Math.cos(m) * ml, ry + Math.sin(m) * ml]);
    }
  }
  d.fill((s) => s.poly(pts), col);
  // 雨覆い（付け根側の明るい羽毛）
  d.fill((s) => {
    const p2: [number, number][] = [[rx, ry]];
    for (let i = 0; i < n; i++) p2.push([rx + Math.cos(at(i)) * len * 0.45, ry + Math.sin(at(i)) * len * 0.45]);
    s.poly(p2);
  }, lift(col, 0.22), { noEdge: true });
  // 羽根の筋と先端
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const l = lenOf(i);
    d.fill((s) => s.line(rx + Math.cos(a) * len * 0.5, ry + Math.sin(a) * len * 0.5, rx + Math.cos(a) * (l - 2), ry + Math.sin(a) * (l - 2), 0.5), shade(col, 0.72), { flat: true });
    d.fill((s) => s.ellipse(rx + Math.cos(a) * (l - 3), ry + Math.sin(a) * (l - 3), 1.4, 1.4), tip, { flat: true });
  }
}

/** 皮膜の翼（飛竜） */
function membraneWing(d: Painter, rx: number, ry: number, a0: number, a1: number, len: number, col: string) {
  const fingers = [0, 0.33, 0.66, 1].map((t) => a0 + (a1 - a0) * t);
  const pts: [number, number][] = [[rx, ry]];
  fingers.forEach((a, i) => {
    const l = len * (i === 0 ? 1 : 0.9 - i * 0.08);
    pts.push([rx + Math.cos(a) * l, ry + Math.sin(a) * l]);
    if (i < fingers.length - 1) {
      const m = (a + fingers[i + 1]) / 2;
      pts.push([rx + Math.cos(m) * l * 0.78, ry + Math.sin(m) * l * 0.78]);
    }
  });
  d.fill((s) => s.poly(pts), col);
  d.fill((s) => {
    for (const a of fingers.slice(1)) s.line(rx, ry, rx + Math.cos(a) * len * 0.85, ry + Math.sin(a) * len * 0.85, 0.5);
  }, shade(col, 0.72), { flat: true });
  d.fill((s) => s.line(rx, ry, rx + Math.cos(a0) * len, ry + Math.sin(a0) * len, 1.3), shade(col, 0.8)); // 前縁の骨
}

function drawGriffin(d: Painter, c: TeamPalette, frame: number) {
  const up = frame % 2 === 0;
  const FUR = '#d8a040';
  const FEATHER = '#f2ecdc';
  const WING = '#9a6a3a';
  // 本体の中心（浮遊ユニット：足元原点から少し上に胴）
  const by = G - 20;
  // 奥の翼
  if (up) featherWing(d, OX - 2, by - 6, -1.75, -3.0, 30, 6, shade(WING, 0.72), shade(FEATHER, 0.8));
  else featherWing(d, OX - 2, by - 4, 2.45, 3.25, 26, 6, shade(WING, 0.72), shade(FEATHER, 0.8));
  // 尾（先に房）
  d.fill((s) => s.line(OX - 16, by - 2, OX - 26, by - 8, 1.2), FUR);
  d.fill((s) => s.ellipse(OX - 27, by - 9, 3, 3), shade(FUR, 0.7));
  // 後ろ脚（獅子）
  d.fill((s) => s.line(OX - 12, by + 3, OX - 14, by + 13, 2.5), shade(FUR, 0.8));
  d.fill((s) => s.line(OX - 7, by + 3, OX - 6, by + 13, 2.5), FUR);
  // 胴
  d.fill((s) => s.ellipse(OX - 5, by, 15, 8), FUR);
  d.fill((s) => s.ellipse(OX - 4, by + 4, 9, 3), lift(FUR, 0.3), { noEdge: true });
  // 鞍とベルト（チーム色）
  d.fill((s) => s.poly([[OX - 10, by - 8], [OX + 1, by - 8], [OX + 2, by + 4], [OX - 9, by + 4]]), c.mid);
  d.fill((s) => s.rect(OX - 10, by - 9, 12, 2), c.accent, { noEdge: true });
  // 前脚（鷲の脚と爪）
  d.fill((s) => s.line(OX + 5, by + 3, OX + 6, by + 13, 2), '#e8c060');
  d.fill((s) => s.line(OX + 9, by + 3, OX + 11, by + 12, 2), '#f0d070');
  for (const fx of [OX + 6, OX + 11]) d.fill((s) => s.poly([[fx - 3, by + 13], [fx + 3, by + 13], [fx + 4, by + 16], [fx - 2, by + 15]]), '#3a3a4a');
  // 首と頭（白い羽毛）
  d.fill((s) => s.poly([[OX + 2, by - 6], [OX + 10, by - 12], [OX + 16, by - 4], [OX + 8, by + 4]]), FEATHER);
  d.fill((s) => s.ellipse(OX + 13, by - 14, 7, 6), FEATHER);
  d.fill((s) => s.poly([[OX + 7, by - 17], [OX + 2, by - 23], [OX + 9, by - 19]]), FEATHER); // 冠羽
  d.fill((s) => s.poly([[OX + 18, by - 17], [OX + 26, by - 13], [OX + 22, by - 9], [OX + 18, by - 10]]), '#ffc43d', { gloss: true }); // くちばし
  d.dot(OX + 22, by - 11, '#7a4a10');
  d.rect(OX + 14, by - 17, 3, 3, '#1c1830');
  d.dot(OX + 14, by - 17, '#ffffff');
  d.rect(OX + 13, by - 18, 5, 1, '#8a6a4a');
  // 手前の翼（羽ばたき）
  if (up) featherWing(d, OX - 5, by - 5, -1.55, -3.0, 40, 7, WING, FEATHER);
  else featherWing(d, OX - 5, by - 3, 2.25, 3.2, 34, 7, WING, FEATHER);
}

function drawWyvernRider(d: Painter, c: TeamPalette, frame: number) {
  const up = frame % 2 === 0;
  const SC = '#4a9a5a';
  const by = G - 20;
  if (up) membraneWing(d, OX - 2, by - 6, -1.3, -2.5, 30, shade(SC, 0.62));
  else membraneWing(d, OX - 2, by - 3, 2.4, 3.3, 26, shade(SC, 0.62));
  d.fill((s) => s.poly([[OX - 14, by - 2], [OX - 30, by - 6], [OX - 34, by - 2], [OX - 14, by + 4]]), SC); // 尾
  d.fill((s) => s.line(OX - 8, by + 4, OX - 10, by + 13, 2.4), shade(SC, 0.8));
  d.fill((s) => s.line(OX + 4, by + 4, OX + 5, by + 13, 2.4), SC);
  d.fill((s) => s.ellipse(OX - 3, by, 14, 7), SC);
  d.fill((s) => s.ellipse(OX - 2, by + 4, 9, 3), '#d8e09a', { noEdge: true });
  d.fill((s) => s.poly([[OX + 6, by - 4], [OX + 13, by - 14], [OX + 18, by - 12], [OX + 12, by + 2]]), SC); // 首
  d.fill((s) => s.poly([[OX + 12, by - 18], [OX + 26, by - 14], [OX + 26, by - 10], [OX + 14, by - 9]]), SC); // 頭
  d.fill((s) => s.poly([[OX + 13, by - 18], [OX + 8, by - 24], [OX + 16, by - 18]]), '#e8e0c0'); // 角
  d.rect(OX + 18, by - 16, 2, 2, '#ffe14d');
  d.rect(OX + 21, by - 11, 5, 1, '#ff6a3d');
  d.fill((s) => s.poly([[OX - 9, by - 8], [OX + 3, by - 8], [OX + 3, by - 2], [OX - 9, by - 2]]), c.mid); // 鞍
  // 手前の翼
  if (up) membraneWing(d, OX - 6, by - 5, -1.15, -2.3, 34, lift(SC, 0.08));
  else membraneWing(d, OX - 6, by - 2, 2.2, 3.15, 30, lift(SC, 0.08));
  // 騎士（上半身）
  const kx = OX - 5;
  const ky = by - 8;
  d.fill((s) => s.poly([[kx - 3, ky - 14], [kx + 7, ky - 14], [kx + 8, ky], [kx - 4, ky]]), STEEL, { gloss: true });
  d.fill((s) => s.rect(kx - 4, ky - 3, 12, 3), c.dark);
  d.fill((s) => {
    s.ellipse(kx + 2, ky - 20, 7, 7);
  }, STEEL, { gloss: true });
  d.fill((s) => s.rect(kx + 3, ky - 21, 6, 2), '#3a3a52', { flat: true });
  d.fill((s) => s.poly([[kx, ky - 26], [kx - 7, ky - 30 + (up ? 0 : 2)], [kx - 8, ky - 24], [kx - 1, ky - 23]]), c.accent);
  // 槍を持つ手（照準の中心）
  const handX = OX + 8;
  const handY = G - 42;
  d.fill((s) => s.line(kx + 5, ky - 12, handX - 1, handY + 1, 2.2), STEEL, { gloss: true });
  d.fill((s) => s.ellipse(handX, handY, 2, 2), '#5a3a24');
}

// ---------- 外見の定義 ----------
type Look =
  | { type: 'human'; look: HumanLook }
  | { type: 'goblin'; look: GoblinLook }
  | { type: 'orc'; look: OrcLook }
  | { type: 'troll' }
  | { type: 'griffin' }
  | { type: 'wyvern' };

const LOOKS: Record<TankId, Look> = {
  storm: { type: 'human', look: { hat: 'hood', hair: '#7a4a24', cape: '#3f6a3a', quiver: true, trim: LEATHER, pants: '#5a4430' } },
  vulcan: { type: 'human', look: { hat: 'wizard', hair: '#d8d8e4', hairStyle: 'long', robe: true, beard: true, eyes: '#2a3a7a' } },
  phantom: { type: 'human', look: { hat: 'ninja', hair: '#24242e', hairStyle: 'pony', pants: '#2a2a3a', trim: '#3a3a4a' } },
  storm_blaze: { type: 'human', look: { hat: 'none', hair: '#e0502a', hairStyle: 'spiky', cape: 'team', quiver: true, eyes: '#8a2a10' } },
  vulcan_titan: { type: 'human', look: { hat: 'hood', hair: '#6a4a2a', robe: true, beard: '#7a5432', cape: '#5a4a32', skin: '#e0b088', eyes: '#3a5a2a' } },
  phantom_mirage: { type: 'human', look: { hat: 'ranger', hair: '#e8d8a0', hairStyle: 'long', quiver: true, pants: '#3a4a3a', cape: '#3f6a3a' } },
  storm_zenith: { type: 'human', look: { hat: 'crown', hair: '#f4d060', hairStyle: 'spiky', cape: '#c02a3a', armor: true, eyes: '#2a5aa0' } },
  vulcan_meteor: { type: 'human', look: { hat: 'tall', hair: '#eeeef8', hairStyle: 'long', robe: true, beard: true, eyes: '#6a2a9a' } },
  phantom_nocturne: { type: 'human', look: { hat: 'hoodDark', hair: '#14141e', cape: '#1a1a2a', pants: '#1e1e2e', trim: '#2a2a3e' } },
  guardian: { type: 'human', look: { hat: 'helmet', hair: '#6a4a2a', armor: true, shield: true, cape: 'team', pants: '#4a4a5a' } },
  medic: { type: 'human', look: { hat: 'veil', hair: '#f4e4b0', hairStyle: 'long', robe: true, halo: true, eyes: '#3a7a6a' } },
  commander: { type: 'human', look: { hat: 'beret', hair: '#b0602a', hairStyle: 'short', lute: true, cape: 'team', trim: '#c08848' } },
  striker: { type: 'wyvern' },
  goblin_archer: { type: 'goblin', look: { kind: 'archer' } },
  goblin_bomber: { type: 'goblin', look: { kind: 'bomber' } },
  goblin_shaman: { type: 'goblin', look: { kind: 'shaman' } },
  orc_warrior: { type: 'orc', look: {} },
  orc_chief: { type: 'orc', look: { chief: true } },
  troll: { type: 'troll' },
  griffin: { type: 'griffin' },
};

export function isFlyerLook(id: TankId) {
  const t = LOOKS[id].type;
  return t === 'griffin' || t === 'wyvern';
}

/** キャラクター1フレームを描く */
export function drawUnit(id: TankId, pal: TeamPalette, frame: number): Pix {
  const d = new Painter();
  const l = LOOKS[id];
  switch (l.type) {
    case 'human':
      drawHuman(d, pal, frame, l.look);
      break;
    case 'goblin':
      drawGoblin(d, pal, frame, l.look);
      break;
    case 'orc':
      drawOrc(d, pal, frame, l.look);
      break;
    case 'troll':
      drawTroll(d, pal, frame);
      break;
    case 'griffin':
      drawGriffin(d, pal, frame);
      break;
    case 'wyvern':
      drawWyvernRider(d, pal, frame);
      break;
  }
  d.p.outlineEdge();
  return d.p;
}

/** 戦闘不能の姿：後ろへ倒れて暗くなる（飛行ユニットは地面に落ちる） */
export function drawDowned(id: TankId, pal: TeamPalette): Pix {
  const src = drawUnit(id, pal, 0);
  src.map((col) => (col === OUTLINE ? col : shade(col, 0.45)));
  const out = new Pix(src.w, src.h);
  if (isFlyerLook(id)) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y)) out.set(x, y + 12, src.get(x, y));
    return out;
  }
  // 足元を軸に左へ90度倒す：(dx, dy) → (dy, -dx)
  let maxY = -Infinity;
  const pts: [number, number, string][] = [];
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const col = src.get(x, y);
      if (!col) continue;
      const dx = x - OX;
      const dy = y - G;
      const nx = OX + dy + 20;
      const ny = G - dx;
      pts.push([nx, ny, col]);
      maxY = Math.max(maxY, ny);
    }
  const shift = G - 1 - maxY;
  for (const [x, y, col] of pts) out.set(x, y + shift, col);
  return out;
}

// ---------- 手持ち武器 ----------
/** 武器キャンバス：原点（手の位置）は (2, 13)。右向き */
export function weaponOriginX(def: TankDef) {
  return 2 / ((def.barrel.length + 4) * RES);
}
export function drawWeapon(def: TankDef, pal: TeamPalette): Pix {
  const len = def.barrel.length * RES;
  const d = new Painter((def.barrel.length + 4) * RES, 26);
  const y = 13;
  const style: BarrelStyle = def.barrelStyle;
  const WOOD = '#9a6236';
  switch (style) {
    case 'bow':
    case 'firebow': {
      const tip = style === 'firebow' ? '#ff9a3d' : '#d8dcec';
      d.fill((s) => s.line(2, y, len - 2, y, 0.5), '#e4d8b8', { flat: true }); // 矢柄
      d.fill((s) => s.poly([[len - 3, y - 2.5], [len + 3, y + 0.5], [len - 3, y + 3.5]]), tip, { gloss: true });
      d.fill((s) => s.poly([[1, y - 3], [6, y], [1, y + 3]]), pal.accent);
      // 弓（弧）と弦
      d.fill((s) => {
        for (let i = -11; i <= 11; i++) s.dot(7 + Math.round((1 - (i * i) / 121) * 6), y + i);
        for (let i = -11; i <= 11; i++) s.dot(8 + Math.round((1 - (i * i) / 121) * 6), y + i);
      }, style === 'firebow' ? '#b0402a' : WOOD);
      d.fill((s) => s.line(7, y - 11, 4, y, 0.5).line(4, y, 7, y + 11, 0.5), '#f0f0f8', { flat: true });
      if (style === 'firebow') d.fill((s) => s.ellipse(len, y, 2.5, 2.5), '#ffe14d', { flat: true });
      break;
    }
    case 'crossbow':
      d.fill((s) => s.rect(2, y - 1.5, len - 2, 4), WOOD);
      d.fill((s) => {
        for (let i = -10; i <= 10; i++) s.dot(len - 8 + Math.round(Math.abs(i) * 0.35), y + i);
        for (let i = -10; i <= 10; i++) s.dot(len - 7 + Math.round(Math.abs(i) * 0.35), y + i);
      }, '#5a6278');
      d.fill((s) => s.poly([[len - 4, y - 2], [len + 4, y + 0.5], [len - 4, y + 3]]), '#d8dcec', { gloss: true });
      break;
    case 'staff':
      d.fill((s) => s.line(2, y, len - 4, y, 1.4), WOOD);
      d.fill((s) => s.poly([[len - 8, y - 5], [len - 3, y - 2], [len - 3, y + 2], [len - 8, y + 5], [len - 6, y]]), '#6a4024');
      d.fill((s) => s.ellipse(len - 1, y, 4.5, 4.5), pal.accent, { gloss: true });
      break;
    case 'holy':
      d.fill((s) => s.line(2, y, len - 4, y, 1.3), '#ece4cc');
      d.fill((s) => {
        s.ellipse(len - 1, y, 5, 5);
        s.ellipse(len - 1, y, 3, 3, false);
      }, GOLD, { gloss: true });
      d.fill((s) => s.ellipse(len - 1, y, 2, 2), '#9af0ff', { gloss: true });
      break;
    case 'dagger':
      d.fill((s) => s.rect(1, y - 1, 6, 3), '#4a2e1c');
      d.fill((s) => s.rect(7, y - 4, 2, 9), GOLD);
      d.fill((s) => s.poly([[9, y - 2], [len, y - 1], [len + 4, y + 0.5], [len, y + 2], [9, y + 3]]), '#dfe6f8', { gloss: true });
      break;
    case 'sword':
      d.fill((s) => s.rect(1, y - 1, 7, 3), '#4a2e1c');
      d.fill((s) => s.ellipse(1, y + 0.5, 2, 2), GOLD);
      d.fill((s) => s.rect(8, y - 6, 3, 13), GOLD, { gloss: true });
      d.fill((s) => s.poly([[11, y - 2.5], [len, y - 2.5], [len + 5, y + 0.5], [len, y + 3.5], [11, y + 3.5]]), '#eef4ff', { gloss: true });
      d.fill((s) => s.line(12, y + 0.5, len, y + 0.5, 0.5), '#9ad8ff', { flat: true });
      break;
    case 'lance':
      d.fill((s) => s.line(2, y, len - 6, y, 1.4), WOOD);
      d.fill((s) => s.poly([[len - 8, y - 4], [len + 6, y + 0.5], [len - 8, y + 5]]), '#dfe6f8', { gloss: true });
      d.fill((s) => s.poly([[len - 14, y - 1], [len - 14, y - 9], [len - 6, y - 6]]), pal.accent); // 旗
      break;
    case 'lute':
      d.fill((s) => s.ellipse(7, y, 6, 6), '#c08848');
      d.fill((s) => s.ellipse(7, y, 1.6, 1.6), '#3a2414', { flat: true });
      d.fill((s) => s.rect(12, y - 1, len - 12, 3), '#6a4024');
      d.fill((s) => s.rect(len - 1, y - 3, 4, 7), '#4a2e1c');
      break;
    case 'axe':
      d.fill((s) => s.line(2, y, len - 2, y, 1.5), WOOD);
      d.fill((s) => s.poly([[len - 8, y - 2], [len - 4, y - 10], [len + 4, y - 8], [len + 2, y + 1], [len - 8, y + 2]]), '#b8c0d4', { gloss: true });
      d.fill((s) => s.poly([[len - 8, y - 2], [len - 13, y - 6], [len - 12, y + 1]]), '#8a92a8');
      break;
    case 'club':
      d.fill((s) => s.poly([[2, y - 2], [len - 8, y - 4], [len + 3, y - 7], [len + 5, y + 6], [len - 8, y + 4], [2, y + 2]]), '#8a5a34');
      for (const [x, yy] of [[len - 4, y - 5], [len, y + 5], [len + 3, y - 2]] as const) d.fill((s) => s.poly([[x - 1, yy], [x + 1, yy - 3], [x + 2, yy + 1]]), '#d8d0c0');
      break;
    case 'totem':
      d.fill((s) => s.line(2, y, len - 4, y, 1.2), '#e4dcc0');
      d.fill((s) => s.ellipse(len, y, 5, 4.5), '#efe6c8');
      d.rect(len, y - 2, 2, 2, '#2a1a1a');
      d.rect(len + 2, y - 2, 2, 2, '#2a1a1a');
      d.fill((s) => s.ellipse(len + 1, y + 3, 1.5, 1.5), pal.accent, { gloss: true });
      d.fill((s) => s.poly([[len - 6, y + 2], [len - 9, y + 10], [len - 4, y + 3]]), pal.light);
      break;
    case 'bomb':
      d.fill((s) => s.ellipse(len - 3, y, 5.5, 5.5), '#3a3448', { gloss: true });
      d.fill((s) => s.rect(len - 4, y - 7, 3, 2), '#7a7088');
      d.fill((s) => s.line(len - 3, y - 7, len, y - 11, 0.5), '#d8b070', { flat: true });
      d.dot(len + 1, y - 12, '#ffd84d');
      d.dot(len, y - 12, '#ff6a3d');
      break;
    case 'talon':
      // グリフィン：狙いの向きに光る羽根
      d.fill((s) => s.poly([[2, y], [len - 2, y - 3], [len + 2, y], [len - 2, y + 3]]), pal.light, { flat: true });
      break;
  }
  if (style !== 'talon') d.p.outlineEdge();
  return d.p;
}

// ---------- 投射物 ----------
export function drawProjectile(kind: 'arrow' | 'blade' | 'axe' | 'rock' | 'bomb' | 'feather'): Pix {
  switch (kind) {
    case 'arrow': {
      const d = new Painter(28, 10);
      d.fill((s) => s.line(4, 5, 21, 5, 0.6), '#e4d8b8', { flat: true });
      d.fill((s) => s.poly([[20, 2], [27, 5.5], [20, 9]]), '#d8dcec', { gloss: true });
      d.fill((s) => s.poly([[1, 1.5], [8, 5], [1, 5]]), '#e84a3a', { noEdge: true });
      d.fill((s) => s.poly([[1, 9], [8, 5.5], [1, 5.5]]), '#b0302a', { noEdge: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'blade': {
      const d = new Painter(18, 18);
      d.fill((s) => {
        s.poly([[9, 0], [11, 7], [18, 9], [11, 11], [9, 18], [7, 11], [0, 9], [7, 7]]);
      }, '#c8d0e4', { gloss: true });
      d.fill((s) => s.ellipse(9, 9, 2, 2), '#3a3a52', { flat: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'axe': {
      const d = new Painter(20, 20);
      d.fill((s) => s.line(3, 17, 14, 6, 1.2), '#9a6236');
      d.fill((s) => s.poly([[10, 3], [17, 1], [19, 8], [13, 10]]), '#b8c0d4', { gloss: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'rock': {
      const d = new Painter(18, 16);
      d.fill((s) => s.poly([[3, 4], [9, 1], [16, 4], [17, 11], [10, 15], [2, 12]]), '#8a8a90');
      d.fill((s) => s.ellipse(12, 10, 2, 1.5), '#6a6a70', { flat: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'bomb': {
      const d = new Painter(16, 18);
      d.fill((s) => s.ellipse(8, 11, 6.5, 6.5), '#3a3448', { gloss: true });
      d.fill((s) => s.rect(6, 3, 4, 2), '#7a7088');
      d.dot(10, 1, '#ffd84d');
      d.dot(9, 2, '#d8b070');
      d.p.outlineEdge();
      return d.p;
    }
    case 'feather': {
      const d = new Painter(24, 10);
      d.fill((s) => s.poly([[1, 5], [8, 1], [20, 3], [23, 5], [20, 7], [8, 9]]), '#f2ecdc');
      d.fill((s) => s.line(1, 5, 22, 5, 0.5), '#c8a060', { flat: true });
      d.p.outlineEdge();
      return d.p;
    }
  }
}

/** 空爆演出：急襲する飛竜 / グリフィン */
export function drawRaider(kind: 'wyvern' | 'griffin'): Pix {
  const p = drawUnit(kind === 'wyvern' ? 'striker' : 'griffin', kind === 'wyvern' ? { dark: '#6a1c25', mid: '#a4313a', light: '#e05a4a', hi: '#ffb59a', accent: '#ffd24d', neon: 0 } : { dark: '#4a3a20', mid: '#8a6a3a', light: '#c8a060', hi: '#fff0c0', accent: '#ffd24d', neon: 0 }, 0);
  return p;
}
