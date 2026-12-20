import type { TankState } from '../core/types';
import type { TankDef } from '../data/tanks';
import { bodyBlocked, type TankBody } from '../physics/tankBody';
import type { Terrain } from '../terrain/terrain';

type Point = { x: number; y: number };
export type SlashRoute = Point & { fromX: number; fromY: number };

/** 瞬間移動は途中の壁を越える。終点が地中ならその真上の足場へ、画面端は進行方向に沿って止める。 */
export function iaiRoute(terrain: Terrain, t: TankBody, def: TankDef, angle: number, facing: 1 | -1, bodies: number): SlashRoute {
  const rad = angle * Math.PI / 180;
  const dx = facing * Math.cos(rad);
  const dy = -Math.sin(rad);
  const half = t.halfSpan;
  const edge = dx > 0 ? terrain.width - half - 1 : half;
  const length = Math.max(0, Math.min(def.hitbox.h * bodies, dx ? (edge - t.x) / dx : Infinity));
  const x = t.x + dx * length;
  let y = t.y + dy * length;
  if (y > terrain.height) y = terrain.height;
  while (y > 0 && (terrain.isSolid(Math.floor(x), Math.floor(y) - 1) || bodyBlocked(terrain, x, y, half, def.hitbox.h))) y--;
  return { fromX: t.x, fromY: t.y, x, y };
}

/** 胴体の矩形を線分に沿って連続的に掃引。敵の大きさや角度によらず、1体につき判定は1回。 */
export function iaiHits(route: SlashRoute, def: TankDef, enemy: Point, other: Pick<TankDef, 'hitbox'>): boolean {
  let enter = 0, exit = 1;
  function crosses(start: number, end: number, min: number, max: number): boolean {
    const delta = end - start;
    if (Math.abs(delta) < 1e-8) return start >= min && start <= max;
    const a = (min - start) / delta, b = (max - start) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    return enter <= exit;
  }
  const half = (def.hitbox.w + other.hitbox.w) / 2;
  return crosses(route.fromX, route.x, enemy.x - half, enemy.x + half)
    && crosses(route.fromY, route.y, enemy.y - other.hitbox.h, enemy.y + def.hitbox.h);
}

/** 煙玉は着弾した高さに最も近い空間に出現し、足場の上ならそのまま着地する。 */
export function smokeLanding(terrain: Terrain, t: TankBody, impact: Point): Point | null {
  const x = Math.max(t.halfSpan, Math.min(terrain.width - 1 - t.halfSpan, impact.x));
  let y = Math.floor(impact.y);
  while (y > 0 && (terrain.isSolid(Math.floor(x), y - 1) || bodyBlocked(terrain, x, y, t.halfSpan, t.bodyH ?? 20))) y--;
  if (terrain.firstSolidBelow(Math.floor(x), Math.max(0, y)) < 0) return null;
  return { x, y };
}

/** 最も近い敵1体。距離は体の中心間、同距離なら配置順で固定。 */
export function flashTarget(landing: Point, shooter: TankState, tanks: readonly TankState[], radius: number, defOf: (t: TankState) => TankDef): TankState | undefined {
  let best: TankState | undefined;
  let min = radius;
  const y = landing.y - defOf(shooter).hitbox.h / 2;
  for (const o of tanks) {
    if (!o.alive || o.team === shooter.team || (o.hidden ?? 0) > 0) continue;
    const d = Math.hypot(o.x - landing.x, o.y - defOf(o).hitbox.h / 2 - y);
    if (d < min || (!best && d === min)) {
      best = o;
      min = d;
    }
  }
  return best;
}
