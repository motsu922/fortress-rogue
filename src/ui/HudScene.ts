import Phaser from 'phaser';
import { blend } from '../rendering/blend';
import { audio } from '../audio/audio';
import { PLAYER_TEAM } from '../core/battle';
import type { BattleEvent, TankState } from '../core/types';
import { POWER_MAX, POWER_MIN, WIND_MAX } from '../data/balance';
import { TANKS, weaponLabel } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { PILOTS } from '../data/pilots';
import { TEAM_PALETTES } from '../rendering/palette';
import { fitIcon, tankTextureKey, UNIT_SCALE } from '../rendering/sprites';
import type { BattleScene } from './BattleScene';
import { services } from './services';
import { settings } from './settings';
import { COLORS, NeonButton, css, drawBar, panel, textJP, textPX } from './widgets';

const PANEL_Y = 560;
/** 角度スライダー（画面右端・目盛り付き）。上端=90°、下端=0° */
const SLIDER = { x: 1236, top: 208, bottom: 528, panelX: 1190, panelW: 84 };
const angleToY = (a: number) => SLIDER.bottom - (a / 90) * (SLIDER.bottom - SLIDER.top);
const yToAngle = (y: number) => Math.round(Phaser.Math.Clamp(((SLIDER.bottom - y) / (SLIDER.bottom - SLIDER.top)) * 90, 0, 90));
const MINI_W = 240;
const MINI_H = 88;

interface FloatText {
  t: Phaser.GameObjects.Text;
  wx: number;
  wy: number;
  life: number;
  max: number;
}

export class HudScene extends Phaser.Scene {
  private bs!: BattleScene;
  private g!: Phaser.GameObjects.Graphics;
  private dyn!: Phaser.GameObjects.Graphics;
  private cards: { name: Phaser.GameObjects.Text; hp: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image; x: number; y: number; w: number; h: number; tank: TankState }[] = [];
  private windText!: Phaser.GameObjects.Text;
  private turnText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private angleText!: Phaser.GameObjects.Text;
  private powerText!: Phaser.GameObjects.Text;
  private lastShotText!: Phaser.GameObjects.Text;
  private moveText!: Phaser.GameObjects.Text;
  private delayText!: Phaser.GameObjects.Text;
  private orderIcons: { icon: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }[] = [];
  private controls: NeonButton[] = [];
  private weaponBtns: NeonButton[] = [];
  private fire!: NeonButton;
  private floats: FloatText[] = [];
  private miniTex!: Phaser.Textures.CanvasTexture;
  private miniVersion = -1;
  private perfText!: Phaser.GameObjects.Text;
  private pauseLayer: Phaser.GameObjects.Container | null = null;
  private powerDrag = false;
  private offscreen: Phaser.GameObjects.Text[] = [];
  /** クリティカル演出：上下の黒帯と集中線 */
  private letterbox: Phaser.GameObjects.Rectangle[] = [];
  private speedLines!: Phaser.GameObjects.Graphics;
  private cine = false;

  constructor() {
    super('Hud');
  }

  init(data: { battle: BattleScene }) {
    this.bs = data.battle;
    this.cards = [];
    this.orderIcons = [];
    this.controls = [];
    this.weaponBtns = [];
    this.floats = [];
    this.miniVersion = -1;
    this.pauseLayer = null;
    this.offscreen = [];
  }

