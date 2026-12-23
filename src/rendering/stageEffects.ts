import type { SceneryTheme } from '../background/pixelScenery';
import Phaser from 'phaser';
import type { Battle } from '../core/battle';
import type { TankView } from './tankView';
import { Material } from '../terrain/terrain';
import { blend } from './blend';
import { FX_ATLAS } from './sprites';

type Burst = {
  x: number;
  y: number;
  r: number;
  age: number;
  kind: 'step' | 'land' | 'blast' | 'launch';
  direction: number;
  color: number;
};

// 物理判定は変えず、接地・発射・地形破壊の発生位置にだけ動きを足す。
export class StageEffects {
  private ground: Phaser.GameObjects.Graphics;
  private dust: Phaser.GameObjects.Graphics;
  private lights: Phaser.GameObjects.Image[] = [];
  private reflections: Phaser.GameObjects.Image[] = [];
  private tracks = new Map<number, { x: number; air: boolean }>();
  private bursts: Burst[] = [];
  private clock = 0;
  private used = 0;
  constructor(
    private scene: Phaser.Scene,
    private theme: SceneryTheme,
    readonly stage: string,
  ) {
    this.ground = scene.add.graphics().setDepth(12);
    this.dust = scene.add.graphics().setDepth(18);
  }
  private emit(kind: Burst['kind'], x: number, y: number, r: number, direction = 0, color = 0xff983c) {
    if (this.bursts.length >= 16) this.bursts.shift();
    this.bursts.push({ kind, x, y, r, age: 0, direction, color });
  }
  launch(x: number, y: number, direction: number, force: number, color: number) {
    this.emit('launch', x, y, force * 30, direction, color);
  }
  blast(x: number, y: number, r: number) {
    if (r > 0) this.emit('blast', x, y, Math.min(68, r));
  }
  private glow(x: number, y: number, w: number, h: number, color: number, alpha: number, depth = 15) {
    if (this.used >= (depth === 21 ? 16 : 10) || alpha < 0.01) return;
    const light = (this.lights[this.used] ??= this.scene.add.image(0, 0, FX_ATLAS, 'fx_glow').setBlendMode(blend.glow));
    this.used++;
    light.setPosition(x, y).setDepth(depth).setDisplaySize(w, h).setTint(color).setAlpha(alpha).setVisible(true);
  }
  draw(b: Battle, views: TankView[], dt: number, focus: number, day: boolean, amount: number) {
    this.clock += dt;
    const g = this.ground.clear(),
      d = this.dust.clear(),
      t = b.terrain;
    this.used = 0;
    for (const rim of this.reflections) rim?.setVisible(false);
    if (amount <= 0) {
      for (const l of this.lights) l.setVisible(false);
      this.bursts.length = 0;
      this.tracks.clear();
      return;
    }
    const zones = b.zones.filter((z) => z.kind === 'fire' || z.kind === 'ice' || z.kind === 'frost');
    for (const z of zones)
      this.glow(
        z.x,
        z.y,
        z.radius * 2.6,
        58,
        z.kind === 'fire' ? 0xff6622 : 0x5bdfff,
        0.5 + 0.08 * Math.sin(this.clock * 6),
      );
    for (let i = 0; i < views.length; i++) {
      const unit = b.tanks[i],
        body = views[i].body;
      if (!unit.alive || unit.dormant || !body.visible || !body.alpha) {
        this.tracks.delete(i);
        continue;
      }
      const { x, y } = unit;
      const floor = t.firstSolidBelow(x, y - 3);
      if (floor >= 0 && floor - y < 80) {
        const k = body.alpha * (1 - Math.max(0, floor - y) / 80);
        const w = Math.min(33, body.displayWidth * 0.53);
        g.fillStyle(0x26152a, k * 0.35).fillEllipse(x + 3, floor + 1, w, 6);
        g.fillStyle(0x1f1426, k * 0.46).fillEllipse(x, floor, w * 0.65, 3);
      }
      const prev = this.tracks.get(i);
      if (!prev) this.tracks.set(i, { x, air: !unit.grounded });
      else {
        if (unit.grounded && (prev.air || Math.abs(x - prev.x) > 9)) {
          if (prev.air || views[i].moving)
            this.emit(prev.air ? 'land' : 'step', x, y, prev.air ? 17 : 8, Math.sign(prev.x - x));
          prev.x = x;
        }
        prev.air = !unit.grounded;
      }
      for (const z of zones) {
        if (Math.hypot(z.x - x, z.y - y) > z.radius + 10) continue;
        const rim = (this.reflections[i] ??= this.scene.add.image(0, 0, body.texture.key).setDepth(19.1));
        rim
          .setTexture(body.texture.key, body.frame.name)
          .setFlipX(body.flipX)
          .setOrigin(body.originX, body.originY)
          .setPosition(body.x + Math.sign(z.x - x), body.y + 1)
          .setRotation(body.rotation)
          .setScale(body.scaleX * 1.05, body.scaleY * 1.04)
          .setTint(z.kind === 'fire' ? 0xff9d48 : 0x80efff)
          .setTintMode(Phaser.TintModes.FILL)
          .setAlpha(0.68 * body.alpha)
          .setVisible(true);
        break;
      }
    }
    // 草先を揺らす。爆発後の穴には草を描かない。
    const strength = 1 - focus * 0.85;
    const moon = this.theme === 'twilightHighland',
      dusk = this.theme === 'sunsetCanyon',
      sky = this.theme === 'skyRuins';
    const light = moon ? 0x83baff : dusk ? 0xff9a39 : sky ? 0xcafaff : 0xffdb67;
    const plant = moon ? 0x7378cc : dusk ? 0xcb813e : sky ? 0x73bd85 : 0x94bd32;
    for (let x = 18; x < t.width; x += amount < 0.5 ? 19 : 11) {
      const y = t.firstSolidBelow(x, this.theme === 'dayMeadow' ? Math.floor(t.height * 0.55) : 0);
      if (y < 0 || t.get(x, y) !== Material.Grass) continue;
      let swing = Math.sin(x * 0.071 + this.clock * 2.3) * 1.5 + Math.sign(b.wind);
      for (const hit of this.bursts) {
        if (hit.kind === 'launch' || hit.age > 0.48) continue;
        const dx = x - hit.x;
        const distance = hit.kind === 'blast' ? hit.r * 2.4 : 17;
        if (Math.abs(y - hit.y) < 30 && Math.abs(dx) < distance) swing += Math.sign(dx) * 6 * (1 - hit.age / 0.48);
      }
      g.fillStyle(plant, 0.9).fillTriangle(x - 2, y, x + 1, y, x + Math.round(swing), y - 6 - (x % 5));
      if ((moon || dusk) && x % 5 === 0) {
        g.fillStyle(light, 0.9).fillTriangle(x - 2, y, x + 2, y, x + (moon ? 1 : Math.round(swing)), y - 6 - (x % 5));
      } else if (!moon && !dusk && (x % 9 === 0 || x % 17 === 0)) {
        const tip = x + Math.round(swing * 0.7);
        g.lineStyle(1, 0x47762e).lineBetween(x, y, tip, y - 8);
        g.fillStyle(x % 3 === 0 ? 0xffefd3 : 0xffada3)
          .fillRect(tip - 2, y - 9, 5, 2)
          .fillRect(tip - 1, y - 10, 3, 4);
        g.fillStyle(0xffbd36).fillRect(tip, y - 9, 1, 2);
      }
      if (day && x % 13 === 0)
        this.glow(x, y, 72, 22, light, strength * (0.14 + 0.09 * Math.sin(x * 0.24 + this.clock)));
    }
    if (day) {
      for (let i = 0; i < 3; i++) {
        const x = 130 + i * 330 + 16 * Math.sin(this.clock * 0.47 + i);
        const floor = t.firstSolidBelow(x, 0);
        if (floor < 0) continue;
        this.glow(x, floor - 25, 260, 128, light, 0.16 * strength);
        if (moon) continue;
        g.fillGradientStyle(light, light, light, light, 0.065 * strength, 0.05 * strength, 0, 0);
        g.fillTriangle(x - 200, floor - 328, x - 118, floor - 328, x + 34, floor + 12);
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const h = this.bursts[i],
        blast = h.kind === 'blast',
        shot = h.kind === 'launch';
      h.age += dt;
      const p = h.age / (blast ? 1.4 : shot ? 0.26 : 0.43);
      if (p >= 1) {
        this.bursts.splice(i, 1);
        continue;
      }
      const { x, y, r } = h;
      if (shot) {
        this.glow(x, y, r * 2.6, r * 2.6, h.color, 0.64 * (1 - p), 21);
        for (let j = -1; j <= 1; j++) {
          const a = h.direction + j * 0.33;
          d.fillStyle(0xffecac, 1 - p).fillRect(x + Math.cos(a) * r * p, y + Math.sin(a) * r * p, 3, 1.5);
        }
        continue;
      }
      if (blast) {
        this.glow(x, y, r * 4.8, r * 3.4, h.color, 0.82 * (1 - p * 2.5), 21);
        for (let j = 0; j < 5; j++) {
          const u = x + r * Math.sin(j * 4) * 0.95;
          const v = t.firstSolidBelow(u, y - r * 0.5);
          if (v < 0 || v - y > r * 1.3) continue;
          d.fillStyle(moon ? 0x766590 : sky ? 0xaabdd3 : 0x755d55, 0.24 * (1 - p)).fillCircle(
            u + p * b.wind * 5,
            v - 32 * p - 5 * j,
            4 + 7 * p,
          );
          d.fillStyle(j % 2 ? 0xffb133 : 0xff6030, 1 - p).fillRect(u, v - 1, 3, 2);
          d.fillStyle(0xffca61, 1 - p).fillRect(u + p * b.wind * 5, v - 38 * p, 1.5, 2);
        }
      }
      const q = p * (blast ? 2.3 : 1);
      if (q >= 1) continue;
      const count = blast ? Math.ceil(20 * amount) : h.kind === 'land' ? 8 : 4;
      for (let j = 0; j < count; j++) {
        const dir = h.kind === 'step' ? h.direction : Math.cos(j * 2.4);
        const u = x + dir * r * (q * (1.3 + 0.5 * Math.sin(j)) + (blast ? 0.75 : 0));
        const v = y - r * q * (1 - q) * (3 + Math.sin(j) * 1.4);
        if (t.get(u, v)) continue;
        const leaf = j % 3 !== 0;
        d.fillStyle(leaf ? (j % 2 ? plant : moon ? 0xa2ceff : dusk ? 0xf9ba59 : 0x528832) : 0x966544, 1 - q * q);
        if (leaf) d.fillTriangle(u, v, u + 4, v + Math.sin(q * 10 + j) * 3, u + 1, v + 2);
        else d.fillRect(u, v, 2, 2);
      }
    }
    for (let i = this.used; i < this.lights.length; i++) this.lights[i].setVisible(false);
  }
}
