import type { Point } from '../core/scrollBattle';
import type { Area } from '../core/valleyPowers';

type Ctx = CanvasRenderingContext2D;
type Surface = (p: Point) => { x: number; y: number; k: number };
const { sin, cos, PI, min, max, round } = Math, TAU = PI * 2, STEPS = 48;

/** 範囲の種類ごとの色。仲間に効く範囲は緑・金・青、敵に効く範囲は橙・紫など。敵の予告は赤なので、赤は使わない（DECISIONS 771） */
export const AREA_INK: Record<string, string> = {
  aid: '#6dffb0', harm: '#ffc04a',
  heal: '#6dffb0', sanctuary: '#ffe98a', banner: '#ffd23f', wall: '#ffdf90', bridge: '#a6e07a', gate: '#c9a6ff',
  fire: '#ff9a2e', keg: '#ffb545', ice: '#7fdcff', frost: '#7fdcff', miasma: '#c77bff', magnet: '#ff7fd0', storm: '#7fb8ff',
};

export interface MarkLook {
  color: string;
  /** 残り時間の割合。輪がこの割合だけ明るく残り、時計回りに減っていく */
  left?: number;
  alpha?: number;
  /** 塗りだけ薄く。重なる範囲（炎の道など）と、画面より大きい範囲に使う */
  quiet?: boolean;
  /** 奥行きの縮み（レオナの旗の、横長の範囲） */
  squash?: number;
  /** 相手の英雄が置いた範囲（対戦） */
  foe?: boolean;
}

/** 効果が届く範囲を地面に描く。塗り＋暗い縁取りの太い輪＋回る点線。cone があれば扇形 */
export function drawArea(c: Ctx, surface: Surface, at: Pick<Area, 'x' | 'depth' | 'cone'>, r: number, clock: number, o: MarkLook) {
  const edge = (a: number, size: number) => surface({ x: at.x + cos(a) * size, depth: at.depth + sin(a) * size * (o.squash ?? 1), z: 0 });
  const a0 = at.cone ? at.cone.dir - at.cone.half : -PI / 2, span = at.cone ? at.cone.half * 2 : TAU;
  const path = (size: number, part = 1) => {
    c.beginPath();
    if (at.cone) { const p = surface({ x: at.x, depth: at.depth, z: 0 }); c.moveTo(p.x, p.y); }
    const n = max(2, round(STEPS * part));
    for (let i = 0; i <= n; i++) { const p = edge(a0 + span * part * i / n, size); c.lineTo(p.x, p.y); }
    if (at.cone || part === 1) c.closePath();
  };
  c.save();
  c.lineJoin = c.lineCap = 'round';
  const alpha = o.alpha ?? 1;
  path(r);
  c.globalAlpha = alpha * (o.quiet ? .1 : .17 + .03 * sin(clock * 3)); c.fillStyle = o.color; c.fill();
  c.globalAlpha = alpha * (o.quiet ? .3 : .6); c.strokeStyle = '#160d28'; c.lineWidth = o.quiet ? 4 : 8; c.stroke();
  c.globalAlpha = alpha * (o.quiet ? .5 : o.left === undefined ? 1 : .4); c.strokeStyle = o.color; c.lineWidth = o.quiet ? 2 : 4; c.stroke();
  if (!o.quiet) {
    if (o.left !== undefined) { path(r, min(1, max(.02, o.left))); c.globalAlpha = alpha; c.stroke(); }
    path(max(4, r - 11)); c.globalAlpha = alpha * .8; c.strokeStyle = o.foe ? '#ff6a6a' : '#fffbe6'; c.lineWidth = 2;
    c.setLineDash([10, 12]); c.lineDashOffset = -clock * 26; c.stroke();
  }
  c.restore();
}

/** 地面に立つレオナの軍旗。1マス P の升目で描き、布は竿から先ほど大きく波打つ（DECISIONS 770） */
const P = 5, POLE = 36, W = 17, H = 13;
const SUN = ['.....#.....', '..#..#..#..', '...#####...', '...#####...', '.#########.', '...#####...', '...#####...', '..#..#..#..', '.....#.....'];
export function drawFlag(c: Ctx, p: { x: number; y: number; k: number }, clock: number, age: number, call: boolean) {
  const [cloth, shade, trim, mark] = call ? ['#c9342f', '#8e1d2a', '#ffd94f', '#fff1a8'] : ['#2b57a8', '#1b3a78', '#ffd94f', '#ffe98a'];
  // 上から降ってきて刺さり、少し揺れて止まる
  const fall = max(0, 1 - age / .18), shake = age < .18 ? 0 : sin((age - .18) * 38) * .1 * max(0, 1 - (age - .18) / .45);
  c.save(); c.translate(round(p.x), round(p.y)); c.scale(p.k, p.k);
  c.fillStyle = '#0b0b1e88'; c.beginPath(); c.ellipse(0, 0, 20, 7, 0, 0, TAU); c.fill();
  c.translate(0, -240 * fall * fall); c.rotate(shake);
  const box = (x: number, y: number, w: number, h: number, ink: string) => { c.fillStyle = ink; c.fillRect(x * P, y * P, w * P, h * P); };
  box(-1.5, -POLE - 1, 3, POLE + 1, '#1a1024');
  box(-.75, -POLE, 1.5, POLE, '#c98f3a'); box(-.75, -POLE, .5, POLE, '#ffe39a');
  box(-2, -POLE - 4, 4, 4, '#1a1024'); box(-1.25, -POLE - 3.5, 2.5, 3, '#ffe98a');
  const wave = (i: number) => round(sin(clock * 6 - i * .55) * i * .13);
  for (let i = 0; i < W; i++) {
    const y = -POLE + 1 + wave(i), tail = i > W - 5 ? round((i - (W - 5)) * .8) : 0;
    box(1 + i, y - 1, 1, H + 2 - tail, '#1a1024');
    box(1 + i, y, 1, H - tail, sin(clock * 6 - i * .55) > .2 ? cloth : shade);
    box(1 + i, y, 1, 1, trim); box(1 + i, y + H - 1 - tail, 1, 1, trim);
    for (let j = 0; j < SUN.length; j++) if (SUN[j][i - 2] === '#') box(1 + i, y + 2 + j, 1, 1, mark);
  }
  c.restore();
}
