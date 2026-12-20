import type { Effects } from './effects';
import type { HeroShot } from '../data/heroShots';

/**
 * 英雄ごとの弾の演出（DECISIONS 480）。飛んでいる間の尾と、着弾の弾け方。
 * 見た目だけなので Math.random を使ってよい。
 */
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const chance = (fx: Effects, p: number) => Math.random() < p * fx.intensity;

export interface GhostImage {
  key: string;
  rot: number;
  scale: number;
}

/** 1コマ分の尾。(lx,ly)→(x,y) が今のコマで進んだ線分 */
export function shotTrail(fx: Effects, s: HeroShot, x: number, y: number, lx: number, ly: number, vx: number, vy: number, small: boolean, ghost?: GhostImage) {
  const [c0, c1] = s.colors;
  const sp = Math.hypot(vx, vy) || 1;
  const nx = vx / sp;
  const ny = vy / sp;
  const k = small ? 0.6 : 1;
  // 残像：弾の絵を薄く何枚も置いていく
  if (ghost && s.ghost && !small) {
    fx.emit({ tex: 'fx_glow', atlas: ghost.key, frame: '__BASE', x, y, life: 0.22, rot: ghost.rot, scale: [ghost.scale, ghost.scale * 0.9], alpha: [0.55, 0], color: c0, additive: true, depth: 31 });
  }
  switch (s.fx) {
    case 'thunder': {
      fx.streak(lx, ly, x, y, c0, 4 * k, 0.45);
      fx.emit({ tex: 'fx_glow', x, y, life: 0.2, scale: [0.7 * k, 0.1], alpha: [0.9, 0], color: c0, additive: true });
      if (chance(fx, 0.7)) {
        // 進む向きと直角に跳ねる小さな稲妻
        const side = Math.random() < 0.5 ? -1 : 1;
        const a = Math.atan2(ny, nx) + side * rand(1.2, 1.9);
        const v = rand(60, 160);
        fx.emit({ tex: 'fx_spark', x: x - nx * rand(0, 14), y: y - ny * rand(0, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.08, 0.18), scale: [0.7, 0.2], alpha: [1, 0], color: [0xffffff, c0], additive: true, stretch: true });
      }
      if (chance(fx, 0.25)) fx.emit({ tex: 'fx_px', x, y, vx: rand(-30, 30), vy: rand(-30, 30), life: 0.35, scale: [0.8, 0.2], alpha: [1, 0], color: c1, additive: true });
      break;
    }
    case 'flame': {
      fx.streak(lx, ly, x, y, c0, 3 * k, 0.3);
      for (let i = 0; i < 2; i++) fx.emit({ tex: 'fx_glow', x: x - nx * i * 5 + rand(-2, 2), y: y - ny * i * 5 + rand(-2, 2), vx: rand(-10, 10), vy: rand(-30, -10), life: rand(0.2, 0.35), scale: [0.55 * k, 0.1], alpha: [0.9, 0], color: [c1, c0], additive: true });
      if (chance(fx, 0.6)) fx.emit({ tex: 'fx_px', x, y, vx: rand(-25, 25) - nx * 30, vy: rand(-60, -20), life: rand(0.4, 0.8), drag: 1, scale: [0.7, 0.2], alpha: [1, 0], color: [c1, c0], additive: true });
      if (chance(fx, 0.3)) fx.emit({ tex: 'fx_smoke', x, y, vx: rand(-6, 6), vy: rand(-18, -6), life: rand(0.6, 1), drag: 1, scale: [0.15, 0.5], alpha: [0.35, 0], color: [0x5a4a4a, 0x2a2428], rotV: rand(-1, 1) });
      break;
    }
    case 'ice': {
      fx.streak(lx, ly, x, y, c0, 2.5 * k, 0.35);
      fx.emit({ tex: 'fx_glow', x, y, life: 0.18, scale: [0.45 * k, 0.1], alpha: [0.8, 0], color: c0, additive: true });
      if (chance(fx, 0.7)) fx.emit({ tex: 'fx_px', x: x + rand(-3, 3), y: y + rand(-3, 3), vx: -nx * rand(10, 40) + rand(-15, 15), vy: -ny * rand(10, 40) + rand(-10, 10), life: rand(0.4, 0.7), gravity: 120, rotV: rand(-8, 8), scale: [0.8, 0.3], alpha: [1, 0], color: [0xffffff, c0], additive: true });
      if (chance(fx, 0.2)) fx.emit({ tex: 'fx_ring', x, y, life: 0.3, scale: [0.02, 0.12], alpha: [0.6, 0], color: c1, additive: true });
      break;
    }
    case 'petal': {
      fx.streak(lx, ly, x, y, c0, 2 * k, 0.3);
      if (chance(fx, 0.8)) fx.emit({ tex: 'fx_px', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: -nx * rand(5, 25) + rand(-20, 20), vy: rand(-15, 5), life: rand(0.8, 1.3), gravity: 25, drag: 1.2, rotV: rand(-6, 6), scale: [1.1, 0.5], alpha: [1, 0], color: [c0, c1] });
      if (chance(fx, 0.25)) fx.emit({ tex: 'fx_glow', x, y, life: 0.25, scale: [0.4, 0.1], alpha: [0.7, 0], color: c0, additive: true });
      break;
    }
    case 'stardust': {
      fx.streak(lx, ly, x, y, c0, 2.5 * k, 0.5);
      if (chance(fx, 0.8)) fx.emit({ tex: 'fx_spark', x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-8, 8), vy: rand(-8, 8), life: rand(0.35, 0.7), scale: [0.1, 0.6], alpha: [1, 0], color: [0xffffff, Math.random() < 0.5 ? c0 : c1], additive: true, rot: rand(0, Math.PI) });
      if (chance(fx, 0.3)) fx.emit({ tex: 'fx_px', x, y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.5, scale: [0.8, 0.1], alpha: [1, 0], color: c1, additive: true });
      break;
    }
    case 'shadow': {
      fx.streak(lx, ly, x, y, c0, 2.5 * k, 0.35);
      if (chance(fx, 0.7)) fx.emit({ tex: 'fx_smoke', x: x + rand(-3, 3), y: y + rand(-3, 3), vx: -nx * 15 + rand(-8, 8), vy: -ny * 15 + rand(-8, 8), life: rand(0.4, 0.7), drag: 2, scale: [0.12, 0.45], alpha: [0.6, 0], color: [c0, c1], rotV: rand(-2, 2) });
      if (chance(fx, 0.35)) fx.emit({ tex: 'fx_px', x, y, vx: rand(-25, 25), vy: rand(-25, 25), life: 0.4, scale: [0.7, 0.2], alpha: [1, 0], color: c0, additive: true });
      break;
    }
    case 'holy': {
      fx.streak(lx, ly, x, y, c1, 4 * k, 0.5);
      fx.emit({ tex: 'fx_glow', x, y, life: 0.25, scale: [0.6 * k, 0.15], alpha: [0.8, 0], color: c0, additive: true });
      if (chance(fx, 0.5)) fx.emit({ tex: 'fx_spark', x: x + rand(-5, 5), y: y + rand(-5, 5), vx: 0, vy: rand(-50, -20), life: rand(0.3, 0.6), scale: [0.5, 0.1], alpha: [1, 0], color: [0xffffff, c1], additive: true, stretch: true });
      break;
    }
    case 'leaf': {
      fx.streak(lx, ly, x, y, c1, 1.8 * k, 0.4);
      if (chance(fx, 0.5)) fx.emit({ tex: 'fx_px', x, y, vx: -nx * rand(10, 30) + rand(-15, 15), vy: rand(-20, 10), life: rand(0.7, 1.1), gravity: 30, drag: 1.5, rotV: rand(-7, 7), scale: [1, 0.5], alpha: [1, 0], color: [c0, 0x3a8a3a] });
      if (chance(fx, 0.3)) fx.emit({ tex: 'fx_spark', x: x - nx * 8, y: y - ny * 8 + rand(-4, 4), vx: -nx * 40, vy: -ny * 40, life: 0.25, scale: [0.6, 0.2], alpha: [0.6, 0], color: c1, additive: true, stretch: true });
      break;
    }
    case 'gunfire': {
      fx.streak(lx, ly, x, y, c0, 2 * k, 0.6);
      if (chance(fx, 0.45)) fx.emit({ tex: 'fx_spark', x, y, vx: -nx * rand(40, 90) + rand(-30, 30), vy: -ny * rand(40, 90) + rand(-30, 30), life: rand(0.1, 0.25), drag: 3, scale: [0.5, 0.1], alpha: [1, 0], color: [0xffffff, c0], additive: true, stretch: true });
      if (chance(fx, 0.25)) fx.emit({ tex: 'fx_smoke', x, y, vx: rand(-5, 5), vy: rand(-10, -2), life: rand(0.5, 0.9), drag: 1, scale: [0.1, 0.35], alpha: [0.35, 0], color: [0xd0ccc8, 0x6a6470], rotV: rand(-1, 1) });
      break;
    }
    case 'poison': {
      fx.streak(lx, ly, x, y, c0, 2 * k, 0.3);
      if (chance(fx, 0.55)) fx.emit({ tex: 'fx_ring', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: rand(-8, 8), vy: rand(-30, -10), life: rand(0.5, 0.9), scale: [0.03, 0.08], alpha: [0.9, 0], color: c0, additive: true });
      if (chance(fx, 0.35)) fx.emit({ tex: 'fx_smoke', x, y, vx: rand(-6, 6), vy: rand(-14, -4), life: rand(0.6, 1), drag: 1, scale: [0.12, 0.45], alpha: [0.4, 0], color: [c0, c1], rotV: rand(-1, 1) });
      break;
    }
    case 'note': {
      fx.streak(lx, ly, x, y, c0, 2 * k, 0.4);
      if (chance(fx, 0.35)) {
        const hue = [0xffd860, 0xff8ad8, 0x8ad8ff, 0xa8ff8a][Math.floor(Math.random() * 4)];
        fx.emit({ tex: 'fx_spark', x, y, vx: rand(-25, 25), vy: rand(-55, -25), life: rand(0.6, 0.9), drag: 1, scale: [0.9, 0.4], alpha: [1, 0], color: hue, additive: true, rotV: rand(-3, 3) });
      }
      if (chance(fx, 0.2)) fx.emit({ tex: 'fx_ring', x, y, life: 0.35, scale: [0.03, 0.15], alpha: [0.7, 0], color: c1, additive: true });
      break;
    }
    case 'gear': {
      fx.streak(lx, ly, x, y, c1, 1.2 * k, 0.8); // 引いていく糸
      if (chance(fx, 0.4)) fx.emit({ tex: 'fx_px', x, y, vx: rand(-20, 20), vy: rand(-30, 0), life: rand(0.4, 0.7), gravity: 200, rotV: rand(-10, 10), scale: [0.8, 0.5], alpha: [1, 0], color: [c0, c1] });
      if (chance(fx, 0.2)) fx.emit({ tex: 'fx_spark', x, y, vx: rand(-40, 40), vy: rand(-40, 40), life: 0.15, scale: [0.4, 0.1], alpha: [1, 0], color: 0xffffff, additive: true, stretch: true });
      break;
    }
    case 'rock': {
      fx.streak(lx, ly, x, y, c0, 1.8 * k, 0.3);
      if (chance(fx, 0.5)) fx.emit({ tex: 'fx_smoke', x, y, vx: rand(-8, 8), vy: rand(-10, 0), life: rand(0.5, 0.9), drag: 1, scale: [0.12, 0.4], alpha: [0.45, 0], color: [c0, c1], rotV: rand(-1, 1) });
      if (chance(fx, 0.35)) fx.emit({ tex: 'fx_px', x, y, vx: rand(-25, 25), vy: rand(-30, 0), life: rand(0.4, 0.7), gravity: 300, rotV: rand(-8, 8), scale: [0.8, 0.5], alpha: [1, 0.6], color: c1 });
      break;
    }
  }
}

