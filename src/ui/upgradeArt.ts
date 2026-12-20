import type Phaser from 'phaser';
import { FX_ATLAS } from '../rendering/sprites';
import { blend } from '../rendering/blend';
import { audio } from '../audio/audio';
import { haptic } from '../platform/haptics';
import { COLORS, textJP } from './widgets';

/** 育成・鍛冶の台座。飾りは静止画で、結果を出すときだけ動かす。 */
export function upgradeSeal(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, radius: number, color: number) {
  const halo = scene.add.image(x, y, FX_ATLAS, 'fx_glow').setTint(color).setAlpha(0.55).setBlendMode(blend.glow);
  halo.setDisplaySize(radius * 2.8, radius * 2.8);
  const g = scene.add.graphics().setPosition(x, y);
  g.lineStyle(2, color, 0.6).strokeCircle(0, 0, radius);
  g.lineStyle(1, color, 0.8).strokeCircle(0, 0, radius - 7);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    const px = Math.cos(a), py = Math.sin(a);
    const r = radius - (i % 3 === 0 ? 24 : 13);
    g.lineStyle(i % 3 ? 1.5 : 3, color, 0.6).lineBetween(px * r, py * r, px * radius, py * radius);
    if (i % 3 === 0) {
      const dx = px * radius, dy = py * radius;
      g.fillStyle(0xffe690).fillTriangle(dx - 5, dy, dx, dy - 8, dx + 5, dy).fillTriangle(dx - 5, dy, dx, dy + 8, dx + 5, dy);
    }
  }
  c.add([halo, g]);
}

/** 前の結果は画面と一緒に片付け、続けて押しても通知が重ならない。 */
export function upgradeFlash(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, label: string) {
  const pop = textJP(scene, x, y, label, 27, COLORS.yellow).setOrigin(0.5).setStroke('#230c24', 7).setName('upgrade-result');
  const ring = scene.add.circle(x, y, 65, 0xffc467, 0.13).setStrokeStyle(3, 0xffeb89, 0.95);
  c.add([ring, pop]);
  scene.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 450, ease: 'Cubic.out', onComplete: () => ring.destroy() });
  scene.tweens.add({ targets: pop, y: y - 38, alpha: 0, delay: 470, duration: 560, onComplete: () => pop.destroy() });
  haptic('success');
  audio.fx('levelup', 0.55);
}
