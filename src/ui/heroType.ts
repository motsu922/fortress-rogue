import type Phaser from 'phaser';
import { HERO_TYPES, HERO_TYPE_LABEL, heroTypeOf, type HeroType } from '../data/heroTypes';
import type { TankId } from '../data/tanks';
import { HERO_TYPE_SHEET } from './heroTypeSymbols';
import { textJP } from './widgets';

export const TYPE_COLOR: Record<HeroType, number> = {
  attack: 0xff9782, guard: 0x88cdff, support: 0x88efb4, special: 0xe1aeff,
};

function symbol(scene: Phaser.Scene, type: HeroType, x: number, y: number, size: number) {
  return scene.add.image(x, y, HERO_TYPE_SHEET, HERO_TYPES.indexOf(type))
    .setDisplaySize(size, size).setName('type-' + type);
}

/** 小さい札は絵だけ、詳細画面は色と形に加えてタイプ名を添える。 */
export function heroTypeIcon(scene: Phaser.Scene, id: TankId, x: number, y: number, size: number) {
  const type = heroTypeOf(id);
  return type && symbol(scene, type, x, y, size);
}

/** 左端 x・縦中央 y を基準に、横幅は高さの約2.6倍。タップは下の札に通す。 */
export function heroTypeBadge(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, id: TankId, x: number, y: number, h: number) {
  const type = heroTypeOf(id);
  if (!type) return;
  const w = Math.round(h * 2.6);
  const g = scene.add.graphics();
  g.fillStyle(0x100e24, 0.94).fillRoundedRect(x, y - h / 2, w, h, h / 2);
  g.lineStyle(1.5, TYPE_COLOR[type], 0.78).strokeRoundedRect(x, y - h / 2, w, h, h / 2);
  parent.add(g);
  parent.add(symbol(scene, type, x + h * 0.56, y, h));
  parent.add(textJP(scene, x + (w + h * 0.9) / 2, y, HERO_TYPE_LABEL[type],
    Math.round(h * 0.61), TYPE_COLOR[type]).setOrigin(0.5).setName('hero-type-' + id));
}