  create() {
    const b = this.bs.battle;
    // フィールドのドラッグでカメラ移動（HUD要素より背面）
    const drag = this.add.zone(640, (64 + PANEL_Y) / 2, 1280, PANEL_Y - 64).setInteractive();
    let last: { x: number; y: number } | null = null;
    drag.on('pointerdown', (p: Phaser.Input.Pointer) => (last = { x: p.x, y: p.y }));
    drag.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!last || !p.isDown) return;
      this.bs.pan(p.x - last.x, p.y - last.y);
      last = { x: p.x, y: p.y };
    });
    drag.on('pointerup', () => (last = null));
    this.input.on('pointerup', () => (last = null));
    // マウスホイールで角度調整
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => this.bs.cmdAngle(dy > 0 ? -1 : 1));

    this.g = this.add.graphics();
    this.dyn = this.add.graphics().setDepth(5); // ゲージ類は操作パネルより前面
    // 上部バー
    this.g.fillStyle(0x080a16, 0.82);
    this.g.fillRect(0, 0, 1280, 64);
    this.g.lineStyle(2, COLORS.cyan, 0.5);
    this.g.lineBetween(0, 64, 1280, 64);

    const player = b.tanks.find((t) => t.team === PLAYER_TEAM)!;
    const allies = b.tanks.filter((t) => t.team === PLAYER_TEAM);
    const enemies = b.tanks.filter((t) => t.team !== PLAYER_TEAM);
    // HP表示：1台なら大きく、複数なら行で並べる（敵が4台以上なら2列）
    const layout = (list: TankState[], x0: number, width: number) => {
      if (list.length === 1) return this.addCard(list[0], x0, 6, width, 52);
      const cols = list.length > 3 ? 2 : 1;
      const rows = Math.ceil(list.length / cols);
      const rh = Math.floor(58 / rows);
      const cw = Math.floor(width / cols) - (cols > 1 ? 4 : 0);
      list.forEach((t, i) => this.addCard(t, x0 + Math.floor(i / rows) * (cw + 8), 4 + (i % rows) * rh, cw, rh));
    };
    layout(allies, 10, 400);
    layout(enemies, 870, 400);

    // 中央：風・ターン
    this.turnText = textPX(this, 640, 10, 'TURN 1', 12, COLORS.dim).setOrigin(0.5, 0);
    this.windText = textJP(this, 640, 28, '', 16, COLORS.text).setOrigin(0.5, 0);
    this.statusText = textJP(this, 640, 74, '', 22, COLORS.yellow).setOrigin(0.5, 0).setShadow(0, 2, '#000', 4, true, true);

    // 行動順
    textPX(this, 12, 72, 'NEXT', 10, COLORS.dim);
    for (let i = 0; i < 5; i++) {
      const icon = this.add.image(76 + i * 52, 98, tankTextureKey('storm', 0, 0)).setOrigin(0.5, 1).setScale(UNIT_SCALE);
      const label = textPX(this, 76 + i * 52, 100, '', 8, COLORS.dim).setOrigin(0.5, 0);
      this.orderIcons.push({ icon, label });
    }

    // ミニマップ
    const mk = 'minimap';
    if (this.textures.exists(mk)) this.textures.remove(mk);
    this.miniTex = this.textures.createCanvas(mk, MINI_W, MINI_H)!;
    this.add.image(1280 - MINI_W - 12, 72, mk).setOrigin(0, 0).setAlpha(0.9);

    // 下部操作パネル
    panel(this, 4, PANEL_Y, 1272, 156, COLORS.cyan, 0.9);
    const by = PANEL_Y + 78;
    const mkBtn = (x: number, y: number, w: number, h: number, label: string, fn: () => void, opts: Partial<ConstructorParameters<typeof NeonButton>[3]> = {}) => {
      const btn = new NeonButton(this, x, y, { w, h, label, onPress: fn, ...opts });
      this.controls.push(btn);
      return btn;
    };
    // 移動
    textJP(this, 20, PANEL_Y + 8, '移動', 14, COLORS.dim);
    mkBtn(62, by + 6, 84, 84, '◀', () => this.bs.cmdMove(-1), { size: 30, onRelease: () => this.bs.cmdMove(0), silent: true }).setName('move-left');
    mkBtn(154, by + 6, 84, 84, '▶', () => this.bs.cmdMove(1), { size: 30, onRelease: () => this.bs.cmdMove(0), silent: true }).setName('move-right');
    // ジャンプは右側（左手で移動・右手でジャンプを同時に押せる）
    this.jumpBtn = mkBtn(1081, by + 6, 74, 96, '↑', () => this.bs.cmdJump(), { size: 28, sub: 'JUMP', accent: COLORS.green });
    this.jumpBtn.setName('jump');
    this.moveText = textPX(this, 108, PANEL_Y + 10, '', 9, COLORS.dim).setOrigin(0.5, 0);
    // 角度
    textJP(this, 222, PANEL_Y + 8, '角度', 14, COLORS.dim);
    this.angleText = textPX(this, 320, PANEL_Y + 34, '45°', 22, COLORS.cyan).setOrigin(0.5, 0);
    mkBtn(254, by + 30, 64, 60, '－', () => this.bs.cmdAngle(-1), { size: 26, repeat: true }).setName('angle-down');
    mkBtn(386, by + 30, 64, 60, '＋', () => this.bs.cmdAngle(1), { size: 26, repeat: true }).setName('angle-up');
    mkBtn(320, by + 30, 56, 60, '⇄', () => this.bs.cmdFlip(), { size: 22, accent: COLORS.yellow }).setName('flip');
    this.createAngleSlider();
    // パワー
    textJP(this, 440, PANEL_Y + 8, 'パワー', 14, COLORS.dim);
    this.powerText = textPX(this, 790, PANEL_Y + 8, '60', 18, COLORS.yellow).setOrigin(1, 0);
    const charge = this.bs.chargeMode;
    if (!charge) {
      mkBtn(476, by + 30, 64, 60, '－', () => this.bs.cmdPower(-1), { size: 26, repeat: true, accent: COLORS.yellow }).setName('power-down');
      mkBtn(756, by + 30, 64, 60, '＋', () => this.bs.cmdPower(1), { size: 26, repeat: true, accent: COLORS.yellow }).setName('power-up');
    } else {
      textJP(this, 616, by + 14, '攻撃ボタン（Space）を長押しで溜めて、離して攻撃', 14, COLORS.yellow).setOrigin(0.5, 0);
    }
    this.lastShotText = textJP(this, 616, by + 42, '', 13, COLORS.dim).setOrigin(0.5, 0);
    const pz = this.add.zone(616, PANEL_Y + 52, 300, 40);
    if (!charge) pz.setInteractive({ useHandCursor: true });
    const setFromPointer = (p: Phaser.Input.Pointer) => {
      const t = Phaser.Math.Clamp((p.x - 468) / 296, 0, 1);
      this.bs.cmdSetPower(Math.round(POWER_MIN + t * (POWER_MAX - POWER_MIN)));
    };
    pz.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.powerDrag = true;
      setFromPointer(p);
    });
    pz.on('pointermove', (p: Phaser.Input.Pointer) => this.powerDrag && p.isDown && setFromPointer(p));
    pz.on('pointerup', () => (this.powerDrag = false));
    pz.on('pointerout', () => (this.powerDrag = false));
    // 武器
    textJP(this, 812, PANEL_Y + 8, '武器', 14, COLORS.dim);
    this.mkBtn = mkBtn;
    this.buildWeaponButtons(player);
    // 発射・ターン終了
    this.fire = mkBtn(1198, by - 10, 148, 92, '攻撃', () => this.bs.firePress(), {
      size: 32,
      sub: charge ? 'HOLD → RELEASE' : 'ATTACK',
      accent: COLORS.red,
      fill: 0x3a1020,
      onRelease: () => this.bs.fireRelease(),
    });
    // ボタン外で指を離しても発射する
    this.input.on('pointerup', () => this.bs.fireRelease());
    this.fire.setName('fire');
    mkBtn(1198, by + 56, 148, 36, 'ターン終了', () => this.bs.cmdEndTurn(), { size: 16, accent: COLORS.dim }).setName('end-turn');
    this.delayText = textPX(this, 1128, PANEL_Y + 8, '', 9, COLORS.cyan).setOrigin(0, 0);

    // メニュー・ズーム・練習モード
    new NeonButton(this, 440, 32, { w: 52, h: 44, label: '≡', size: 22, accent: COLORS.dim, onPress: () => this.togglePause() }).setName('menu');
    new NeonButton(this, 498, 32, { w: 52, h: 44, label: '視点', size: 13, accent: COLORS.dim, onPress: () => this.bs.toggleZoom() }).setName('zoom');
    if (this.bs.config.mode === 'practice') {
      const pb = new NeonButton(this, 790, 32, {
        w: 132,
        h: 44,
        label: '予測線 ON',
        size: 15,
        accent: COLORS.yellow,
        onPress: () => {
          this.bs.showPrediction = !this.bs.showPrediction;
          pb.setLabel(this.bs.showPrediction ? '予測線 ON' : '予測線 OFF');
        },
      });
      pb.setName('prediction');
    }

    this.perfText = textPX(this, 1268, 168, '', 9, COLORS.green).setOrigin(1, 0);
    this.speedLines = this.add.graphics().setDepth(94);
    this.letterbox = [
      this.add.rectangle(640, -50, 1280, 100, 0x000000, 1).setDepth(96),
      this.add.rectangle(640, 770, 1280, 100, 0x000000, 1).setDepth(96),
    ];
    this.bs.events.on('cinematic', (on: boolean) => {
      this.cine = on;
      this.tweens.killTweensOf(this.letterbox);
      this.tweens.add({ targets: this.letterbox[0], y: on ? 40 : -50, duration: on ? 140 : 300, ease: 'Cubic.out' });
      this.tweens.add({ targets: this.letterbox[1], y: on ? 680 : 770, duration: on ? 140 : 300, ease: 'Cubic.out' });
      if (!on) this.speedLines.clear();
    });

    this.bs.events.on('turnStart', (e: Extract<BattleEvent, { type: 'turnStart' }>) => this.onTurnStart(e));
    this.bs.events.on('perfect', () => {
      // 精密命中：白い閃光＋大きなバナー
      const fl = this.add.rectangle(640, 360, 1280, 720, 0xffffff, 0.45).setDepth(98).setBlendMode(blend.glow);
      this.tweens.add({ targets: fl, alpha: 0, duration: 260, onComplete: () => fl.destroy() });
      this.banner('PERFECT HIT', COLORS.magenta, true);
      const sub = textPX(this, 640, 318, 'CRITICAL!!', 22, COLORS.yellow).setOrigin(0.5).setDepth(100).setAlpha(0);
      sub.setShadow(0, 0, css(COLORS.yellow), 12, true, true);
      this.tweens.add({ targets: sub, alpha: 1, x: { from: 560, to: 640 }, duration: 180, delay: 120, ease: 'Back.out' });
      this.tweens.add({ targets: sub, alpha: 0, delay: 1250, duration: 300, onComplete: () => sub.destroy() });
    });
    this.bs.events.on('destroyed', (e: Extract<BattleEvent, { type: 'destroyed' }>) => {
      const t = b.tanks[e.unitId];
      this.banner(e.cause === 'fall' ? `${t.name} 落下撃破` : `${t.name} 撃破`, COLORS.red, false);
    });
    this.onTurnStart({ type: 'turnStart', tick: 0, unitId: b.activeId, wind: b.wind, turn: b.turn });
    this.setupKeyboard();
  }

  private mkBtn!: (x: number, y: number, w: number, h: number, label: string, fn: () => void, opts?: Partial<ConstructorParameters<typeof NeonButton>[3]>) => NeonButton;

  /** 行動中の自機に合わせて武器ボタンを作り直す（3台それぞれ武器が違う） */
  private buildWeaponButtons(t: TankState) {
    const b = this.bs.battle;
    for (const old of this.weaponBtns) {
      this.controls.splice(this.controls.indexOf(old), 1);
      old.destroy();
    }
    this.weaponBtns = [];
    const by = PANEL_Y + 78;
    b.defOf(t).weapons.forEach((wid, i) => {
      const w = WEAPONS[wid];
      const d = Math.round(b.delays[w.delayKey] * (b.defOf(t).weaponDelayMult ?? 1) * b.defOf(t).delayMult);
      const btn = this.mkBtn(848 + i * 78, by + 6, 72, 96, weaponLabel(b.defOf(t), wid, w.name), () => this.bs.cmdWeapon(i), {
        size: 13,
        sub: `D${d}`,
        accent: w.fx.color,
      });
      btn.setName(`weapon-${i}`);
      this.weaponBtns.push(btn);
    });
    this.weaponsFor = t.id;
  }
  private weaponsFor = -1;

  private addCard(t: TankState, x: number, y: number, w: number, h = 52) {
    const def = TANKS[t.defId];
    const pilot = t.pilotId ? PILOTS[t.pilotId] : null;
    const ci = Math.min(2, t.team);
    const big = h > 30;
    const icon = this.add.image(x + (big ? 22 : 12), y + h / 2 + (big ? 8 : 5), tankTextureKey(t.defId, ci, 0)).setOrigin(0.5, 1);
    fitIcon(icon, big ? 40 : 22, big ? 40 : 20);
    // 表示はキャラクター（職業）名。装備品は名前の後ろに小さく
    const label = big ? `${t.name}  ${def.name}${pilot ? `（${pilot.name}）` : ''}` : `${t.name} ${def.name}`;
    const name = textJP(this, x + (big ? 46 : 26), y + (big ? 2 : Math.max(0, h / 2 - 8)), label, big ? 16 : 11, TEAM_PALETTES[ci].neon);
    const hp = textPX(this, x + w, y + (big ? 6 : Math.max(1, h / 2 - 4)), '', big ? 11 : 7, COLORS.text).setOrigin(1, 0);
    this.cards.push({ name, hp, icon, x, y, w, h, tank: t });
  }

  private jumpBtn!: NeonButton;
  private sliderReadout!: Phaser.GameObjects.Text;
  private sliderDragging = false;

  /** 画面右端の目盛り付き角度スライダー：つまみの位置＝角度。タップした目盛りへ即移動し、離した位置で止まる */
  private createAngleSlider() {
    for (let a = 0; a <= 90; a += 15) {
      textPX(this, SLIDER.x - 16, angleToY(a), `${a}`, 9, COLORS.dim).setOrigin(1, 0.5).setDepth(6);
    }
    textJP(this, SLIDER.panelX + SLIDER.panelW / 2, SLIDER.top - 30, '角度', 13, COLORS.cyan).setOrigin(0.5, 0.5).setDepth(6);
    this.sliderReadout = textPX(this, SLIDER.panelX - 10, angleToY(45), '45°', 22, COLORS.cyan).setOrigin(1, 0.5).setDepth(7);
    this.sliderReadout.setStroke('#000000', 6);
    const zone = this.add
      .zone(SLIDER.panelX + SLIDER.panelW / 2, (SLIDER.top + SLIDER.bottom) / 2, SLIDER.panelW + 20, SLIDER.bottom - SLIDER.top + 60)
      .setInteractive({ useHandCursor: true });
    zone.setName('angle-slider');
    const apply = (y: number) => {
      const a = this.bs.battle.active;
      if (!a || !this.bs.isPlayerTurn) return;
      const target = yToAngle(y);
      if (target !== a.angle) {
        this.bs.cmdAngle(target - a.angle);
        audio.tick();
      }
    };
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.bs.isPlayerTurn) return;
      this.sliderDragging = true;
      this.bs.aiming = true;
      apply(p.y);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.sliderDragging && p.isDown) apply(p.y);
    });
    this.input.on('pointerup', () => {
      this.sliderDragging = false;
      this.bs.aiming = false;
    });
  }

  private drawAngleSlider(g: Phaser.GameObjects.Graphics, angle: number, facing: number, last: number | undefined, mine: boolean) {
    const { x, top, bottom, panelX, panelW } = SLIDER;
    const active = mine && this.sliderDragging;
    // 背景パネル
    g.fillStyle(0x080a16, 0.78);
    g.fillRoundedRect(panelX, top - 44, panelW, bottom - top + 64, 8);
    g.lineStyle(2, COLORS.cyan, active ? 0.9 : 0.45);
    g.strokeRoundedRect(panelX, top - 44, panelW, bottom - top + 64, 8);
    // 目盛り（5°ごと、15°ごとに長く）
    for (let a = 0; a <= 90; a += 5) {
      const y = angleToY(a);
      const major = a % 15 === 0;
      g.fillStyle(0xffffff, major ? 0.55 : 0.22);
      g.fillRect(x - (major ? 12 : 7), y, major ? 10 : 5, 1);
    }
    // トラックと現在値までの発光
    g.fillStyle(0x1a2040, 1);
    g.fillRect(x - 3, top, 6, bottom - top);
    const ky = angleToY(angle);
    g.fillStyle(COLORS.cyan, mine ? 0.9 : 0.35);
    g.fillRect(x - 3, ky, 6, bottom - ky);
    // 前回の角度（マゼンタの▶）
    if (last !== undefined) {
      const ly = angleToY(last);
      g.fillStyle(COLORS.magenta, 1);
      g.fillTriangle(x + 8, ly, x + 16, ly - 5, x + 16, ly + 5);
    }
    // つまみ（砲身の向きを示す線入り）
    const kw = active ? 50 : 44;
    const kh = active ? 26 : 22;
    if (active) {
      g.fillStyle(COLORS.cyan, 0.25);
      g.fillRoundedRect(x - kw / 2 - 5, ky - kh / 2 - 5, kw + 10, kh + 10, 8);
    }
    g.fillStyle(mine ? 0x123048 : 0x1a1e30, 1);
    g.fillRoundedRect(x - kw / 2, ky - kh / 2, kw, kh, 6);
    g.lineStyle(2, mine ? COLORS.cyan : COLORS.dim, 1);
    g.strokeRoundedRect(x - kw / 2, ky - kh / 2, kw, kh, 6);
    const ar = (angle * Math.PI) / 180;
    const cx = x - (facing > 0 ? 10 : -10);
    g.lineStyle(3, mine ? 0xffffff : COLORS.dim, 1);
    g.lineBetween(cx, ky + 6, cx + Math.cos(ar) * 16 * facing, ky + 6 - Math.sin(ar) * 16);
    // 角度の数字はつまみの左（指で隠れない位置）
    this.sliderReadout
      .setText(`${Number.isInteger(angle) ? angle : angle.toFixed(1)}°`)
      .setY(ky)
      .setScale(active ? 1.35 : 1)
      .setAlpha(mine ? 1 : 0.5);
  }

  private onTurnStart(e: Extract<BattleEvent, { type: 'turnStart' }>) {
    const t = this.bs.battle.tanks[e.unitId];
    if (!t) return;
    if (t.team === PLAYER_TEAM) {
      if (t.controller === 'human' && this.weaponsFor !== t.id) this.buildWeaponButtons(t);
      const allies = this.bs.battle.tanks.filter((u) => u.team === PLAYER_TEAM).length;
      this.banner(allies > 1 ? `${t.name} YOUR TURN` : 'YOUR TURN', COLORS.cyan, false);
      if (e.turn <= 3 && t.controller === 'human') {
        const tip = this.bs.chargeMode ? '右端のスライダーで角度 ／ 攻撃ボタン長押しで溜めて離す' : '右端のスライダーで角度 ／ パワーを決めて攻撃';
        const hint = textJP(this, 640, 300, tip, 18, COLORS.text).setOrigin(0.5).setDepth(100).setStroke('#000000', 4);
        this.tweens.add({ targets: hint, alpha: 0, delay: 2600, duration: 600, onComplete: () => hint.destroy() });
      }
    }
    else this.banner(`${t.name} TURN`, COLORS.red, false);
  }

  private banner(text: string, color: number, big: boolean) {
    const isPx = /^[\x20-\x7e]+$/.test(text);
    const t = (isPx ? textPX : textJP)(this, 640, 250, text, big ? 52 : isPx ? 30 : 36, color).setOrigin(0.5).setDepth(100);
    t.setShadow(0, 0, css(color), 16, true, true);
    t.setScale(big ? 2.2 : 1.4).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: big ? 160 : 200, ease: 'Back.out' });
    this.tweens.add({ targets: t, alpha: 0, y: 230, delay: big ? 1100 : 750, duration: 350, onComplete: () => t.destroy() });
    if (big) {
      const ring = this.add.graphics().setDepth(99);
      ring.lineStyle(4, color, 1);
      ring.strokeRect(-300, -50, 600, 100);
      ring.setPosition(640, 250);
      this.tweens.add({ targets: ring, scaleX: 1.6, scaleY: 1.6, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
    }
  }

  private setupKeyboard() {
    const kb = this.input.keyboard;
    if (!kb) return;
    const bs = this.bs;
    const held = new Set<string>();
    kb.on('keydown', (ev: KeyboardEvent) => {
      audio.resume();
      const fine = ev.shiftKey ? 0.1 : 1;
      switch (ev.code) {
        case 'ArrowLeft':
        case 'KeyA':
          held.add('L');
          bs.cmdMove(-1);
          break;
        case 'ArrowRight':
        case 'KeyD':
          held.add('R');
          bs.cmdMove(1);
          break;
        case 'ArrowUp':
        case 'KeyW':
          bs.cmdAngle(fine);
          break;
        case 'ArrowDown':
        case 'KeyS':
          bs.cmdAngle(-fine);
          break;
        case 'KeyE':
        case 'PageUp':
          if (!bs.chargeMode) bs.cmdPower(fine);
          break;
        case 'KeyQ':
        case 'PageDown':
          if (!bs.chargeMode) bs.cmdPower(-fine);
          break;
        case 'Digit1':
          bs.cmdWeapon(0);
          break;
        case 'Digit2':
          bs.cmdWeapon(1);
          break;
        case 'Digit3':
          bs.cmdWeapon(2);
          break;
        case 'KeyJ':
          bs.cmdJump();
          break;
        case 'KeyF':
          bs.cmdFlip();
          break;
        case 'Space':
          if (!ev.repeat) bs.firePress();
          break;
        case 'Enter':
          bs.cmdEndTurn();
          break;
        case 'KeyZ':
          bs.toggleZoom();
          break;
        case 'Escape':
          this.togglePause();
          break;
      }
    });
    kb.on('keyup', (ev: KeyboardEvent) => {
      if (ev.code === 'Space') bs.fireRelease();
      if (ev.code === 'ArrowLeft' || ev.code === 'KeyA') held.delete('L');
      if (ev.code === 'ArrowRight' || ev.code === 'KeyD') held.delete('R');
      if (ev.code.startsWith('Arrow') || ev.code === 'KeyA' || ev.code === 'KeyD') {
        bs.cmdMove(held.has('L') ? -1 : held.has('R') ? 1 : 0);
      }
    });
  }

  private togglePause() {
    if (this.pauseLayer) {
      this.pauseLayer.destroy();
      this.pauseLayer = null;
      this.scene.resume('Battle');
      return;
    }
    this.scene.pause('Battle');
    const c = this.add.container(0, 0).setDepth(200);
    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.65);
    bg.fillRect(0, 0, 1280, 720);
    c.add(bg);
    c.add(textPX(this, 640, 230, 'PAUSE', 32, COLORS.cyan).setOrigin(0.5));
    c.add(new NeonButton(this, 640, 330, { w: 320, h: 64, label: '再開', size: 24, onPress: () => this.togglePause() }));
    c.add(
      new NeonButton(this, 640, 410, {
        w: 320,
        h: 64,
        label: 'リトライ',
        size: 24,
        accent: COLORS.yellow,
        onPress: () => {
          const cfg = { ...this.bs.config, seed: undefined };
          this.scene.stop('Battle');
          this.scene.start('Battle', { config: cfg });
        },
      }),
    );
    c.add(
      new NeonButton(this, 640, 490, {
        w: 320,
        h: 64,
        label: 'タイトルへ',
        size: 24,
        accent: COLORS.magenta,
        onPress: () => {
          this.scene.stop('Battle');
          this.scene.start('Title');
        },
      }),
    );
    this.pauseLayer = c;
  }

  update(_t: number, deltaMs: number) {
    const b = this.bs.battle;
    const dt = Math.min(50, deltaMs) / 1000;
    const g = this.dyn;
    g.clear();
    // HPカード
    for (const c of this.cards) {
      const t = c.tank;
      const ci = Math.min(2, t.team);
      const big = c.h > 30;
      const col = t.alive ? TEAM_PALETTES[ci].neon : 0x444455;
      if (big) drawBar(g, c.x + 46, c.y + 24, c.w - 46, 18, t.hp / t.maxHp, col);
      else {
        const bx = c.x + Math.min(110, c.w * 0.45);
        drawBar(g, bx, c.y + 3, c.w - (bx - c.x) - 44, Math.max(6, c.h - 7), t.hp / t.maxHp, col);
      }
      c.hp.setText(t.alive ? (big ? `${t.hp}/${t.maxHp}` : `${t.hp}`) : t.deathCause === 'fall' ? 'FALL' : 'DOWN');
      c.icon.setAlpha(t.alive ? 1 : 0.35);
      c.name.setAlpha(t.alive ? 1 : 0.45);
      if (b.activeId === t.id && b.phase !== 'over') {
        g.lineStyle(2, TEAM_PALETTES[ci].neon, 0.4 + Math.sin(this.time.now / 150) * 0.3);
        g.strokeRect(c.x - 2, c.y - 1, c.w + 4, c.h);
      }
    }
    // 風
    const wind = b.wind;
    const arrows = wind === 0 ? '・' : (wind > 0 ? '▶' : '◀').repeat(Math.min(5, Math.ceil(Math.abs(wind) / 2)));
    this.windText.setText(`風 ${wind > 0 ? arrows + ' ' : ''}${Math.abs(wind)}${wind < 0 ? ' ' + arrows : ''}`);
    const wx = 560;
    g.fillStyle(0x060814, 1);
    g.fillRect(wx, 50, 160, 8);
    g.fillStyle(wind >= 0 ? COLORS.cyan : COLORS.magenta, 1);
    const ww = (Math.abs(wind) / WIND_MAX) * 78;
    g.fillRect(wind >= 0 ? wx + 80 : wx + 80 - ww, 51, ww, 6);
    g.fillStyle(0xffffff, 1);
    g.fillRect(wx + 79, 49, 2, 10);
    this.turnText.setText(`TURN ${b.turn}`);

    // 状態表示
    const a = b.active;
    const mine = this.bs.isPlayerTurn;
    let status = '';
    if (b.phase === 'over') status = b.result === 'victory' ? '勝利!' : '敗北…';
    else if (a && a.controller !== 'human' && b.phase === 'aiming') status = this.bs.ai.thinking ? `${a.name} 思考中…` : `${a.name} 照準中`;
    this.statusText.setText(status);

    // 行動順
    const fc = b.forecast(5);
    this.orderIcons.forEach((o, i) => {
      const e = fc[i];
      if (!e) {
        o.icon.setVisible(false);
        o.label.setText('');
        return;
      }
      const t = b.tanks[e.unitId];
      const ci = Math.min(2, t.team);
      o.icon.setVisible(true).setTexture(tankTextureKey(t.defId, ci, 0)).setFlipX(t.team !== PLAYER_TEAM);
      fitIcon(o.icon, 46, 42);
      o.label.setText(i === 0 ? 'NOW' : `${Math.round(e.time - fc[0].time)}`).setColor(css(TEAM_PALETTES[ci].neon));
      g.lineStyle(i === 0 ? 2 : 1, TEAM_PALETTES[ci].neon, i === 0 ? 1 : 0.5);
      g.strokeRect(o.icon.x - 24, 70, 48, 44);
    });

    // 操作パネル
    for (const c of this.controls) c.setEnabled(mine);
    this.jumpBtn.setEnabled(mine && this.bs.canJump);
    if (a) {
      const def = b.defOf(a);
      const human = b.tanks.find((t) => t.team === PLAYER_TEAM)!;
      const shown = mine ? a : human;
      this.angleText.setText(`${Number.isInteger(shown.angle) ? shown.angle : shown.angle.toFixed(1)}°`);
      const charging = mine ? this.bs.charge : null;
      const power = charging ? charging.power : shown.power;
      this.powerText.setText(charging ? `${Math.floor(power)}` : `${Number.isInteger(power) ? power : power.toFixed(1)}`);
      this.lastShotText.setText(shown.lastShot ? `前回 ${shown.lastShot.angle}° / ${shown.lastShot.power}` : '');
      // パワーゲージ
      const px = 468;
      const pw = 296;
      const pt = (power - POWER_MIN) / (POWER_MAX - POWER_MIN);
      // 溜め中は赤→黄の発光ゲージ
      const barCol = charging ? (pt > 0.85 ? COLORS.red : pt > 0.5 ? 0xff9a3d : COLORS.yellow) : COLORS.yellow;
      if (charging) {
        g.fillStyle(barCol, 0.25 + Math.sin(this.time.now / 60) * 0.1);
        g.fillRect(px - 4, PANEL_Y + 30, pw + 8, 34);
      }
      drawBar(g, px, PANEL_Y + 34, pw, 26, pt, barCol);
      if (charging) {
        const hx = px + 2 + pt * (pw - 4);
        g.fillStyle(0xffffff, 1);
        g.fillRect(hx - 1, PANEL_Y + 32, 3, 30);
      }
      for (let i = 1; i < 10; i++) {
        g.fillStyle(0xffffff, 0.15);
        g.fillRect(px + (pw * i) / 10, PANEL_Y + 36, 1, 22);
      }
      if (shown.lastShot) {
        const lx = px + ((shown.lastShot.power - POWER_MIN) / (POWER_MAX - POWER_MIN)) * pw;
        g.fillStyle(COLORS.magenta, 1);
        g.fillTriangle(lx - 5, PANEL_Y + 30, lx + 5, PANEL_Y + 30, lx, PANEL_Y + 37);
      }
      // 移動ゲージ
      const remain = mine ? Math.max(0, def.moveRange - a.moveUsed) / def.moveRange : 0;
      drawBar(g, 20, PANEL_Y + 26, 176, 10, remain, COLORS.green);
      this.moveText.setText(mine ? `${Math.round(def.moveRange - a.moveUsed)}px` : '');
      // 武器
      const hdef = TANKS[shown.defId];
      this.weaponBtns.forEach((btn, i) => btn.setSelected(hdef.weapons[i] === shown.weaponId));
      // この行動のディレイ予告
      this.delayText.setText(mine ? `DELAY ${b.delayFor(a, true)}` : '');
      this.drawAngleSlider(g, shown.angle, shown.facing, shown.lastShot?.angle, mine);
    }

    this.drawMinimap(g);
    if (this.cine) {
      // 集中線（毎フレームちらつかせる）
      const sl = this.speedLines;
      sl.clear();
      for (let i = 0; i < 42; i++) {
        const a = Math.random() * Math.PI * 2;
        const r0 = 230 + Math.random() * 120;
        const r1 = r0 + 260 + Math.random() * 300;
        sl.lineStyle(1 + Math.random() * 3, 0xffffff, 0.18 + Math.random() * 0.25);
        sl.lineBetween(640 + Math.cos(a) * r0, 360 + Math.sin(a) * r0 * 0.7, 640 + Math.cos(a) * r1, 360 + Math.sin(a) * r1 * 0.7);
      }
    }
    this.updateFloats(dt);
    this.drawOffscreen();

    if (settings.showFps) {
      const p = this.bs.perf;
      this.perfText.setText(`FPS ${p.fps.toFixed(0)}  SIM ${p.simMs.toFixed(1)}ms  FRAME ${p.frameMs.toFixed(1)}ms\nBG ${(services.bg?.lastRenderMs ?? 0).toFixed(1)}ms  FX ${this.bs.effects.count}  AI ${this.bs.ai.lastThinkMs.toFixed(0)}ms`);
    } else this.perfText.setText('');
  }

  private drawMinimap(g: Phaser.GameObjects.Graphics) {
    const b = this.bs.battle;
    const terr = b.terrain;
    const sx = terr.width / MINI_W;
    const sy = terr.height / MINI_H;
    if (this.miniVersion !== this.bs.terrainVersion) {
      this.miniVersion = this.bs.terrainVersion;
      const ctx = this.miniTex.context;
      const img = ctx.createImageData(MINI_W, MINI_H);
      for (let y = 0; y < MINI_H; y++)
        for (let x = 0; x < MINI_W; x++) {
          const o = (y * MINI_W + x) * 4;
          const solid = terr.isSolid(Math.floor(x * sx + sx / 2), Math.floor(y * sy + sy / 2));
          img.data[o] = solid ? 120 : 10;
          img.data[o + 1] = solid ? 96 : 14;
          img.data[o + 2] = solid ? 80 : 32;
          img.data[o + 3] = solid ? 255 : 170;
        }
      ctx.putImageData(img, 0, 0);
      this.miniTex.refresh();
    }
    const ox = 1280 - MINI_W - 12;
    const oy = 72;
    g.lineStyle(1, COLORS.cyan, 0.6);
    g.strokeRect(ox - 1, oy - 1, MINI_W + 2, MINI_H + 2);
    const cam = this.bs.cameras.main;
    const v = cam.worldView;
    g.lineStyle(1, 0xffffff, 0.7);
    g.strokeRect(ox + v.x / sx, oy + v.y / sy, v.width / sx, v.height / sy);
    for (const t of b.tanks) {
      if (!t.alive) continue;
      const ci = Math.min(2, t.team);
      g.fillStyle(TEAM_PALETTES[ci].neon, 1);
      g.fillRect(ox + t.x / sx - 3, oy + Math.min(t.y, terr.height) / sy - 5, 6, 5);
    }
    for (const p of b.projectiles) {
      g.fillStyle(0xffffff, 1);
      g.fillRect(ox + p.x / sx - 1, oy + Math.max(0, p.y) / sy - 1, 3, 3);
    }
  }

  private worldToScreen(wx: number, wy: number) {
    const cam = this.bs.cameras.main;
    const v = cam.worldView;
    return { x: (wx - v.x) * cam.zoom, y: (wy - v.y) * cam.zoom };
  }

  private updateFloats(dt: number) {
    const pop = this.bs.popups;
    while (pop.length) {
      const p = pop.shift()!;
      const isPx = /^[\x20-\x7e]+$/.test(p.text);
      const t = (isPx ? textPX : textJP)(this, 0, 0, p.text, p.big ? (isPx ? 22 : 30) : isPx ? 12 : 18, p.color).setOrigin(0.5).setDepth(90);
      t.setStroke('#000000', 4);
      this.floats.push({ t, wx: p.x, wy: p.y, life: 0, max: p.big ? 1.6 : 1.1 });
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life += dt;
      const s = this.worldToScreen(f.wx, f.wy);
      const k = f.life / f.max;
      f.t.setPosition(Phaser.Math.Clamp(s.x, 110, 1170), Phaser.Math.Clamp(s.y - k * 40, 130, PANEL_Y - 20));
      f.t.setAlpha(k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25);
      f.t.setScale(f.life < 0.1 ? 1.6 - f.life * 6 : 1);
      if (f.life >= f.max) {
        f.t.destroy();
        this.floats.splice(i, 1);
      }
    }
  }

  /** 画面外の敵・弾の方向表示 */
  private drawOffscreen() {
    const b = this.bs.battle;
    const g = this.dyn;
    let n = 0;
    const show = (wx: number, wy: number, color: number, label: string) => {
      const s = this.worldToScreen(wx, wy);
      const inX = s.x >= 0 && s.x <= 1280;
      const inY = s.y >= 64 && s.y <= PANEL_Y;
      if (inX && inY) return;
      const x = Phaser.Math.Clamp(s.x, 30, SLIDER.panelX - 130); // 右端は角度スライダーと角度表示を避ける
      const y = Phaser.Math.Clamp(s.y, 130, PANEL_Y - 24);
      g.fillStyle(color, 0.9);
      if (s.x < 0) g.fillTriangle(x - 18, y, x - 4, y - 9, x - 4, y + 9);
      else if (s.x > 1280) g.fillTriangle(x + 18, y, x + 4, y - 9, x + 4, y + 9);
      else if (s.y < 64) g.fillTriangle(x, y - 66 + 8, x - 9, y - 50, x + 9, y - 50);
      else g.fillTriangle(x, y + 18, x - 9, y + 4, x + 9, y + 4);
      let t = this.offscreen[n];
      if (!t) {
        t = textPX(this, 0, 0, '', 9, color).setOrigin(0.5);
        this.offscreen.push(t);
      }
      t.setText(label).setColor(css(color)).setPosition(s.x < 0 ? x + 18 : s.x > 1280 ? x - 18 : x, s.y < 64 ? y - 38 : y).setVisible(true);
      n++;
    };
    const a = b.active;
    for (const t of b.tanks) {
      if (!t.alive || t.team === PLAYER_TEAM) continue;
      const ci = Math.min(2, t.team);
      const dist = a ? Math.round(Math.abs(t.x - a.x)) : 0;
      show(t.x, t.y - 8, TEAM_PALETTES[ci].neon, `${dist}`);
    }
    for (const p of b.projectiles) if (p.y < -10) show(p.x, p.y, 0xffffff, `↑${Math.round(-p.y)}`);
    for (let i = n; i < this.offscreen.length; i++) this.offscreen[i].setVisible(false);
  }
}
