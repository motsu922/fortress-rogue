import { portraitPage, portraitTip, band } from './portraitLayout';
/**
 * はじめての案内の指さし（DECISIONS 260）：名前の付いたボタン・枠を探して、金の輪と矢印でここを押すと示す。
 * 段（steps）は「いま画面にある、いちばん先の段」を出す。モーダルを閉じて戻れば前の段に戻る。
 * 案内の物は押せない（下のボタンをそのまま押せる）。押せるのは「とばす」だけ。
 */
import Phaser from 'phaser';
import { COLORS, GOLD, NeonButton, panel, textJP } from './widgets';

export interface GuideStep {
  /** 吹き出しの文 */
  text: string;
  /** 指す物の名前（setName）。いくつか書けば、最初に見つかった物 */
  target: string | string[];
  /** この段を出してよいか（足りない条件があれば前の段に戻る） */
  when?: () => boolean;
}

/** 名前で探す（コンテナの中も。見えていない物は除く） */
export function findNamed(scene: Phaser.Scene, name: string): Phaser.GameObjects.GameObject | null {
  const walk = (list: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.GameObject | null => {
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i] as Phaser.GameObjects.GameObject & { visible?: boolean; list?: Phaser.GameObjects.GameObject[] };
      if (!o.active || o.visible === false) continue;
      if (o.name === name) return o;
      if (o instanceof Phaser.GameObjects.Container) {
        const r = walk(o.list);
        if (r) return r;
      }
    }
    return null;
  };
  return walk(scene.children.list);
}

/** 物の画面上の四角（取れなければ null） */
export function boundsOf(o: Phaser.GameObjects.GameObject | null): Phaser.Geom.Rectangle | null {
  // 大きさを持つコンテナ（ボタン）は、その大きさで（中の文字だけの四角にしない）
  if (o instanceof Phaser.GameObjects.Container && o.width > 0 && o.height > 0) {
    const m = o.getWorldTransformMatrix();
    const w = o.width * Math.abs(m.scaleX);
    const h = o.height * Math.abs(m.scaleY);
    return new Phaser.Geom.Rectangle(m.tx - w / 2, m.ty - h / 2, w, h);
  }
  const b = o as unknown as { getBounds?: () => Phaser.Geom.Rectangle };
  if (!o || typeof b.getBounds !== 'function') return null;
  const r = b.getBounds();
  return r.width > 0 && r.height > 0 ? r : null;
}

/** 指す印（はねる金の矢印と広がる輪）。親の container に入れて、毎フレーム place で動かす */
export function pointerMark(scene: Phaser.Scene) {
  const c = scene.add.container(0, 0);
  const ring = scene.add.graphics();
  const arrow = scene.add.graphics();
  arrow.fillStyle(GOLD, 1);
  arrow.fillTriangle(0, 0, -18, -30, 18, -30);
  arrow.lineStyle(3, 0x1a0e06, 0.8);
  arrow.strokeTriangle(0, 0, -18, -30, 18, -30);
  c.add([ring, arrow]);
  let t = 0;
  const place = (r: Phaser.Geom.Rectangle, dt: number) => {
    t += dt;
    const k = (t % 900) / 900;
    ring.clear();
    ring.lineStyle(4, GOLD, 1 - k * 0.8);
    const pad = 6 + k * 10;
    ring.strokeRoundedRect(r.x - pad, r.y - pad, r.width + pad * 2, r.height + pad * 2, 14);
    ring.lineStyle(2, 0xfff0c0, 0.9);
    ring.strokeRoundedRect(r.x - 4, r.y - 4, r.width + 8, r.height + 8, 12);
    // 矢印は上から（上が詰まっていれば下から）
    const up = r.y > 70;
    const bob = Math.sin((t / 450) * Math.PI) * 8;
    arrow.setPosition(r.centerX, up ? r.y - 10 - bob : r.bottom + 10 + bob);
    arrow.setAngle(up ? 0 : 180);
  };
  return { c, place };
}

/** 段つきの案内（選ぶ画面・召喚の画面で使う） */
export class Guide {
  private root: Phaser.GameObjects.Container;
  private mark: ReturnType<typeof pointerMark>;
  private bubble: Phaser.GameObjects.Container;
  private bubbleText: Phaser.GameObjects.Text;
  private bubbleBg: Phaser.GameObjects.Graphics;
  private skipBtn: NeonButton;
  private stepIdx = -1;
  private finished = false;
  private onUpdate = (_t: number, dt: number) => this.update(dt);

  constructor(
    private scene: Phaser.Scene,
    private opts: { title: string; steps: GuideStep[]; done: () => boolean; onDone: () => void; onSkip: () => void; depth?: number },
  ) {
    this.root = scene.add.container(0, 0).setDepth(opts.depth ?? 1500);
    this.root.once('destroy',()=>portraitTip(scene));
    this.mark = pointerMark(scene);
    this.bubble = scene.add.container(0, 0);
    this.bubbleBg = scene.add.graphics();
    this.bubbleText = textJP(scene, 0, 0, '', 19, COLORS.text, { align: 'left', lineSpacing: 6, wordWrap: { width: 430, useAdvancedWrap: true } }).setOrigin(0, 0);
    const head = textJP(scene, 0, 0, opts.title, 15, COLORS.yellow).setOrigin(0, 0).setName('guide-head');
    this.skipBtn = new NeonButton(scene, 0, 0, { w: 96, h: 36, label: 'とばす', size: 14, accent: COLORS.dim, onPress: () => this.skip() }).setName('guide-skip');
    this.bubble.add([this.bubbleBg, head, this.bubbleText, this.skipBtn]);
    this.root.add([this.mark.c, this.bubble]);
    this.root.setVisible(false);
    scene.events.on('update', this.onUpdate);
    scene.events.once('shutdown', () => this.destroy());
  }