/** 着弾の弾け方（いつもの爆発に重ねる）。r は爆発の半径 */
export function shotImpact(fx: Effects, s: HeroShot, x: number, y: number, r: number, small: boolean) {
  const [c0, c1] = s.colors;
  const k = fx.intensity * (small ? 0.5 : 1);
  const R = Math.max(14, r);
  const burst = (n: number, o: (a: number, v: number) => void, vMin = 80, vMax = 220) => {
    for (let i = 0; i < Math.round(n * k); i++) o(rand(0, Math.PI * 2), rand(vMin, vMax));
  };
  fx.emit({ tex: 'fx_ring', x, y, life: 0.35, scale: [0.05, R / 45], alpha: [0.9, 0], color: c0, additive: true, depth: 72 });
  switch (s.fx) {
    case 'thunder':
      if (!small) fx.lightning(x + rand(-10, 10), y - 90, x, y, c0);
      burst(18, (a, v) => fx.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.15, 0.35), drag: 3, scale: [0.8, 0.2], alpha: [1, 0], color: [0xffffff, c0], additive: true, stretch: true, depth: 73 }), 120, 300);
      break;
    case 'flame':
      fx.emit({ tex: 'fx_glow', x, y, life: 0.35, scale: [R / 30, R / 14], alpha: [0.9, 0], color: [c1, c0], additive: true, depth: 72 });
      burst(22, (a, v) => fx.emit({ tex: 'fx_px', x, y, vx: Math.cos(a) * v * 0.6, vy: -Math.abs(Math.sin(a) * v) - 40, life: rand(0.6, 1.1), drag: 1.5, gravity: 60, scale: [0.9, 0.2], alpha: [1, 0], color: [c1, c0], additive: true, depth: 72 }));
      break;
    case 'ice':
      burst(24, (a, v) => fx.emit({ tex: 'fx_px', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: rand(0.5, 0.9), gravity: 380, rotV: rand(-10, 10), scale: [1.1, 0.5], alpha: [1, 0.2], color: [0xffffff, c0], additive: true, depth: 72 }), 60, 200);
      fx.emit({ tex: 'fx_glow', x, y, life: 0.3, scale: [R / 30, R / 18], alpha: [0.8, 0], color: c1, additive: true, depth: 72 });
      break;
    case 'petal':
      burst(28, (a, v) => fx.emit({ tex: 'fx_px', x, y, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v * 0.7 - 40, life: rand(1, 1.6), gravity: 40, drag: 1.6, rotV: rand(-7, 7), scale: [1.2, 0.5], alpha: [1, 0], color: [c0, c1], depth: 72 }), 40, 160);
      break;
    case 'stardust':
      burst(16, (a, v) => fx.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.8), drag: 2.5, scale: [0.9, 0.2], alpha: [1, 0], color: [0xffffff, Math.random() < 0.5 ? c0 : c1], additive: true, rot: rand(0, Math.PI), rotV: rand(-6, 6), depth: 73 }), 60, 200);
      fx.emit({ tex: 'fx_core', x, y, life: 0.2, scale: [0.4, R / 20], alpha: [1, 0], color: c0, additive: true, depth: 73 });
      break;
    case 'shadow':
      fx.emit({ tex: 'fx_ring', x, y, life: 0.5, scale: [R / 60, R / 22], alpha: [0.8, 0], color: c1, depth: 71 });
      burst(14, (a, v) => fx.emit({ tex: 'fx_smoke', x, y, vx: Math.cos(a) * v * 0.4, vy: Math.sin(a) * v * 0.4, life: rand(0.5, 0.8), drag: 2.5, scale: [0.2, 0.6], alpha: [0.7, 0], color: [c0, c1], rotV: rand(-2, 2), depth: 71 }));
      burst(10, (a, v) => fx.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.2, 0.4), drag: 3, scale: [0.7, 0.2], alpha: [1, 0], color: [0xffffff, c0], additive: true, stretch: true, depth: 73 }), 120, 260);
      break;
    case 'holy':
      // 光の柱
      for (let i = 0; i < Math.round(12 * k); i++) fx.emit({ tex: 'fx_spark', x: x + rand(-R * 0.3, R * 0.3), y, vx: 0, vy: rand(-320, -160), life: rand(0.3, 0.6), drag: 1, scale: [1, 0.3], alpha: [1, 0], color: [0xffffff, c1], additive: true, stretch: true, depth: 73 });
      fx.emit({ tex: 'fx_glow', x, y: y - 10, life: 0.4, scale: [R / 25, R / 12], alpha: [0.9, 0], color: c0, additive: true, depth: 72 });
      break;
    case 'leaf':
      burst(22, (a, v) => fx.emit({ tex: 'fx_px', x, y, vx: Math.cos(a) * v * 0.6, vy: Math.sin(a) * v * 0.6 - 50, life: rand(0.9, 1.4), gravity: 50, drag: 1.5, rotV: rand(-8, 8), scale: [1.1, 0.5], alpha: [1, 0], color: [c0, 0x2a7a3a], depth: 72 }), 40, 180);
      break;
    case 'gunfire':
      burst(20, (a, v) => fx.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rand(0.2, 0.5), drag: 2, gravity: 400, scale: [0.6, 0.2], alpha: [1, 0], color: [0xffffff, c0], additive: true, stretch: true, depth: 73 }), 120, 320);
      burst(6, (a, v) => fx.emit({ tex: 'fx_smoke', x, y, vx: Math.cos(a) * v * 0.2, vy: -rand(10, 30), life: rand(0.8, 1.2), drag: 1, scale: [0.25, 0.7], alpha: [0.5, 0], color: [0xd0ccc8, 0x6a6470], rotV: rand(-1, 1), depth: 71 }));
      break;
    case 'poison':
      burst(16, (a, v) => fx.emit({ tex: 'fx_ring', x: x + Math.cos(a) * R * 0.4, y: y + Math.sin(a) * R * 0.3, vx: Math.cos(a) * v * 0.2, vy: -rand(20, 60), life: rand(0.5, 1), scale: [0.04, 0.14], alpha: [1, 0], color: c0, additive: true, depth: 72 }));
      burst(8, (a, v) => fx.emit({ tex: 'fx_smoke', x, y, vx: Math.cos(a) * v * 0.3, vy: -rand(5, 25), life: rand(0.9, 1.4), drag: 1, scale: [0.3, 0.8], alpha: [0.5, 0], color: [c0, c1], rotV: rand(-1, 1), depth: 71 }));
      break;
    case 'note':
      for (let i = 0; i < 3; i++) fx.emit({ tex: 'fx_ring', x, y, life: 0.45 + i * 0.12, scale: [0.05, (R / 40) * (1 + i * 0.5)], alpha: [0.8, 0], color: [0xffd860, 0xff8ad8, 0x8ad8ff][i], additive: true, depth: 72 });
      burst(10, (a, v) => fx.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v * 0.5, vy: -rand(60, 140), life: rand(0.7, 1), drag: 1.5, scale: [1, 0.4], alpha: [1, 0], color: [0xffd860, 0xff8ad8, 0x8ad8ff, 0xa8ff8a][randomIndex4()], additive: true, rotV: rand(-4, 4), depth: 73 }));
      break;
    case 'gear':
      burst(18, (a, v) => fx.emit({ tex: 'fx_px', x, y, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v * 0.7 - 80, life: rand(0.6, 1), gravity: 420, rotV: rand(-12, 12), scale: [1, 0.6], alpha: [1, 0.3], color: [c0, c1], depth: 72 }));
      burst(10, (a, v) => fx.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.15, 0.3), drag: 3, scale: [0.5, 0.1], alpha: [1, 0], color: 0xffffff, additive: true, stretch: true, depth: 73 }), 100, 240);
      break;
    case 'rock':
      burst(18, (a, v) => fx.emit({ tex: 'fx_px', x, y, vx: Math.cos(a) * v * 0.6, vy: -Math.abs(Math.sin(a) * v) - 40, life: rand(0.6, 1), gravity: 480, rotV: rand(-10, 10), scale: [1.2, 0.7], alpha: [1, 0.5], color: [c0, c1], depth: 72 }));
      burst(8, (a, v) => fx.emit({ tex: 'fx_smoke', x, y, vx: Math.cos(a) * v * 0.25, vy: -rand(10, 40), life: rand(0.8, 1.2), drag: 1, scale: [0.3, 0.8], alpha: [0.55, 0], color: [c0, c1], rotV: rand(-1, 1), depth: 71 }));
      break;
  }
}

