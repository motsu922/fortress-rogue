import { BOSS_ARTS, type BossFilm } from '../data/bossArts';
import { breathContact, type BreathCone } from '../physics/breath';

export interface Point { x: number; y: number }
export interface StrikeZone extends Point {
  rx: number;
  ry: number;
  delay: number;
  cone?: BreathCone;
  film?: BossFilm;
}

export function strikeZones(stage: string, from: Point, target: Point): StrikeZone[] {
  const { pattern, size: r } = BOSS_ARTS[stage];
  const dir = target.x < from.x ? -1 : 1;
  const zone = (rx: number, ry: number, dx = 0, delay = 0, dy = 0): StrikeZone =>
    ({ x: target.x + dx, y: target.y + dy, rx, ry, delay });
  const breath = (origin: Point, delay = 0): StrikeZone => ({
    ...origin, rx: r, ry: r, delay,
    cone: { ...origin, reach: Math.max(r, Math.hypot(target.x - origin.x, target.y - origin.y) + 36),
      half: Math.PI / 12, angle: Math.atan2(target.y - origin.y, target.x - origin.x), duration: .52 },
  });
  switch (pattern) {
    case 'breath': return [breath(from)];
    case 'sweep': return [zone(r, 58)];
    case 'fault': return [zone(r, 95)];
    case 'nova': return [zone(r, r)];
    case 'rain': return [-1, 0, 1].map((k,i) => zone(r, r, k * r * 1.65, i * .14));
    case 'pillars': return [0, -1, 1].map(k => zone(r, 285, k * r * 3.6, Math.abs(k)*.22));
    case 'mirror': return [breath(from), breath({ x: target.x + dir * 240, y: target.y - 160 }, .36)];
    case 'fangs': return [zone(r, 42, -r, 0, -30), zone(r, 42, r, .15, -30), zone(r, 48, 0, .32, 22)];
    case 'judgement': return [zone(r, 300), { ...zone(260, r, 0, .35), film: 'cleave' }];
    case 'rupture': return [0, 1, 2].map(i => zone(r, 75, dir * r * 1.75 * i, i * .24));
    case 'vortex': return [zone(r, r, -165), zone(r, r, 0, .1, -146), zone(r, r, 165, .2),
      zone(r, r, 0, .3, 146), zone(r, r, 0, .45)];
    case 'extinction': return [breath(from), ...[-1, 0, 1].map(k =>
      ({ ...zone(45, 245, k * 164, .41 + Math.abs(k) * .13), film: 'eclipse' as const }))];
  }
}

// 各描画の到達時刻を秒で返す。判定はキャラの長方形と攻撃範囲の最初の接点。
export function strikeAt(stage: string, z: StrikeZone, box: Point & { w: number; h: number }): number {
  const film = z.film ?? BOSS_ARTS[stage].film;
  const dx = Math.max(0, Math.abs(box.x - z.x) - box.w / 2);
  const dy = Math.max(0, Math.abs(box.y - box.h / 2 - z.y) - box.h / 2);
  if (z.cone) {
    const h = breathContact(z.cone, box);
    return h ? z.delay + .29 * 1.69 + z.cone.duration * Math.hypot(h.x - z.x, h.y - z.y) / z.cone.reach : Infinity;
  }
  if (dx > z.rx || dy > z.ry) return Infinity;
  if (film === 'cleave') return z.delay + (.22 + .4 * Math.max(0, .5 + (box.x - box.w / 2 - z.x) / (2*z.rx))) * 1.69;
  if (film === 'eclipse') return z.delay + 1.69 * (.24 + .20 * Math.max(0, Math.min(1, (box.y - box.h - z.y + z.ry)/(2*z.ry))));
  if (film === 'quake') return z.delay + 1.69 * .46;
  const distance = Math.hypot(dx, dy)/z.rx;
  if (distance > 1) return Infinity;
  return z.delay + 1.69 * (.42 + .58 * (1 - Math.cbrt(1 - distance)) / (film === 'venom' ? 2 : 1.6));
}
