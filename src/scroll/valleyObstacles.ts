/**
 * 見下ろし戦闘の岩・壁・柱と高台の絵（DECISIONS 717）。新しい画像生成なし、コードで描く。
 * 岩の上端の高さは戦闘の判定（valleyTerrain）と同じ値を使い、見た目と止まる高さをそろえる。
 */
import type { Point } from '../core/scrollBattle';
import { HILL_TOP } from '../core/valleyTerrain';
import type { Hill, ValleyLand, Wall } from '../data/scroll';

type Ctx = CanvasRenderingContext2D;
type Project = (p: Point) => { x: number; y: number; k: number };
const { PI, cos, sin, round } = Math;
const TAU = PI * 2;

const PALETTE: Record<ValleyLand, { grass: string; side: string; rim: string; stone: [string, string, string, string] }> = {
  meadow: { grass: '#8fcf63', side: '#5d8f3c', rim: '#c9f08c', stone: ['#2b2a33', '#6e6a64', '#a39d90', '#dcd5c2'] },
  autumn: { grass: '#d3a257', side: '#8c5b33', rim: '#f6d08a', stone: ['#3a2329', '#7d5240', '#bb8358', '#f1c98d'] },
  ruins: { grass: '#8c95a5', side: '#565c70', rim: '#c9d0de', stone: ['#1f2032', '#545a72', '#8f97ad', '#d5dbe9'] },
  ice: { grass: '#d8f0ff', side: '#86a9c9', rim: '#ffffff', stone: ['#273450', '#5d7aa0', '#9fc0e0', '#ecf7ff'] },
  ash: { grass: '#7a5a5a', side: '#4a3036', rim: '#c48a72', stone: ['#1a1016', '#4d2c30', '#86504a', '#e09a6e'] },
};

/** 高台：裾の輪と上の平らな輪を結んだ土の斜面に、上面の草。足元より先に描く。 */
export function drawHill(c: Ctx, h: Hill, project: Project, land: ValleyLand) {
  const pal = PALETTE[land];
  const n = 40;
  const base: { x: number; y: number }[] = [], top: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    base.push(project({ x: h.x + cos(a) * h.r, depth: h.depth + sin(a) * h.r, z: 0 }));
    top.push(project({ x: h.x + cos(a) * h.r * HILL_TOP, depth: h.depth + sin(a) * h.r * HILL_TOP, z: h.h }));
  }
  c.save();
  // 斜面：手前（画面の下側）ほど暗い。
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const facing = sin((i + .5) / n * TAU);
    c.fillStyle = facing < 0 ? pal.side : pal.grass;
    c.globalAlpha = facing < 0 ? .95 : .7;
    c.beginPath();
    c.moveTo(base[i].x, base[i].y); c.lineTo(base[j].x, base[j].y);
    c.lineTo(top[j].x, top[j].y); c.lineTo(top[i].x, top[i].y);
    c.closePath(); c.fill();
  }
  c.globalAlpha = 1;
  c.beginPath();
  top.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
  c.closePath();
  c.fillStyle = pal.grass; c.fill();
  c.lineWidth = 3; c.strokeStyle = pal.rim; c.stroke();
  // 「高台」とわかる小さな旗印。
  const flag = project({ x: h.x, depth: h.depth, z: h.h });
  c.fillStyle = '#3b2a2a'; c.fillRect(round(flag.x) - 2, round(flag.y - 34 * flag.k), 3, round(34 * flag.k));
  c.fillStyle = '#ffd76a'; c.beginPath();
  c.moveTo(flag.x + 1, flag.y - 34 * flag.k); c.lineTo(flag.x + 18 * flag.k, flag.y - 28 * flag.k); c.lineTo(flag.x + 1, flag.y - 22 * flag.k);
  c.fill();
  c.restore();
}

const cache = new Map<string, HTMLCanvasElement>();
function art(kind: Wall['kind'], land: ValleyLand) {
  const key = kind + land;
  let canvas = cache.get(key);
  if (canvas) return canvas;
  const [deep, shade, face, shine] = PALETTE[land].stone;
  canvas = document.createElement('canvas');
  canvas.width = 100;
  const h = canvas.height = kind === 'pillar' ? 220 : kind === 'wall' ? 150 : 110;
  const c = canvas.getContext('2d')!;
  c.lineJoin = 'round';
  if (kind === 'pillar') {
    c.fillStyle = deep; c.fillRect(20, 14, 60, h - 20);
    c.fillStyle = shade; c.fillRect(24, 18, 52, h - 28);
    c.fillStyle = face; c.fillRect(30, 18, 26, h - 28);
    c.fillStyle = shine; c.fillRect(34, 22, 6, h - 40);
    c.fillStyle = deep; c.fillRect(12, 4, 76, 16); c.fillRect(12, h - 16, 76, 14);
    c.fillStyle = face; c.fillRect(16, 6, 68, 9);
  } else if (kind === 'wall') {
    c.fillStyle = deep; c.fillRect(4, 18, 92, h - 22);
    for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
      const x = 8 + col * 29 + (row % 2) * 12, y = 22 + row * ((h - 30) / 5);
      if (x > 80) continue;
      c.fillStyle = row === 0 ? shine : (row + col) % 2 ? face : shade;
      c.fillRect(x, y, 26, (h - 30) / 5 - 3);
    }
  } else {
    const blob = [[50, 10], [78, 26], [94, 64], [86, 100], [16, 102], [6, 66], [20, 28]];
    c.beginPath(); blob.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath();
    c.fillStyle = deep; c.fill();
    c.beginPath(); [[50, 16], [74, 30], [86, 62], [52, 70], [22, 62], [24, 32]].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath();
    c.fillStyle = face; c.fill();
    c.beginPath(); [[22, 62], [52, 70], [86, 62], [80, 96], [20, 96]].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath();
    c.fillStyle = shade; c.fill();
    c.fillStyle = shine; c.fillRect(40, 22, 14, 6); c.fillRect(30, 30, 8, 5);
  }
  cache.set(key, canvas);
  return canvas;
}

/** 岩・壁・柱。足元の点 p（高台の上なら持ち上げた点）に立てる。画面の高さは判定の上端に合わせる。 */
export function drawWall(c: Ctx, w: Wall, p: { x: number; y: number; k: number }, land: ValleyLand) {
  const img = art(w.kind, land);
  const width = w.r * 2.3 * p.k;
  const height = (w.h + w.r * .53) * p.k;
  c.save();
  c.fillStyle = '#0b121cbb';
  c.beginPath(); c.ellipse(p.x + 6 * p.k, p.y + 2, width * .55, width * .17, 0, 0, TAU); c.fill();
  c.imageSmoothingEnabled = false;
  c.drawImage(img, round(p.x - width / 2), round(p.y - height + w.r * .28 * p.k), round(width), round(height));
  c.restore();
}
