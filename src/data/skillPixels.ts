// tools/art/skill_pixels.py が書き出す。手で直さない。
import type { Film } from './skillFilms';

/** 大技に重ねるドット絵の連番。w×h のコマを横8列で並べた1枚。ox/oy は中心の位置（0〜1）。 */
export interface PixelSheet { w: number; h: number; frames: number; ms: number; scale: number; ox: number; oy: number }

export const SKILL_BURSTS: Partial<Record<Film, PixelSheet>> = {
  drake: {w: 96, h: 96, frames: 13, ms: 689, scale: 3, ox: 0.5, oy: 0.5},
  wolf: {w: 144, h: 72, frames: 31, ms: 3441, scale: 3, ox: 0.5, oy: 0.7778},
  abyss: {w: 232, h: 212, frames: 31, ms: 3100, scale: 2, ox: 0.5, oy: 0.5},
  curtain: {w: 168, h: 128, frames: 30, ms: 3750, scale: 3, ox: 0.5, oy: 0.5},
  lyre: {w: 160, h: 120, frames: 30, ms: 3000, scale: 3, ox: 0.5, oy: 0.5},
  banner: {w: 216, h: 204, frames: 30, ms: 3330, scale: 2, ox: 0.5, oy: 0.9118},
  spear: {w: 96, h: 128, frames: 8, ms: 568, scale: 3, ox: 0.5, oy: 0.8594},
  skull: {w: 232, h: 212, frames: 31, ms: 3100, scale: 2, ox: 0.5, oy: 0.5},
  phoenix: {w: 224, h: 216, frames: 32, ms: 3200, scale: 2, ox: 0.5, oy: 0.7963},
  stars: {w: 168, h: 128, frames: 30, ms: 3750, scale: 3, ox: 0.5, oy: 0.5},
  tome: {w: 200, h: 120, frames: 31, ms: 1550, scale: 3, ox: 0.5, oy: 0.55},
  wings: {w: 216, h: 204, frames: 30, ms: 3330, scale: 2, ox: 0.5, oy: 0.9118},
  flower: {w: 168, h: 128, frames: 30, ms: 3750, scale: 3, ox: 0.5, oy: 0.5},
  night: {w: 96, h: 96, frames: 13, ms: 689, scale: 3, ox: 0.5, oy: 0.5},
  prism: {w: 64, h: 64, frames: 5, ms: 315, scale: 3, ox: 0.5, oy: 0.5},
  flare: {w: 64, h: 64, frames: 5, ms: 315, scale: 3, ox: 0.5, oy: 0.5},
};

/** 溜めの魔法陣（輪の回転を繰り返す）。SSR の大技だけ。 */
export const SKILL_SIGILS: Partial<Record<Film, PixelSheet>> = {
  drake: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  wolf: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  abyss: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  curtain: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  lyre: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  banner: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  spear: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  skull: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  phoenix: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  stars: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  tome: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
  wings: {w: 128, h: 128, frames: 12, ms: 996, scale: 2, ox: 0.5, oy: 0.5},
};
