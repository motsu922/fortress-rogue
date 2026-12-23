import { sceneryTheme,sceneryOffset,animateScenery } from './pixelScenery';
import type { BackgroundThemeId, BaseThemeId } from '../data/stages';
import { baseTheme } from '../data/stages';
import { BG_ART, bgLayerUrl } from '../data/backgroundArt';
import type { BackgroundArt } from '../data/backgroundArt';
import { loadImage } from '../rendering/artLoader';
import { Shape } from '../rendering/pixelArt';
import { MeadowBreeze } from './meadowBreeze';

/**
 * 2Dドット絵の多層スクロール背景。
 * 低解像度（高さ360px＝戦闘のズーム2倍と同じドットの大きさ）のバッファに、
 * 空・太陽/月・遠景の山・雲・中景の岩のアーチや浮島・近景の丘を重ね、戦闘カメラの位置に合わせて層ごとに異なる速さで動かす。
 */
const PH = 360;
/** 各層の横幅（横方向に継ぎ目なく繰り返す） */
const LW = 1280;

type RGB = [number, number, number];
const hx = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, f: number): RGB => [Math.min(255, a[0] * f), Math.min(255, a[1] * f), Math.min(255, a[2] * f)];

function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** 横方向に周期 LW で繋がる1次元ノイズ */
function loopNoise(r: () => number, cells: number) {
  const v = Array.from({ length: cells }, () => r());
  return (x: number) => {
    const f = (((x / LW) * cells) % cells + cells) % cells;
    const i = Math.floor(f);
    const t = f - i;
    const a = v[i];
    const b = v[(i + 1) % cells];
    return a + (b - a) * t * t * (3 - 2 * t);
  };
}

/** 1層分のピクセルバッファ */
class Layer {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  set(x: number, y: number, c: RGB, a = 255) {
    x = ((Math.round(x) % this.w) + this.w) % this.w;
    y = Math.round(y);
    if (y < 0 || y >= this.h) return;
    const o = (y * this.w + x) * 4;
    this.data[o] = c[0];
    this.data[o + 1] = c[1];
    this.data[o + 2] = c[2];
    this.data[o + 3] = a;
  }
  toCanvas() {
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    cv.getContext('2d')!.putImageData(new ImageData(this.data as unknown as Uint8ClampedArray<ArrayBuffer>, this.w, this.h), 0, 0);
    return cv;
  }
}

/** マスクを横に繰り返して描けるよう、端をまたぐ図形は ±LW にも描く */
function wrapShape(build: (s: Shape, dx: number) => void) {
  const s = new Shape(LW, PH);
  for (const dx of [-LW, 0, LW]) build(s, dx);
  return s;
}

/** 雲：ふわふわの塊（上が明るく下が影。輪郭線なし） */
function paintCloud(l: Layer, s: Shape, base: RGB, light: RGB, dark: RGB) {
  for (let y = Math.max(0, s.y0); y <= Math.min(PH - 1, s.y1); y++)
    for (let x = Math.max(0, s.x0); x <= Math.min(LW - 1, s.x1); x++) {
      if (!s.has(x, y)) continue;
      let c = base;
      if (!s.has(x, y - 3) || !s.has(x - 2, y - 2)) c = light;
      else if (!s.has(x, y + 3) || !s.has(x + 3, y + 2)) c = dark;
      else if (!s.has(x, y + 6) && hash2(x, y) > 0.5) c = dark;
      l.set(x, y, c);
    }
}

/** 岩：上面が明るく、右側面が暗く、横縞の地層と斑点 */
function paintRock(l: Layer, s: Shape, base: RGB, light: RGB, dark: RGB, deep: RGB) {
  for (let y = Math.max(0, s.y0); y <= Math.min(PH - 1, s.y1); y++)
    for (let x = Math.max(0, s.x0); x <= Math.min(LW - 1, s.x1); x++) {
      if (!s.has(x, y)) continue;
      let c = base;
      const edge = !s.has(x - 1, y) || !s.has(x + 1, y) || !s.has(x, y + 1) || !s.has(x, y - 1);
      if (edge) c = deep;
      else if (!s.has(x, y - 2) || !s.has(x, y - 3)) c = light;
      else if (!s.has(x + 3, y) || !s.has(x + 6, y) || !s.has(x, y + 3)) c = dark;
      else {
        const band = Math.floor((y + Math.floor(hash2(Math.floor(x / 23), 7) * 6)) / 7);
        if ((y + Math.floor(hash2(Math.floor(x / 23), 7) * 6)) % 7 === 0 && hash2(Math.floor(x / 9), band) > 0.35) c = dark;
        else if (hash2(x, y) > 0.94) c = dark;
        else if (hash2(Math.floor(x / 3), Math.floor(y / 2)) > 0.9) c = light;
      }
      l.set(x, y, c);
    }
}

