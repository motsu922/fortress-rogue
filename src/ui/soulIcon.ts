import type Phaser from 'phaser';

/** 英雄の魂。金の縁の中で光る水色の結晶。装備用の輝石とは色と形を分ける。 */
export function soulIcon(scene: Phaser.Scene, x: number, y: number, size: number) {
  const g = scene.add.graphics().setPosition(x, y).setScale(size / 40);
  g.fillStyle(0x100f28, 0.9).fillCircle(0, 0, 18);
  g.lineStyle(2, 0xffcf70).strokeCircle(0, 0, 16);
  g.lineStyle(1.5, 0x5feaff).strokeCircle(0, 0, 12);
  g.fillStyle(0x8457ff).fillTriangle(-11, 2, 0, -20, 11, 2).fillTriangle(-11, 2, 11, 2, 0, 19);
  g.fillStyle(0x25dffc).fillTriangle(-11, 2, 0, -20, 0, 14);
  g.fillStyle(0x4977ea).fillTriangle(0, -20, 11, 2, 0, 14);
  g.fillStyle(0xdcffff).fillTriangle(-6, 2, 0, -11, 6, 2).fillTriangle(-6, 2, 6, 2, 0, 10);
  g.fillStyle(0xffffff).fillTriangle(-12, 0, 0, -2, 13, 0).fillTriangle(-12, 0, 0, 2, 13, 0);
  return g;
}
