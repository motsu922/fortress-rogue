import type { LandscapeTheme } from './landscapeTheme';
import type Phaser from 'phaser';
import type { Terrain } from '../terrain/terrain';
import type { TankView } from './tankView';

export class LandscapeLight {
  private ground: Phaser.GameObjects.Graphics;
  private glow: Phaser.GameObjects.Graphics;
  day = true;
  private clock = 0;
  private drift = 0;
  private hits: { x: number; y: number; r: number; age: number }[] = [];
  constructor(
    scene: Phaser.Scene,
    private theme: LandscapeTheme,
  ) {
    this.ground = scene.add.graphics().setDepth(13);
    this.glow = scene.add.graphics().setDepth(14).setBlendMode('ADD');
  }
  impact(x: number, y: number, r: number) {
    if (r <= 0) return;
    if (this.hits.length >= 5) this.hits.shift();
    this.hits.push({ x, y, r: Math.min(75, r), age: 0 });
  }
  draw(t: Terrain, views: TankView[], dt: number, wind: number, focus: number, air: number) {
    const g = this.ground.clear(),
      light = this.glow.clear();
    this.clock += dt;
    this.drift += dt * (4 + wind * 3);
    for (const { body: b } of views) {
      if (!b.visible || !b.alpha || b.y < 0) continue;
      const y = t.firstSolidBelow(b.x, b.y - 4);
      if (y < 0 || y - b.y > 80) continue;
      const k = b.alpha * (1 - Math.max(0, y - b.y) / 80);
      const w = Math.min(40, b.displayWidth * 0.55);
      g.fillStyle(0x25213a, 0.28 * k).fillEllipse(b.x + 3, y + 1, w, 6);
      g.fillStyle(0x201827, 0.42 * k).fillEllipse(b.x, y, w * 0.6, 3);
    }
    if (this.day) {
      const night = this.theme === 'twilightHighland';
      const tint = night
        ? 0x88ebff
        : this.theme === 'skyRuins'
          ? 0xf0fbff
          : this.theme === 'sunsetCanyon'
            ? 0xffac54
            : 0xffe99c;
      const strength = 1 - 0.85 * focus;
      for (let i = 0; i < Math.ceil(54 * air); i++) {
        const x = (((i * 173.7 + this.drift) % t.width) + t.width) % t.width;
        const y = 295 + Math.sin(i * 25.73) * 93 + 8 * Math.cos(this.clock + i);
        light
          .fillStyle(tint, strength * (0.3 + 0.26 * Math.sin(i + this.clock * 2)))
          .fillCircle(x, y, i % 3 === 0 ? 1.25 : 0.75);
      }
      if (!night)
        for (let i = 0; i < 4; i++) {
          const x = i * 310 + 25 + 8 * Math.sin(this.clock * 0.4 + i);
          light.fillGradientStyle(tint, tint, tint, tint, 0.07 * strength, 0.07 * strength, 0, 0);
          light.fillTriangle(x, 170, x + 82, 170, x + 168, 426);
        }
    }
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i],
        p = (h.age += dt) / 0.65;
      if (p >= 1) {
        this.hits.splice(i, 1);
        continue;
      }
      const { x, y, r } = h;
      if (p < 0.5)
        for (let j = 1; j <= 5; j++)
          light.fillStyle(0xff9e38, (0.5 - p) * 0.33).fillCircle(x, y, r * (1 + j * 0.26 + p));
      for (let j = 0; j < (air > 0.75 ? 18 : 9); j++) {
        const a = j * 2.4,
          u = x + r * Math.cos(a) * (1 + p * 1.6),
          v = y + r * p * (4 * p - 3 - Math.sin(a) * 1.7);
        g.fillStyle(j % 3 ? 0x74412f : this.theme === 'dayMeadow' ? 0xaac630 : 0xc2977e, 1 - p * p).fillRect(
          u,
          v,
          2 + (j % 3),
          2,
        );
        if (p < 0.6) light.fillStyle(0xffc953, 0.6 - p).fillCircle(u, v - 1, 1.5);
      }
    }
  }
}