/** 遠景のベタ塗り（少しだけ上縁を明るく） */
function paintFlat(l: Layer, s: Shape, base: RGB, rim: RGB) {
  for (let y = Math.max(0, s.y0); y <= Math.min(PH - 1, s.y1); y++)
    for (let x = Math.max(0, s.x0); x <= Math.min(LW - 1, s.x1); x++) {
      if (!s.has(x, y)) continue;
      l.set(x, y, !s.has(x, y - 1) || !s.has(x - 1, y - 1) ? rim : base);
    }
}

/** 結晶の小さな群れ */
function crystals(l: Layer, x: number, y: number, col: RGB, r: () => number) {
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const cx = x + (i - n / 2) * 4 + r() * 2;
    const h = 7 + r() * 9;
    const lean = (r() - 0.5) * 6;
    const s = new Shape(LW, PH).poly([
      [cx - 2, y + 1],
      [cx + 2, y + 1],
      [cx + 1 + lean, y - h],
      [cx - 1 + lean, y - h + 2],
    ]);
    for (let yy = s.y0; yy <= s.y1; yy++)
      for (let xx = s.x0; xx <= s.x1; xx++) {
        if (!s.has(xx, yy)) continue;
        const edge = !s.has(xx - 1, yy) || !s.has(xx + 1, yy) || !s.has(xx, yy - 1);
        l.set(xx, yy, edge ? mul(col, 0.55) : xx < cx + lean * ((y - yy) / h) ? mix(col, [255, 255, 255], 0.45) : col);
      }
  }
}

interface PixelTheme {
  sky: RGB[];
  sun?: { x: number; y: number; r: number; color: RGB; glow: RGB };
  moon?: boolean;
  stars?: boolean;
  /** 星の数（既定 260） */
  starCount?: number;
  /** 天の川（斜めの濃い星の帯） */
  milky?: boolean;
  cloud: { base: RGB; light: RGB; dark: RGB; count: number };
  far: { color: RGB; rim: RGB; height: number };
  mid: 'arches' | 'islands' | 'spires';
  rock: { base: RGB; light: RGB; dark: RGB; deep: RGB };
  crystal: RGB;
  near: RGB;
  structure: 'castle' | 'ruins' | 'tower';
  haze: RGB;
}

