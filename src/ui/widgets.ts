import { readingPanel } from './readingPanel';
import { portraitPage, band } from './portraitLayout';
import Phaser from 'phaser';
import { buttonSkin, starStrip } from './menuTrim';
import { wrapJP } from './wrapJP';
import { haptic } from '../platform/haptics';
import { audio } from '../audio/audio';
import { awakenIconKey, awakenTag, linkIconKey, linkPartTag, linkParts } from '../data/links';
import type { LinkDef } from '../data/links';

export const FONT_JP = '"DotGothic16", "Hiragino Kaku Gothic ProN", "Meiryo", monospace';
/** 英数字も同じドット書体（アーケード風の書体は使わない） */
export const FONT_PX = FONT_JP;

/**
 * ダークゴシックの配色：紫がかった黒の板・くすんだ金の縁取り・淡い藤色の文字。
 * （キー名は互換のため据え置き。cyan＝金、magenta＝深紅、yellow＝琥珀）
 */
export const COLORS = {
  bg: 0x101023,
  panel: 0x17172f,
  panel2: 0x20203e,
  line: 0x907692,
  cyan: 0xf0c860,
  magenta: 0xd8484a,
  yellow: 0xffd870,
  red: 0xe85a4a,
  green: 0x8ad860,
  text: 0xf2e8f6,
  dim: 0xc1b7d5,
};
/** 金の縁取り */
export const GOLD = 0xd8b060;
const GOLD_DARK = 0x795039;

export const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** スマホ（1280×720 を約0.6倍で表示）でも読める最小の文字の大きさ */
const MIN_JP = 12;
const MIN_PX = 8;

export function textJP(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = COLORS.text, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  // 折り返しは禁則処理つき（「。」「、」などを行の頭にしない）
  const ww = opts.wordWrap;
  const style = ww?.width && !ww.callback ? { ...opts, wordWrap: { width: ww.width, callback: (t: string, o: Phaser.GameObjects.Text) => wrapJP(t, ww.width!, (x) => o.context.measureText(x).width) } } : opts;
  // 縮小される操作盤の小さな文字だけ端末のゴシック体を使う。キャラやアイコンは従来のドット表示。
  const tall = scene.scale.height >= scene.scale.width;
  const compact = tall?size<=30:(scene.scene.key === 'Select' || scene.scene.key === 'Hud') && size<=24;
  const t = scene.add.text(x, y, s, {
    fontFamily: compact ? '"Hiragino Sans", "Meiryo", sans-serif' : FONT_JP,
    fontStyle: compact ? 'bold' : 'normal',
    fontSize: `${Math.max(MIN_JP, size)}px`, color: css(color), ...style, resolution: 2,
  });
  if (compact || tall) t.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return t;
}



/** 数値・英字ラベル（以前の幅広ピクセル書体の指定サイズに合わせて少し大きく描く） */
export function textPX(scene: Phaser.Scene, x: number, y: number, s: string, size = 16, color = COLORS.text, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT_PX, fontSize: `${Math.round(Math.max(MIN_PX, size) * 1.35)}px`, color: css(color), ...opts, resolution: 2 });
}

/** 金の唐草風の角飾り（L字の二重線と菱形） */
function cornerOrnament(g: Phaser.GameObjects.Graphics, cx: number, cy: number, sx: 1 | -1, sy: 1 | -1, size: number, alpha: number) {
  g.lineStyle(2, GOLD, alpha);
  g.lineBetween(cx, cy, cx + sx * size, cy);
  g.lineBetween(cx, cy, cx, cy + sy * size);
  g.lineStyle(1, 0xffe8a8, alpha * 0.8);
  g.lineBetween(cx + sx * 4, cy + sy * 4, cx + sx * size * 0.6, cy + sy * 4);
  g.lineBetween(cx + sx * 4, cy + sy * 4, cx + sx * 4, cy + sy * size * 0.6);
  g.fillStyle(0xffe8a8, alpha);
  diamond(g, cx, cy, 4);
  g.fillStyle(GOLD, alpha);
  diamond(g, cx + sx * size, cy, 2.5);
  diamond(g, cx, cy + sy * size, 2.5);
}

/** 菱形 */
export function diamond(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  g.fillPoints([new Phaser.Math.Vector2(x, y - r), new Phaser.Math.Vector2(x + r, y), new Phaser.Math.Vector2(x, y + r), new Phaser.Math.Vector2(x - r, y)], true);
}

/** 角だけ丸みを付け、間は1回のグラデーションで描く。 */
export function gradientRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, top: number, bottom: number, alpha = 1, radius = 6) {
  const r = Math.max(0, Math.min(radius, h / 4, w / 2));
  if (r > 0) {
    g.fillStyle(top, alpha).fillRoundedRect(x, y, w, r * 2, { tl: r, tr: r, bl: 0, br: 0 });
    g.fillStyle(bottom, alpha).fillRoundedRect(x, y + h - r * 2, w, r * 2, { tl: 0, tr: 0, bl: r, br: r });
  }
  if (h > r * 4) g.fillGradientStyle(top, top, bottom, bottom, alpha).fillRect(x, y + r * 2, w, h - r * 4);
}

