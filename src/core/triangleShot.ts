import type { Hero, Point } from './scrollBattle';
import { TRIANGLE, VALLEY } from '../data/scroll';
import { POWER_MAX } from '../data/balance';

type Ground = Required<Point>;
export interface TriangleShot {
  from: Ground;
  to: Ground;
  anchors: Ground[];
  owner: number;
  duration: number;
  power: number;
}

const floor = (p: Hero): Ground => ({ x: p.x, depth: p.depth, z: 0 });

// 射手以外の2人の足元を、放った瞬間に固定する。奥行きは画面上で上が正。
export function planTriangle(party: Hero[], hero: Hero, angle: number, power: number, edge: number): TriangleShot {
  const strength = Math.min(1, Math.max(0, power / POWER_MAX));
  const length = TRIANGLE.reach * strength;
  const to = {
    x: Math.min(edge + 85, Math.max(36, hero.x + Math.cos(angle) * length)),
    depth: Math.min(VALLEY.back, Math.max(VALLEY.front, hero.depth + Math.sin(angle) * length)),
    z: 0,
  };
  const duration = TRIANGLE.minFlight + (TRIANGLE.maxFlight - TRIANGLE.minFlight) * strength;
  return {
    from: { ...floor(hero), z: hero.z + 42 }, to, duration, power, owner: hero.index,
    anchors: party.filter(h => h !== hero && h.hp > 0).map(floor),
  };
}

// 弾は敵の上を越えて地面で発動。予測線と飛行に同じ放物線を使う。
export function triangleArc(s: TriangleShot, fraction: number): Ground {
  const { from, to, duration } = s;
  const t = Math.max(0, Math.min(1, fraction));
  return {
    x: from.x + (to.x - from.x) * t,
    depth: from.depth + (to.depth - from.depth) * t,
    z: (1 - t) * (from.z + 2500 * duration * duration * t),
  };
}

const cross = (a: Ground, b: Ground, p: Ground) =>
  (b.x - a.x) * (p.depth - a.depth) - (b.depth - a.depth) * (p.x - a.x);

function nearEdge(a: Ground, b: Ground, p: Ground) {
  const dx = b.x - a.x, dd = b.depth - a.depth;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.depth - a.depth) * dd) / (dx * dx + dd * dd || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.depth - a.depth - t * dd) <= TRIANGLE.edgeWidth;
}

// 直撃と陣内のダメージは重ねない。1人欠けた場合や一直線に並んだ場合も線上には当たる。
export function triangleHit(s: TriangleShot, p: Ground): 'direct' | 'inside' | undefined {
  const [a, b] = s.anchors, c = s.to;
  if (Math.hypot(c.x - p.x, c.depth - p.depth) <= TRIANGLE.directRadius) return 'direct';
  if (!a) return;
  if (nearEdge(a, c, p)) return 'inside';
  if (!b) return;
  if (nearEdge(b, c, p) || nearEdge(a, b, p)) return 'inside';
  const x = cross(a,b,p), y = cross(b,c,p), z = cross(c,a,p);
  if ((x > 0 && y > 0 && z > 0) || (x < 0 && y < 0 && z < 0)) return 'inside';
}
