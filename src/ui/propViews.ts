import { FIELD_BARREL, drawFieldBarrel } from '../rendering/fieldBarrel';
import { FX_ATLAS } from '../rendering/sprites';
import Phaser from 'phaser';
import type { BattleEvent } from '../core/types';
import { PROPS, PROP_NAMES } from '../data/props';
import type { Effects } from '../effects/effects';
import { blend } from '../rendering/blend';

type PropEvent = Extract<BattleEvent, { type: 'prop' }>;

/**
 * 戦場の仕掛けの見た目と演出（DECISIONS 477）。樽の質感は初回だけ描いて共有する。
 * 当たり判定はロジック（Battle.props）の矩形と同じ位置に描く。
 */
export class PropViews {
  private views = new Map<number, Phaser.GameObjects.Container>();
  private timers: Phaser.Time.TimerEvent[] = [];
  private warns = new Map<number, Phaser.GameObjects.Graphics>();
  private named = new Set<string>();

  constructor(
    private scene: Phaser.Scene,
    private fx: () => Effects,
    private popup: (x: number, y: number, text: string, color: number, big?: boolean) => void,
    private flash: (r: number, g: number, b: number) => void,
  ) {}

  destroy(): void {
    for (const v of this.views.values()) v.destroy();
    for (const g of this.warns.values()) g.destroy();
    for (const t of this.timers) t.remove();
    this.views.clear();
    this.warns.clear();
    this.timers = [];
    this.named.clear();
  }

  handle(e: PropEvent): void {
    switch (e.state) {
      case 'placed':
        this.place(e);
        break;
      case 'blown': {
        this.drop(e.id);
        const cx = e.x + e.w / 2;
        this.fx().kegBlast(cx, e.y + e.h, PROPS.barrel.blast.blastRadius);
        this.popup(cx, e.y - 30, '樽が大爆発！', 0xff6020, true);
        this.flash(255, 150, 60);
        break;
      }
      case 'crumble': {
        this.drop(e.id);
        const fx = this.fx();
        for (let i = 0; i < 26 * fx.intensity + 6; i++) {
          fx.emit({ tex: 'fx_px', x: e.x + Math.random() * e.w, y: e.y + Math.random() * e.h, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 120, life: 0.6 + Math.random() * 0.5, gravity: 520, scale: [1.3, 0.8], alpha: [1, 0], color: [0x9a8a7a, 0x4e3c32], depth: 30 });
        }
        for (let i = 0; i < 6; i++) fx.emit({ tex: 'fx_smoke', x: e.x + Math.random() * e.w, y: e.y + e.h / 2, vx: (Math.random() - 0.5) * 40, vy: -20, life: 0.8, scale: [0.6, 1.4], alpha: [0.5, 0], color: 0xb8a890, depth: 29 });
        if (e.kind === 'ledge') this.popup(e.x + e.w / 2, e.y - 16, '岩棚が崩れた！', 0xe0c090, true);
        break;
      }
      case 'move': {
        const v = this.views.get(e.id);
        if (!v) break;
        this.scene.tweens.add({ targets: v, x: e.x + e.w / 2, y: e.y + e.h, duration: e.kind === 'drift' ? 420 : 220, ease: e.kind === 'drift' ? 'Sine.inOut' : 'Quad.in' });
        break;
      }
      case 'heal': {
        const cx = e.x + e.w / 2;
        this.fx().heal(cx, e.y);
        this.popup(cx, e.y - 34, '泉で回復', 0x70ffc0);
        break;
      }
      case 'reflect': {
        this.fx().bounce(e.x, e.y, 0x9ff0ff);
        const v = this.views.get(e.id);
        if (v) this.scene.tweens.add({ targets: v, scaleX: { from: 1.25, to: 1 }, duration: 180, ease: 'Back.out' });
        break;
      }
      case 'warn':
        this.warn(e);
        break;
      case 'strike':
        this.strike(e);
        break;
    }
  }

  private drop(id: number): void {
    this.views.get(id)?.destroy();
    this.views.delete(id);
  }

  /** 初めてその種類が出たときだけ名前を出す（画面を散らかさない） */
  private name(e: PropEvent, x: number, y: number): void {
    if (this.named.has(e.kind)) return;
    this.named.add(e.kind);
    this.scene.time.delayedCall(500 + this.named.size * 260, () => this.popup(x, y, PROP_NAMES[e.kind], 0xfff0c0));
  }

