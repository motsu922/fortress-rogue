import Phaser from 'phaser';
import { audio } from '../audio/audio';

export const FONT_JP = '"DotGothic16", "Hiragino Kaku Gothic ProN", "Meiryo", monospace';
/** 英数字も同じドット書体（アーケード風の書体は使わない） */
export const FONT_PX = FONT_JP;

/**
 * ダークゴシックの配色：紫がかった黒の板・くすんだ金の縁取り・淡い藤色の文字。
 * （キー名は互換のため据え置き。cyan＝金、magenta＝深紅、yellow＝琥珀）
 */
export const COLORS = {
  bg: 0x141020,
  panel: 0x211a2e,
  panel2: 0x2e2442,
  line: 0x7a6496,
  cyan: 0xf0c860,
  magenta: 0xd8484a,
  yellow: 0xffd870,
  red: 0xe85a4a,
  green: 0x8ad860,
  text: 0xf2e8f6,
  dim: 0xa898bc,
};
/** 金の縁取り */
export const GOLD = 0xd8b060;
const GOLD_DARK = 0x5e4a6e;

export const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** スマホ（1280×720 を約0.6倍で表示）でも読める最小の文字の大きさ */
const MIN_JP = 12;
const MIN_PX = 8;

export function textJP(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = COLORS.text, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT_JP, fontSize: `${Math.max(MIN_JP, size)}px`, color: css(color), ...opts }).setResolution(2);
}

/** 数値・英字ラベル（以前の幅広ピクセル書体の指定サイズに合わせて少し大きく描く） */
export function textPX(scene: Phaser.Scene, x: number, y: number, s: string, size = 16, color = COLORS.text, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT_PX, fontSize: `${Math.round(Math.max(MIN_PX, size) * 1.35)}px`, color: css(color), ...opts }).setResolution(2);
}

/** 木の板に金の縁取りを付けた枠を描く（四隅に鋲） */
export function drawFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, alpha = 0.92, fill: number = COLORS.panel) {
  g.fillStyle(0x000000, 0.35 * alpha);
  g.fillRoundedRect(x + 2, y + 3, w, h, 6);
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, w, h, 6);
  // 木目
  g.lineStyle(1, 0x000000, 0.12 * alpha);
  for (let yy = y + 7; yy < y + h - 4; yy += 9) g.lineBetween(x + 6, yy, x + w - 6, yy + ((yy * 7) % 3) - 1);
  g.lineStyle(3, GOLD_DARK, alpha);
  g.strokeRoundedRect(x + 1.5, y + 1.5, w - 3, h - 3, 6);
  g.lineStyle(1, GOLD, alpha);
  g.strokeRoundedRect(x + 3.5, y + 3.5, w - 7, h - 7, 4);
  if (w > 40 && h > 30) {
    g.fillStyle(GOLD, alpha);
    for (const [cx, cy] of [
      [x + 7, y + 7],
      [x + w - 7, y + 7],
      [x + 7, y + h - 7],
      [x + w - 7, y + h - 7],
    ])
      g.fillCircle(cx, cy, 2);
  }
}

/** 木枠・金縁のパネル（accent は内側の細い縁の色） */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, _accent: number = COLORS.line, alpha = 0.88) {
  const g = scene.add.graphics();
  drawFrame(g, x, y, w, h, alpha);
  return g;
}

export interface ButtonOptions {
  w: number;
  h: number;
  label: string;
  sub?: string;
  size?: number;
  accent?: number;
  fill?: number;
  font?: 'jp' | 'px';
  /** 長押しリピート */
  repeat?: boolean;
  onPress: () => void;
  onRelease?: () => void;
  silent?: boolean;
}