/** 紫の石板に金の縁取りと角飾りを付けた枠（グラデーション・内側の影） */
export function drawFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, alpha = 0.92, fill: number = COLORS.panel) {
  // 外側の影と淡い光
  g.fillStyle(0x000000, 0.45 * alpha);
  g.fillRoundedRect(x + 3, y + 5, w, h, 8);
  g.lineStyle(6, 0xffcf73, 0.11 * alpha);
  g.strokeRoundedRect(x - 2, y - 2, w + 4, h + 4, 10);
  // 面：上が明るく下が暗い
  const top = Phaser.Display.Color.IntegerToColor(fill).lighten(10).color;
  gradientRect(g, x, y, w, h, top, Phaser.Display.Color.IntegerToColor(fill).darken(8).color, alpha, 8);
  // 上の光沢
  g.fillStyle(0xe0d0ff, 0.05 * alpha);
  g.fillRoundedRect(x + 6, y + 6, w - 12, Math.min(40, h * 0.3), 6);
  // 縁：暗い金・明るい金の二重線
  g.lineStyle(4, GOLD_DARK, alpha);
  g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 8);
  g.lineStyle(1.5, GOLD, alpha);
  g.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, 6);
  g.lineStyle(1, GOLD, 0.35 * alpha);
  g.strokeRoundedRect(x + 9, y + 9, w - 18, h - 18, 4);
  if (w > 80 && h > 60) {
    const k = Math.min(26, w / 8, h / 6);
    cornerOrnament(g, x + 8, y + 8, 1, 1, k, alpha);
    cornerOrnament(g, x + w - 8, y + 8, -1, 1, k, alpha);
    cornerOrnament(g, x + 8, y + h - 8, 1, -1, k, alpha);
    cornerOrnament(g, x + w - 8, y + h - 8, -1, -1, k, alpha);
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
  /** 小見出しの文字の大きさ（既定は高さで 13 か 16） */
  subSize?: number;
  accent?: number;
  fill?: number;
  font?: 'jp' | 'px';
  /** 長押しリピート */
  repeat?: boolean;
  /** 消費操作は同じ指をボタン内で離して確定。外へ滑らせたら取り消す。 */
  commitOnUp?: boolean;
  /** 見た目はそのまま、上下の余白も押せるようにする */
  hitHeight?: number;
  onPress: () => void;
  onRelease?: () => void;
  silent?: boolean;
  tapHaptic?: boolean;
  /** アイコン（テクスチャキー）。幅のあるボタンは左にアイコン・右に文字、細いボタンは上にアイコン・下に小さな文字 */
  icon?: string;
  /** icon が絵を並べた1枚（spritesheet）のとき、使うコマの番号 */
  iconFrame?: number;
  /** 板（背景の枠）を描かない：アイコンと文字だけ（選んでいる・押している間は後ろに淡い光） */
  bare?: boolean;
  /** 枠なしのとき、触っていない間の濃さ（既定 0.5。戦場に重ならない所に置くボタンは 1） */
  bareAlpha?: number;
  /** 補助操作用。金具を省き、選択時だけ縁を強める。 */
  simple?: boolean;
  /** 板を絵にする（テクスチャキー。読み込めていなければ今までの板） */
  plate?: string;
  /** 主な行き先・出陣を深紅と金の装飾で示す。 */
  primary?: boolean;
}