  private place(e: PropEvent): void {
    const s = this.scene;
    const cx = e.x + e.w / 2;
    const c = s.add.container(cx, e.y + e.h).setDepth(e.kind === 'gust' ? 8 : e.kind === 'ledge' || e.kind === 'drift' ? 11 : 29);
    const g = s.add.graphics();
    c.add(g);
    switch (e.kind) {
      case 'barrel': {
        if (!s.textures.exists(FIELD_BARREL)) s.textures.addCanvas(FIELD_BARREL, drawFieldBarrel());
        const body = s.add.image(0, 0, FIELD_BARREL).setOrigin(0.5, 1).setDisplaySize(e.w * 18 / 14, e.h * 24 / 18);
        c.add(body);
        c.setName('field-barrel-' + e.id);
        const spark = s.add.image(4.25, -21.25, FX_ATLAS, 'fx_glow').setTint(0xff932e)
          .setDisplaySize(12, 12).setBlendMode(blend.glow);
        c.add(spark);
        const flicker = s.tweens.add({ targets: spark, alpha: { from: 0.38, to: 0.95 }, duration: 140 + (e.id % 5) * 33, yoyo: true, repeat: -1 });
        c.once('destroy', () => flicker.stop());
        s.tweens.add({ targets: c, scaleY: { from: 0.5, to: 1 }, duration: 220, ease: 'Back.out' });
        this.name(e, cx, e.y - 22);
        break;
      }
      case 'ledge': {
        // 地形（もろい岩）の上に、ひびと縁取りを重ねる
        g.lineStyle(2, 0x2a1e16, 0.9);
        g.strokeRect(-e.w / 2, -e.h, e.w, e.h);
        g.lineStyle(1, 0x1a120c, 0.85);
        for (let x = -e.w / 2 + 8; x < e.w / 2 - 4; x += 13) g.lineBetween(x, -e.h, x + 4, -e.h / 2).lineBetween(x + 4, -e.h / 2, x - 2, 0);
        g.fillStyle(0xffd070, 0.9).fillRect(-2, -e.h - 10, 4, 6).fillRect(-2, -e.h - 3, 4, 2);
        s.tweens.add({ targets: g, alpha: { from: 1, to: 0.6 }, duration: 700, yoyo: true, repeat: -1 });
        this.name(e, cx, e.y - 14);
        break;
      }
      case 'mirror': {
        // 宙に浮く水色の結晶（ふちが白く光る）
        const top = -e.h;
        const glow = s.add.graphics().setBlendMode(blend.glow);
        glow.fillStyle(0x60e0ff, 0.25).fillEllipse(0, top / 2, e.w * 3.4, e.h * 1.2);
        c.addAt(glow, 0);
        g.fillStyle(0x7fe8ff, 0.8).fillPoints([new Phaser.Math.Vector2(0, top - 6), new Phaser.Math.Vector2(e.w / 2 + 1, top + 6), new Phaser.Math.Vector2(e.w / 2 + 1, -6), new Phaser.Math.Vector2(0, 6), new Phaser.Math.Vector2(-e.w / 2 - 1, -6), new Phaser.Math.Vector2(-e.w / 2 - 1, top + 6)], true);
        g.lineStyle(2, 0xffffff, 0.95).strokePoints([new Phaser.Math.Vector2(0, top - 6), new Phaser.Math.Vector2(e.w / 2 + 1, top + 6), new Phaser.Math.Vector2(e.w / 2 + 1, -6), new Phaser.Math.Vector2(0, 6), new Phaser.Math.Vector2(-e.w / 2 - 1, -6), new Phaser.Math.Vector2(-e.w / 2 - 1, top + 6)], true, true);
        g.lineStyle(1, 0xd0faff, 0.8).lineBetween(-1, top + 4, -1, -4);
        s.tweens.add({ targets: glow, alpha: { from: 1, to: 0.45 }, duration: 900, yoyo: true, repeat: -1 });
        this.name(e, cx, e.y - 12);
        break;
      }
      case 'gust': {
        // 帯はうっすら明るく、風の筋が向きへ流れる
        c.setPosition(cx, 0);
        g.fillStyle(0xe8f6ff, 0.05).fillRect(-e.w / 2, 0, e.w, e.h);
        g.lineStyle(1, 0xe8f6ff, 0.18).lineBetween(-e.w / 2, 0, -e.w / 2, e.h).lineBetween(e.w / 2, 0, e.w / 2, e.h);
        const dir = e.dir ?? 1;
        const arrow = s.add.text(0, 34, dir > 0 ? '≫ 突風 ≫' : '≪ 突風 ≪', { fontFamily: 'sans-serif', fontSize: '14px', color: '#e8f6ff' }).setOrigin(0.5).setAlpha(0.8).setStroke('#203040', 3);
        c.add(arrow);
        const timer = s.time.addEvent({
          delay: 90,
          loop: true,
          callback: () => {
            const y = 40 + Math.random() * (e.h - 140);
            const len = 14 + Math.random() * 20;
            const x0 = cx - (dir * e.w) / 2;
            const line = s.add.rectangle(x0, y, len, 1.5, 0xffffff, 0.55).setDepth(56).setBlendMode(blend.glow);
            s.tweens.add({ targets: line, x: x0 + dir * e.w, alpha: 0, duration: 700 + Math.random() * 300, onComplete: () => line.destroy() });
          },
        });
        this.timers.push(timer);
        break;
      }
      case 'spring': {
        // 光る泉（ゆらめく水面と、立ちのぼる光の粒）
        const glow = s.add.graphics().setBlendMode(blend.glow);
        glow.fillStyle(0x60ffc0, 0.3).fillEllipse(0, -4, e.w * 1.6, 22);
        c.addAt(glow, 0);
        g.fillStyle(0x3a2a20, 1).fillEllipse(0, -3, e.w + 6, 12);
        g.fillStyle(0x40d0b0, 1).fillEllipse(0, -4, e.w, 8);
        g.fillStyle(0xb0fff0, 0.9).fillEllipse(-6, -5, 14, 2);
        s.tweens.add({ targets: glow, alpha: { from: 1, to: 0.5 }, duration: 800, yoyo: true, repeat: -1 });
        const timer = s.time.addEvent({
          delay: 260,
          loop: true,
          callback: () => {
            if (!c.active) return;
            this.fx().emit({ tex: 'fx_glow', x: c.x + (Math.random() - 0.5) * e.w, y: c.y - 4, vy: -30 - Math.random() * 30, life: 0.9, scale: [0.25, 0.05], alpha: [0.9, 0], color: 0x90ffd0, additive: true, depth: 30 });
          },
        });
        this.timers.push(timer);
        this.name(e, cx, e.y - 20);
        break;
      }
      case 'drift': {
        // 浮島の下の魔法陣（島は地形として描かれる。陣が一緒に動いて、動く島だと分かる）
        const glow = s.add.graphics().setBlendMode(blend.glow);
        glow.lineStyle(2, 0xc090ff, 0.8).strokeEllipse(0, 4, e.w * 0.9, 10);
        glow.lineStyle(1, 0xe0c8ff, 0.6).strokeEllipse(0, 4, e.w * 0.6, 6);
        c.add(glow);
        s.tweens.add({ targets: glow, alpha: { from: 1, to: 0.4 }, duration: 600, yoyo: true, repeat: -1 });
        this.name(e, cx, e.y - 14);
        break;
      }
      case 'tower': {
        // 石の塔と、てっぺんの避雷針（雷の宝珠が光る）
        const h = e.h;
        g.fillStyle(0x2a2632, 1).fillRect(-e.w / 2 - 2, -h, e.w + 4, h);
        g.fillStyle(0x5a5468, 1).fillRect(-e.w / 2, -h + 2, e.w, h - 2);
        g.fillStyle(0x3a3448, 1);
        for (let y = -h + 10; y < 0; y += 12) g.fillRect(-e.w / 2, y, e.w, 2);
        g.fillStyle(0x8a8498, 1).fillRect(-1, -h - 14, 2, 14);
        const orb = s.add.graphics().setBlendMode(blend.glow);
        orb.fillStyle(0xffe860, 0.9).fillCircle(0, -h - 16, 4);
        orb.fillStyle(0xfff6c0, 0.4).fillCircle(0, -h - 16, 9);
        c.add(orb);
        s.tweens.add({ targets: orb, alpha: { from: 1, to: 0.35 }, duration: 500, yoyo: true, repeat: -1 });
        this.name(e, cx, e.y - 30);
        break;
      }
    }
    this.views.set(e.id, c);
  }