function randomIndex4() {
  return Math.floor(Math.random() * 4);
}

/** 発射の瞬間。弾の軌跡は従来どおり英雄別。 */
export type LaunchKind = 'bow' | 'gun' | 'cannon' | 'magic' | 'ice' | 'thunder' | 'throw';

export function launchKind(sound: string, hero?: HeroShot): LaunchKind {
  if (hero?.fx === 'thunder' || hero?.fx === 'ice') return hero.fx;
  if (sound === 'cannon' || sound === 'bow' || sound === 'gun') return sound;
  if (hero?.fx === 'gunfire') return 'gun';
  if (sound === 'throw' || sound === 'spear_throw') return 'throw';
  return 'magic';
}

export function launchFx(fx: Pick<Effects, 'emit' | 'streak' | 'muzzleFlash' | 'lightning'>, kind: LaunchKind, x: number, y: number, angle: number, power: number, color: number) {
  const u = Math.cos(angle), v = Math.sin(angle);
  const ring = (size: number, life: number) => fx.emit({ tex: 'fx_ring', x, y, life, scale: [0.08, size], alpha: [0.95, 0], color, additive: true, depth: 35 });
  if (kind === 'cannon' || kind === 'gun') {
    fx.muzzleFlash(x, y, angle, color, power);
    if (kind === 'gun') {
      fx.emit({ tex: 'fx_px', x: x - u * 9, y, vx: -80 * u, vy: -100, gravity: 540, life: 0.46,
        rotV: 19, scale: [1.4, 0.55], alpha: [1, 0], color: 0xffd479, depth: 33 });
      fx.streak(x, y, x + u * 26, y + v * 26, 0xfff5ba, 3, 0.09);
    } else {
      ring(0.95, 0.25);
      for (const side of [-1, 1]) fx.emit({ tex: 'fx_smoke', x, y, vx: -u * 32 - side * v * 75, vy: -v * 32 + side * u * 75 - 24,
        drag: 2, life: 0.65, color: 0xeacda6, scale: [0.22, 1.1], alpha: [0.65, 0] });
    }
    return;
  }
  if (kind === 'bow' || kind === 'throw') {
    // 弦がしなって戻る位置から、飛ぶ向きへ細い風を引く。
    for (const s of [-1, 1]) {
      fx.streak(x - u * 9, y - v * 9, x - s * v * 11, y + s * u * 11, 0xffedb2, 1.4, 0.12);
      fx.streak(x - s * v * 6, y + s * u * 6, x + 22 * u - s * v * 2, y + 22 * v + s * u * 2, 0xfffceb, 1.3, 0.18);
    }
    return;
  }
  ring(0.72, 0.36);
  fx.emit({ tex: 'fx_glow', x, y, life: 0.23, scale: [0.8, 0.1], alpha: [1, 0], color, additive: true });
  if (kind === 'thunder') {
    for (const s of [-1, 1]) fx.lightning(x - v * s * 14, y + u * s * 14, x + u * 24, y + v * 24, color);
    return;
  }
  // 六方向の氷晶と、集まって消える魔法陣。
  const ice = kind === 'ice';
  const point = (a: number) => ({ x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 16 });
  for (let i = 0; i < 6; i++) {
    const a = angle + i * Math.PI / 3;
    const p = point(a), q = ice ? { x, y } : point(a + Math.PI * 2 / 3);
    fx.streak(p.x, p.y, q.x, q.y, color, ice ? 2 : 1.2, 0.26);
    fx.emit({ tex: ice ? 'fx_px' : 'fx_spark', x: p.x, y: p.y, vx: (p.x - x) * (ice ? 4 : -3), vy: (p.y - y) * (ice ? 4 : -3),
      gravity: ice ? 130 : 0, rotV: 5, life: ice ? 0.45 : 0.32, scale: [1.1, 0.15], alpha: [1, 0], color: [0xffffff, color], additive: true });
  }
}