/** タッチしやすいボタン（木の板・金縁。選択中は金色に光る） */
export class NeonButton extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private skin?: Phaser.GameObjects.NineSlice;
  readonly label: Phaser.GameObjects.Text;
  readonly sub?: Phaser.GameObjects.Text;
  iconImg?: Phaser.GameObjects.Image;
  private plateImg?: Phaser.GameObjects.Image;
  private pressScale = 1;
  private opts: ButtonOptions;
  private enabledFlag = true;
  private selectedFlag = false;
  private holdTimer: Phaser.Time.TimerEvent | null = null;
  private holdStart = 0;
  private pressed = false;
  private heldBy = -1;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: ButtonOptions) {
    super(scene, x, y);
    this.opts = opts;
    this.g = scene.add.graphics();
    this.add(this.g);
    if (opts.plate && scene.textures.exists(opts.plate)) {
      const img = scene.add.image(0, 0, opts.plate);
      const pw = opts.w * 1.08;
      img.setDisplaySize(pw, (pw * img.height) / img.width);
      this.plateImg = img;
      this.add(img);
    }
    const nominal=opts.size??20;
    const tall=scene.scale.height>=scene.scale.width;
    const size=tall && !opts.bare ? Math.max(nominal,Math.min(27,Math.floor(opts.h*(opts.sub ? .38 : .49)),Math.ceil(nominal*1.22))) : nominal;
    const mk = opts.font === 'px' ? textPX : textJP;
    const icon = opts.icon && scene.textures.exists(opts.icon) ? opts.icon : undefined;
    if (icon && opts.bare) {
      // 枠なし：大きなアイコン＋下に縁取りした名前
      const s = Math.min(opts.w - 8, opts.h - 26);
      this.iconImg = scene.add.image(0, -11, icon, opts.iconFrame).setDisplaySize(s, s);
      this.add(this.iconImg);
      this.label = mk(scene, 0, opts.h / 2 - 11, opts.label, Math.min(size, 15), COLORS.text).setOrigin(0.5).setStroke('#1a0e06', 4);
      if (this.label.width > opts.w) this.label.setScale(opts.w / this.label.width);
      this.add(this.label);
    } else if (icon && opts.w < 150) {
      // 細いボタン：上にアイコン、下に小さな名前
      const s = opts.h - 30;
      this.iconImg = scene.add.image(0, -12, icon, opts.iconFrame).setDisplaySize(s, s);
      this.add(this.iconImg);
      this.label = mk(scene, 0, opts.h / 2 - 15, opts.label, Math.min(size, 15), COLORS.text).setOrigin(0.5);
      this.add(this.label);
    } else if (icon) {
      // 幅のあるボタン：左にアイコン、右に名前と小見出し
      const s = opts.h - 14;
      const ix = -opts.w / 2 + 8 + s / 2;
      this.iconImg = scene.add.image(ix, 0, icon, opts.iconFrame).setDisplaySize(s, s);
      this.add(this.iconImg);
      const tx = (ix + s / 2 + opts.w / 2) / 2;
      const room = opts.w / 2 - (ix + s / 2) - 6;
      this.label = mk(scene, tx, opts.sub ? -Math.min(16, opts.h * 0.16) : 0, opts.label, size, COLORS.text).setOrigin(0.5);
      if (this.label.width > room) this.label.setScale(room / this.label.width);
      this.add(this.label);
      if (opts.sub) {
        this.sub = textJP(scene, tx, Math.min(opts.h * 0.27, 26), opts.sub, opts.subSize ?? 13, COLORS.dim).setOrigin(0.5);
        if (this.sub.width > room) this.sub.setScale(room / this.sub.width);
        this.add(this.sub);
      }
    } else {
      this.label = mk(scene, 0, opts.sub ? -Math.min(16, opts.h * 0.16) : 0, opts.label, size, COLORS.text).setOrigin(0.5);
      this.add(this.label);
      if (opts.sub) {
        this.sub = textJP(scene, 0, Math.min(opts.h * 0.27, 26), opts.sub, opts.subSize ?? (opts.h >= 90 ? 16 : 13), COLORS.dim).setOrigin(0.5);
        this.add(this.sub);
      }
    }
    if(tall && !icon) {
      for(const t of [this.label,this.sub]){
        if(!t) continue;
        const room=opts.w-(opts.bare?4:20);
        if(t.width>room && room>0) t.setScale(room/t.width);
      }
    }
    if (opts.bare && !this.iconImg) {
      this.label.setStroke('#1a0e06', 5);
      this.sub?.setStroke('#1a0e06', 4);
    }
    this.setSize(opts.w, opts.hitHeight ?? opts.h);
    this.setInteractive({ useHandCursor: true });
    if (opts.commitOnUp) {
      this.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (this.pressed || !this.enabledFlag) return;
        this.heldBy = p.id;
        this.press();
      });
      this.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (!this.pressed || this.heldBy !== p.id) return;
        this.release();
        if (this.enabledFlag && !p.wasCanceled) opts.onPress();
      });
      this.on('pointerout', (p: Phaser.Input.Pointer) => {
        if (p.id === this.heldBy) this.release();
      });
    } else {
      this.on('pointerdown', () => this.press());
      this.on('pointerup', () => this.release());
      this.on('pointerout', () => this.release());
    }
    this.redraw();
    scene.add.existing(this);
  }

  private press() {
    if (!this.enabledFlag) return;
    this.pressed = true;
    this.redraw();
    // 押した時に少し沈む（離すと戻る）
    this.pressScale = this.scaleX;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({ targets: this, scaleX: this.pressScale * 0.96, scaleY: this.pressScale * 0.96, duration: 60, ease: 'Quad.out' });
    if (!this.opts.silent) audio.click();
    if (this.opts.tapHaptic !== false) haptic('tap');
    if (this.opts.commitOnUp) return;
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
    if (this.scene) {
      this.scene.tweens.killTweensOf(this);
      this.scene.tweens.add({ targets: this, scaleX: this.pressScale, scaleY: this.pressScale, duration: 120, ease: 'Back.out' });
    }
    this.opts.onRelease?.();
  }

  setEnabled(on: boolean) {
    if (this.enabledFlag === on) return this;
    this.enabledFlag = on;
    if (!on) this.release();
    if (this.opts.bare) this.redraw();
    else this.setAlpha(on ? 1 : 0.35);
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
    if(this.scene.scale.height>=this.scene.scale.width && !this.opts.icon && !this.opts.bare) {
      this.label.setScale(Math.min(1,(this.opts.w-20)/Math.max(1,this.label.width)));
    }
    return this;
  }

  private redraw() {
    const { w, h } = this.opts;
    const accent = this.opts.accent ?? COLORS.cyan;
    const g = this.g;
    g.clear();
    const primary = this.opts.primary;
    const fill = primary ? (this.pressed ? 0x701632 : 0x932139) :
      this.pressed ? 0x343459 : this.selectedFlag ? 0x513353 : (this.opts.fill ?? COLORS.panel2);
    const hot = this.selectedFlag || this.pressed;
    if (this.opts.bare) {
      // 枠なし：選んでいる・押している間だけ、アイコンの後ろに淡い金の光
      if (hot) {
        const r = Math.min(w, h) / 2;
        g.fillStyle(GOLD, this.pressed ? 0.3 : 0.2);
        g.fillCircle(0, -11, r);
        g.lineStyle(2, GOLD, 0.8);
        g.strokeCircle(0, -11, r - 2);
      }
      this.label.setColor(this.selectedFlag ? css(COLORS.yellow) : css(COLORS.text));
      this.setScale(this.pressed ? 0.96 : 1);
      // 戦場の上に重なるので半透明（後ろの敵が見える）。選んでいる・押している間だけ濃く
      this.setAlpha(!this.enabledFlag ? 0.2 : this.pressed ? 0.9 : this.selectedFlag ? 0.68 : (this.opts.bareAlpha ?? 0.5));
      return;
    }
    if (this.opts.simple) {
      const edge = hot ? GOLD : accent;
      g.fillStyle(fill, hot ? 1 : 0.88).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
      g.lineStyle(hot ? 3 : 1.5, edge, hot ? 1 : 0.48).strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
      this.label.setColor(css(this.selectedFlag ? COLORS.yellow : COLORS.text));
      return;
    }
    if (this.plateImg) {
      // 絵の板：選んでいる・押している間は明るく、後ろに金の光
      if (hot) {
        g.fillStyle(GOLD, 0.18);
        g.fillRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 14);
      }
      this.plateImg.setTint(hot ? 0xffffff : 0xb8aac8);
      this.label.setColor(this.selectedFlag ? css(COLORS.yellow) : css(COLORS.text));
      this.label.setShadow(0, 2, '#1a0e06', 0, true, true).setStroke('#1a0e06', 4);
      this.setScale(this.pressed ? 0.96 : 1);
      return;
    }
    const key = buttonSkin(this.scene, fill, hot || primary ? 0xffd575 : accent, !!(hot || primary));
    if (!this.skin) {
      this.skin = this.scene.add.nineslice(0, 0, key, undefined, Math.max(w, 32), Math.max(h, 32), 16, 16, 16, 16);
      this.skin.setScale(Math.min(1, w / 32), Math.min(1, h / 32));
      this.addAt(this.skin, 0);
      this.label.setShadow(0, 2, '#100d21', 0, true, true);
    } else if (this.skin.texture.key !== key) {
      this.skin.setTexture(key);
      this.skin.updateUVs();
    }
    if (this.selectedFlag) {
      g.lineStyle(3, GOLD, 0.62).strokeRoundedRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 10);
    }
    const textColor = css(this.selectedFlag ? COLORS.yellow : primary ? 0xfff1cb : COLORS.text);
    if (this.label.style.color !== textColor) this.label.setColor(textColor);
  }
}

