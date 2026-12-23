import type {SceneryTheme} from '../background/pixelScenery';
import { Material } from '../terrain/terrain';
import type { Rect, Terrain } from '../terrain/terrain';

type RGB = [number, number, number];

const hex = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** 材質ごとのパレット [基本, 明, 暗, 最暗（ひび・継ぎ目）]。自然な土と岩の暖色系 */
const PAL: Record<number, RGB[]> = {
  [Material.Grass]: [hex(0x4a7a3e), hex(0x62945a), hex(0x34582e), hex(0x223c22)],
  [Material.Dirt]: [hex(0x7a4a40), hex(0x92604e), hex(0x5c362e), hex(0x341c1c)],
  [Material.Rock]: [hex(0x6a6070), hex(0x847a8a), hex(0x4e4656), hex(0x2a2432)],
  [Material.Sand]: [hex(0xa08468), hex(0xb89a7a), hex(0x7c6450), hex(0x4e3c32)],
  [Material.Wood]: [hex(0x6e4a3a), hex(0x8a5e48), hex(0x4c3028), hex(0x2a1a16)],
  [Material.Shield]: [hex(0x3ab8d8), hex(0x7af0ff), hex(0x2a7aa0), hex(0x1a4a70)],
};
const GRASS_TOP = hex(0x8ab070);
const EDGE_DARK = hex(0x1e1018);
const ROCK_EDGE = hex(0x1c1822);

/** ボロノイ（石・土の塊）：最も近い種点の番号と、境界までの近さ */
function cellular(x: number, y: number, sx: number, sy: number): { id: number; edge: number; dx: number; dy: number } {
  const cx = Math.floor(x / sx);
  const cy = Math.floor(y / sy);
  let d1 = Infinity;
  let d2 = Infinity;
  let id = 0;
  let bdx = 0;
  let bdy = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i;
      const gy = cy + j;
      const px = (gx + 0.15 + hash2(gx, gy * 7 + 1) * 0.7) * sx;
      const py = (gy + 0.15 + hash2(gx * 5 + 3, gy) * 0.7) * sy;
      const dx = (x + 0.5 - px) / sx;
      const dy = (y + 0.5 - py) / sy;
      const d = dx * dx + dy * dy;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = gx * 92821 + gy * 68917;
        bdx = dx;
        bdy = dy;
      } else if (d < d2) d2 = d;
    }
  return { id, edge: Math.sqrt(d2) - Math.sqrt(d1), dx: bdx, dy: bdy };
}