  get alive() {
    return !this.finished;
  }

  private skip() {
    if (this.finished) return;
    this.opts.onSkip();
    this.destroy();
  }

  destroy() {
    if (this.finished && !this.root.active) return;
    this.finished = true;
    this.scene.events.off('update', this.onUpdate);
    this.root.destroy(true);
  }

  private update(dt: number) {
    if (this.finished) return;
    if (this.opts.done()) {
      this.finished = true;
      this.scene.events.off('update', this.onUpdate);
      this.root.destroy(true);
      this.opts.onDone();
      return;
    }
    // いちばん先の、出せる段
    let idx = -1;
    let rect: Phaser.Geom.Rectangle | null = null;
    for (let i = this.opts.steps.length - 1; i >= 0; i--) {
      const s = this.opts.steps[i];
      if (s.when && !s.when()) continue;
      const names = Array.isArray(s.target) ? s.target : [s.target];
      let r: Phaser.Geom.Rectangle | null = null;
      for (const n of names) if (!r) r = boundsOf(findNamed(this.scene, n));
      if (r) {
        idx = i;
        rect = r;
        break;
      }
    }
    if (!rect) {
      if(this.root.visible) portraitTip(this.scene);
      this.root.setVisible(false);
      return;
    }
    if(!this.root.visible) this.stepIdx=-1;
    this.root.setVisible(true);
    // いつも一番上に
    this.scene.children.bringToTop(this.root);
    this.mark.place(rect, dt);
    if (idx !== this.stepIdx) {
      this.stepIdx = idx;
      this.bubbleText.setText(`${this.opts.steps[idx].text}`);
      this.layoutBubble();
    }
    this.positionBubble(rect);
  }

  private bw = 480;
  private bh = 100;
  private layoutBubble() {
    const W = this.bw;
    const H = this.bubbleText.height + 74;
    this.bh = H;
    portraitTip(this.scene,H);
    this.bubbleBg.clear();
    const g = this.bubbleBg;
    g.fillStyle(0x140a1c, 0.94).fillRoundedRect(0, 0, W, H, 12);
    g.lineStyle(2, GOLD, 0.9).strokeRoundedRect(0, 0, W, H, 12);
    const head = this.bubble.getByName('guide-head') as Phaser.GameObjects.Text;
    head.setPosition(18, 10);
    this.bubbleText.setPosition(18, 34);
    this.skipBtn.setPosition(W - 58, H - 24);
  }

  private positionBubble(r: Phaser.Geom.Rectangle) {
    if(this.scene.scale.height>=this.scene.scale.width){
      this.bubble.setPosition(400,805);
      return;
    }
    const W = this.bw;
    const H = this.bh;
    const cam = this.scene.cameras.main;
    const left = cam.worldView.x + 8;
    const right = cam.worldView.right - 8;
    let x = Phaser.Math.Clamp(r.centerX - W / 2, left, right - W);
    // 下が空いていれば下、なければ上。どちらも無理なら横
    let y: number;
    if (r.bottom + 56 + H < 712) y = r.bottom + 56;
    else if (r.y - 56 - H > 8) y = r.y - 56 - H;
    else {
      y = Phaser.Math.Clamp(r.centerY - H / 2, 8, 712 - H);
      x = r.centerX > 640 ? Math.max(left, r.x - 24 - W) : Math.min(right - W, r.right + 24);
    }
    this.bubble.setPosition(Math.round(x), Math.round(y));
  }
}

/** 文の札（はじめ・おわりの説明）。「OK」で閉じる。贈り物の行も出せる */
export function guideCard(scene: Phaser.Scene, o: { title: string; text: string; gift?: string; ok?: string; skip?: () => void; onOk: () => void; depth?: number }) {
  const c = scene.add.container(0, 0).setDepth(o.depth ?? 1600);
  portraitPage(scene,[band(0,720,284,996)],c);
  const block = scene.add.zone(640, 360, 2560, 1440).setInteractive();
  const veil = scene.add.graphics();
  veil.fillStyle(0x000000, 0.45).fillRect(-640, -360, 2560, 1440);
  const W = 680;
  const body = textJP(scene, 640, 0, o.text, 20, COLORS.text, { align: 'center', lineSpacing: 8, wordWrap: { width: W - 70, useAdvancedWrap: true } }).setOrigin(0.5, 0);
  const giftH = o.gift ? 44 : 0;
  const H = body.height + 150 + giftH;
  const y0 = 360 - H / 2;
  body.setY(y0 + 60);
  const g = panel(scene, 640 - W / 2, y0, W, H, COLORS.line, 0.96);
  const head = textJP(scene, 640, y0 + 18, o.title, 22, COLORS.yellow).setOrigin(0.5, 0);
  c.add([block, veil, g, head, body]);
  if (o.gift) c.add(textJP(scene, 640, y0 + 70 + body.height, `贈り物：${o.gift}`, 19, 0x7affc8).setOrigin(0.5, 0).setName('guide-gift'));
  const close = () => {
    c.destroy(true);
  };
  const ok = new NeonButton(scene, o.skip ? 640 + 110 : 640, y0 + H - 42, { w: 200, h: 52, label: o.ok ?? 'OK', size: 21, accent: GOLD, onPress: () => {
    close();
    o.onOk();
  } }).setName('guide-ok');
  c.add(ok);
  if (o.skip) {
    const sk = o.skip;
    c.add(new NeonButton(scene, 640 - 130, y0 + H - 42, { w: 150, h: 46, label: 'とばす', size: 17, accent: COLORS.dim, onPress: () => {
      close();
      sk();
    } }).setName('guide-card-skip'));
  }
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 180 });
  return c;
}