/** 0〜1 の横棒ゲージ（暗い溝・上が明るい中身・光沢・10%ごとの目盛り・金の縁） */
export function drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, t: number, color: number, back = 0x140c1c) {
  const r = Math.min(4, h / 2);
  g.fillStyle(back, 0.95);
  g.fillRoundedRect(x, y, w, h, r);
  g.fillStyle(0x000000, 0.35);
  g.fillRect(x + 2, y + 2, w - 4, Math.max(1, h * 0.3));
  const fw = Math.max(0, Math.min(1, t)) * (w - 4);
  if (fw > 0.5) {
    const C = Phaser.Display.Color.IntegerToColor(color);
    g.fillStyle(C.clone().darken(18).color, 1);
    g.fillRect(x + 2, y + 2, fw, h - 4);
    g.fillStyle(color, 1);
    g.fillRect(x + 2, y + 2, fw, Math.max(1, (h - 4) * 0.62));
    g.fillStyle(0xffffff, 0.32);
    g.fillRect(x + 2, y + 2, fw, Math.max(1, Math.floor((h - 4) / 4)));
    // 先端の光
    g.fillStyle(0xffffff, 0.45);
    g.fillRect(x + 2 + fw - 2, y + 2, 2, h - 4);
  }
  if (w >= 80 && h >= 8) {
    g.fillStyle(0x000000, 0.28);
    for (let k = 1; k < 10; k++) g.fillRect(x + 2 + ((w - 4) * k) / 10, y + 2, 1, h - 4);
  }
  g.lineStyle(1.5, GOLD_DARK, 1);
  g.strokeRoundedRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
  g.lineStyle(1, GOLD, 0.45);
  g.strokeRoundedRect(x - 1, y - 1, w + 2, h + 2, r + 1);
}

