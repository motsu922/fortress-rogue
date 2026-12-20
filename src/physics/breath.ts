import { POWER_MAX, POWER_MIN } from '../data/balance';
import type { WeaponDef } from '../data/weapons';
import type { HitboxView } from './projectile';

export interface BreathCone {
  x: number;
  y: number;
  angle: number;
  half: number;
  reach: number;
  duration: number;
}

/** 照準、戦闘、AIが共有する扇。画面座標で右が0、下が正。 */
export function breathCone(spec: NonNullable<WeaponDef['breath']>, x: number, y: number,
  angle: number, power: number, facing: 1 | -1): BreathCone {
  const k = Math.max(0, Math.min(1, (power - POWER_MIN) / (POWER_MAX - POWER_MIN)));
  const rad = angle * Math.PI / 180;
  return {
    x, y, angle: facing === 1 ? -rad : Math.PI + rad, half: spec.halfDeg * Math.PI / 180,
    reach: spec.minRange + (spec.maxRange - spec.minRange) * k, duration: spec.duration,
  };
}

export const breathFront = (c: BreathCone, seconds: number) => c.reach * Math.min(1, seconds / c.duration);

/** 扇と体の長方形の最初の接点。正面の最近点が扇の外なら、左右の境界線との交点を使う。
 * 円弧は起点からここまでをすべて覆うので、刻み間を飛び越した小さな相手も拾える。 */
export function breathContact(c: BreathCone, t: Pick<HitboxView, 'x' | 'y' | 'w' | 'h'>, radius = c.reach) {
  const left = t.x - t.w / 2 - c.x, right = left + t.w;
  const bottom = t.y - c.y, top = bottom - t.h;
  const x = Math.max(left, Math.min(0, right)), y = Math.max(top, Math.min(0, bottom));
  const d2 = x * x + y * y;
  if (d2 > radius * radius) return;
  if (x * Math.cos(c.angle) + y * Math.sin(c.angle) >= Math.sqrt(d2) * Math.cos(c.half)) {
    return { x: c.x + x, y: c.y + y };
  }
  let hit;
  for (const a of [c.angle - c.half, c.angle + c.half]) {
    const dx = Math.cos(a), dy = Math.sin(a);
    const u = Math.abs(dx) < 1e-10 ? 0 : dx, v = Math.abs(dy) < 1e-10 ? 0 : dy;
    if ((!u && (left > 0 || right < 0)) || (!v && (top > 0 || bottom < 0))) continue;
    const start = Math.max(0, u ? (u > 0 ? left : right) / u : 0, v ? (v > 0 ? top : bottom) / v : 0);
    const end = Math.min(radius, u ? (u > 0 ? right : left) / u : Infinity, v ? (v > 0 ? bottom : top) / v : Infinity);
    if (start <= end) {
      radius = start;
      hit = { x: c.x + start * dx, y: c.y + start * dy };
    }
  }
  return hit;
}
