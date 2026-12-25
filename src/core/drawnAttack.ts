import { BASIC_DRAW as D, VALLEY } from '../data/scroll';
import { kind as basicKind, normal } from './valleyEffects';
import { POWER_MAX } from '../data/balance';
import type { ValleyTerrain } from '../data/scroll';
import { EMPTY_TERRAIN, liftAt } from './valleyTerrain';
import type { Enemy, Hero } from './scrollBattle';

type Position = { x: number; depth: number; z: number };
export interface DrawnAttack {
  owner: number;
  strength: number;
  /** 引いた向きと強さ。離した瞬間の立ち位置から撃ち直すために残す（DECISIONS 717） */
  angle?: number;
  power?: number;
  from: Position;
  to: Position;
  damage: number;
  recovery: number;
  kind: 'slash' | 'arrow' | 'orb' | 'bullet';
  radius: number;
  duration: number;
  /** 山なりの重力（slash・bullet は 0。無ければ直線） */
  gravity?: number;
  /** オートの一撃。連鎖は付かない */
  auto?: boolean;
}

const lerp = ([a, b]: readonly [number, number], t: number) => a + (b - a) * t;
export const isArc = (kind: DrawnAttack['kind']) => kind === 'arrow' || kind === 'orb';

/**
 * 山なりの飛距離。平地で reach になる初速で角度 angleDeg に打ち上げ、高さの差 drop（撃つ側が高いと正）を落ちる。
 */
export function ballistic(reach: number, angleDeg: number, gravity: number, drop: number) {
  const a = angleDeg * Math.PI / 180;
  const v = Math.sqrt(reach * gravity / Math.sin(2 * a));
  const vx = v * Math.cos(a), vy = v * Math.sin(a);
  const t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * gravity * drop))) / gravity;
  return { range: vx * t, time: t };
}

export function planBasic(h: Hero, angle: number, power: number, travel: number, edge: number,
  terrain: ValleyTerrain = EMPTY_TERRAIN): DrawnAttack {
  const t = Math.min(1, Math.max(0, power / POWER_MAX));
  const kind = basicKind(h), move = normal(h);
  const leap = move?.w.leap && move.w.mastery ? 1.1 : 1;
  const lift = liftAt(terrain, h);
  const from = { x: h.x, depth: h.depth, z: h.z + lift + 37 };
  const dx = Math.cos(angle), dd = Math.sin(angle);
  let reach = lerp(D[kind].reach, t) * ((move?.w.iaiBodies ?? 6) / 6) * leap, duration = 0, gravity = 0;
  if (kind === 'arrow' || kind === 'orb') {
    const cfg = D[kind];
    gravity = cfg.gravity;
    // 平地の飛距離から着地点の高さを見て、もう一度計算する（坂はゆるいので2回で十分）。
    const flat = reach;
    let landing = 0;
    for (let i = 0; i < 2; i++) {
      const b = ballistic(flat, cfg.angle, gravity, from.z - landing);
      reach = b.range; duration = b.time;
      landing = liftAt(terrain, { x: h.x + dx * reach, depth: h.depth + dd * reach });
    }
  }
  const to = { x: h.x + dx * reach, depth: h.depth + dd * reach, z: 0 };
  if (kind !== 'bullet') {
    const left = kind === 'slash' ? Math.max(36, travel - 520) : 36;
    to.x = Math.max(left, Math.min(edge + 85, to.x));
    to.depth = Math.min(VALLEY.back, Math.max(VALLEY.front, to.depth));
  }
  // 直進の弾は狙った先の胸の高さへ。高台から撃つと下りの射線になる。山なりは地面に落ちる。
  to.z = kind === 'bullet' ? liftAt(terrain, to) + 37 : kind === 'slash' ? 0 : liftAt(terrain, to);
  if (kind === 'bullet') duration = reach / lerp(D.bullet.speed, t);
  return {
    kind, owner: h.index, from, to, strength: t, angle, power, gravity,
    damage: (move?.power ?? h.def.power) * lerp(D.damage, t),
    recovery: h.def.interval / 2.3 * lerp(D.recovery, t),
    radius: kind === 'slash' ? D.slash.radius : kind === 'arrow' || kind === 'orb' ? lerp(D[kind].radius, t) : 4,
    duration,
  };
}

/** オートの一撃で、平地の飛距離 distance に届く強さ。 */
export function powerFor(h: Hero, distance: number): number {
  const [lo, hi] = D[basicKind(h)].reach;
  return Math.min(POWER_MAX, Math.max(POWER_MAX * .06, (distance - lo) / (hi - lo) * POWER_MAX));
}

// 居合の通り道。敵の中心に最も近い線分上の点から測る。
export function inSlash(s: DrawnAttack, e: Enemy) {
  const {from, to} = s;
  const dx = to.x-from.x, dd = to.depth-from.depth;
  const x = e.x-from.x, d = e.depth-from.depth;
  const t = Math.max(0, Math.min(1, (x*dx + d*dd)/(dx*dx + dd*dd || 1)));
  const r = e.stats.radius;
  return Math.hypot(x-t*dx, d-t*dd, e.z+r - (from.z*(1-t)+37*t)) <= s.radius+r;
}

// 山なりは重力で落ちる放物線。予測と描画で同じ弧を使う。
export function basicPoint(s: DrawnAttack, fraction: number): Position {
  const t = Math.max(0, Math.min(1, fraction));
  const {from,to} = s;
  const d = s.duration;
  return {
    x:from.x+(to.x-from.x)*t, depth:from.depth+(to.depth-from.depth)*t,
    z:from.z+(to.z-from.z)*t + (s.gravity ? .5*s.gravity*d*d*t*(1-t) : 0),
  };
}