/** 帯（リボン）：真ん中が明るく、両端に菱形 */
export function drawRibbon(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h: number, color: number) {
  const C = Phaser.Display.Color.IntegerToColor(color);
  const dark = C.clone().darken(40).color;
  // 端の切れ込み
  g.fillStyle(dark, 0.95);
  g.fillTriangle(cx - w / 2 - 26, cy - h / 2 + 6, cx - w / 2 + 4, cy - h / 2 + 6, cx - w / 2 + 4, cy + h / 2 - 6);
  g.fillTriangle(cx - w / 2 - 26, cy + h / 2 - 6, cx - w / 2 - 10, cy, cx - w / 2 + 4, cy + h / 2 - 6);
  g.fillTriangle(cx + w / 2 + 26, cy - h / 2 + 6, cx + w / 2 - 4, cy - h / 2 + 6, cx + w / 2 - 4, cy + h / 2 - 6);
  g.fillTriangle(cx + w / 2 + 26, cy + h / 2 - 6, cx + w / 2 + 10, cy, cx + w / 2 - 4, cy + h / 2 - 6);
  gradientRect(g, cx - w / 2, cy - h / 2, w, h, 0x3a2a52, 0x140c20, 0.94, 6);
  g.fillStyle(color, 0.14);
  g.fillRect(cx - w / 2, cy - h / 2 + 4, w, h - 8);
  g.lineStyle(2, color, 0.95);
  g.lineBetween(cx - w / 2, cy - h / 2 + 3, cx + w / 2, cy - h / 2 + 3);
  g.lineBetween(cx - w / 2, cy + h / 2 - 3, cx + w / 2, cy + h / 2 - 3);
  g.lineStyle(1, color, 0.4);
  g.lineBetween(cx - w / 2, cy - h / 2 + 8, cx + w / 2, cy - h / 2 + 8);
  g.lineBetween(cx - w / 2, cy + h / 2 - 8, cx + w / 2, cy + h / 2 - 8);
  g.fillStyle(color, 1);
  diamond(g, cx - w / 2 + 18, cy, 6);
  diamond(g, cx + w / 2 - 18, cy, 6);
  g.fillStyle(0xffffff, 0.8);
  diamond(g, cx - w / 2 + 18, cy, 2.5);
  diamond(g, cx + w / 2 - 18, cy, 2.5);
}

/** 半透明の丸い札（ヒント・状態表示の背景） */
export function drawPill(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h: number, edge: number = GOLD) {
  g.fillStyle(0x0c0814, 0.72);
  g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  g.lineStyle(1.5, edge, 0.7);
  g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  g.fillStyle(edge, 0.9);
  diamond(g, cx - w / 2 + h / 2, cy, 4);
  diamond(g, cx + w / 2 - h / 2, cy, 4);
}

// ---------- リッチな部品（カード・きらめき・見出し・モーダル） ----------

export type CardTier = 'R' | 'SR' | 'SSR' | 'plain' | 'passive';
const TIER: Record<CardTier, { edge: number; top: number; bottom: number; glow: number }> = {
  R: { edge: 0x6ab0ff, top: 0x243958, bottom: 0x11142d, glow: 0 },
  SR: { edge: 0xd77bff, top: 0x45285e, bottom: 0x1c1228, glow: 0.18 },
  SSR: { edge: 0xffdb7e, top: 0x56354c, bottom: 0x120f27, glow: 0.22 },
  plain: { edge: 0x7a6496, top: 0x34284a, bottom: 0x1a1426, glow: 0 },
  passive: { edge: 0x50d6c7, top: 0x16454e, bottom: 0x0d2031, glow: 0 },
};

