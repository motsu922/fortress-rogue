import Phaser from 'phaser';
import { haptic } from '../platform/haptics';
import { blend } from '../rendering/blend';
import { FX_ATLAS } from '../rendering/sprites';
import { powerSaveMaxOn, settings } from './settings';
import { textJP, drawRibbon, GOLD } from './widgets';

function crest(scene: Phaser.Scene, key: string) {
  if (scene.textures.exists(key)) return scene.add.image(0, 0, key);
  const g = scene.add.graphics();
  drawRibbon(g, 0, 0, 600, 126, GOLD);
  return g;
}

function halo(scene: Phaser.Scene, color: number, width: number) {
  return scene.add.image(0, 0, FX_ATLAS, 'fx_glow').setTint(color).setDisplaySize(width, width).setBlendMode(blend.glow);
}

/** 中央で交わる二色の光と剣。戦闘を止める時間はHUD側の既存値のまま。 */
export function battleOpening(scene: Phaser.Scene, place: string, camera: Phaser.Cameras.Scene2D.Camera, duration: number) {
  const root = scene.add.container(640, 330).setDepth(140).setName('battle-opening');
  const shade = scene.add.graphics();
  shade.fillGradientStyle(0x090b25, 0x090b25, 0x090b25, 0x090b25, 0, 0, 0.7, 0.7).fillRect(-1280, -245, 2560, 245);
  shade.fillGradientStyle(0x090b25, 0x090b25, 0x090b25, 0x090b25, 0.7, 0.7, 0, 0).fillRect(-1280, 0, 2560, 245);
  root.add(shade);
  for (const dir of [-1, 1]) {
    const color = dir < 0 ? 0x52d6ff : 0xff6755;
    const ray = scene.add.container(900 * dir, dir * 58).setAngle(4);
    const shine = halo(scene, color, 360).setDisplaySize(410, 110);
    ray.add([shine, scene.add.rectangle(dir * 480, 0, 970, 6, color), scene.add.rectangle(dir * 480, 0, 970, 2, 0xfff8da)]);
    root.add(ray);
    scene.tweens.add({ targets: ray, x: 0, y: 0, duration: 305, ease: 'Quad.in' });
    scene.tweens.add({ targets: ray, alpha: 0, delay: 305, duration: 370 });
  }
  const art = crest(scene, 'banner_clash').setAlpha(0).setScale(0.18, 0.72);
  const title = textJP(scene, 0, -125, place, 28, 0xfff0c4).setOrigin(0.5).setStroke('#110925', 6);
  if (title.width > 710) title.setScale(710 / title.width);
  const go = textJP(scene, 0, -2, '戦闘開始', 62, 0xffeda2).setOrigin(0.5).setStroke('#260e20', 9).setShadow(0, 4, '#000000', 3, true, true).setAlpha(0).setScale(1.8);
  const flare = halo(scene, 0xffe99d, 780).setAlpha(0);
  root.add([flare, art, title, go]);
  scene.tweens.add({ targets: title, y: -139, alpha: { from: 0, to: 1 }, duration: 210 });
  scene.tweens.add({ targets: flare, alpha: 0.8, duration: 120, delay: 220, yoyo: true });
  scene.tweens.add({ targets: art, scale: 0.86, alpha: 1, duration: 270, delay: 266, ease: 'Back.out' });
  scene.tweens.add({ targets: go, scale: 1, alpha: 1, duration: 205, delay: 354, ease: 'Back.out', onComplete: () => {
    if (settings.shake) camera.shake(135, 0.005);
    haptic('medium');
  } });
  scene.tweens.add({ targets: root, scale: 1.12, alpha: 0, duration: 225, delay: duration - 200, ease: 'Quad.in', onComplete: () => root.destroy(true) });
}

