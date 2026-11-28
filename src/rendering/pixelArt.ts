import { OUTLINE } from './palette';

/** ドット絵の描画基盤（パーツ単位のマスク・自動陰影・輪郭）。キャラクターと背景で共用 */
// ---------- 色ユーティリティ ----------
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((1 << 24) | (cl((n >> 16) & 255) << 16) | (cl((n >> 8) & 255) << 8) | cl(n & 255)).toString(16).slice(1)}`;
}
/** 明るく（白方向へ寄せる） */
export function lift(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v + (255 - v) * t);
  return `#${((1 << 24) | (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1)}`;
}
/** 暗部は少し青紫に寄せると立体感が出る */
export function deepen(hex: string, f: number): string {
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
export class Shape {
  readonly m: Uint8Array;
  /** 塗った範囲（走査を絞るため） */
  x0 = Infinity;
  y0 = Infinity;
  x1 = -Infinity;
  y1 = -Infinity;
  constructor(readonly w: number, readonly h: number) {
    this.m = new Uint8Array(w * h);
  }
  has(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.m[y * this.w + x] === 1;
  }
  dot(x: number, y: number, on = true) {
    return this.put(x, y, on);
  }
  /** 変換なしで1ドット塗る */
  put(x: number, y: number, on = true) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.m[y * this.w + x] = on ? 1 : 0;
    if (on) {
      if (x < this.x0) this.x0 = x;
      if (x > this.x1) this.x1 = x;
      if (y < this.y0) this.y0 = y;
      if (y > this.y1) this.y1 = y;
    }
    return this;
  }
  rect(x: number, y: number, w: number, h: number, on = true) {
    for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) this.put(i, j, on);
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, on = true) {
    return this.ellipseRaw(cx, cy, rx, ry, on);
  }
  protected ellipseRaw(cx: number, cy: number, rx: number, ry: number, on = true) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.put(x, y, on);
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
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.put(x, y, on);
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
      if (r <= 0.6) this.put(x, y, on);
      else this.ellipseRaw(x, y, r, r, on);
    }
    return this;
  }
}

/** 座標を (ox, oy) を中心に k 倍して描くシェイプ（キャラクターの拡大用。輪郭は1ドットのまま細部が増える） */
export class ScaledShape extends Shape {
  constructor(w: number, h: number, readonly k: number, readonly ox: number, readonly oy: number) {
    super(w, h);
  }
  private tx(x: number) {
    return this.ox + (x - this.ox) * this.k;
  }
  private ty(y: number) {
    return this.oy + (y - this.oy) * this.k;
  }
  dot(x: number, y: number, on = true) {
    const n = Math.max(1, Math.round(this.k));
    const X = Math.round(this.tx(x));
    const Y = Math.round(this.ty(y));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.put(X + i, Y + j, on);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, on = true) {
    const X0 = Math.round(this.tx(x));
    const Y0 = Math.round(this.ty(y));
    const X1 = Math.max(X0 + 1, Math.round(this.tx(x + w)));
    const Y1 = Math.max(Y0 + 1, Math.round(this.ty(y + h)));
    for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) this.put(i, j, on);
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, on = true) {
    return this.ellipseRaw(this.tx(cx), this.ty(cy), rx * this.k, ry * this.k, on);
  }
  poly(pts: [number, number][], on = true) {
    return super.poly(pts.map(([x, y]) => [this.tx(x), this.ty(y)] as [number, number]), on);
  }
  line(x0: number, y0: number, x1: number, y1: number, r: number, on = true) {
    return super.line(this.tx(x0), this.ty(y0), this.tx(x1), this.ty(y1), r * this.k, on);
  }
}

export interface PaintOpts {
  /** 輪郭を描かない（髪の房・模様など） */
  noEdge?: boolean;
  /** 光沢（金属・宝石） */
  gloss?: boolean;
  /** 陰影なしのベタ塗り */
  flat?: boolean;
}

/** 描画コンテキスト：パーツを奥から順に塗り重ねる */
export class Painter {
  readonly p: Pix;
  constructor(w: number, h: number) {
    this.p = new Pix(w, h);
  }
  /** 拡大率と中心（1なら等倍） */
  k = 1;
  ox = 0;
  oy = 0;
  shape(): Shape {
    return this.k === 1 ? new Shape(this.p.w, this.p.h) : new ScaledShape(this.p.w, this.p.h, this.k, this.ox, this.oy);
  }
  /** パーツを陰影付きで塗る */
  paint(s: Shape, base: string, o: PaintOpts = {}) {
    const light = lift(base, o.gloss ? 0.32 : 0.22);
    const dark = deepen(base, 0.72);
    const edge = deepen(base, 0.42);
    for (let y = Math.max(0, s.y0); y <= Math.min(s.h - 1, s.y1); y++)
      for (let x = Math.max(0, s.x0); x <= Math.min(s.w - 1, s.x1); x++) {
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
    if (this.k === 1) this.p.set(x, y, c);
    else this.rect(x, y, 1, 1, c);
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    if (this.k === 1) return this.p.rect(x, y, w, h, c);
    const X0 = Math.round(this.ox + (x - this.ox) * this.k);
    const Y0 = Math.round(this.oy + (y - this.oy) * this.k);
    const X1 = Math.max(X0 + 1, Math.round(this.ox + (x + w - this.ox) * this.k));
    const Y1 = Math.max(Y0 + 1, Math.round(this.oy + (y + h - this.oy) * this.k));
    this.p.rect(X0, Y0, X1 - X0, Y1 - Y0, c);
  }
}

