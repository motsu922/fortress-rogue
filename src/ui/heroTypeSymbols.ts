import Phaser from 'phaser';
import { roleSheet } from '../rendering/roleSheet';
import { HERO_TYPES } from '../data/heroTypes';

export const HERO_TYPE_SHEET = 'hero-types';

/** 金縁の紋章を起動時に一度だけ描き、全画面で同じ4コマを使う。 */
export function registerHeroTypeSymbols(scene: Phaser.Scene) {
  if (scene.textures.exists(HERO_TYPE_SHEET)) return;
  const size = 96;
  const canvas = roleSheet();
  const atlas = scene.textures.addCanvas(HERO_TYPE_SHEET, canvas)!;
  HERO_TYPES.forEach((_, i) => atlas.add(i, 0, i * size, 0, size, size));
  atlas.setFilter(Phaser.Textures.FilterMode.LINEAR);
}