/** 優勝のときだけ左右に花火。粒を個別に生成せず、同じ透明な絵を拡大して消す。 */
function firework(scene: Phaser.Scene, x: number, y: number, color: number, delay: number) {
  const g = scene.add.graphics().setPosition(x, y).setAlpha(0).setScale(0.08).setDepth(138).setBlendMode(blend.glow);
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, u = Math.cos(a), v = Math.sin(a);
    const r = i % 2 ? 136 : 194;
    g.lineStyle(4, color, 0.88).lineBetween(u * r * 0.45, v * r * 0.45, u * r, v * r + 16);
    g.fillStyle(0xfff3b0).fillCircle(u * r * 1.06, v * r * 1.06 + 20, 4);
  }
  scene.tweens.add({ targets: g, alpha: 1, duration: 115, delay });
  scene.tweens.add({ targets: g, scale: 1.14, duration: 840, delay, ease: 'Cubic.out' });
  scene.tweens.add({ targets: g, alpha: 0, y: y + 72, duration: 680, delay: delay + 220, onComplete: () => g.destroy() });
}

export function battleVictory(scene: Phaser.Scene, champion: boolean, conquest: boolean) {
  const root = scene.add.container(640, 222).setDepth(140).setName(champion ? 'melee-champion' : 'battle-victory');
  const rays = scene.add.graphics().setBlendMode(blend.glow);
  for (let i = 0; i < 26; i++) {
    const a = i * Math.PI / 13;
    rays.fillStyle(i % 2 ? 0xffe7a0 : 0xffb21a, 0.19).fillTriangle(0, 0, Math.cos(a) * 605, Math.sin(a) * 605, Math.cos(a + 0.08) * 605, Math.sin(a + 0.08) * 605);
  }
  const ribbon = crest(scene, 'banner_victory').setScale(0.08, 0.68);
  const title = textJP(scene, 0, -2, champion ? '優　勝' : '勝　利', champion ? 84 : 72, 0xfff1a9)
    .setOrigin(0.5).setStroke('#59102c', 10).setShadow(0, 5, '#140525', 4, true, true).setScale(2.4).setAlpha(0);
  root.add([rays, halo(scene, 0xffb938, 910).setAlpha(0.66), ribbon, title]);
  const size = champion ? 1.04 : 0.85;
  scene.tweens.add({ targets: rays, angle: 48, duration: 3400 });
  scene.tweens.add({ targets: ribbon, scale: size, duration: 460, ease: 'Back.out' });
  scene.tweens.add({ targets: title, alpha: 1, scale: 1, delay: 180, duration: 280, ease: 'Back.out' });
  const lite = settings.quality === 'low' || powerSaveMaxOn();
  if (champion) {
    const sub = textJP(scene, 0, 126, conquest ? '陣取り　4組中 1位' : '混戦　4組中 1位', 28, 0xfff2b0)
      .setStroke('#1a0820', 6).setOrigin(0.5).setAlpha(0);
    root.add(sub);
    scene.tweens.add({ targets: sub, alpha: 1, y: 108, duration: 270, delay: 420 });
    for (let i = 0; i < (lite ? 2 : 6); i++) {
      firework(scene, (i % 2 ? 1110 : 170) + 74 * Math.sin(i * 4), 160 + (i % 3) * 122, [0xffbf36, 0x87ddff, 0xff86b5][i % 3], 220 + i * 375);
    }
    haptic('medium');
  }
  const colors = [0xffc144, 0xffecb2, 0xff9058, 0xfffaf1, 0x85deff];
  for (let i = 0; i < (lite ? 24 : champion ? 78 : 54); i++) {
    const x = 640 + (Math.random() - 0.5) * 1660;
    const p = scene.add.rectangle(x, -30, 8, 15, colors[i % colors.length]).setDepth(139).setAngle(Math.random() * 360);
    scene.tweens.add({ targets: p, y: 760, x: x + (Math.random() - 0.5) * 320, angle: p.angle + 720, duration: 1700 + Math.random() * 1370, delay: 150 + Math.random() * 900, ease: 'Sine.in', onComplete: () => p.destroy() });
  }
}
