import Phaser from 'phaser';
import { ARMORS, type ArmorKind } from '../data/foeArmor';
import { textJP } from './widgets';

/** 敵の守りの印。戦闘で敵の頭上に出る「甲・重・厚」の盾と同じ形（DECISIONS 721・752） */
export function armorMark(scene: Phaser.Scene, x: number, y: number, kind: ArmorKind, size: number): Phaser.GameObjects.Container {
  const { name, color } = ARMORS[kind], ink = parseInt(color.slice(1), 16), k = size / 28;
  const g = scene.add.graphics();
  const points = [[-13, -13], [13, -13], [13, 4], [0, 15], [-13, 4]].map(([px, py]) => new Phaser.Math.Vector2(px * k, py * k));
  g.fillStyle(0x1b2036, .95).fillPoints(points, true).lineStyle(2.5 * k, ink).strokePoints(points, true);
  return scene.add.container(x, y, [g, textJP(scene, 0, -2 * k, name[0], Math.round(17 * k), ink).setOrigin(.5)]);
}

/** ✓（使える仲間がいる） */
export function drawCheckMark(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  g.fillStyle(0x000000, .35).fillCircle(x + 1, y + 2, r).fillStyle(0x3faa4a, 1).fillCircle(x, y, r);
  g.lineStyle(Math.max(2.5, r * .32), 0xffffff, 1).beginPath();
  g.moveTo(x - r * .5, y + r * .02).lineTo(x - r * .12, y + r * .42).lineTo(x + r * .55, y - r * .38).strokePath();
}