/** タッチしやすいボタン（木の板・金縁。選択中は金色に光る） */
export class NeonButton extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  readonly sub?: Phaser.GameObjects.Text;
  private opts: ButtonOptions;
  private enabledFlag = true;
  private selectedFlag = false;
  private holdTimer: Phaser.Time.TimerEvent | null = null;
  private holdStart = 0;
  private pressed = false;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: ButtonOptions) {
    super(scene, x, y);
    this.opts = opts;
    this.g = scene.add.graphics();
    this.add(this.g);
    const size = opts.size ?? 20;
    const mk = opts.font === 'px' ? textPX : textJP;
    this.label = mk(scene, 0, opts.sub ? -Math.min(14, opts.h * 0.13) : 0, opts.label, size, COLORS.text).setOrigin(0.5);
    this.add(this.label);
    if (opts.sub) {
      this.sub = textJP(scene, 0, Math.min(opts.h / 2 - 16, 24), opts.sub, opts.h >= 90 ? 16 : 13, COLORS.dim).setOrigin(0.5);
      this.add(this.sub);
    }
    this.setSize(opts.w, opts.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.press());
    this.on('pointerup', () => this.release());
    this.on('pointerout', () => this.release());
    this.redraw();
    scene.add.existing(this);
  }

  private press() {
    if (!this.enabledFlag) return;
    this.pressed = true;
    this.redraw();
    if (!this.opts.silent) audio.click();
    this.opts.onPress();
    if (this.opts.repeat) {
      this.holdStart = this.scene.time.now;
      const tick = () => {
        if (!this.pressed || !this.enabledFlag) return;
        const held = this.scene.time.now - this.holdStart;
        this.opts.onPress();
        audio.tick();
        this.holdTimer = this.scene.time.delayedCall(held > 1400 ? 25 : held > 700 ? 50 : 90, tick);
      };
      this.holdTimer = this.scene.time.delayedCall(320, tick);
    }
  }

  private release() {
    if (!this.pressed) return;
    this.pressed = false;
    this.holdTimer?.remove();
    this.holdTimer = null;
    this.redraw();
    this.opts.onRelease?.();
  }

  setEnabled(on: boolean) {
    if (this.enabledFlag === on) return this;
    this.enabledFlag = on;
    if (!on) this.release();
    this.setAlpha(on ? 1 : 0.35);
    return this;
  }

  setSelected(on: boolean) {
    if (this.selectedFlag === on) return this;
    this.selectedFlag = on;
    this.redraw();
    return this;
  }

  setLabel(s: string) {
    this.label.setText(s);
    return this;
  }

  private redraw() {
    const { w, h } = this.opts;
    const accent = this.opts.accent ?? COLORS.cyan;
    const g = this.g;
    g.clear();
    const fill = this.pressed ? 0x4a3866 : this.selectedFlag ? 0x3e2e5a : (this.opts.fill ?? COLORS.panel2);
    const hot = this.selectedFlag || this.pressed;
    // 影・板・上半分の明るい面・金の二重縁
    g.fillStyle(0x000000, 0.4);
    g.fillRoundedRect(-w / 2 + 1, -h / 2 + 3, w, h, 7);
    g.fillStyle(fill, 0.97);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 7);
    g.fillStyle(0xe0d0ff, hot ? 0.14 : 0.06);
    g.fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h / 2 - 3, 5);
    g.lineStyle(3, hot ? GOLD : GOLD_DARK, 1);
    g.strokeRoundedRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, 7);
    g.lineStyle(1, accent, hot ? 1 : 0.55);
    g.strokeRoundedRect(-w / 2 + 4.5, -h / 2 + 4.5, w - 9, h - 9, 5);
    if (hot) {
      g.lineStyle(4, GOLD, 0.25);
      g.strokeRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 9);
    }
    this.label.setColor(this.selectedFlag ? css(COLORS.yellow) : css(COLORS.text));
    this.label.setShadow(0, 2, '#1a0e06', 0, true, true);
    this.setScale(this.pressed ? 0.96 : 1);
  }
}

/** 0〜1 の横棒ゲージ */
export function drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, t: number, color: number, back = 0x1a0e08) {
  g.fillStyle(back, 0.95);
  g.fillRect(x, y, w, h);
  const fw = Math.max(0, Math.min(1, t)) * (w - 4);
  g.fillStyle(color, 1);
  g.fillRect(x + 2, y + 2, fw, h - 4);
  g.fillStyle(0xffffff, 0.25);
  g.fillRect(x + 2, y + 2, fw, Math.max(1, Math.floor((h - 4) / 3)));
  g.lineStyle(1, GOLD_DARK, 0.9);
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
