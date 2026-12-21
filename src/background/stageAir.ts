import type Phaser from 'phaser';
import { WIND_MAX } from '../data/balance';
import { BG_ART } from '../data/backgroundArt';
import type { BackgroundThemeId } from '../data/stages';

type Air = 'leaves' | 'dust' | 'glow' | 'snow' | 'rain' | 'ash' | 'mist';

export function stageAir(theme: BackgroundThemeId): Air {
  const weather = BG_ART[theme]?.weather;
  if (weather) return weather;
  switch (theme) {
    case 'dayMeadow': case 'duskMeadow': case 'dayPeaks': return 'leaves';
    case 'desertRuins': case 'sunsetCanyon': case 'dayCanyon': case 'goldenSunset': return 'dust';
    default: return 'glow';
  }
}

const density: Record<Air, number> = { leaves: 24, dust: 38, glow: 33, snow: 80, rain: 94, ash: 58, mist: 26 };
const wrap = (x: number, span: number) => x - Math.floor(x / span) * span;

/** 戦場の遠景と足場の間。カメラの動きに少し遅れて流れ、足場を削ると穴の奥にも見える。
 * 同じ描画面を再利用し、粒ごとのタイマーや Tween は作らない。 */
export class StageAir {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly kind: Air;
  private readonly count: number;
  private time = 0;
  private drift = 0;

  constructor(scene: Phaser.Scene, private theme: BackgroundThemeId, rich: boolean, minimal: boolean) {
    this.g = scene.add.graphics().setDepth(6).setName('stage-air');
    this.kind = stageAir(theme);
    this.count = Math.round(density[this.kind] * (minimal ? 0.2 : rich ? 1 : 0.5));
  }

  draw(cam: Phaser.Cameras.Scene2D.Camera, dt: number, wind: number, focus: number, amount = 1) {
    const g = this.g;
    const w = cam.width, h = cam.height;
    const k = this.kind;
    const t = this.time += dt;
    const speed = wind / WIND_MAX * (k === 'rain' ? 370 : k === 'dust' ? 154 : 98);
    this.drift += speed * dt;
    if (!amount) {
      if (g.visible) g.clear().setVisible(false);
      return;
    }
    g.setVisible(true).clear().setPosition(cam.worldView.x, cam.worldView.y).setScale(1 / cam.zoom).setAlpha(1 - 0.72 * focus);
    // 二層の粒で視差をつける。風が変わっても、既に飛んでいる粒の位置は飛ばさない。
    const count = Math.ceil(this.count * amount);
    for (let i = 0; i < count; i++) {
      const near = i % 3 === 0;
      const z = near ? 1 : 0.65;
      const phase = i * 2.4 + t * (0.9 + (i % 5) * 0.13);
      const pulse = 0.5 + 0.5 * Math.sin(phase);
      const vx = this.drift * z - cam.midPoint.x * (near ? 0.55 : 0.23);
      const vy = -cam.midPoint.y * (near ? 0.4 : 0.17);
      const x = wrap(i * 0.754877666 * (w + 80) + vx, w + 80) - 40;
      const fall = k === 'rain' ? 970 : k === 'snow' ? 114 : k === 'leaves' ? 46 : k === 'ash' ? -83 : -14;
      const y = wrap(i * 0.569840291 * (h + 64) + vy + t * fall * z * (1 + i % 5 * 0.06), h + 64) - 32;
      if (k === 'rain') {
        const len = 23 * z;
        g.lineStyle(near ? 2 : 1, 0xd9f2ff, 0.49 * z).lineBetween(x, y, x + len * speed / (fall * (1 + i % 5 * 0.06)), y + len);
      } else if (k === 'snow') {
        const sx = x + Math.sin(phase) * 13;
        g.fillStyle(0xffffff, 0.87 * z).fillCircle(sx, y, 3 * z);
        if (near) g.fillStyle(0xd5f7ff, 0.17).fillCircle(sx, y, 6);
      } else if (k === 'leaves') {
        const dx = 9 * z * Math.cos(phase * 2), dy = 6 * z * Math.sin(phase * 2);
        const sx = x + Math.sin(phase) * 18;
        const tint = this.theme === 'duskMeadow' ? 0xffaa46 : i % 2 ? 0xc4e754 : 0x6fa435;
        g.fillStyle(tint, 0.92 * z).fillTriangle(sx - dx, y - dy, sx + dx, y + dy, sx - dy * 0.55, y + dx * 0.55);
        g.fillStyle(0xffef9b, 0.8 * z).fillTriangle(sx - dx, y - dy, sx + dx, y + dy, sx + dy * 0.3, y - dx * 0.3);
      } else if (k === 'dust') {
        const sy = y + 12 * Math.sin(phase);
        g.fillStyle(0xffe696, z * (0.28 + pulse * 0.55)).fillEllipse(x, sy, (4 + Math.abs(speed) / 11) * z, 3 * z, 6);
      } else {
        const color = k === 'ash' ? 0xff7338 : k === 'mist' || this.theme === 'monsterLair' ? 0x88ffc7 : 0xb2f9ff;
        const sx = x + 13 * Math.sin(phase);
        g.fillStyle(color, 0.18 * pulse * z).fillCircle(sx, y, z * (6 + pulse * 4));
        g.fillStyle(k === 'ash' ? 0xffdd69 : 0xf1ffff, 0.9 * pulse * z).fillRect(sx - 2 * z, y - 2 * z, 4 * z, 4 * z);
      }
    }
    if (k === 'mist' || k === 'dust') {
      const tint = k === 'mist' ? 0xc4ebdf : 0xffc077;
      for (let i = 0; i < Math.ceil(5 * amount); i++) {
        const x = wrap(i * 0.618034 * (w + 840) + this.drift * 0.52 - cam.midPoint.x * 0.26 + Math.sin(t * 0.23 + i) * 44, w + 840) - 420;
        const y = h * (0.42 + i * 0.109) + Math.sin(t * 0.4 + i) * 13;
        for (let j = 1; j <= 4; j++) g.fillStyle(tint, k === 'mist' ? 0.036 : 0.018).fillEllipse(x, y, 260 + j * 134, (14 + j * 17) * (k === 'mist' ? 1 : 0.54), 22);
      }
    }
  }
}
