import type { CraterShape } from '../data/weapons';

/** セルの材質。0は空。値の追加は末尾に行う（シリアライズ互換のため） */
export const Material = {
  Empty: 0,
  Grass: 1,
  Dirt: 2,
  Rock: 3,
  Sand: 4,
  Wood: 5,
  Shield: 6,
} as const;

/** 窪みの形状パラメータ（地形破壊の見た目＝当たり判定） */
export const CRATER = {
  /** 通常（円形）の爆発：横に広く、底はなだらか */
  bowlWidth: 1.3, // 横半径 = r × bowlWidth
  bowlDepth: 0.62, // 中心より下の深さ = r × bowlDepth（余弦カーブで縁ほど浅い）
  /** 安息角：爆発の周囲で、隣の列よりこの段数以上高い土は崩れる（1 = 45°） */
  reposeStep: 1,
  /** 崩落処理を行う範囲（窪みの横半径に対する倍率） */
  reposeReach: 1.6,
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CarveResult {
  removed: number;
  removedByMaterial: number[];
  bounds: Rect | null;
}

export interface SerializedTerrain {
  width: number;
  height: number;
  /** RLE(値, 連長varint) → base64 */
  data: string;
}

/**
 * ピクセルマスク方式の地形。1セル = 1ワールドpx。
 * 当たり判定・描画ともこのマスクを唯一の真実とするため、破壊形状と当たり判定が一致する。
 */
export class Terrain {
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;
  /** 描画側が再描画すべき領域（ロジック側は使用しない） */
  dirty: Rect | null = null;
  destroyedTotal = 0;

  constructor(width: number, height: number, cells?: Uint8Array) {
    this.width = width;
    this.height = height;
    this.cells = cells ?? new Uint8Array(width * height);
  }

  get(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return Material.Empty;
    return this.cells[iy * this.width + ix];
  }

  isSolid(x: number, y: number): boolean {
    return this.get(x, y) !== Material.Empty;
  }

  set(x: number, y: number, m: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.cells[y * this.width + x] = m;
  }

  /** (x, fromY) から下方向に最初の固体セルのy。無ければ -1 */
  firstSolidBelow(x: number, fromY: number): number {
    const ix = Math.floor(x);
    if (ix < 0 || ix >= this.width) return -1;
    for (let y = Math.max(0, Math.floor(fromY)); y < this.height; y++) {
      if (this.cells[y * this.width + ix] !== Material.Empty) return y;
    }
    return -1;
  }

  /** 円形を基本とした破壊。形状は武器ごとに指定。rockPower未満の距離比でのみ岩を削る。 */
  carve(cx: number, cy: number, radius: number, shape: CraterShape = 'circle', rockPower = 1): CarveResult {
    const result: CarveResult = { removed: 0, removedByMaterial: [0, 0, 0, 0, 0, 0, 0], bounds: null };
    if (radius <= 0) return result;
    // 形状ごとに「セルの正規化距離 d（≤1で除去）」を返す関数を用意する
    let rx: number;
    let ryUp: number;
    let ryDown: number;
    let dist: (dx: number, dy: number) => number;
    if (shape === 'drill') {
      // 地形破壊弾：深く掘り抜く（落下を狙う戦術用）
      rx = radius * 0.9;
      ryUp = radius * 0.8;
      ryDown = radius * 1.45;
      dist = (dx, dy) => Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / ((dy < 0 ? ryUp : ryDown) ** 2));
    } else {
      // 円形/ワイド：上半分は楕円、下半分は余弦カーブのなだらかな椀形。
      // 最大傾斜 ≈ depth·π / (2·width) なので、戦車の登坂角より緩くなり窪みから脱出できる
      const wide = shape === 'wide';
      rx = radius * (wide ? 1.6 : CRATER.bowlWidth);
      ryUp = radius * (wide ? 0.7 : 1);
      ryDown = radius * (wide ? 0.45 : CRATER.bowlDepth);
      const D = ryDown;
      dist = (dx, dy) => {
        const u = Math.abs(dx) / rx;
        if (dy < 0) return Math.sqrt(u * u + (dy * dy) / (ryUp * ryUp));
        if (u >= 1) return 2;
        const depth = D * 0.5 * (1 + Math.cos(Math.PI * u));
        return depth <= 0 ? 2 : Math.max(u, dy / depth);
      };
    }
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ryUp));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ryDown));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const d = dist(dx, dy);
        if (d > 1) continue;
        const idx = y * this.width + x;
        const m = this.cells[idx];
        if (m === Material.Empty) continue;
        if (m === Material.Rock && d > rockPower) continue;
        this.cells[idx] = Material.Empty;
        result.removed++;
        result.removedByMaterial[m]++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    this.relax(cx, cy - ryUp, rx * CRATER.reposeReach, y1 + Math.ceil(radius), result, (x, y) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    });
    if (result.removed > 0) {
      result.bounds = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      this.markDirty(result.bounds);
      this.destroyedTotal += result.removed;
    }
    return result;
  }

  /**
   * 安息角による崩落：爆発周辺の地表で、隣の列より reposeStep 段以上高く突き出た土を取り除く。
   * 地形を削るだけで盛ることはない。岩は崩れない。窪みの壁が登坂角より急にならないようにする。
   */
  private relax(cx: number, yTop: number, reach: number, yBottom: number, result: CarveResult, touch: (x: number, y: number) => void) {
    const x0 = Math.max(1, Math.floor(cx - reach));
    const x1 = Math.min(this.width - 2, Math.ceil(cx + reach));
    const top = Math.max(0, Math.floor(yTop));
    const bottom = Math.min(this.height - 1, yBottom);
    const W = this.width;
    const surf = (x: number) => {
      for (let y = top; y <= bottom; y++) if (this.cells[y * W + x] !== Material.Empty) return y;
      return Infinity;
    };
    // 爆発で生じた薄い張り出し（厚さ2px以下で下が空洞）は崩落させる。設計上の橋・屋根はより厚いので残る
    for (let x = x0; x <= x1; x++) {
      let y = top;
      while (y <= bottom) {
        if (this.cells[y * W + x] === Material.Empty) {
          y++;
          continue;
        }
        let run = 0;
        while (y + run <= bottom && this.cells[(y + run) * W + x] !== Material.Empty) run++;
        const below = y + run;
        const hollow =
          below + 2 < this.height &&
          this.cells[below * W + x] === Material.Empty &&
          this.cells[(below + 1) * W + x] === Material.Empty &&
          this.cells[(below + 2) * W + x] === Material.Empty;
        if (run <= 2 && hollow && below <= bottom) {
          for (let k = 0; k < run; k++) {
            const idx = (y + k) * W + x;
            const m = this.cells[idx];
            if (m === Material.Rock || m === Material.Wood || m === Material.Shield) continue;
            this.cells[idx] = Material.Empty;
            result.removed++;
            result.removedByMaterial[m]++;
            touch(x, y + k);
          }
        }
        y += run;
      }
    }
    const K = CRATER.reposeStep;
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const dir of [1, -1]) {
        for (let i = 0; i <= x1 - x0; i++) {
          const x = dir === 1 ? x0 + i : x1 - i;
          const sx = surf(x);
          if (sx === Infinity || sx === top) continue; // 範囲上端まで埋まっている列（崖の上など）は触らない
          for (const n of [x - 1, x + 1]) {
            const sn = surf(n);
            if (sn === Infinity) continue;
            // 隣より K 段を超えて高い分を崩す
            for (let y = sx; y < sn - K; y++) {
              const idx = y * W + x;
              const m = this.cells[idx];
              if (m === Material.Rock || m === Material.Shield) break;
              if (m === Material.Empty) continue;
              // 下に3段以上の空洞がある張り出し（屋根・橋）は崩さない（1〜2段の隙間は縁のギザギザとみなす）
              if (
                y + 3 < this.height &&
                this.cells[(y + 1) * W + x] === Material.Empty &&
                this.cells[(y + 2) * W + x] === Material.Empty &&
                this.cells[(y + 3) * W + x] === Material.Empty
              )
                break;
              this.cells[idx] = Material.Empty;
              result.removed++;
              result.removedByMaterial[m]++;
              touch(x, y);
              changed = true;
            }
          }
        }
      }
      if (!changed) break;
    }
  }

  /**
   * 防壁を建てる：x を中心に幅 w、地表から高さ h。avoid の矩形（戦車）とは重ならないようにする。
   * @returns 追加したセル数
   */
  addWall(cx: number, groundY: number, w: number, h: number, avoid: Rect[]): number {
    let added = 0;
    const x0 = Math.round(cx - w / 2);
    for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || x >= this.width) continue;
      // 各列の地表から上へ
      const g = this.firstSolidBelow(x, Math.max(0, groundY - 12));
      const base = g < 0 ? groundY : Math.min(g, groundY + 8);
      for (let y = base - 1; y >= base - h && y >= 0; y--) {
        if (this.cells[y * this.width + x] !== Material.Empty) continue;
        if (avoid.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
        this.cells[y * this.width + x] = Material.Shield;
        added++;
      }
    }
    if (added > 0) this.markDirty({ x: x0 - 1, y: groundY - h - 2, w: w + 2, h: h + 12 });
    return added;
  }

  /** 空中に浮島（上が草・下が土の、下に向かって細くなる足場）を作る。ユニットの矩形は避ける */
  addIsland(cx: number, cy: number, w: number, h: number, avoid: Rect[]): number {
    let added = 0;
    const x0 = Math.round(cx - w / 2);
    const y0 = Math.round(cy);
    for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || x >= this.width) continue;
      const u = (x - x0) / Math.max(1, w - 1);
      const depth = Math.max(2, Math.round(h * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.7)));
      for (let y = y0; y < y0 + depth && y < this.height; y++) {
        if (y < 0 || this.cells[y * this.width + x] !== Material.Empty) continue;
        if (avoid.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
        this.cells[y * this.width + x] = y === y0 ? Material.Grass : Material.Dirt;
        added++;
      }
    }
    if (added > 0) this.markDirty({ x: x0 - 1, y: y0 - 2, w: w + 2, h: h + 4 });
    return added;
  }

  /**
   * 蔓の壁（リーフェ。DECISIONS 391）：(cx, bottomY) から上へ、幅 w・高さ h の柱を伸ばす。空いたセルだけ埋める（味方・敵の体は避ける）。
   * 上の端は草（立てる足場）
   */
  addPillar(cx: number, bottomY: number, w: number, h: number, avoid: Rect[], out?: number[]): number {
    let added = 0;
    const x0 = Math.round(cx - w / 2);
    const yb = Math.round(bottomY);
    for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || x >= this.width) continue;
      for (let y = yb; y > yb - h && y >= 0; y--) {
        if (y >= this.height || this.cells[y * this.width + x] !== Material.Empty) continue;
        if (avoid.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
        this.cells[y * this.width + x] = y <= yb - h + 3 ? Material.Grass : Material.Wood;
        out?.push(y * this.width + x);
        added++;
      }
    }
    if (added > 0) this.markDirty({ x: x0 - 1, y: yb - h - 2, w: w + 2, h: h + 4 });
    return added;
  }

  /** 蔓の橋（リーフェ。DECISIONS 391）：点の列（x,y,x,y…）に沿って、厚さ thick の足場を敷く。空いたセルだけ埋める */
  addPath(points: number[], thick: number, avoid: Rect[]): number {
    let added = 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i + 3 < points.length; i += 2) {
      const ax = points[i], ay = points[i + 1], bx = points[i + 2], by = points[i + 3];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(ax + ((bx - ax) * k) / n);
        const y0 = Math.round(ay + ((by - ay) * k) / n);
        if (x < 0 || x >= this.width) continue;
        for (let y = y0; y < y0 + thick; y++) {
          if (y < 0 || y >= this.height || this.cells[y * this.width + x] !== Material.Empty) continue;
          if (avoid.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
          this.cells[y * this.width + x] = y === y0 ? Material.Grass : Material.Wood;
          added++;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
      }
    }
    if (added > 0) this.markDirty({ x: minX - 1, y: minY - 2, w: maxX - minX + 3, h: maxY - minY + 4 });
    return added;
  }

  markDirty(r: Rect): void {
    if (!this.dirty) {
      this.dirty = { ...r };
      return;
    }
    const x0 = Math.min(this.dirty.x, r.x);
    const y0 = Math.min(this.dirty.y, r.y);
    const x1 = Math.max(this.dirty.x + this.dirty.w, r.x + r.w);
    const y1 = Math.max(this.dirty.y + this.dirty.h, r.y + r.h);
    this.dirty = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  countSolid(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] !== 0) n++;
    return n;
  }

  clone(): Terrain {
    const t = new Terrain(this.width, this.height, this.cells.slice());
    t.destroyedTotal = this.destroyedTotal;
    return t;
  }

  /** FNV-1a ハッシュ（同一性検証用） */
  hash(): number {
    let h = 2166136261;
    const c = this.cells;
    for (let i = 0; i < c.length; i++) {
      h ^= c[i];
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  serialize(): SerializedTerrain {
    const bytes: number[] = [];
    const c = this.cells;
    let i = 0;
    while (i < c.length) {
      const v = c[i];
      let run = 1;
      while (i + run < c.length && c[i + run] === v) run++;
      bytes.push(v);
      let r = run;
      while (r >= 0x80) {
        bytes.push((r & 0x7f) | 0x80);
        r >>>= 7;
      }
      bytes.push(r);
      i += run;
    }
    let bin = '';
    for (let j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
    return { width: this.width, height: this.height, data: btoa(bin) };
  }

  static deserialize(s: SerializedTerrain): Terrain {
    const bin = atob(s.data);
    const cells = new Uint8Array(s.width * s.height);
    let p = 0;
    let o = 0;
    while (p < bin.length) {
      const v = bin.charCodeAt(p++);
      let run = 0;
      let shift = 0;
      for (;;) {
        const b = bin.charCodeAt(p++);
        run |= (b & 0x7f) << shift;
        if (b < 0x80) break;
        shift += 7;
      }
      cells.fill(v, o, o + run);
      o += run;
    }
    return new Terrain(s.width, s.height, cells);
  }
}