/** レア度で色の変わるカード（上が明るいグラデーション・縁の光・角の宝石） */
export function drawCard(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, tier: CardTier, opts: { selected?: boolean; dim?: boolean; pedestal?: { x: number; y: number; w: number } } = {}) {
  const t = TIER[tier];
  const a = opts.dim ? 0.55 : 1;
  g.fillStyle(0x000000, 0.4 * a);
  g.fillRoundedRect(x + 2, y + 4, w, h, 9);
  if (t.glow > 0 || opts.selected) {
    g.lineStyle(10, opts.selected ? GOLD : t.edge, (opts.selected ? 0.3 : t.glow) * a);
    g.strokeRoundedRect(x - 3, y - 3, w + 6, h + 6, 12);
  }
  gradientRect(g, x, y, w, h, opts.selected ? Phaser.Display.Color.IntegerToColor(t.top).lighten(12).color : t.top, t.bottom, 0.96 * a, 9);
  // 足元の光（キャラが立つ台）：キャラを置くカードだけ、キャラの足元に
  if (opts.pedestal) {
    const p = opts.pedestal;
    const light = opts.selected ? GOLD : t.edge;
    const r = Math.min(p.w * 0.47, (p.y - y - 14) / 2);
    g.fillStyle(light, 0.11 * a).fillCircle(p.x, p.y - r - 5, r);
    g.lineStyle(1.5, light, 0.28 * a).strokeCircle(p.x, p.y - r - 5, r);
    g.fillStyle(light, 0.2 * a).fillEllipse(p.x, p.y - 2, p.w, p.w * 0.2);
    g.lineStyle(1.5, light, 0.8 * a).strokeEllipse(p.x, p.y - 2, p.w, p.w * 0.2);
    g.fillStyle(0x000000, 0.28 * a);
    g.fillEllipse(p.x, p.y - 2, p.w * 0.6, p.w * 0.1);
  }
  g.lineStyle(opts.selected ? 4 : 2.5, opts.selected ? GOLD : t.edge, (opts.selected ? 1 : 0.85) * a);
  g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 9);
  g.lineStyle(1, 0xffffff, 0.12 * a);
  g.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, 6);
  if (opts.selected) {
    for (const dx of [0, w]) for (const dy of [0, h]) {
      const sx = dx ? -1 : 1, sy = dy ? -1 : 1;
      cornerOrnament(g, x + dx + 5 * sx, y + dy + 5 * sy, sx, sy, 14, a);
    }
  }
  if (tier !== 'plain' && tier !== 'R') {
    g.fillStyle(t.edge, a);
    diamond(g, x + w / 2, y + 2, 5);
    diamond(g, x + w / 2, y + h - 2, 5);
  }
}

/** 星のきらめき（SSR のカードなど）。container に入れて一緒に消える */
export function sparkles(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, color = 0xffe8a8, count = 4) {
  for (let i = 0; i < count; i++) {
    const s = scene.add.graphics();
    s.fillStyle(color, 1);
    diamond(s, 0, 0, 5);
    s.fillStyle(0xffffff, 1);
    s.fillRect(-0.75, -9, 1.5, 18);
    s.fillRect(-9, -0.75, 18, 1.5);
    s.setPosition(x + 10 + Math.random() * (w - 20), y + 10 + Math.random() * (h - 20)).setScale(0).setAlpha(0.9);
    parent.add(s);
    scene.tweens.add({
      targets: s,
      scale: { from: 0, to: 0.8 },
      alpha: { from: 1, to: 0 },
      duration: 900,
      delay: i * 450 + Math.random() * 600,
      repeat: -1,
      repeatDelay: 1200 + Math.random() * 1400,
      onRepeat: () => s.setPosition(x + 10 + Math.random() * (w - 20), y + 10 + Math.random() * (h - 20)),
    });
  }
}

/** 画面上部の見出し帯（暗い帯・金の線・菱形の飾り・題名） */
export function headerBar(scene: Phaser.Scene, title: string, sub = '') {
  const bar = scene.add.container(0, 0);
  const g = scene.add.graphics();
  bar.add(g);
  gradientRect(g, -640, -8, 2560, 66, 0x222541, 0x100f24, 0.97, 0);
  g.fillGradientStyle(0x63334c, 0x222541, 0x401939, 0x100f24, 1).fillRect(-10, 0, 524, 56);
  g.lineStyle(2, GOLD, 0.95).lineBetween(-640, 57, 1920, 57);
  g.lineStyle(1, GOLD_DARK, 1).lineBetween(-640, 60, 1920, 60);
  if (!title) return bar;
  g.fillStyle(GOLD, 1);
  diamond(g, 22, 28, 10);
  g.fillStyle(0x923254, 1);
  diamond(g, 22, 28, 7);
  g.fillStyle(0xffedaf, 1);
  diamond(g, 22, 28, 3.5);
  const t = textJP(scene, 42, 28, title, 29, 0xffe39b, { stroke: '#1a0e16', strokeThickness: 4 }).setOrigin(0, 0.5);
  bar.add(t);
  if (sub) {
    const tall=scene.scale.height>=scene.scale.width;
    const sx = tall?318:78+t.width;
    g.lineStyle(1, GOLD, 0.7).lineBetween(sx - 17, 16, sx - 17, 40);
    const desc = textJP(scene, sx, 30, sub, tall?19:18, COLORS.text).setOrigin(0, 0.5);
    if (desc.width > 674 - sx) desc.setScale(Math.max(0.1, (674 - sx) / desc.width));
    bar.add(desc);
  }
  return bar;
}

export interface Modal {
  /** 中身を入れる入れ物 */
  c: Phaser.GameObjects.Container;
  /** モーダル全体（消すときはこれ） */
  root: Phaser.GameObjects.Container;
  x: number;
  y: number;
  w: number;
  h: number;
  close: () => void;
}

