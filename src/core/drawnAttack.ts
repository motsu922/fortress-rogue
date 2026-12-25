import { BASIC_DRAW as D, VALLEY } from '../data/scroll';
import { kind as basicKind, normal } from './valleyEffects';
import { POWER_MAX } from '../data/balance';
import type { Enemy, Hero } from './scrollBattle';

type Position = { x: number; depth: number; z: number };
export interface DrawnAttack {
  owner: number;
  strength: number;
  from: Position;
  to: Position;
  damage: number;
  recovery: number;
  kind: 'slash' | 'arrow' | 'orb';
  radius: number;
  duration: number;
}

export function planBasic(h: Hero, angle: number, power: number, travel: number, edge: number): DrawnAttack {
  const t = Math.min(1, Math.max(0, power / POWER_MAX));
  const mix = ([a,b]: readonly [number, number]) => a + (b-a)*t;
  const kind = basicKind(h), move=normal(h);
  const leap=move?.w.leap && move.w.mastery ? 1.1:1;
  const reach = mix(D[kind].reach)*((move?.w.iaiBodies??6)/6)*leap;
  const from = { x: h.x, depth: h.depth, z: h.z+37 };
  const dx = Math.cos(angle), dd = Math.sin(angle);
  // 直進する矢は地面の縁で向きを変えない。移動先・着弾地点は戦場内に制限。
  const to = { x:h.x + dx*reach, depth:h.depth + dd*reach, z:kind === 'arrow' ? from.z : 0 };
  if (kind !== 'arrow') {
    const left = kind === 'slash' ? Math.max(36,travel - 520) : 36;
    to.x = Math.max(left, Math.min(edge+85,to.x));
    to.depth = Math.min(VALLEY.back,Math.max(VALLEY.front,to.depth));
  }
  return {
    kind, owner:h.index, from, to, strength:t,
    damage:(move?.power??h.def.power) * mix(D.damage),
    recovery:h.def.interval * mix(D.recovery),
    radius:kind === 'slash' ? D.slash.radius : kind === 'orb' ? mix(D.orb.radius) : 4,
    duration:kind === 'orb' ? mix(D.orb.flight) : kind === 'arrow' ? reach / mix(D.arrow.speed) : 0,
  };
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

// 落下する魔法弾は地面で爆発。予測と描画で同じ弧を使う。
export function basicPoint(s: DrawnAttack, fraction: number): Position {
  const t = Math.max(0, Math.min(1, fraction));
  const {from,to} = s;
  return {
    x:from.x+(to.x-from.x)*t, depth:from.depth+(to.depth-from.depth)*t,
    z:from.z+(to.z-from.z)*t + (s.kind === 'orb' ? 2200*s.duration*s.duration*t*(1-t) : 0),
  };
}
