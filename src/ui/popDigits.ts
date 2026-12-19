/**
 * ポップなダメージ数字（DECISIONS 489）。popGlyphs.ts で描いた文字の絵を、色ごとに1枚の絵にして使い回す。
 * 数字は1文字ずつの絵を少しつめて並べ、互い違いに少し傾ける。値が変わると（合計の数え上げ）文字を並べ直す。
 */
import Phaser from 'phaser';
import { POP_CELL_H, POP_CELL_W, POP_CHARS, drawPopGlyphs } from './popGlyphs';
import type { PopPalette } from './popGlyphs';

export type { PopPalette } from './popGlyphs';

/** 色ごとの文字の幅（つめて並べる） */
const widths = new Map<string, { x: number; w: number }[]>();
const keyOf = (p: PopPalette) => `popnum_${p}`;

/** その色の文字の絵が無ければ描く（最初の1回だけ） */
/** 丸い太字が読める前に描いた色（読めたら描き直す） */
const pending = new Set<string>();

export function ensurePopFont(scene: Phaser.Scene, palette: PopPalette): string {
  const key = keyOf(palette);
  if (scene.textures.exists(key) && widths.has(key) && !pending.has(key)) return key;
  if (pending.has(key) && scene.textures.exists(key)) {
    let ready = false;
    try {
      ready = document.fonts.check(`40px "Mochiy Pop One"`, '0');
    } catch {
      ready = true;
    }
    if (!ready) return key;
  }
  // 描き直すときは同じ絵に上書きする（もう出ている数字の絵が消えないように）
  const old = scene.textures.exists(key) ? scene.textures.get(key) : null;
  const tex = old instanceof Phaser.Textures.CanvasTexture ? old : scene.textures.createCanvas(key, POP_CELL_W * POP_CHARS.length, POP_CELL_H)!;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, tex.width, tex.height);
  const make = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const ws = drawPopGlyphs(ctx, make, palette);
  if (!old) ws.forEach((_, i) => tex.add(POP_CHARS[i], 0, i * POP_CELL_W, 0, POP_CELL_W, POP_CELL_H));
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  // 丸い太字がまだ読めていなければ、次の数字のときに描き直す（代わりの字のまま残さない）
  let ready = true;
  try {
    ready = document.fonts.check(`40px "Mochiy Pop One"`, '0');
  } catch {
    /* 確かめられない時は描いたまま */
  }
  widths.set(key, ws);
  if (!ready) pending.add(key);
  else pending.delete(key);
  return key;
}

/** 文字の絵の高さ（表示の基準）。描いた数字の見た目の高さはおよそこの値 */
const GLYPH_H = 120;

/** ポップな数字1つ（真ん中が原点） */
export class PopNumber extends Phaser.GameObjects.Container {
  private value = '';
  private palette: PopPalette;
  private h: number;
  private imgs: Phaser.GameObjects.Image[] = [];
  /** 数字の幅の半分（飾りを置く範囲） */
  private halfW = 20;
  private decoTweens: Phaser.Tweens.Tween[] = [];

