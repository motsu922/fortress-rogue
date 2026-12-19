import Phaser from 'phaser';
import { blend } from '../rendering/blend';
import { FX_ATLAS } from '../rendering/sprites';

interface Particle {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  max: number;
  gravity: number;
  drag: number;
  s0: number;
  s1: number;
  a0: number;
  a1: number;
  rotV: number;
  stretch: boolean;
  c0: number;
  c1: number;
}

export interface EmitOptions {
  tex: string;
  /** 描いた粒の絵を使うとき（DECISIONS 475）：その絵の名前とコマ。無ければ tex（エフェクトのまとめ絵のコマ） */
  atlas?: string;
  frame?: number | string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  life: number;
  gravity?: number;
  drag?: number;
  scale?: [number, number];
  alpha?: [number, number];
  color?: number | [number, number];
  additive?: boolean;
  rot?: number;
  rotV?: number;
  stretch?: boolean;
  depth?: number;
}

function lerpColor(a: number, b: number, t: number): number {
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * 視覚効果（パーティクル・発光・衝撃波）。8bit制約なしの滑らかな演出。
 * ロジックには一切影響しないため Math.random を使用してよい。
 */
export class Effects {
  private scene: Phaser.Scene;
  private pool: Phaser.GameObjects.Image[] = [];
  private live: Particle[] = [];
  private limit: number;
  intensity = 1;
  /** 発光する弾道（線分を短時間残す） */
  private streaks: { x0: number; y0: number; x1: number; y1: number; color: number; w: number; life: number; max: number }[] = [];
  private streakG: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, limit = 900) {
    this.scene = scene;
    this.limit = limit;
    this.streakG = scene.add.graphics().setDepth(58).setBlendMode(blend.glow);
  }

  streak(x0: number, y0: number, x1: number, y1: number, color: number, w = 2, life = 0.28) {
    this.streaks.push({ x0, y0, x1, y1, color, w, life: 0, max: life });
  }

  private drawStreaks(dt: number) {
    const g = this.streakG;
    g.clear();
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i];
      s.life += dt;
      const k = 1 - s.life / s.max;
      if (k <= 0) {
        this.streaks.splice(i, 1);
        continue;
      }
      g.lineStyle(s.w * 2.5 * k + 1, s.color, 0.25 * k);
      g.lineBetween(s.x0, s.y0, s.x1, s.y1);
      g.lineStyle(Math.max(1, s.w * k), 0xffffff, 0.8 * k);
      g.lineBetween(s.x0, s.y0, s.x1, s.y1);
    }
  }

  /** 稲妻（ジグザグの発光線） */
  lightning(x0: number, y0: number, x1: number, y1: number, color: number) {
    const g = this.scene.add.graphics().setDepth(72).setBlendMode(blend.glow);
    const draw = () => {
      g.clear();
      const pts: [number, number][] = [[x0, y0]];
      const n = 9;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        pts.push([x0 + (x1 - x0) * t + rand(-7, 7), y0 + (y1 - y0) * t + rand(-7, 7)]);
      }
      pts.push([x1, y1]);
      for (const [w, a, c] of [[6, 0.25, color], [3, 0.6, color], [1, 1, 0xffffff]] as const) {
        g.lineStyle(w, c, a);
        g.beginPath();
        g.moveTo(pts[0][0], pts[0][1]);
        for (const [x, y] of pts) g.lineTo(x, y);
        g.strokePath();
      }
    };
    draw();
    let k = 0;
    const timer = this.scene.time.addEvent({ delay: 45, repeat: 6, callback: () => (++k % 2 ? draw() : undefined) });
    this.scene.tweens.add({ targets: g, alpha: 0, delay: 200, duration: 260, onComplete: () => { timer.remove(); g.destroy(); } });
    this.emit({ tex: 'fx_glow', x: x1, y: y1, life: 0.4, scale: [0.6, 2.2], alpha: [1, 0], color, additive: true, depth: 73 });
    for (let i = 0; i < 16; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(80, 220);
      this.emit({ tex: 'fx_spark', x: x1, y: y1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.45), drag: 3, scale: [0.6, 0.2], alpha: [1, 0], color: [0xffffff, color], additive: true, stretch: true, depth: 73 });
    }
  }

  /** 跳弾の火花 */
  bounce(x: number, y: number, color: number) {
    this.emit({ tex: 'fx_ring', x, y, life: 0.3, scale: [0.05, 0.4], alpha: [1, 0], color, additive: true });
    for (let i = 0; i < 18; i++) {
      const a = rand(-Math.PI, 0);
      const sp = rand(90, 260);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.5), drag: 2, gravity: 300, scale: [0.6, 0.2], alpha: [1, 0], color: [0xffffff, color], additive: true, stretch: true });
    }
  }

  get count() {
    return this.live.length;
  }

  emit(o: EmitOptions): void {
    if (this.live.length >= this.limit) return;
    const key = o.atlas ?? FX_ATLAS;
    const frame = o.atlas ? (o.frame ?? 0) : o.tex;
    const img = this.pool.pop() ?? this.scene.add.image(0, 0, key, frame);
    img.setTexture(key, frame).setPosition(o.x, o.y).setVisible(true).setActive(true);
    const bm = o.additive ? blend.glow : Phaser.BlendModes.NORMAL;
    if (img.blendMode !== bm) img.setBlendMode(bm);
    // 奥行きを付け直すと、画面の部品ぜんぶの並べ替えが走る（火花1粒ごと）。同じ値なら付け直さない（DECISIONS 445）
    const d = o.depth ?? (o.additive ? 60 : 50);
    if (img.depth !== d) img.setDepth(d);
    img.setRotation(o.rot ?? 0);
    const [c0, c1] = Array.isArray(o.color) ? o.color : [o.color ?? 0xffffff, o.color ?? 0xffffff];
    img.setTint(c0);
    const s = o.scale ?? [1, 1];
    const a = o.alpha ?? [1, 0];
    img.setScale(s[0]).setAlpha(a[0]);
    this.live.push({
      img,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      life: 0,
      max: o.life,
      gravity: o.gravity ?? 0,
      drag: o.drag ?? 0,
      s0: s[0],
      s1: s[1],
      a0: a[0],
      a1: a[1],
      rotV: o.rotV ?? 0,
      stretch: o.stretch ?? false,
      c0,
      c1,
    });
  }

  update(dtSec: number): void {
    this.drawStreaks(dtSec);
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.life += dtSec;
      const t = p.life / p.max;
      if (t >= 1) {
        p.img.setVisible(false).setActive(false);
        this.pool.push(p.img);
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
        continue;
      }
      const damp = Math.exp(-p.drag * dtSec);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dtSec;
      p.img.x += p.vx * dtSec;
      p.img.y += p.vy * dtSec;
      const sc = p.s0 + (p.s1 - p.s0) * t;
      if (p.stretch) {
        p.img.setRotation(Math.atan2(p.vy, p.vx));
        const sp = Math.hypot(p.vx, p.vy);
        p.img.setScale(sc * Math.min(3, 0.4 + sp / 120), sc);
      } else {
        p.img.setScale(sc);
        p.img.rotation += p.rotV * dtSec;
      }
      p.img.setAlpha(p.a0 + (p.a1 - p.a0) * t);
      if (p.c0 !== p.c1) p.img.setTint(lerpColor(p.c0, p.c1, t));
    }
  }

  clear(): void {
    for (const p of this.live) p.img.setVisible(false);
    this.pool.push(...this.live.map((p) => p.img));
    this.live = [];
  }

  // ---------- 合成エフェクト ----------

  muzzleFlash(x: number, y: number, angleRad: number, color: number, power: number) {
    const k = this.intensity;
    const dx = Math.cos(angleRad);
    const dy = Math.sin(angleRad);
    this.emit({ tex: 'fx_glow', x, y, life: 0.18, scale: [0.5, 1.4 + power * 0.006], alpha: [1, 0], color: 0xfff1c0, additive: true });
    this.emit({ tex: 'fx_glow', x: x + dx * 6, y: y + dy * 6, life: 0.12, scale: [0.6, 0.2], alpha: [1, 0], color, additive: true });
    for (let i = 0; i < 12 * k; i++) {
      const a = angleRad + rand(-0.35, 0.35);
      const sp = rand(80, 260);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.1, 0.28), drag: 4, scale: [0.5, 0.2], alpha: [1, 0], color: [0xffffff, color], additive: true, stretch: true });
    }
    for (let i = 0; i < 6 * k; i++) {
      const a = angleRad + rand(-0.8, 0.8);
      const sp = rand(15, 60);
      this.emit({ tex: 'fx_smoke', x: x + dx * 3, y: y + dy * 3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10, life: rand(0.6, 1.1), drag: 2.5, scale: [0.25, 0.8], alpha: [0.55, 0], color: [0xd8d0c8, 0x6a6470], rotV: rand(-1, 1) });
    }
  }

  trail(x: number, y: number, vx: number, vy: number, color: number, trailColor: number, small: boolean) {
    const k = this.intensity;
    this.emit({ tex: 'fx_glow', x, y, life: 0.16, scale: [small ? 0.35 : 0.5, 0.1], alpha: [0.8, 0], color: trailColor, additive: true });
    if (Math.random() < 0.55 * k) {
      this.emit({ tex: 'fx_smoke', x: x - vx * 0.01, y: y - vy * 0.01, vx: rand(-6, 6), vy: rand(-10, -2), life: rand(0.7, 1.3), drag: 1, scale: [small ? 0.12 : 0.18, small ? 0.4 : 0.6], alpha: [0.45, 0], color: [0xc8c0d0, 0x55505e], rotV: rand(-1, 1) });
    }
    if (Math.random() < 0.25 * k) {
      this.emit({ tex: 'fx_px', x, y, vx: rand(-20, 20) - vx * 0.05, vy: rand(-20, 20) - vy * 0.05, life: 0.3, scale: [0.6, 0.3], alpha: [1, 0], color, additive: true });
    }
  }

  /** sprite=true：画像素材の着弾エフェクトを重ねて再生するとき。大きな光・火球・煙は描かず、短い閃光・火花・破片だけにする */
  explosion(x: number, y: number, radius: number, color: number, debrisColors: number[], debrisCount: number, sprite = false) {
    const k = this.intensity;
    const R = radius;
    if (sprite) {
      this.emit({ tex: 'fx_core', x, y, life: 0.12, scale: [R / 30, R / 16], alpha: [0.7, 0], color: 0xffffff, additive: true, depth: 71 });
      for (let i = 0; i < 14 * k; i++) {
        const a = rand(-Math.PI, 0.2);
        const sp = rand(120, 340);
        this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.6), drag: 1.8, gravity: 300, scale: [0.5, 0.2], alpha: [1, 0.2], color: [0xffffff, color], additive: true, stretch: true });
      }
      const n = Math.min(60, Math.round((8 + debrisCount * 0.05) * k));
      for (let i = 0; i < n && debrisColors.length > 0; i++) {
        const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
        const sp = rand(60, 240);
        this.emit({ tex: 'fx_px', x: x + rand(-R / 2, R / 2), y: y + rand(-R / 3, R / 3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.7, 1.3), drag: 0.6, gravity: 420, scale: [rand(0.5, 1.2), 0.5], alpha: [1, 0.8], color: debrisColors[i % debrisColors.length], rotV: rand(-8, 8), depth: 55 });
      }
      return;
    }
    // 閃光（白熱した芯＋二重の光）
    this.emit({ tex: 'fx_core', x, y, life: 0.24, scale: [R / 22, R / 10], alpha: [1, 0], color: 0xffffff, additive: true, depth: 71 });
    this.emit({ tex: 'fx_glow', x, y, life: 0.32, scale: [R / 14, R / 6], alpha: [1, 0], color: 0xffffff, additive: true, depth: 70 });
    this.emit({ tex: 'fx_glow', x, y, life: 0.45, scale: [R / 10, R / 5], alpha: [0.9, 0], color: [0xfff0c0, 0xff9040], additive: true, depth: 70 });
    this.emit({ tex: 'fx_glow', x, y, life: 0.6, scale: [R / 10, R / 5], alpha: [0.85, 0], color: [color, 0xff3010], additive: true, depth: 69 });
    // 衝撃波リング
    this.emit({ tex: 'fx_ring', x, y, life: 0.42, scale: [0.05, R / 26], alpha: [0.9, 0], color: 0xfff0d0, additive: true, depth: 71 });
    this.emit({ tex: 'fx_ring', x, y, life: 0.6, scale: [0.05, R / 18], alpha: [0.5, 0], color, additive: true, depth: 71 });
    // 火球
    for (let i = 0; i < 18 * k; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(10, R * 3.2);
      this.emit({ tex: 'fx_glow', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rand(0.3, 0.7), drag: 4, gravity: -30, scale: [R / 40, R / 90], alpha: [1, 0], color: [0xffe080, 0xff2a00], additive: true });
    }
    // 火花
    for (let i = 0; i < 26 * k; i++) {
      const a = rand(-Math.PI, 0.2);
      const sp = rand(120, 380);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.3, 0.8), drag: 1.8, gravity: 300, scale: [0.6, 0.25], alpha: [1, 0.2], color: [0xffffff, 0xffa030], additive: true, stretch: true });
    }
    // 地形破片
    const n = Math.min(70, Math.round((10 + debrisCount * 0.06) * k));
    for (let i = 0; i < n && debrisColors.length > 0; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const sp = rand(60, 260);
      this.emit({ tex: 'fx_px', x: x + rand(-R / 2, R / 2), y: y + rand(-R / 3, R / 3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.7, 1.4), drag: 0.6, gravity: 420, scale: [rand(0.5, 1.2), 0.5], alpha: [1, 0.8], color: debrisColors[i % debrisColors.length], rotV: rand(-8, 8), depth: 55 });
    }
    // 煙
    for (let i = 0; i < 10 * k; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(10, 50);
      this.emit({ tex: 'fx_smoke', x: x + rand(-R / 2, R / 2), y: y + rand(-R / 2, R / 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 22, life: rand(1.0, 2.0), drag: 1.4, gravity: -14, scale: [R / 70, R / 26], alpha: [0.45, 0], color: [0x9a8e94, 0x4a4450], rotV: rand(-0.6, 0.6), depth: 52 });
    }
  }

  /**
   * 大爆発の追加演出：地面を這う衝撃の土煙・二次爆発・燃え残る炎・火の粉・立ち上る煙柱・大きな破片。
   * power は 0〜2 程度（武器と爆発規模で決まる）
   */
  bigImpact(x: number, y: number, radius: number, color: number, debrisColors: number[], power: number) {
    const k = this.intensity;
    const R = radius;
    // 地表を照らす残光
    this.emit({ tex: 'fx_glow', x, y: y - 4, life: 0.8, scale: [R / 18, R / 11], alpha: [0.45, 0], color: [0xffb060, color], additive: true, depth: 49 });
    // 地面を這う衝撃波（左右へ広がる土煙）
    for (let i = 0; i < 14 * k; i++) {
      const dir = i % 2 ? 1 : -1;
      this.emit({ tex: 'fx_smoke', x: x + dir * rand(0, R * 0.4), y: y + rand(-3, 3), vx: dir * rand(140, 300) * (0.6 + power * 0.3), vy: rand(-26, -4), life: rand(0.5, 0.9), drag: 3.2, scale: [R / 60, R / 22], alpha: [0.55, 0], color: [0xd8c0a0, 0x6a5a50], rotV: rand(-1, 1), depth: 53 });
    }
    // 二次爆発（少し遅れて周囲で弾ける）
    const n2 = Math.round((2 + power * 2) * k);
    for (let i = 0; i < n2; i++) {
      this.scene.time.delayedCall(rand(70, 300), () => {
        const ox = x + rand(-R * 0.8, R * 0.8);
        const oy = y + rand(-R * 0.6, R * 0.1);
        this.emit({ tex: 'fx_glow', x: ox, y: oy, life: 0.35, scale: [R / 30, R / 12], alpha: [1, 0], color: [0xffe0a0, 0xff3a10], additive: true, depth: 69 });
        this.emit({ tex: 'fx_ring', x: ox, y: oy, life: 0.3, scale: [0.05, R / 60], alpha: [0.7, 0], color: 0xffd0a0, additive: true });
        for (let j = 0; j < 8; j++) {
          const a = rand(0, Math.PI * 2);
          const sp = rand(60, 180);
          this.emit({ tex: 'fx_spark', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.45), drag: 2, gravity: 200, scale: [0.5, 0.2], alpha: [1, 0], color: [0xffffff, 0xff9030], additive: true, stretch: true });
        }
      });
    }
    // 燃え残る炎と火の粉
    for (let i = 0; i < 10 * k; i++) {
      const fx = x + rand(-R, R);
      this.emit({ tex: 'fx_glow', x: fx, y: y + rand(-2, 4), vx: rand(-6, 6), vy: rand(-20, -6), life: rand(0.8, 1.6), drag: 1, scale: [rand(0.18, 0.35), 0.05], alpha: [0.9, 0], color: [0xffc040, 0xff2000], additive: true, depth: 56 });
    }
    for (let i = 0; i < 18 * k; i++) {
      this.emit({ tex: 'fx_px', x: x + rand(-R / 2, R / 2), y: y + rand(-R / 3, 0), vx: rand(-30, 30), vy: rand(-90, -30), life: rand(1, 2.2), drag: 0.8, gravity: -10, scale: [0.6, 0.2], alpha: [1, 0], color: [0xffe080, 0xff4010], additive: true, depth: 57 });
    }
    // 立ち上る煙柱（キノコ雲風）
    for (let i = 0; i < 8 * k; i++) {
      this.emit({ tex: 'fx_smoke', x: x + rand(-R / 4, R / 4), y: y - rand(0, R / 2), vx: rand(-8, 8), vy: rand(-70, -35) * (0.7 + power * 0.25), life: rand(1.6, 2.6), drag: 0.9, gravity: 6, scale: [R / 50, R / 13], alpha: [0.5, 0], color: [0x8a7e86, 0x2e2a34], rotV: rand(-0.5, 0.5), depth: 51 });
    }
    // 大きな破片（回転しながら飛ぶ）
    for (let i = 0; i < Math.round((5 + power * 6) * k) && debrisColors.length > 0; i++) {
      const a = rand(-Math.PI * 0.9, -Math.PI * 0.1);
      const sp = rand(120, 300);
      this.emit({ tex: 'fx_shell', x: x + rand(-R / 3, R / 3), y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.9, 1.5), drag: 0.4, gravity: 480, scale: [rand(0.8, 1.6), 0.8], alpha: [1, 0.9], color: debrisColors[i % debrisColors.length], rotV: rand(-12, 12), depth: 55 });
    }
  }

  /**
   * ボルカの爆薬樽の大爆発（DECISIONS 446）：火柱・二重の衝撃波・四方へ伸びる炎の舌・少し遅れた二段目の炸裂・火の粉の雨。
   * どれも 1.2秒以内に消える短い粒だけ（スマホの負担を小さく）。intensity（画質「低」・省電力「強」）で粒の数が減る
   */
  kegBlast(x: number, y: number, R: number) {
    const k = this.intensity;
    // 白い芯の閃光と、大きな二重の衝撃波
    this.emit({ tex: 'fx_core', x, y: y - 6, life: 0.22, scale: [R / 14, R / 6], alpha: [1, 0], color: 0xffffff, additive: true, depth: 72 });
    this.emit({ tex: 'fx_ring', x, y: y - 4, life: 0.5, scale: [0.05, R / 12], alpha: [1, 0], color: 0xfff0c0, additive: true, depth: 72 });
    this.emit({ tex: 'fx_ring', x, y: y - 4, life: 0.75, scale: [0.05, R / 8], alpha: [0.6, 0], color: 0xff6020, additive: true, depth: 72 });
    // 火柱（真上へ噴き上がる）
    for (let i = 0; i < 14 * k; i++) {
      this.emit({ tex: 'fx_glow', x: x + rand(-R * 0.18, R * 0.18), y: y - rand(0, 10), vx: rand(-14, 14), vy: -rand(220, 520), life: rand(0.45, 0.8), drag: 2.6, gravity: -40, scale: [R / 34, R / 70], alpha: [1, 0], color: [0xfff0a0, 0xff2a00], additive: true, depth: 70 });
    }
    // 四方へ伸びる炎の舌
    for (let i = 0; i < 16 * k; i++) {
      const a = rand(-Math.PI, 0.15);
      const sp = rand(260, 520);
      this.emit({ tex: 'fx_spark', x, y: y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.5), drag: 3, gravity: 120, scale: [1.4, 0.4], alpha: [1, 0], color: [0xffe080, 0xff3010], additive: true, stretch: true, depth: 71 });
    }
    // 少し遅れて二段目の炸裂（「ドドン」）
    this.scene.time.delayedCall(130, () => {
      this.emit({ tex: 'fx_glow', x, y: y - R * 0.35, life: 0.45, scale: [R / 16, R / 7], alpha: [1, 0], color: [0xffe0a0, 0xff4010], additive: true, depth: 70 });
      this.emit({ tex: 'fx_ring', x, y: y - R * 0.35, life: 0.45, scale: [0.05, R / 14], alpha: [0.8, 0], color: 0xffd090, additive: true, depth: 71 });
    });
    // 火の粉の雨（上がってから落ちる）
    for (let i = 0; i < 20 * k; i++) {
      this.emit({ tex: 'fx_px', x: x + rand(-R / 3, R / 3), y: y - rand(0, R / 3), vx: rand(-160, 160), vy: rand(-340, -140), life: rand(0.7, 1.2), drag: 0.6, gravity: 380, scale: [0.8, 0.3], alpha: [1, 0], color: [0xfff0a0, 0xff5010], additive: true, depth: 57 });
    }
  }

  splitBurst(x: number, y: number, color: number) {
    this.emit({ tex: 'fx_glow', x, y, life: 0.25, scale: [0.4, 1.4], alpha: [1, 0], color, additive: true });
    this.emit({ tex: 'fx_ring', x, y, life: 0.3, scale: [0.05, 0.35], alpha: [0.9, 0], color, additive: true });
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(60, 160);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.35), drag: 3, scale: [0.5, 0.2], alpha: [1, 0], color, additive: true, stretch: true });
    }
  }

  perfect(x: number, y: number) {
    for (let r = 0; r < 3; r++) {
      this.emit({ tex: 'fx_ring', x, y, life: 0.5 + r * 0.15, scale: [0.05, 1.2 + r * 0.6], alpha: [1, 0], color: r % 2 ? 0x4dfcff : 0xff4df0, additive: true, depth: 75 });
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const sp = rand(200, 360);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.35, 0.6), drag: 2.5, scale: [0.8, 0.2], alpha: [1, 0], color: [0xffffff, i % 2 ? 0x4dfcff : 0xff4df0], additive: true, stretch: true, depth: 75 });
    }
  }

  /** 群れの雑魚が倒れた：はじけて、宝石と経験値の粒が散らばる（DECISIONS 338）。big＝まとめて倒した時 */
  mobPop(x: number, y: number, dir: number, big = false) {
    this.emit({ tex: 'fx_ring', x, y, life: 0.32, scale: [0.05, big ? 0.9 : 0.6], alpha: [1, 0], color: 0xffe9a0, additive: true });
    const n = Math.round((big ? 16 : 10) * this.intensity);
    const gems = [0x6dff8a, 0x4dfcff, 0xffd24d, 0xff7ad8];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rand(-1.1, 1.1) + dir * 0.35;
      const sp = rand(140, big ? 330 : 260);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.5, 0.9), gravity: 620, drag: 0.6, scale: [0.9, 0.5], alpha: [1, 0], color: [0xffffff, gems[i % gems.length]], additive: true, stretch: true });
    }
    for (let i = 0; i < 5 * this.intensity; i++) {
      this.emit({ tex: 'fx_smoke', x: x + rand(-6, 6), y: y + rand(-6, 2), vx: rand(-30, 30), vy: rand(-50, -20), life: rand(0.4, 0.7), scale: [0.4, 0.9], alpha: [0.7, 0], color: 0x9a8aa8 });
    }
  }

  heal(x: number, y: number) {
    this.emit({ tex: 'fx_ring', x, y, life: 0.5, scale: [0.05, 0.5], alpha: [0.9, 0], color: 0x6dff8a, additive: true });
    for (let i = 0; i < 16 * this.intensity; i++) {
      this.emit({ tex: 'fx_shell', x: x + rand(-12, 12), y: y + rand(-4, 6), vx: rand(-6, 6), vy: rand(-50, -25), life: rand(0.7, 1.1), scale: [0.8, 0.3], alpha: [1, 0], color: [0xb0ffc0, 0x30d060], additive: true });
    }
  }

  buff(x: number, y: number) {
    this.emit({ tex: 'fx_ring', x, y, life: 0.45, scale: [0.4, 0.05], alpha: [0.9, 0], color: 0xffb030, additive: true });
    for (let i = 0; i < 12 * this.intensity; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.emit({ tex: 'fx_spark', x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 8, vx: 0, vy: rand(-70, -40), life: 0.6, scale: [0.6, 0.2], alpha: [1, 0], color: [0xffe080, 0xff8a20], additive: true, stretch: true });
    }
  }

  wallUp(x: number, y: number, h: number) {
    for (let i = 0; i < 20 * this.intensity; i++) {
      this.emit({ tex: 'fx_spark', x: x + rand(-6, 6), y: y - rand(0, h), vx: rand(-60, 60), vy: rand(-80, 20), life: rand(0.3, 0.6), drag: 2, scale: [0.5, 0.2], alpha: [1, 0], color: [0xffffff, 0x7af0ff], additive: true, stretch: true });
    }
    this.emit({ tex: 'fx_glow', x, y: y - h / 2, life: 0.4, scale: [0.6, 1.4], alpha: [0.8, 0], color: 0x7af0ff, additive: true });
  }

  flare(x: number, y: number) {
    this.emit({ tex: 'fx_glow', x, y, life: 1.2, scale: [0.8, 0.3], alpha: [1, 0], color: 0xff3a20, additive: true });
    for (let i = 0; i < 12; i++) {
      this.emit({ tex: 'fx_smoke', x: x + rand(-3, 3), y, vx: rand(-5, 5), vy: rand(-40, -20), life: rand(1, 1.8), drag: 0.5, scale: [0.2, 0.7], alpha: [0.6, 0], color: [0xff6040, 0x803020] });
    }
  }

  /**
   * 燃え上がる命の炎のオーラ（イグニス。DECISIONS 480）：足元から頭の上へ、揺らめく炎が立ちのぼる。毎コマ呼ぶ。
   * x, y は足元、h は体の高さ。奥（体の後ろ）の大きな炎と、手前の小さな火の粉に分ける
   */
  flameAura(x: number, y: number, h: number) {
    const n = this.intensity >= 1 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const sx = x + rand(-h * 0.32, h * 0.32);
      const sy = y - rand(0, h * 0.75);
      this.emit({ tex: 'fx_glow', x: sx, y: sy, vx: rand(-8, 8) + (x - sx) * 0.6, vy: rand(-95, -55), life: rand(0.35, 0.6), drag: 0.6, scale: [rand(0.3, 0.42), 0.04], alpha: [0.85, 0], color: [0xffd060, 0xff2a10], additive: true, depth: 19 });
    }
    if (Math.random() < 0.35 * this.intensity) {
      this.emit({ tex: 'fx_spark', x: x + rand(-h * 0.3, h * 0.3), y: y - rand(h * 0.2, h * 0.9), vx: rand(-15, 15), vy: rand(-120, -70), life: rand(0.4, 0.7), drag: 0.8, scale: [0.35, 0.1], alpha: [1, 0], color: [0xfff0a0, 0xff6020], additive: true, stretch: true, depth: 61 });
    }
    if (Math.random() < 0.12) {
      this.emit({ tex: 'fx_glow', x, y: y - h * 0.5, life: 0.3, scale: [h / 40, h / 34], alpha: [0.28, 0], color: 0xff5020, additive: true, depth: 19 });
    }
  }

  thruster(x: number, y: number) {
    if (Math.random() > 0.5) return;
    this.emit({ tex: 'fx_glow', x: x + rand(-2, 2), y: y + rand(-1, 1), vx: rand(-10, 10), vy: rand(20, 50), life: 0.25, scale: [0.22, 0.05], alpha: [0.9, 0], color: [0x9af0ff, 0x4080ff], additive: true, depth: 18 });
  }

  /** 剣の一閃：体の前に弧を描く白い軌跡と火花 */
  slash(x: number, y: number, facing: 1 | -1, reach: number, hit: boolean) {
    const g = this.scene.add.graphics().setDepth(60).setBlendMode(blend.glow);
    const cy = y - 18;
    const r = reach * 0.9;
    let t = 0;
    const timer = this.scene.time.addEvent({
      delay: 16,
      repeat: 14,
      callback: () => {
        t += 1 / 14;
        g.clear();
        const sweep = Math.min(1, t * 2.2);
        const a0 = -1.25;
        const a1 = a0 + 2.3 * sweep;
        const alpha = 1 - Math.max(0, t - 0.45) / 0.55;
        for (let k = 0; k < 3; k++) {
          g.lineStyle(6 - k * 2, k === 2 ? 0xffffff : 0xb8d0ff, alpha * (0.35 + k * 0.3));
          g.beginPath();
          for (let i = 0; i <= 12; i++) {
            const a = a0 + ((a1 - a0) * i) / 12;
            const px = x + facing * Math.cos(a) * (r - k * 3);
            const py = cy + Math.sin(a) * (r - k * 3);
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.strokePath();
        }
        if (t >= 1) {
          timer.remove();
          g.destroy();
        }
      },
    });
    if (hit)
      for (let i = 0; i < 10 * this.intensity; i++)
        this.emit({ tex: 'fx_glow', x: x + facing * reach * 0.7, y: cy, vx: facing * rand(40, 160), vy: rand(-80, 40), life: rand(0.2, 0.4), drag: 4, scale: [0.18, 0.02], alpha: [1, 0], color: [0xffffff, 0x8ab0ff], additive: true });
  }

  /** ジャンプの踏み切り */
  jumpBurst(x: number, y: number) {
    for (let i = 0; i < 10 * this.intensity; i++) {
      const dir = i % 2 ? 1 : -1;
      this.emit({ tex: 'fx_smoke', x: x + dir * rand(2, 10), y: y - 1, vx: dir * rand(30, 90), vy: rand(-30, -8), life: rand(0.4, 0.7), drag: 3, scale: [0.15, 0.45], alpha: [0.6, 0], color: [0xd8c0a0, 0x8a7a6a] });
    }
    this.emit({ tex: 'fx_ring', x, y: y - 2, life: 0.3, scale: [0.05, 0.35], alpha: [0.6, 0], color: 0xb0ffb0, additive: true });
  }

  /** 着地の土煙（衝撃に応じて大きく） */
  landDust(x: number, y: number, power: number) {
    for (let i = 0; i < (8 + power * 8) * this.intensity; i++) {
      const dir = i % 2 ? 1 : -1;
      this.emit({ tex: 'fx_smoke', x: x + dir * rand(0, 12), y: y - 1, vx: dir * rand(40, 120) * (0.6 + power * 0.4), vy: rand(-24, -4), life: rand(0.4, 0.8), drag: 3, scale: [0.15, 0.4 + power * 0.2], alpha: [0.6, 0], color: [0xd8c0a0, 0x7a6a5a] });
    }
  }

  dust(x: number, y: number, dir: number) {
    if (Math.random() > 0.35) return;
    this.emit({ tex: 'fx_smoke', x: x - dir * 10 + rand(-3, 3), y: y - 2, vx: -dir * rand(5, 20), vy: rand(-14, -4), life: rand(0.4, 0.8), drag: 2, scale: [0.12, 0.35], alpha: [0.5, 0], color: 0xb8a088 });
  }

  wreckSmoke(x: number, y: number) {
    if (Math.random() > 0.2) return;
    this.emit({ tex: 'fx_smoke', x: x + rand(-6, 6), y: y - 10, vx: rand(-4, 4), vy: rand(-26, -14), life: rand(1.4, 2.4), drag: 0.6, scale: [0.2, 0.9], alpha: [0.55, 0], color: [0x3a3238, 0x18161c], rotV: rand(-0.5, 0.5), depth: 48 });
    if (Math.random() < 0.3) this.emit({ tex: 'fx_glow', x: x + rand(-6, 6), y: y - 6, vx: rand(-4, 4), vy: rand(-20, -10), life: 0.5, scale: [0.18, 0.05], alpha: [0.9, 0], color: [0xffb040, 0xff3000], additive: true });
  }
}