/**
 * 画面を暗くして大きなパネルを出す（後ろはタップできない）。題名の札・閉じるボタン付き。
 * 開くときは少し拡大しながら現れる（`instant` で演出なし：同じモーダルを描き直すとき）
 */
export function openModal(scene: Phaser.Scene, title: string, opts: { w?: number; h?: number; onClose?: () => void; closable?: boolean; instant?: boolean; accent?: number } = {}): Modal {
  const w = opts.w ?? 1200;
  const h = opts.h ?? 660;
  const c = scene.add.container(0, 0).setDepth(100);
  const dim = scene.add.graphics();
  dim.fillStyle(0x07040c, 0.8);
  dim.fillRect(-640, -360, 2560, 1440);
  const block = scene.add.zone(640, 360, 2560, 1440).setInteractive();
  c.add([dim, block]);
  const body = scene.add.container(640, 360);
  c.add(body);
  const x = (1280 - w) / 2;
  const y = (720 - h) / 2;
  const tall=scene.scale.height>=scene.scale.width;
  if(tall)c.setData('portrait-heading',true);
  portraitPage(scene,[band(y-5,y+h+8,x-8,x+w+8)],c);
  const inner = scene.add.container(-640, -360);
  body.add(inner);
  const g = scene.add.graphics();
  drawFrame(g, x, y, w, h, 0.98, 0x241c34);
  // 題名の札（中央上）
  const plateW = Math.max(260, title.length * 30 + 80);
  const pg = scene.add.graphics();
  gradientRect(pg, 640 - plateW / 2, y - 22, plateW, 50, 0x5a4220, 0x2a1c10, 1, 10);
  pg.lineStyle(2.5, GOLD, 1);
  pg.strokeRoundedRect(640 - plateW / 2, y - 22, plateW, 50, 10);
  pg.fillStyle(GOLD, 1);
  diamond(pg, 640 - plateW / 2, y + 3, 7);
  diamond(pg, 640 + plateW / 2, y + 3, 7);
  const label=textJP(scene,640,y+3,title,28,COLORS.yellow).setOrigin(.5).setStroke('#1a0e06',6);
  if(tall){
    pg.clear();
    drawFrame(pg,304,-254,672,86,.99,0x241c34);
    const room=opts.closable===false?614:464;
    label.setPosition(323+room/2,-211).setScale(Math.min(1,room/label.width));
  }
  inner.add([g,pg,label]);
  const close = () => {
    c.destroy(true);
    opts.onClose?.();
  };
  if (opts.closable !== false) {
    const btn = new NeonButton(scene, tall?880:x + w - 78, tall?-211:y + 44, { w: tall?158:120, h: tall?80:54, label: '閉じる', size: tall?26:20, accent: COLORS.magenta, onPress: close }).setName('modal-close');
    inner.add(btn);
  }
  if (!opts.instant) {
    body.setScale(tall?1:0.9).setAlpha(0);
    dim.setAlpha(0);
    scene.tweens.add({ targets: body, scale: 1, alpha: 1, duration: 180, ease: 'Back.out' });
    scene.tweens.add({ targets: dim, alpha: 1, duration: 150 });
  }
  return { c: inner, root: c, x, y, w, h, close: () => close() };
}

/** 見出し（金の菱形と下線） */
export function sectionTitle(scene: Phaser.Scene, x: number, y: number, s: string, w = 300, color: number = COLORS.yellow) {
  const g = scene.add.graphics();
  g.fillStyle(GOLD, 1);
  diamond(g, x + 6, y + 12, 5);
  g.lineStyle(1.5, GOLD, 0.7);
  g.lineBetween(x, y + 30, x + w, y + 30);
  g.lineStyle(1, GOLD, 0.25);
  g.lineBetween(x, y + 33, x + w * 0.6, y + 33);
  const t = textJP(scene, x + 18, y, s, 20, color);
  return [g, t] as Phaser.GameObjects.GameObject[];
}

/** 星の列（覚醒）：★6 までは金の★（空きは暗く）、その上は赤星が左から金の★を置き換える */
export function starRow(scene: Phaser.Scene, x: number, y: number, stars: number, size = 18) {
  const c = scene.add.container(x, y);
  c.add(scene.add.image(0, 1, starStrip(scene, stars)).setOrigin(0).setDisplaySize(size * 6, size));
  return c;
}

/** 画面に入る時のフェード（暗い紫から） */
export function fadeIn(scene: Phaser.Scene, ms = 220) {
  scene.cameras.main.fadeIn(ms, 20, 16, 32);
}

/**
 * 細かい文字を大きく読む（DECISIONS 356）：画面いっぱいの板に大きな字で出す。どこをタップしても閉じる。
 * 板は場面の一番上（深さ 2000）に出すので、modal の中からでも使える。
 */
