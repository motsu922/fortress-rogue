import { BOSS_ARTS } from '../data/bossArts';
import { breathContact, type BreathCone } from '../physics/breath';

export interface Point { x: number; y: number }
export interface StrikeZone extends Point {
  rx: number;
  ry: number;
  delay: number;
  cone?: BreathCone;
}

export function strikeZones(stage: string, from: Point, target: Point): StrikeZone[] {
  const { film, size: r } = BOSS_ARTS[stage];
  const rect = (rx: number, ry: number, offset = 0, delay = 0) =>
    ({ x: target.x + offset, y: target.y, rx, ry, delay });
  switch (film) {
    case 'amethyst': return [{ ...from, rx: r, ry: r, delay: 0,
      cone: { ...from, reach: Math.max(r, Math.hypot(target.x - from.x, target.y - from.y) + 36), half: Math.PI / 12, angle: Math.atan2(target.y - from.y, target.x - from.x), duration: .52 } }];
    case 'cleave': return [rect(r, 58)];
    case 'quake': return [rect(r, 95)];
    case 'shatter': return [rect(r, r)];
    case 'venom': return [-1, 0, 1].map((k,i) => rect(r, r, k * r * 1.65, i * .14));
    case 'eclipse': return [0, -1, 1].map(k => rect(r, 285, k * r * 3.6, Math.abs(k)*.22));
  }
}

// 各描画の到達時刻を秒で返す。判定はキャラの長方形と攻撃範囲の最初の接点。
export function strikeAt(stage: string, z: StrikeZone, box: Point & { w: number; h: number }): number {
  const film = BOSS_ARTS[stage].film;
  const dx = Math.max(0, Math.abs(box.x - z.x) - box.w / 2);
  const dy = Math.max(0, Math.abs(box.y - box.h / 2 - z.y) - box.h / 2);
  if (z.cone) {
    const h = breathContact(z.cone, box);
    return h ? .29 * 1.69 + z.cone.duration * Math.hypot(h.x - z.x, h.y - z.y) / z.cone.reach : Infinity;
  }
  if (dx > z.rx || dy > z.ry) return Infinity;
  if (film === 'cleave') return (.22 + .4 * Math.max(0, .5 + (box.x - box.w / 2 - z.x) / (2*z.rx))) * 1.69;
  if (film === 'eclipse') return z.delay + 1.69 * (.24 + .20 * Math.max(0, Math.min(1, (box.y - box.h - z.y + z.ry)/(2*z.ry))));
  if (film === 'quake') return 1.69 * .46;
  const distance = Math.hypot(dx, dy)/z.rx;
  if (distance > 1) return Infinity;
  return z.delay + 1.69 * (.42 + .58 * (1 - Math.cbrt(1 - distance)) / (film === 'venom' ? 2 : 1.6));
}
