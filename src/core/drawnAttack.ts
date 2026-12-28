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
  terrain: ValleyTerrain = EMPTY_TERRAIN, autoRange?: number): DrawnAttack {
  const t = Math.min(1, Math.max(0, power / POWER_MAX));
  const kind = basicKind(h), move = normal(h);
  const leap = move?.w.leap && move.w.mastery ? 1.1 : 1;
  // 山なりだけは絶対高度を積分。直進と斬撃の高さは常に足元を基準にする。
  const lift = isArc(kind) ? liftAt(terrain,h) : 0;
  const from = { x: h.x, depth: h.depth, z: h.z + lift + 37 };
  const dx = Math.cos(angle), dd = Math.sin(angle);
  let reach = lerp(D[kind].reach, t) * ((move?.w.iaiBodies ?? 6) / 6) * leap, duration = 0, gravity = 0;
  if (kind === 'arrow' || kind === 'orb') {
    const cfg = D[kind];
    gravity = cfg.gravity;
    // 敵が手動の最小射程より近い時も、自動の弓と魔法はその足元まで届く弧にする。
    const flat=autoRange===undefined || autoRange>=lerp(cfg.reach,.06) ? reach : Math.max(1,autoRange);
    const b=ballistic(flat,cfg.angle,gravity,0);
    const vx=flat/b.time, vy=gravity*b.time*.5;
    if(terrain.slope || terrain.hills.length) {
      // 同じ坂を上る時と下る時で着弾地点が変わる。下降中に地面を横切る時刻を二分探索。
      const z=(time:number)=>from.z+time*(vy-gravity*time*.5);
      const floor=(time:number)=>liftAt(terrain,{
        x:Math.max(36,Math.min(edge+85,h.x+dx*vx*time)),
        depth:Math.max(VALLEY.front,Math.min(VALLEY.back,h.depth+dd*vx*time)),
      });
      let lo=0, hi=ballistic(flat,cfg.angle,gravity,from.z+64).time;
      for(let i=0;i<16;i++) {
        const mid=(lo+hi)*.5;
        if(z(mid)>floor(mid)) lo=mid;
        else hi=mid;
      }
      duration=(lo+hi)*.5;
    } else duration=ballistic(flat,cfg.angle,gravity,from.z).time;
    reach=vx*duration;
  }
  const to = { x: h.x + dx * reach, depth: h.depth + dd * reach, z: 0 };
  if (kind !== 'bullet') {
    const left = kind === 'slash' ? Math.max(36, travel - 520) : 36;
    to.x = Math.max(left, Math.min(edge + 85, to.x));
    to.depth = Math.min(VALLEY.back, Math.max(VALLEY.front, to.depth));
  }
  to.z = kind==='bullet' ? 37 : kind==='slash' ? 0 : liftAt(terrain,to);
  if (kind === 'bullet') duration = reach / lerp(D.bullet.speed, t);
  return {
    kind, owner: h.index, from, to, strength: t, angle, power, gravity,
    damage: (move?.power ?? h.def.power) * lerp(D.damage, t),
    recovery: h.def.interval / 2.3 * lerp(D.recovery, t),
    radius: kind === 'slash' ? D.slash.radius : kind === 'arrow' || kind === 'orb' ? lerp(D[kind].radius, t) * (move?.w.mastery?.radius ?? 1) : 4,
    duration,
  };
}

/** 同じ角度で高低差を越えて届く初速に必要な、平地での飛距離。 */
export function flatRange(kind:DrawnAttack['kind'],distance:number,drop:number) {
  if(kind!=='arrow'&&kind!=='orb') return distance;
  const angle=D[kind].angle*Math.PI/180;
  return distance*distance/Math.max(1,distance+drop/Math.tan(angle));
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
  if(t===1) return {...to};
  const d = s.duration;
  return {
    x:from.x+(to.x-from.x)*t, depth:from.depth+(to.depth-from.depth)*t,
    z:from.z+(to.z-from.z)*t + (s.gravity ? .5*s.gravity*d*d*t*(1-t) : 0),
  };
}