function hash2(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 生成した絵の地面の模様（DECISIONS 197）。1枚の画像に 土・岩・木の板・草の帯 を tile 幅ずつ横に並べたもの。
 * 草の帯は、上の grassTop 行が葉先（透明の隙間あり。地表の上に生やす）、その下が草の層。
 */
export interface GroundTextures {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  tile: number;
  grassTop: number;
}
const T_SOIL = 0;
const T_ROCK = 1;
const T_WOOD = 2;
const T_GRASS = 3;
/** 地表の上に生やす葉先の高さの上限（キャラの足が隠れすぎないように） */
const BLADE_MAX = 6;

/**
 * 地形マスクをピクセル単位でキャンバスへ描画する。破壊時は変化領域のみ再描画。
 * 爆発で焦げた周辺は scorch 値で暗くする（見た目のみ、当たり判定はマスク準拠）。
 */
export class TerrainPainter {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private terrain: Terrain;
  private scorch: Uint8Array;
  private tex: GroundTextures | null = null;

  constructor(terrain: Terrain, canvas?: HTMLCanvasElement, private scenery?: SceneryTheme) {
    this.terrain = terrain;
    this.canvas = canvas ?? document.createElement('canvas');
    this.canvas.width = terrain.width;
    this.canvas.height = terrain.height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false })!;
    this.scorch = new Uint8Array(terrain.width * terrain.height);
    this.paint({ x: 0, y: 0, w: terrain.width, h: terrain.height });
  }

  /** 生成した絵の地面に切り替えて、全体を描き直す */
  setTextures(tex: GroundTextures | null) {
    this.tex = tex;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.paint({ x: 0, y: 0, w: this.terrain.width, h: this.terrain.height });
  }

  private texel(kind: number, x: number, y: number): RGB | null {
    const t = this.tex!;
    const T = t.tile;
    const tx = kind * T + (((x % T) + T) % T);
    const ty = kind === T_GRASS ? Math.max(0, Math.min(t.height - 1, y)) : ((y % T) + T) % T;
    const o = (ty * t.width + tx) * 4;
    if (t.data[o + 3] < 128) return null;
    return [t.data[o], t.data[o + 1], t.data[o + 2]];
  }

  /** 爆発による焦げ跡（周辺セルを暗く） */
  addScorch(cx: number, cy: number, r: number) {
    const t = this.terrain;
    const R = r + 4;
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(t.height, cy + R); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(t.width, cx + R); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > R) continue;
        const v = Math.round(150 * (1 - Math.max(0, d - r + 2) / 6));
        const i = y * t.width + x;
        if (v > this.scorch[i]) this.scorch[i] = Math.min(255, v);
      }
  }

  paint(r: Rect) {
    const t = this.terrain;
    const tex = this.tex;
    const blades = tex ? Math.min(BLADE_MAX, tex.grassTop) : 0;
    const x0 = Math.max(0, r.x - 2);
    const y0 = Math.max(0, r.y - 2 - blades);
    const x1 = Math.min(t.width, r.x + r.w + 2);
    const y1 = Math.min(t.height, r.y + r.h + (this.scenery ? 49 : 2));
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    const img = this.ctx.createImageData(w, h);
    const d = img.data;
    const cells = t.cells;
    const W = t.width;
    for (let x = x0; x < x1; x++) {
      // 地表からの深さ（上に続く固体セルの数、最大48）
      let depth = 0;
      for (let yy = y0 - 1; yy >= 0 && depth < 48 && cells[yy * W + x] !== 0; yy--) depth++;
      for (let y = y0; y < y1; y++) {
        const m = cells[y * W + x];
        const o = ((y - y0) * w + (x - x0)) * 4;
        if (m === 0) {
          d[o + 3] = 0;
          depth = 0;
          // 生成した絵の地面：草の上の空いた所に葉先を生やす（見た目だけ。当たり判定はマスクのまま）
          if (blades > 0) {
            let k = 1;
            while (k <= blades && y + k < t.height && cells[(y + k) * W + x] === 0) k++;
            if (k <= blades && y + k < t.height && cells[(y + k) * W + x] === Material.Grass) {
              const c = this.texel(T_GRASS, x, tex!.grassTop - k);
              if (c) {
                d[o] = c[0];
                d[o + 1] = c[1];
                d[o + 2] = c[2];
                d[o + 3] = 255;
              }
            }
          }
          continue;
        }
        const up = depth;
        depth = Math.min(48, depth + 1);
        const down = y < t.height - 1 ? cells[(y + 1) * W + x] : 0;
        const left = x > 0 ? cells[y * W + x - 1] : 0;
        const right = x < W - 1 ? cells[y * W + x + 1] : 0;
        const pal = PAL[m] ?? PAL[Material.Dirt];
        let c: RGB;
        const tc = tex
          ? m === Material.Rock
            ? this.texel(T_ROCK, x, y)
            : m === Material.Wood
              ? this.texel(T_WOOD, x, y)
              : m === Material.Grass
                ? this.texel(T_GRASS, x, tex.grassTop + up)
                : m === Material.Dirt || m === Material.Sand
                  ? this.texel(T_SOIL, x, y)
                  : null
          : null;
        if (tc) {
          c = tc;
          if (m === Material.Dirt && up <= 3 && y > 0 && cells[(y - up) * W + x] === Material.Grass) {
            // 草の真下の土は、草の帯の続き（根元）を少し見せる
            const g = this.texel(T_GRASS, x, tex!.grassTop + up + 4);
            if (g && hash2(x, 5) > 0.5 - up * 0.12) c = g;
          }
        } else if (m === Material.Rock) {
          // 積み重なった石：継ぎ目は暗く、石の上側は明るい
          const v = cellular(x, y, 11, 8);
          const tone = hash2(v.id, 3);
          c = tone > 0.66 ? pal[1] : tone < 0.25 ? pal[2] : pal[0];
          if (v.edge < 0.09) c = pal[3];
          else if (v.edge < 0.2 && v.dy < 0) c = pal[1];
          else if (v.edge < 0.2 && v.dy > 0) c = pal[2];
          else if (hash2(x, y) > 0.96) c = pal[2];
        } else if (m === Material.Shield) {
          c = y % 4 === 0 ? pal[1] : x % 6 === 0 ? pal[2] : pal[0];
        } else if (m === Material.Wood) {
          c = x % 7 === 0 ? pal[2] : (y + Math.floor(x / 7)) % 3 === 0 ? pal[1] : pal[0];
        } else if (m === Material.Grass) {
          // 草：表面は明るい葉先、下へ行くほど濃く、ところどころ土へ垂れる
          const hp = hash2(x, y);
          c = up < 1 ? GRASS_TOP : up < 2 ? (hp > 0.4 ? pal[1] : GRASS_TOP) : hp > 0.8 ? pal[1] : hp < 0.2 ? pal[2] : pal[0];
          if (up >= 3 && hash2(x, 11) > 0.5) c = pal[2];
        } else {
          // 土：ごろごろした塊。塊の境目はひび、左上が明るい
          const v = cellular(x, y, 7, 5);
          const tone = hash2(v.id, 9);
          c = tone > 0.7 ? pal[1] : tone < 0.3 ? pal[2] : pal[0];
          if (v.edge < 0.12) c = pal[3];
          else if (v.edge < 0.3 && v.dx + v.dy < -0.2) c = pal[1];
          else if (hash2(x, y) > 0.97) c = pal[3];
          // 草の根元（草の真下の土）は草が少し垂れる
          if (up <= 3 && y > 0 && cells[(y - up) * W + x] === Material.Grass && hash2(x, 5) > 0.55 - up * 0.1) c = PAL[Material.Grass][2];
          if (up === 0) c = pal[1]; // 露出した土の上縁
        }
        let rr = c[0];
        let gg = c[1];
        let bb = c[2];
        const edge = down === 0 || left === 0 || right === 0 || (up === 0 && m !== Material.Grass && m !== Material.Dirt);
        if (edge) {
          const e = m === Material.Rock ? ROCK_EDGE : EDGE_DARK;
          rr = e[0];
          gg = e[1];
          bb = e[2];
        }
        // 地表から深いほど暗く（洞窟の奥行き）
        const shade = 1 - Math.min(0.38, Math.max(0, up - 10) * 0.012);
        const sc = this.scorch[y * W + x] / 255;
        const k = shade * (1 - sc * 0.75);
        d[o] = rr * k + sc * 18;
        d[o + 1] = gg * k;
        d[o + 2] = bb * k;
        if (this.scenery) {
          // 土の上端は日なた、奥は青みのある影。深さは既存の48セルの範囲で算出。
          const deep = up / 48;
          const sun = Math.max(0, 1 - up / 9) * (1 - sc);
          const dusk = this.scenery==='sunsetCanyon', moon=this.scenery==='twilightHighland', sky=this.scenery==='skyRuins';
          d[o] = rr * k * (1 - .17 * deep) + sc * 24 + sun * (moon?7:dusk?38:25);
          d[o + 1] = gg * k * (1 - .09 * deep) + deep * 3 + sun * (sky?31:moon?22:16);
          d[o + 2] = bb * k + deep * (moon?25:17) + sun * (moon?51:sky?29:2);
        }
        d[o + 3] = 255;
      }
    }
    this.ctx.putImageData(img, x0, y0);
  }
}