const THEMES: Record<BaseThemeId, PixelTheme> = {
  // 昼の赤い渓谷：青空・桃色の入道雲・赤茶の岩のアーチと赤い結晶
  sunsetCanyon: {
    sky: [hx(0x1c1430), hx(0x3a1e48), hx(0x7a3456), hx(0xc8605a)],
    sun: { x: 300, y: 150, r: 20, color: hx(0xffb070), glow: hx(0xc05060) },
    cloud: { base: hx(0x8a4a6a), light: hx(0xc07080), dark: hx(0x55304e), count: 9 },
    far: { color: hx(0x4a2a48), rim: hx(0x6a3a5a), height: 120 },
    mid: 'arches',
    rock: { base: hx(0x6e3a3a), light: hx(0x8e5048), dark: hx(0x4a2430), deep: hx(0x2a1420) },
    crystal: hx(0xe0405a),
    near: hx(0x2e1624),
    structure: 'castle',
    haze: hx(0x6a3450),
  },
  // 空の遺跡：明るい空・白い雲・草の生えた浮島と柱の遺跡
  skyRuins: {
    sky: [hx(0x161a34), hx(0x2a2e5a), hx(0x4e4a80), hx(0x8a7aa8)],
    sun: { x: 120, y: 60, r: 13, color: hx(0xe8e0ff), glow: hx(0x7a70b0) },
    stars: true,
    cloud: { base: hx(0x6a6a98), light: hx(0x9a96c0), dark: hx(0x46466e), count: 12 },
    far: { color: hx(0x34365e), rim: hx(0x4a4a78), height: 90 },
    mid: 'islands',
    rock: { base: hx(0x5a5266), light: hx(0x766c80), dark: hx(0x3e384a), deep: hx(0x24202e) },
    crystal: hx(0x9a8aff),
    near: hx(0x1e2236),
    structure: 'ruins',
    haze: hx(0x4a4a78),
  },
  // 夕闇の高原：星空・大きな月・紫の雲・岩の尖塔と光る結晶
  twilightHighland: {
    sky: [hx(0x120e30), hx(0x2a1a50), hx(0x5a3080), hx(0xa05a98)],
    moon: true,
    stars: true,
    cloud: { base: hx(0x6a4a90), light: hx(0x9a78c0), dark: hx(0x46306a), count: 7 },
    far: { color: hx(0x2a2048), rim: hx(0x3e3060), height: 130 },
    mid: 'spires',
    rock: { base: hx(0x4a3a62), light: hx(0x66547e), dark: hx(0x32264a), deep: hx(0x1c142c) },
    crystal: hx(0x7af0ff),
    near: hx(0x1c1430),
    structure: 'tower',
    haze: hx(0x5a3a7a),
  },
  // ---- 召喚の演出用（DECISIONS 156） ----
  // 昼の草原：青空・白い雲・草の浮島と柱の遺跡・遠くの城
  dayMeadow: {
    sky: [hx(0x2f6fd0), hx(0x4a8ce4), hx(0x7ab8f2), hx(0xc8ecfc)],
    sun: { x: 260, y: 64, r: 16, color: hx(0xfffbe0), glow: hx(0xfff0a0) },
    cloud: { base: hx(0xf0f6ff), light: hx(0xffffff), dark: hx(0xb8cce8), count: 11 },
    far: { color: hx(0x6a9cc8), rim: hx(0x8ab8de), height: 110 },
    mid: 'islands',
    rock: { base: hx(0x9a8a78), light: hx(0xbcae98), dark: hx(0x76685a), deep: hx(0x54483e) },
    crystal: hx(0x7af0ff),
    near: hx(0x4a8a46),
    structure: 'castle',
    haze: hx(0x9ac8ec),
  },
  // 昼の渓谷：青空・白い雲・砂岩のアーチ
  dayCanyon: {
    sky: [hx(0x3070c8), hx(0x4e90dc), hx(0x86c0ee), hx(0xd8f0fa)],
    sun: { x: 980, y: 70, r: 15, color: hx(0xfffbe0), glow: hx(0xfff0a0) },
    cloud: { base: hx(0xf4f8ff), light: hx(0xffffff), dark: hx(0xc0d0e8), count: 9 },
    far: { color: hx(0x8aa6c8), rim: hx(0xa8c2dc), height: 120 },
    mid: 'arches',
    rock: { base: hx(0xc88a58), light: hx(0xe4aa74), dark: hx(0x9a643e), deep: hx(0x6e4228) },
    crystal: hx(0x60d0ff),
    near: hx(0x6a9a44),
    structure: 'castle',
    haze: hx(0xa8d0f0),
  },
  // 昼の高原：青空・岩の尖塔・遠くの塔
  dayPeaks: {
    sky: [hx(0x2a64c0), hx(0x4886d8), hx(0x80baf0), hx(0xd0eefc)],
    sun: { x: 520, y: 56, r: 14, color: hx(0xfffbe0), glow: hx(0xfff0a0) },
    cloud: { base: hx(0xeef4ff), light: hx(0xffffff), dark: hx(0xb4c8e4), count: 12 },
    far: { color: hx(0x7296c2), rim: hx(0x94b4da), height: 130 },
    mid: 'spires',
    rock: { base: hx(0x8a92a4), light: hx(0xaab2c2), dark: hx(0x666e80), deep: hx(0x464c5c) },
    crystal: hx(0x9af8ff),
    near: hx(0x52904a),
    structure: 'tower',
    haze: hx(0xa0c8ee),
  },
  // 夕焼け：地平線の大きな夕日・茜色の雲・影になった岩
  goldenSunset: {
    sky: [hx(0x2a2a6a), hx(0x7a3a7a), hx(0xe0704a), hx(0xffc060)],
    sun: { x: 360, y: 150, r: 34, color: hx(0xfff0b0), glow: hx(0xffa040) },
    cloud: { base: hx(0xe07a6a), light: hx(0xffb48a), dark: hx(0x8a4060), count: 8 },
    far: { color: hx(0x5a2a50), rim: hx(0x8a3a58), height: 100 },
    mid: 'arches',
    rock: { base: hx(0x5a2a3a), light: hx(0x8a4048), dark: hx(0x3e1a2a), deep: hx(0x26101c) },
    crystal: hx(0xffd060),
    near: hx(0x2e1424),
    structure: 'castle',
    haze: hx(0xc05a50),
  },
  // 満天の星：深い紺の空・天の川・細い月
  // 魔物の巣：溶岩の赤い光が差す洞窟（生成した絵が読めないときの代わり。手前の丘の色にも使う）
  monsterLair: {
    sky: [hx(0x140a18), hx(0x2a1020), hx(0x4a1a24), hx(0x8a2e28)],
    sun: { x: 300, y: 220, r: 0, color: hx(0xff7040), glow: hx(0x8a2a20) },
    cloud: { base: hx(0x3a1a22), light: hx(0x5a2a2a), dark: hx(0x24101a), count: 5 },
    far: { color: hx(0x2a1220), rim: hx(0x4a1a24), height: 120 },
    mid: 'arches',
    rock: { base: hx(0x3a2430), light: hx(0x54343e), dark: hx(0x26161e), deep: hx(0x140a10) },
    crystal: hx(0xff6030),
    near: hx(0x1a0c12),
    structure: 'ruins',
    haze: hx(0x5a1e1e),
  },
  starryNight: {
    sky: [hx(0x02030e), hx(0x070a26), hx(0x101a48), hx(0x223064)],
    stars: true,
    starCount: 900,
    milky: true,
    cloud: { base: hx(0x1a2048), light: hx(0x2a3264), dark: hx(0x10142e), count: 3 },
    far: { color: hx(0x0c1028), rim: hx(0x1a2048), height: 110 },
    mid: 'spires',
    rock: { base: hx(0x1a1c34), light: hx(0x2a2e4c), dark: hx(0x121428), deep: hx(0x0a0a18) },
    crystal: hx(0x9ae0ff),
    near: hx(0x0a0c1c),
    structure: 'tower',
    haze: hx(0x1a2048),
  },
};

