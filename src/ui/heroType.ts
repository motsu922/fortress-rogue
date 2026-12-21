import type Phaser from 'phaser';
import { HERO_TYPES, heroTypeOf, type HeroType } from '../data/heroTypes';
import type { TankId } from '../data/tanks';
import { HERO_TYPE_SHEET } from './heroTypeSymbols';

export const TYPE_COLOR: Record<HeroType, number> = {
  attack: 0xff9782, guard: 0x88cdff, support: 0x88efb4, special: 0xe1aeff,
};

/** 英雄の左上に紋章だけを重ねる。操作は元の札に通す。 */
export function heroTypeIcon(scene: Phaser.Scene, id: TankId, x: number, y: number, size: number, parent?: Phaser.GameObjects.Container) {
  const type = heroTypeOf(id);
  if (!type) return;
  const icon = scene.add.image(x, y, HERO_TYPE_SHEET, HERO_TYPES.indexOf(type))
    .setDisplaySize(size, size).setName('type-' + type);
  parent?.add(icon);
  return icon;
}