export function openZoomText(scene: Phaser.Scene, title: string, body: string) {
  audio.select();
  if(scene.scale.height>=scene.scale.width) return readingPanel(scene,title,[['',body]]);
  const layer = scene.add.container(0, 0).setDepth(2000).setName('zoom-text');
  const dim = scene.add.graphics();
  dim.fillStyle(0x07040c, 0.78);
  dim.fillRect(-640, -360, 2560, 1440);
  const block = scene.add.zone(640, 360, 2560, 1440).setInteractive().setName('zoom-close');
  // 開いた指を離したときに閉じないよう、一拍おいてから閉じられるように
  const opened = scene.time.now;
  block.on('pointerup', () => {
    if (scene.time.now - opened > 150) layer.destroy(true);
  });
  const W = 1040;
  const x = 640 - W / 2;
  const t = textJP(scene, x + 44, 0, title, 34, COLORS.yellow).setStroke('#1a0e06', 5);
  let size = 28;
  let b = textJP(scene, x + 44, 0, body, size, COLORS.text, { wordWrap: { width: W - 88, useAdvancedWrap: true }, lineSpacing: 8 });
  // 長いときは画面に収まるまで少しずつ小さく（それでも 22 より小さくしない）
  while (b.height > 560 && size > 22) {
    b.destroy();
    size -= 2;
    b = textJP(scene, x + 44, 0, body, size, COLORS.text, { wordWrap: { width: W - 88, useAdvancedWrap: true }, lineSpacing: 6 });
  }
  const H = 70 + b.height + 56;
  const y0 = Math.max(10, 360 - H / 2);
  t.y = y0 + 24;
  b.y = y0 + 78;
  const g = scene.add.graphics();
  drawFrame(g, x, y0, W, H, 0.98, 0x241c34);
  const hint = textJP(scene, 640, y0 + H - 12, 'タップで閉じる', 18, COLORS.dim).setOrigin(0.5, 1);
  layer.add([dim, block, g, t, b, hint]);
  return layer;
}

/**
 * タップで拡大できる場所（右下に虫めがねの印）。中身は押した時に作る（数値が変わっても最新を出す）。
 * 押した場所の下にあるボタンをふさがないよう、文字だけの範囲に置くこと。
 */
export function zoomArea(scene: Phaser.Scene, parent: Phaser.GameObjects.Container | null, x: number, y: number, w: number, h: number, content: () => { title: string; body: string }, name = 'zoom-area') {
  const z = scene.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).setName(name);
  z.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p.getDistance() > 12) return;
    const c = content();
    openZoomText(scene, c.title, c.body);
  });
  const g = scene.add.graphics();
  // 印は右下（上の見出しやボタンと重ねない）
  const ix = x + w - 12;
  const iy = y + h - 10;
  g.fillStyle(0x140c1c, 0.75);
  g.fillCircle(ix, iy, 12);
  g.lineStyle(2.5, GOLD, 0.95);
  g.strokeCircle(ix - 2, iy - 2, 5.5);
  g.lineBetween(ix + 2, iy + 2, ix + 7, iy + 7);
  if (parent) parent.add([z, g]);
  return z;
}

/**
 * 連鎖の効果アイコンを横に並べる（複合効果もすべて）。アイコンの下に短い数値（「+30%」など）。
 * 着弾の大技（SSR）も最後に同じ形で並べる。左上が (x, y)。DECISIONS 389・390
 */
export function linkIconRow(scene: Phaser.Scene, x: number, y: number, lk: LinkDef, size = 40, opts: { tags?: boolean; gap?: number } = {}): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const gap = opts.gap ?? Math.round(size * 0.15);
  let cx = 0;
  for (const p of linkParts(lk)) {
    const key = linkIconKey(p.kind);
    if (scene.textures.exists(key)) c.add(scene.add.image(cx + size / 2, size / 2, key).setDisplaySize(size, size));
    if (opts.tags !== false) {
      const t = textJP(scene, cx + size / 2, size - 2, linkPartTag(p), Math.max(10, Math.round(size * 0.32)), 0xffffff).setOrigin(0.5, 0.5).setStroke('#0c1612', Math.max(3, Math.round(size * 0.1)));
      c.add(t);
    }
    cx += size + gap;
  }
  // 着弾の大技（SSR）も、ほかの効果と同じく1つのアイコン＋札（DECISIONS 390）
  if (lk.awaken) {
    const key = awakenIconKey(lk.awaken.kind);
    if (scene.textures.exists(key)) c.add(scene.add.image(cx + size / 2, size / 2, key).setDisplaySize(size, size));
    if (opts.tags !== false) c.add(textJP(scene, cx + size / 2, size - 2, awakenTag(lk.awaken.kind), Math.max(10, Math.round(size * 0.32)), 0xffffff).setOrigin(0.5, 0.5).setStroke('#0c1612', Math.max(3, Math.round(size * 0.1))));
    cx += size + gap;
  }
  c.setSize(Math.max(0, cx - gap), size);
  return c;
}