interface Built {
  sky: HTMLCanvasElement;
  layers: { cv: HTMLCanvasElement; par: number; drift: number; y: number }[];
}

function buildTheme(id: BackgroundThemeId, skyOnly = false): Built {
  const th = THEMES[baseTheme(id)];
  const r = prng(id.length * 977 + 13);
  // 空（段階的な帯＋境目にディザ）
  const sky = new Layer(4, PH);
  for (let y = 0; y < PH; y++) {
    const t = Math.min(1, y / (PH * 0.78)) * (th.sky.length - 1);
    const i = Math.min(th.sky.length - 2, Math.floor(t));
    const f = t - i;
    const band = Math.floor(f * 4) / 4;
    for (let x = 0; x < 4; x++) {
      const dither = (f * 4) % 1 > 0.5 && (x + y) % 2 === 0 ? 0.25 : 0;
      sky.set(x, y, mix(th.sky[i], th.sky[i + 1], Math.min(1, band + dither)));
    }
  }
  const skyCv = sky.toCanvas();
  if (skyOnly) return { sky: skyCv, layers: [] };
  const layers: Built['layers'] = [];

  // 天体（星・月・太陽）は最奥の層
  const celestial = new Layer(LW, PH);
  if (th.milky) {
    // 天の川：斜めの帯にもやと濃い星
    for (let x = 0; x < LW; x++)
      for (let y = 0; y < PH * 0.7; y++) {
        const c = 40 + x * 0.12;
        const d = Math.abs(y - c + Math.sin(x / 90) * 14);
        if (d < 34 && hash2(x, y) < 0.5 * (1 - d / 34)) celestial.set(x, y, [120, 130, 200], Math.round(60 * (1 - d / 34)));
      }
  }
  if (th.stars)
    for (let i = 0; i < (th.starCount ?? 260); i++) {
      const band = th.milky && r() < 0.45;
      const x = Math.floor(r() * LW);
      const y = band ? Math.floor(40 + x * 0.12 + (r() - 0.5) * 50) : Math.floor(r() * PH * 0.6);
      const b = r();
      celestial.set(x, y, b > 0.85 ? [255, 255, 255] : [200, 190, 255], b > 0.5 ? 255 : 150);
      if (b > 0.96) {
        celestial.set(x + 1, y, [200, 190, 255], 120);
        celestial.set(x - 1, y, [200, 190, 255], 120);
        celestial.set(x, y + 1, [200, 190, 255], 120);
        celestial.set(x, y - 1, [200, 190, 255], 120);
      }
    }
  if (th.moon) {
    const mx = 420;
    const my = 70;
    for (let y = -26; y <= 26; y++)
      for (let x = -26; x <= 26; x++) {
        const d = Math.hypot(x, y);
        if (d <= 22) {
          const crater = hash2(Math.floor((x + 40) / 4), Math.floor((y + 40) / 4)) > 0.82;
          const shadeSide = x + y > 14;
          celestial.set(mx + x, my + y, crater || shadeSide ? [214, 200, 232] : [246, 240, 255]);
        } else if (d <= 26 && (x + y) % 2 === 0) celestial.set(mx + x, my + y, [180, 150, 220], 120);
      }
  }
  if (th.sun) {
    const { x: sx, y: sy, r: sr, color, glow } = th.sun;
    for (let y = -sr * 2; y <= sr * 2; y++)
      for (let x = -sr * 2; x <= sr * 2; x++) {
        const d = Math.hypot(x, y);
        if (d <= sr) celestial.set(sx + x, sy + y, color);
        else if (d <= sr * 1.6 && (x + y) % 2 === 0) celestial.set(sx + x, sy + y, glow, 160);
      }
  }
  layers.push({ cv: celestial.toCanvas(), par: 0.02, drift: 0, y: 0 });

  // 遠景：なだらかな山並み（台地状）と建造物のシルエット
  const far = new Layer(LW, PH);
  const n1 = loopNoise(r, 10);
  const n2 = loopNoise(r, 37);
  const farTop = (x: number) => PH - th.far.height - (n1(x) * 70 + n2(x) * 22);
  const farShape = new Shape(LW, PH);
  for (let x = 0; x < LW; x++) {
    let top = farTop(x);
    if (th.mid === 'arches') top = Math.round(top / 10) * 10 + (n2(x) > 0.6 ? -6 : 0); // 台地の段
    farShape.rect(x, top, 1, PH - top);
  }
  // 建造物（遠景のシルエット）
  const sx = 860;
  const baseY = Math.round(farTop(sx)) + 4;
  if (th.structure === 'castle') {
    farShape.rect(sx - 40, baseY - 34, 80, 40);
    for (const [tx, tw, th2] of [[-44, 12, 56], [-14, 10, 70], [10, 14, 60], [36, 12, 50]] as const) {
      farShape.rect(sx + tx, baseY - th2, tw, th2);
      farShape.poly([[sx + tx - 2, baseY - th2], [sx + tx + tw / 2, baseY - th2 - 14], [sx + tx + tw + 2, baseY - th2]]);
    }
    for (let i = -40; i < 40; i += 6) farShape.rect(sx + i, baseY - 38, 3, 4);
  } else if (th.structure === 'tower') {
    farShape.poly([[sx - 18, baseY], [sx + 18, baseY], [sx + 8, baseY - 150], [sx - 8, baseY - 150]]);
    farShape.rect(sx - 14, baseY - 158, 28, 8);
    farShape.poly([[sx - 10, baseY - 158], [sx, baseY - 186], [sx + 10, baseY - 158]]);
  } else {
    for (let i = 0; i < 6; i++) farShape.rect(sx - 60 + i * 22, baseY - 40 - (i % 3) * 12, 8, 50);
    farShape.rect(sx - 64, baseY - 66, 120, 6);
  }
  paintFlat(far, farShape, th.far.color, th.far.rim);
  if (th.structure === 'tower') for (let i = 0; i < 5; i++) far.set(sx, baseY - 30 - i * 26, th.crystal);
  if (th.structure === 'castle') for (const wx of [-10, 14, 40]) far.set(sx + wx, baseY - 24, [255, 214, 140]);
  layers.push({ cv: far.toCanvas(), par: 0.08, drift: 0, y: 0 });

  // 雲（ゆっくり流れる）
  const clouds = new Layer(LW, PH);
  for (let i = 0; i < th.cloud.count; i++) {
    const cx = (i / th.cloud.count) * LW + r() * 60;
    const cy = 60 + r() * 120;
    const big = 0.7 + r() * 0.9;
    const puffs = 4 + Math.floor(r() * 4);
    const jit = Array.from({ length: puffs }, () => [r(), r()]);
    const s = wrapShape((s, dx) => {
      for (let k = 0; k < puffs; k++) {
        const px = cx + dx + (k - puffs / 2) * 13 * big + (jit[k][0] - 0.5) * 6;
        const pr = (10 + jit[k][1] * 14) * big * (1 - Math.abs(k - puffs / 2) / puffs);
        s.ellipse(px, cy - pr * 0.4, pr + 6, pr);
      }
      s.rect(cx + dx - (puffs / 2) * 13 * big, cy - 4, puffs * 13 * big, 8 * big);
    });
    paintCloud(clouds, s, th.cloud.base, th.cloud.light, th.cloud.dark);
  }
  layers.push({ cv: clouds.toCanvas(), par: 0.14, drift: 3, y: 0 });

  // 中景：岩のアーチ・浮島・尖塔
  const mid = new Layer(LW, PH);
  const rk = th.rock;
  if (th.mid === 'arches') {
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 320 + r() * 60;
      const w = 150 + r() * 90;
      const top = 150 + r() * 50;
      const bumps = Array.from({ length: 6 }, () => [r(), r(), r()]);
      const s = wrapShape((s, dx) => {
        const X = x + dx;
        // ごつごつした塊の連なり（岩の台地）
        s.poly([[X - w / 2, PH], [X - w / 2 + 8, top + 30], [X - w / 2 + 30, top + 6], [X - 10, top - 8], [X + 30, top], [X + w / 2 - 20, top + 14], [X + w / 2, top + 40], [X + w / 2 + 6, PH]]);
        for (let k = 0; k < 6; k++) s.ellipse(X - w / 2 + 20 + k * (w / 6), top + 8 + bumps[k][0] * 10, 14 + bumps[k][1] * 8, 10 + bumps[k][2] * 6);
        // アーチの穴
        if (i % 2 === 0) s.ellipse(X + 4, top + 95, w * 0.28, 52, false);
        else s.ellipse(X - 20, top + 110, w * 0.18, 34, false);
      });
      paintRock(mid, s, rk.base, rk.light, rk.dark, rk.deep);
      for (let k = 0; k < 2; k++) crystals(mid, x - w / 3 + r() * w * 0.6, top - 4 + r() * 6, th.crystal, r);
    }
  } else if (th.mid === 'islands') {
    for (let i = 0; i < 5; i++) {
      const x = 80 + i * 256 + r() * 60;
      const y = 120 + r() * 110;
      const w = 60 + r() * 70;
      const s = wrapShape((s, dx) => {
        const X = x + dx;
        s.poly([[X - w / 2, y], [X + w / 2, y], [X + w * 0.25, y + w * 0.4], [X + 4, y + w * 0.75], [X - w * 0.3, y + w * 0.35]]);
        s.ellipse(X, y, w / 2, 6);
      });
      paintRock(mid, s, rk.base, rk.light, rk.dark, rk.deep);
      // 草と遺跡の柱
      for (let xx = Math.floor(x - w / 2); xx <= x + w / 2; xx++) {
        const g = hash2(xx, 3) > 0.5 ? [88, 176, 72] : [64, 140, 58];
        for (let yy = 0; yy < 3 + Math.floor(hash2(xx, 9) * 2); yy++) mid.set(xx, y - 6 + yy, g as RGB);
      }
      if (i % 2 === 0)
        for (let c = 0; c < 3; c++) {
          const px = x - w / 4 + c * (w / 4);
          const h = 14 + r() * 16;
          for (let yy = 0; yy < h; yy++)
            for (let xx = 0; xx < 5; xx++) mid.set(px + xx, y - 6 - yy, xx === 0 ? [240, 236, 224] : xx === 4 ? [150, 146, 140] : [214, 208, 196]);
        }
      if (i === 2) for (let yy = 0; yy < PH - y; yy += 1) for (let xx = 0; xx < 4; xx++) mid.set(x + 10 + xx, y + w * 0.3 + yy, (yy + xx * 3) % 7 < 2 ? [255, 255, 255] : [170, 220, 255], 200); // 滝
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const x = 60 + i * 183 + r() * 40;
      const h = 120 + r() * 110;
      const w = 26 + r() * 26;
      const s = wrapShape((s, dx) => {
        const X = x + dx;
        s.poly([[X - w / 2, PH], [X - w / 4, PH - h], [X + 2, PH - h - 14], [X + w / 4, PH - h + 6], [X + w / 2, PH]]);
      });
      paintRock(mid, s, rk.base, rk.light, rk.dark, rk.deep);
      crystals(mid, x, PH - h - 6, th.crystal, r);
    }
  }
  layers.push({ cv: mid.toCanvas(), par: 0.28, drift: 0, y: 0 });

  // 近景：低い丘（地形の手前・下側に少し見える）
  const near = new Layer(LW, PH);
  const n3 = loopNoise(r, 14);
  const nearShape = new Shape(LW, PH);
  for (let x = 0; x < LW; x++) {
    const top = PH - 50 - n3(x) * 60;
    nearShape.rect(x, top, 1, PH - top);
  }
  paintRock(near, nearShape, th.near, mul(th.near, 1.25), mul(th.near, 0.8), mul(th.near, 0.6));
  layers.push({ cv: near.toCanvas(), par: 0.5, drift: 0, y: 0 });
  return { sky: skyCv, layers };
}