  /** 落雷の予告：届く範囲を地面に赤く点滅させる */
  private warn(e: PropEvent): void {
    const s = this.scene;
    const cx = e.x + e.w / 2;
    const r = e.value ?? PROPS.tower.r;
    this.warns.get(e.id)?.destroy();
    const g = s.add.graphics().setDepth(12).setBlendMode(blend.glow);
    g.fillStyle(0xffd040, 0.12).fillRect(cx - r, e.y - 220, r * 2, 220 + e.h + 40);
    g.lineStyle(2, 0xffd040, 0.7).lineBetween(cx - r, e.y - 220, cx - r, e.y + e.h + 40).lineBetween(cx + r, e.y - 220, cx + r, e.y + e.h + 40);
    s.tweens.add({ targets: g, alpha: { from: 1, to: 0.25 }, duration: 380, yoyo: true, repeat: -1 });
    this.warns.set(e.id, g);
    this.popup(cx, e.y - 40, '次の手番に落雷！', 0xffd040, true);
  }

  private strike(e: PropEvent): void {
    this.warns.get(e.id)?.destroy();
    this.warns.delete(e.id);
    const cx = e.x + e.w / 2;
    const r = e.value ?? PROPS.tower.r;
    const fx = this.fx();
    fx.lightning(cx, e.y - 360, cx, e.y - 16, 0xffe860);
    for (let i = 0; i < 4; i++) {
      const x = cx + (Math.random() * 2 - 1) * r;
      this.scene.time.delayedCall(60 + i * 70, () => fx.lightning(cx, e.y - 16, x, e.y + e.h, 0xfff0a0));
    }
    this.popup(cx, e.y - 50, '落雷！', 0xffe860, true);
    this.flash(255, 240, 160);
  }
}