/** 直撃の輪。頭への一撃には斜めに交わる光を添える。 */
export function strikeFx(fx: Pick<Effects, 'emit' | 'streak'>, x: number, y: number, critical: boolean) {
  fx.emit({ tex: 'fx_ring', x, y, life: 0.24, scale: [0.08, critical ? 1.1 : 0.72], alpha: [1, 0], color: 0xffefbf, additive: true, depth: 59 });
  if (!critical) return;
  for (const side of [-1, 1]) {
    const span = side > 0 ? 30 : 19;
    fx.streak(x - span, y + span * side * 0.72, x + span, y - span * side * 0.72, 0xffefa4, 4, 0.2);
  }
}

/** 敵が消えた位置から光の粒が舞い上がる。 */
export function defeatFx(fx: Pick<Effects, 'emit' | 'intensity'>, x: number, y: number) {
  for (let i = 0; i < 22 * fx.intensity; i++) {
    fx.emit({ tex: i % 3 ? 'fx_px' : 'fx_spark', x: x + rand(-10, 10), y: y - rand(0, 24),
      vx: rand(-45, 45), vy: rand(-105, -34), gravity: 42, life: rand(0.5, 1), drag: 0.8, rotV: rand(-4, 4),
      scale: [rand(0.7, 1.5), 0.1], alpha: [1, 0], color: [0xfffbdb, 0xffbb42], additive: true, depth: 54 });
  }
}

/** 実際の軌跡が相手の中心線を横切ったときの、頭上（正）・足元（負）のずれ。 */
export function passGap(a: { x: number; y: number }, b: { x: number; y: number }, target: { x: number; y: number }, height: number): number | null {
  if (a.x === b.x) return null;
  const k = (target.x - a.x) / (b.x - a.x);
  if (k <= 0 || k > 1) return null;
  const y = a.y + (b.y - a.y) * k;
  if (y < target.y - height) return target.y - height - y;
  if (y > target.y) return target.y - y;
  return null;
}