/**
 * 生成した絵の背景（DECISIONS 197）：遠景（空まで塗りつぶし）と中景（透明）の2枚を、下端をそろえて重ねる。
 * プログラムの近景の丘は重ねない（浮島の空に黒い丘が出て合わない。中景の絵が下端まであるので要らない）。
 */
function buildFromImages(far: HTMLImageElement, mid: HTMLImageElement | null, art?: BackgroundArt): Built {
  const toCv = (img: HTMLImageElement) => {
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const c = cv.getContext('2d')!;
    c.drawImage(img, 0, 0);
    // 借りた絵の色味（透明な所は塗らない）
    if (art?.grade) {
      c.globalCompositeOperation = art.grade.op;
      c.globalAlpha = art.grade.alpha;
      c.fillStyle = art.grade.color;
      c.fillRect(0, 0, cv.width, cv.height);
      c.globalCompositeOperation = 'destination-in';
      c.globalAlpha = 1;
      c.drawImage(img, 0, 0);
      c.globalCompositeOperation = 'source-over';
    }
    return cv;
  };
  const farCv = toCv(far);
  // 満天の星：遠景の上の方に、決まった並びで星を打つ（明るさ3段）
  if (art?.stars) {
    const c = farCv.getContext('2d')!;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < (farCv.width * farCv.height) / 900; i++) {
      const x = Math.floor(rnd() * farCv.width);
      const y = Math.floor(rnd() * rnd() * farCv.height * 0.7);
      const b = rnd();
      c.fillStyle = b > 0.92 ? '#fffbe0' : b > 0.6 ? 'rgba(220,230,255,0.85)' : 'rgba(180,190,255,0.5)';
      c.fillRect(x, y, b > 0.92 ? 2 : 1, b > 0.92 ? 2 : 1);
    }
  }
  // 空：遠景の上端の色で塗る（遠景が画面より低いときの隙間うめ）
  const sky = document.createElement('canvas');
  sky.width = 4;
  sky.height = PH;
  const sctx = sky.getContext('2d')!;
  sctx.drawImage(farCv, 0, 0, farCv.width, 1, 0, 0, 4, PH);
  const layers: Built['layers'] = [{ cv: farCv, par: 0.05, drift: 0, y: PH - farCv.height }];
  if (mid) {
    const midCv = toCv(mid);
    layers.push({ cv: midCv, par: 0.25, drift: 0, y: PH - midCv.height });
  }
  return { sky, layers };
}