  constructor(scene: Phaser.Scene, value: string, palette: PopPalette, height: number) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.palette = palette;
    this.h = height;
    this.setValue(value, false);
  }

  /** 値を変える。pop：新しく並んだ文字をポンと弾ませる */
  setValue(value: string, pop = true): this {
    if (value === this.value) return this;
    const grew = value.length !== this.value.length;
    this.value = value;
    this.rebuild(pop && grew);
    return this;
  }

  setPalette(p: PopPalette): this {
    if (p === this.palette) return this;
    this.palette = p;
    this.rebuild(false);
    return this;
  }

  setHeight(h: number): this {
    if (Math.abs(h - this.h) < 0.5) return this;
    this.h = h;
    this.rebuild(false);
    return this;
  }

  private rebuild(pop: boolean) {
    const key0 = ensurePopFont(this.scene, this.palette);
    const chars0 = [...this.value].filter((c) => POP_CHARS.includes(c));
    if (!pop && chars0.length === this.imgs.length && this.imgs.every((im) => im.texture.key === key0)) {
      // 桁の数が同じ（数え上げの途中）：絵を差し替えて並べ直すだけ
      const ws = widths.get(key0)!;
      const s = this.h / GLYPH_H;
      const adv = chars0.map((c) => ws[POP_CHARS.indexOf(c)].w * 0.82 * s);
      let x = -adv.reduce((a, b) => a + b, 0) / 2;
      chars0.forEach((c, i) => {
        this.imgs[i].setFrame(c).setPosition(x + adv[i] / 2, 0).setScale(s);
        x += adv[i];
      });
      return;
    }
    for (const im of this.imgs) im.destroy();
    this.imgs = [];
    const key = ensurePopFont(this.scene, this.palette);
    const ws = widths.get(key)!;
    const s = this.h / GLYPH_H;
    const chars = [...this.value].filter((c) => POP_CHARS.includes(c));
    const adv = chars.map((c) => ws[POP_CHARS.indexOf(c)].w * 0.82 * s);
    let x = -adv.reduce((a, b) => a + b, 0) / 2;
    this.halfW = Math.max(12, -x);
    chars.forEach((c, i) => {
      const im = this.scene.add.image(x + adv[i] / 2, 0, key, c).setScale(s).setRotation((i % 2 ? 1 : -1) * 0.06);
      this.add(im);
      this.imgs.push(im);
      if (pop) {
        im.setScale(0);
        this.scene.tweens.add({ targets: im, scale: s, duration: 160, delay: i * 30, ease: 'Back.Out' });
      }
      x += adv[i];
    });
  }

  /**
   * ダメージの種類ごとの小さな飾り（DECISIONS 489）。数字のまわりで動き続け、数字と一緒に消える。
   * poison：泡が湧いて弾ける / fire：火の粉が舞い上がる / ice：結晶がきらめく / chain：火花が走る /
   * miasma：紫の煙が漂う / counter：数字の後ろに斬撃の×印 / heal：＋が浮かび上がる
   */
  decorate(look: 'poison' | 'fire' | 'ice' | 'miasma' | 'chain' | 'counter' | 'heal' | undefined): this {
    if (!look) return this;
    const sc = this.scene;
    const w = this.halfW + 8;
    const h = this.h * 0.55;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const add = (o: Phaser.GameObjects.GameObject, behind = false) => {
      if (behind) this.addAt(o, 0);
      else this.add(o);
    };
    const tw = (cfg: Phaser.Types.Tweens.TweenBuilderConfig) => this.decoTweens.push(sc.tweens.add(cfg));
    if (look === 'poison') {
      for (let i = 0; i < 7; i++) {
        const r = rnd(3, 7);
        const b = sc.add.circle(rnd(-w, w), h * 0.6, r, 0x9cf03a, 0.85).setStrokeStyle(2, 0x2a0840, 0.9);
        const hl = sc.add.circle(b.x - r * 0.35, b.y - r * 0.35, r * 0.3, 0xffffff, 0.9);
        add(b, true);
        add(hl, true);
        tw({ targets: [b, hl], y: `-=${rnd(h * 1.2, h * 2)}`, alpha: 0, scale: { from: 0.4, to: 1.3 }, duration: rnd(700, 1100), delay: rnd(0, 900), repeat: -1, ease: 'Sine.Out' });
      }
    } else if (look === 'fire') {
      for (let i = 0; i < 10; i++) {
        const e = sc.add.rectangle(rnd(-w, w), h * 0.5, rnd(3, 6), rnd(3, 6), i % 3 ? 0xffa020 : 0xfff080, 1).setAngle(45);
        add(e, true);
        tw({ targets: e, y: `-=${rnd(h * 1.4, h * 2.4)}`, x: `+=${rnd(-14, 14)}`, alpha: 0, angle: 225, duration: rnd(500, 900), delay: rnd(0, 700), repeat: -1, ease: 'Quad.Out' });
      }
      // 数字の後ろに揺らめく炎の光
      const glow = sc.add.ellipse(0, 4, w * 2.2, h * 1.9, 0xff5a10, 0.28);
      add(glow, true);
      tw({ targets: glow, scaleY: 1.15, alpha: 0.16, duration: 180, yoyo: true, repeat: -1 });
    } else if (look === 'ice') {
      for (let i = 0; i < 6; i++) {
        const g = sc.add.graphics();
        g.lineStyle(2, 0xe8faff, 1);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          g.lineBetween(-Math.cos(a) * 7, -Math.sin(a) * 7, Math.cos(a) * 7, Math.sin(a) * 7);
        }
        g.setPosition(rnd(-w - 6, w + 6), rnd(-h, h)).setScale(0);
        add(g);
        tw({ targets: g, scale: { from: 0, to: rnd(0.8, 1.4) }, angle: 60, duration: 380, delay: rnd(0, 900), yoyo: true, repeat: -1, repeatDelay: rnd(100, 500) });
      }
      const frost = sc.add.ellipse(0, 4, w * 2.2, h * 1.8, 0x8ad8ff, 0.22);
      add(frost, true);
    } else if (look === 'chain') {
      for (let i = 0; i < 4; i++) {
        const g = sc.add.graphics();
        const sx = rnd(-w, w);
        const sy = rnd(-h, h);
        const pts = [0, 1, 2, 3].map((k) => new Phaser.Math.Vector2(sx + k * rnd(5, 9) * (i % 2 ? 1 : -1), sy + (k % 2 ? 7 : -7)));
        g.lineStyle(4, 0x4ac8ff, 0.6).strokePoints(pts);
        g.lineStyle(2, 0xffffff, 1).strokePoints(pts);
        g.setAlpha(0);
        add(g);
        tw({ targets: g, alpha: 1, duration: 60, delay: rnd(0, 600), yoyo: true, repeat: -1, repeatDelay: rnd(150, 450) });
      }
    } else if (look === 'miasma') {
      for (let i = 0; i < 6; i++) {
        const c = sc.add.circle(rnd(-w, w), rnd(0, h), rnd(7, 12), 0x6a2ab0, 0.4);
        add(c, true);
        tw({ targets: c, y: `-=${rnd(h, h * 1.8)}`, x: `+=${rnd(-12, 12)}`, scale: { from: 0.6, to: 1.6 }, alpha: 0, duration: rnd(900, 1300), delay: rnd(0, 800), repeat: -1 });
      }
    } else if (look === 'counter') {
      const g = sc.add.graphics();
      const r = Math.max(w, h) * 1.1;
      g.lineStyle(7, 0x140404, 0.85).lineBetween(-r, -r * 0.7, r, r * 0.7).lineBetween(-r, r * 0.7, r, -r * 0.7);
      g.lineStyle(3, 0xffffff, 1).lineBetween(-r, -r * 0.7, r, r * 0.7).lineBetween(-r, r * 0.7, r, -r * 0.7);
      g.setScale(0, 1);
      add(g, true);
      tw({ targets: g, scaleX: 1, duration: 140, ease: 'Cubic.Out' });
    } else if (look === 'heal') {
      for (let i = 0; i < 6; i++) {
        const g = sc.add.graphics();
        g.fillStyle(0x062a0c, 1).fillRect(-6, -2.5, 12, 5).fillRect(-2.5, -6, 5, 12);
        g.fillStyle(0x9aff8a, 1).fillRect(-4.5, -1.2, 9, 2.4).fillRect(-1.2, -4.5, 2.4, 9);
        g.setPosition(rnd(-w, w), h * 0.4);
        add(g, true);
        tw({ targets: g, y: `-=${rnd(h * 1.2, h * 2)}`, alpha: { from: 1, to: 0 }, duration: rnd(700, 1000), delay: rnd(0, 800), repeat: -1, ease: 'Sine.Out' });
      }
    }
    return this;
  }

  destroy(fromScene?: boolean): void {
    for (const t of this.decoTweens) t.remove();
    this.decoTweens = [];
    super.destroy(fromScene);
  }
}