/** 背景の共通インターフェース（シーン側から使う） */
export interface Backdrop {
  lastRenderMs: number;
  setStageWind?(wind: number | null, stage?: string): void;
  setQuality(q: 'high' | 'low'): void;
  setView(nx: number, ny: number, zoom: number): void;
  flash(strength: number): void;
  setTheme(id: BackgroundThemeId): void;
  start(): void;
  /** 不透明なメニューが全面を覆う間は描画を止める。 */
  pause?(): void;
  /** 1秒に描く回数の上限（0 = 画面の速さのまま。省電力。DECISIONS 321） */
  setMaxFps?(fps: number): void;
}

export class PixelBackground implements Backdrop {
  private ctx: CanvasRenderingContext2D;
  private cache = new Map<BackgroundThemeId, Built>();
  private built: Built | null = null;
  private theme: BackgroundThemeId | null = null;
  private view = { nx: 0.5, ny: 0.5, zoom: 2 };
  private smooth = { nx: 0.5, ny: 0.5 };
  private flashLevel = 0;
  private stageWind: number | null = null;
  private breeze?: MeadowBreeze;
  private stage = '';
  setStageWind(wind: number | null, stage = '') {
    this.stage = stage;
    this.stageWind = wind;
    if (wind === null) this.breeze = undefined;
  }
  private time = 0;
  private last = performance.now();
  private raf: number | null = null;
  private pw = 640;
  lastRenderMs = 0;
  private minInterval = 0;
  private lastDraw = 0;
  /** 最後に描いた絵（同じなら描き直さない） */
  private drawnBuilt: Built | null = null;
  private drawnSig = '';

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    canvas.style.imageRendering = 'pixelated';
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  private resize() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.pw = Math.max(320, Math.min(1280, Math.round(PH * aspect)));
    this.canvas.width = this.pw;
    this.canvas.height = PH;
    this.ctx.imageSmoothingEnabled = false;
    this.drawnSig = ''; // 大きさを変えると絵が消えるので描き直す
  }

  setQuality(_q: 'high' | 'low') {
    /* ドット絵背景は常に同じ品質 */
  }

  setMaxFps(fps: number) {
    this.minInterval = fps > 0 ? 1000 / fps : 0;
  }

  setView(nx: number, ny: number, zoom: number) {
    this.view = { nx, ny, zoom };
  }

  flash(strength: number) {
    this.flashLevel = Math.min(2.5, this.flashLevel + strength);
  }

  setTheme(id: BackgroundThemeId) {
    this.theme = id;
    const cached = this.cache.get(id);
    if (cached) {
      // よく行き来する戦場だけ残す。
      this.cache.delete(id);
      this.cache.set(id, cached);
      this.built = cached;
      return;
    }
    const meta = BG_ART[id];
    // 完成した絵がある場合、読み込み中は空だけ。山や島を丸ごと生成するのは読み込み失敗時だけ。
    const b = buildTheme(id, !!meta?.layers);
    this.cache.set(id, b);
    if (this.cache.size > 4) this.cache.delete(this.cache.keys().next().value!);
    this.built = b;
    if (!meta?.layers) return;
    const src = meta.from ?? id;
    void Promise.all([loadImage(bgLayerUrl(src, 'far')), loadImage(bgLayerUrl(src, 'mid'))]).then(([far, mid]) => {
      if (this.cache.get(id) !== b) return;
      const art = far ? buildFromImages(far, mid, meta) : buildTheme(id);
      this.cache.set(id, art);
      if (this.theme === id) this.built = art;
    });
  }

  pause() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.flashLevel = 0;
  }

  start() {
    if (this.raf !== null) return;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      if (this.minInterval && now - this.lastDraw < this.minInterval - 3) return;
      this.lastDraw = now;
      this.frame();
    };
    this.raf = requestAnimationFrame(loop);
  }

  private frame() {
    const now = performance.now();
    const dt = Math.min(Math.max(0.05, (this.minInterval + 20) / 1000), (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const b = this.built;
    if (!b) return;
    const t0 = performance.now();
    const ctx = this.ctx;
    const k = Math.min(1, dt * 3);
    this.smooth.nx += (this.view.nx - this.smooth.nx) * k;
    this.smooth.ny += (this.view.ny - this.smooth.ny) * k;
    // カメラが右へ動くほど層が左へ（奥ほど小さく）
    const travel = 1400;
    const mid = b.layers[1]?.cv;
    const scenery = this.theme && this.stageWind !== null && mid ? sceneryTheme(this.theme) : undefined;
    const meadow = scenery === 'dayMeadow' && mid?.width === 620 && mid.height === 211;
    const step = scenery ? Math.floor(now / 100) : 0;
    const pos: number[] = [];
    for (const l of b.layers) {
      const off = this.smooth.nx * travel * l.par + this.time * l.drift + (meadow && l === b.layers[0] ? step * .18 : 0);
      const y = l.y + Math.round(Math.max(0, 0.5 - this.smooth.ny) * 40 * l.par);
      const lw = l.cv.width; // 生成した絵の層は LW と違う幅で繰り返す
      pos.push(-Math.round(((off % lw) + lw) % lw), y);
    }
    // 省電力（DECISIONS 444）：前に描いた絵とまったく同じになるときは描き直さない（カメラが止まっている間など）
    const flashing = this.flashLevel > 0.02;
    const sig = `${this.pw}|${pos.join(',')}|${flashing ? this.flashLevel.toFixed(3) : ''}`;
    const key = scenery ? sig + '/' + this.stage + '/' + step : sig;
    if (b === this.drawnBuilt && key === this.drawnSig) {
      this.flashLevel *= Math.exp(-dt * 5);
      return;
    }
    this.drawnBuilt = b;
    this.drawnSig = key;
    ctx.drawImage(b.sky, 0, 0, this.pw, PH);
    b.layers.forEach((l, i) => {
      const shift = scenery ? sceneryOffset(this.stage, scenery, i === 0) : undefined;
      const x = pos[i * 2] + (shift?.x ?? 0);
      const y = pos[i * 2 + 1] + (shift?.y ?? 0);
      if (meadow && i === 1) {
        this.breeze ??= new MeadowBreeze(l.cv);
        this.breeze.draw(ctx, this.pw, x, step, this.stageWind ?? 0);
        return;
      }
      if (scenery === 'skyRuins' && i === 1) {
        // 浮島にかからない雲だけを原寸で切り出し、手前の遺跡よりゆっくり流す。
        ctx.fillStyle = 'rgba(218,237,255,0.09)';
        ctx.fillRect(0, 0, this.pw, PH);
        ctx.globalAlpha = .72;
        const drift = Math.floor(step * .5) + Math.round(x * .45);
        for (let u = (drift % 540) - 540; u < this.pw; u += 540) {
          ctx.drawImage(l.cv, 539, 85, 79, 36, u, 168, 79, 36);
        }
        ctx.globalAlpha = 1;
      }
      const lw = l.cv.width;
      for (let px = x > 0 ? x - lw : x; px < this.pw; px += lw) {
        ctx.drawImage(l.cv, px, y);
        if (scenery && scenery !== 'dayMeadow') animateScenery(ctx, scenery, i === 0, px, y, step);
      }
    });
    if (flashing) {
      ctx.fillStyle = `rgba(255,210,160,${Math.min(0.45, this.flashLevel * 0.18)})`;
      ctx.fillRect(0, 0, this.pw, PH);
    }
    this.flashLevel *= Math.exp(-dt * 5);
    this.lastRenderMs = performance.now() - t0;
  }
}
