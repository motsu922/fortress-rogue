import { portraitPage, band } from './portraitLayout';
import Phaser from 'phaser';
import { heroTypeIcon } from './heroType';
import { requestSheets } from '../rendering/sheetLoader';
import { audio } from '../audio/audio';
import { planRitual, RITUAL_MS, SUMMON_COLORS, SUMMON_VIBRATION_MS } from '../data/summon';
import type { RitualPlan } from '../data/summon';
import { SummonAltar } from '../rendering/summonAltar';
import { vibrateFor } from '../platform/haptics';
import { pauseCoveredBackdrop } from './menuBg';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { PORTRAIT_H, hasPortrait, portraitKey } from '../data/portraits';
import { portraitCrop } from '../data/portraitFocus';
import { Effects } from '../effects/effects';
import { soulIcon } from './soulIcon';
import { initialStars } from '../meta/collection';
import type { PullResult } from '../meta/gacha';
import { blend } from '../rendering/blend';
import { FX_ATLAS } from '../rendering/sprites';
import { animStart, frameAt, sheetFor } from '../rendering/spriteSheets';
import type { AnimName, LoadedSheet } from '../rendering/spriteSheets';
import { gearIcon } from './gearIcon';
import { loadPortrait } from './portrait';
import { RARITY_COLOR } from './SelectScene';
import { COLORS, NeonButton, starRow, textJP, textPX } from './widgets';

/** 10連の札の大きさ */
const GRID_W = 196;
const GRID_H = 262;

/** 結果のドット絵キャラ（スプライトシートのコマを時間で送る） */
class Puppet {
  readonly img: Phaser.GameObjects.Image;
  private sheet: LoadedSheet | null;
  private anim: AnimName = 'idle';
  private t = 0;
  private then: AnimName | null = null;
  constructor(scene: Phaser.Scene, x: number, y: number, id: TankId, scale: number) {
    this.sheet = sheetFor(id);
    if (this.sheet) {
      this.img = scene.add.image(x, y, this.sheet.key, animStart(this.sheet, 'idle')).setOrigin(0.5, this.sheet.def.anchorY ?? 1).setScale(scale);
      if (this.sheet.def.tint !== undefined) this.img.setTint(this.sheet.def.tint);
    } else this.img = scene.add.image(x, y, FX_ATLAS, 'fx_glow').setScale(0.5);
  }
  /** 1回だけの動き（終わったら then の動きへ） */
  play(anim: AnimName, then: AnimName | null = 'idle') {
    this.anim = anim;
    this.t = 0;
    this.then = then;
  }
  update(dt: number) {
    if (!this.sheet || !this.img.active) return;
    this.t += dt;
    const f = frameAt(this.sheet, this.anim, this.t);
    this.img.setFrame(f.index);
    if (f.done && this.then) {
      this.anim = this.then;
      this.then = null;
      this.t = 0;
    }
  }
}

export class SummonScene extends Phaser.Scene {
  private results: PullResult[] = [];
  private back: { scene: string; data?: object } = { scene: 'Gacha' };
  private fx!: Effects;
  private puppets: Puppet[] = [];
  private altar?: SummonAltar;
  private ritual!: RitualPlan;
  private stopVibration?: () => void;
  private elapsed = 0;
  phase: 'stage' | 'grid' | 'card' | 'done' = 'stage';
  /** 10連の札（DECISIONS 423） */
  private grid: { c: Phaser.GameObjects.Container; x: number; y: number; open: boolean }[] = [];
  private gridOn = false;
  private gridAllOpen = false;
  private gridFast = false;
  private gridNext = 0;
  private next = 0;
  private card: Phaser.GameObjects.Container | null = null;
  private hint!: Phaser.GameObjects.Text;

  constructor() {
    super('Summon');
  }

  init(data: { results: PullResult[]; back?: { scene: string; data?: object } }) {
    this.results = data.results ?? [];
    this.back = data.back ?? { scene: 'Gacha' };
    this.puppets = [];
    this.next = 0;
    this.card = null;
    this.phase = 'stage';
    this.cardReadyAt = 0;
    this.grid = [];
    this.gridOn = false;
    this.gridAllOpen = false;
    this.gridFast = false;
    this.gridNext = 0;
    this.elapsed = 0;
    this.ritual = planRitual(this.results, Math.random);
  }

  preload() {
    audio.preloadSfx('summon_alert');
    requestSheets(this, this.results.filter(r => r.banner === 'tank').map(r => r.id), undefined, true);
    if (this.results.length > 1 && !this.textures.exists('summon_crystal_r')) this.load.image('summon_crystal_r', 'summon/crystal_r.png');
    if (this.results.some(r => r.rarity === 'SSR') && !this.textures.exists('summon_logo_ssr')) this.load.image('summon_logo_ssr', 'summon/logo_ssr.png');
    if (this.results.some(r => r.isNew) && !this.textures.exists('summon_badge_new')) this.load.image('summon_badge_new', 'summon/badge_new.png');
  }

  create() {
    (window as unknown as { __summon?: SummonScene }).__summon = this;
    this.fx = new Effects(this, 280);
    if (!this.results.length) return this.finish();
    audio.playBgm('summon', 'summon');
    pauseCoveredBackdrop(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stopRitual());
    for (const k of this.textures.getTextureKeys()) {
      if (k.startsWith('summon_')) this.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.add.rectangle(640, 360, 2560, 1440, 0x09081c).setDepth(-1);
    const tall=this.scale.height>=this.scale.width;
    if(tall) portraitPage(this,[band(-175,895,314,966)]);
    this.altar = new SummonAltar(this);
    this.altar.draw(0, this.ritual);
    audio.crystalChord(false);
    this.cameras.main.fadeIn(180, 0, 0, 0);
    for (const id of new Set(this.results.filter(r => r.banner === 'tank').map(r => r.id))) {
      loadPortrait(this, id as TankId, () => undefined);
    }
    const count = this.results.length;
    const label = this.results[0].banner === 'tank' ? '英雄召喚' : '装備召喚';
    textJP(this, 640, tall?-96:22, count > 1 ? label + ' ×' + count : label, 23, COLORS.text).setOrigin(0.5, 0).setStroke('#0c0923', 5).setDepth(50);
    this.hint = textJP(this, 640, tall?785:696, 'タップで早送り', 18, COLORS.text).setOrigin(0.5, 1).setStroke('#0c0923', 5).setDepth(50);
    new NeonButton(this, tall?857:1186, tall?-78:40, { w: 168, h: 52, label: 'スキップ', tapHaptic: false, size: 18, accent: COLORS.dim, onPress: () => this.finish() }).setName('summon-skip').setDepth(2000);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!over.some(o => o.name === 'summon-skip')) this.tap(p);
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.tap());
    this.input.keyboard?.on('keydown-ENTER', () => this.tap());
  }

  update(_t: number, dms: number) {
    const dt = Math.min(50, dms) / 1000;
    this.fx.update(dt);
    for (const p of this.puppets) p.update(dt);
    if (this.phase !== 'stage' || !this.altar) return;
    const previous = this.elapsed;
    this.elapsed += Math.min(dms, 150);
    const crossed = (at: number | null) => at !== null && previous < at && this.elapsed >= at;
    const { alertAt, alertColor, vibrateAt } = this.ritual;
    this.altar.draw(this.elapsed, this.ritual);
    if (crossed(1710) && (alertAt === null || alertAt > 1710 || 1710 - alertAt > 500)) audio.crystalChord(true);
    if (alertColor && crossed(alertAt)) {
      // 赤・虹とも最初の音にだけ合わせて全面を白くし、虹の2音目までに色を見せる。
      this.cameras.main.flash(160, 255, 255, 255);
      audio.summonAlert(alertColor);
    }
    if (crossed(vibrateAt)) this.stopVibration = vibrateFor(SUMMON_VIBRATION_MS);
    if (this.elapsed >= RITUAL_MS) this.unseal();
  }

  private stopRitual() {
    this.stopVibration?.();
    this.stopVibration = undefined;
    this.altar?.root.destroy(true);
    this.altar = undefined;
    audio.charge(null);
  }

  /** 自動終了・早送りともに同じ結果へ。札をめくるまで色と効果音は共通。 */
  private unseal() {
    if (this.phase !== 'stage') return;
    this.stopRitual();
    this.hint.setVisible(false);
    if (this.results.length === 1) this.children.getByName('summon-skip')?.destroy();
    this.fx.emit({ tex: 'fx_ring', x: 640, y: 334, life: 0.46, scale: [0.5, 6], alpha: [0.96, 0], color: 0xffefc0, additive: true, depth: 1050 });
    if (this.results.length > 1) {
      audio.drop(0);
      this.openGrid();
    } else {
      this.phase = 'card';
      this.showCard(this.results[0]);
    }
  }

  private tap(p?: Phaser.Input.Pointer) {
    if (this.phase === 'stage') return this.unseal();
    if (this.phase === 'card') return this.closeCard();
    if (this.phase === 'grid') {
      if (!this.gridAllOpen) {
        this.gridFast = true;
        return;
      }
      // めくり終えたら：札を押すとその1体を大きく、ほかの所で一覧へ
      const i = p ? this.grid.findIndex((g) => Math.abs(p.worldX - g.x) < GRID_W / 2 && Math.abs(p.worldY - g.y) < GRID_H / 2) : -1;
      if (i >= 0) return this.openFromGrid(i);
      return this.finish();
    }
  }

  // ---------- 10連：札をまとめてめくる（DECISIONS 423） ----------
  private openGrid() {
    this.phase = 'grid';
    this.gridOn = true;
    this.hint.setVisible(true).setAlpha(1).setText('タップで早送り').setDepth(900);
    const o = this.add.container(0, 0).setDepth(800).setName('summon-grid');
    const dim = this.add.rectangle(640, 360, 2560, 1440, 0x08050c, 0);
    o.add(dim);
    this.tweens.add({ targets: dim, fillAlpha: 0.52, duration: 300 });
    const n = this.results.length;
    const tall=this.scale.height>=this.scale.width;
    const across=tall?3:5;
    const cols = Math.min(across, n);
    const rows = Math.ceil(n / across);
    if(tall){
      portraitPage(this,[band(-344,1036,290,990)],o);
      this.hint.setY(1000);
      (this.children.getByName("summon-skip") as Phaser.GameObjects.Container).setY(-283);
    }
    this.results.forEach((result, i) => {
      const col = i % across;
      const row = Math.floor(i / across);
      const inRow = row === rows - 1 ? n - row * across : cols;
      const x = 640 + (col - (inRow - 1) / 2) * (GRID_W + 30);
      const y = tall ? 360+(row-(rows-1)/2)*286 : rows === 1 ? 360 : row === 0 ? 212 : 500;
      const c = this.add.container(640, 334).setScale(0.15).setAngle((i - (n - 1) / 2) * 7).setAlpha(0)
        .setName('summon-slot-' + i).setData('resultId', result.id);
      c.add(this.cardBack());
      o.add(c);
      this.grid.push({ c, x, y, open: false });
      // 結晶が飛び上がって札になる
      this.tweens.add({ targets: c, x, y, angle: 0, scale: 1, alpha: 1, delay: 50 + i * 38, duration: 420, ease: 'Back.out' });
    });
    this.gridNext = 0;
    this.time.delayedCall(490 + n * 38, () => this.gridStep());
  }

  /** 未開封の札は全て同じ裏面。絵が読めない時も同じ印を出す。 */
  private cardBack() {
    const g = this.add.graphics();
    g.fillStyle(0x15152f, 1).fillRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    g.lineStyle(4, 0xe1b876).strokeRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    g.lineStyle(2, 0xe1b876, 0.55).strokeRoundedRect(-GRID_W / 2 + 9, -GRID_H / 2 + 9, GRID_W - 18, GRID_H - 18, 10);
    g.strokeCircle(0, 0, 65).strokeCircle(0, 0, 70);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      g.fillStyle(0xffdd93).fillCircle(68 * Math.cos(a), 68 * Math.sin(a), 4);
    }
    const glow = this.add.image(0, 0, FX_ATLAS, 'fx_glow').setTint(0x629cff).setBlendMode(blend.glow).setDisplaySize(185, 215);
    if (this.textures.exists('summon_crystal_r')) {
      const cr = this.add.image(0, 0, 'summon_crystal_r');
      return [g, glow, cr.setScale(95 / cr.height)];
    }
    g.fillStyle(0x8bedff).fillTriangle(0, -42, 22, 0, -22, 0).fillTriangle(0, 42, 22, 0, -22, 0);
    return [g, glow];
  }

  /** 次の札をめくる。SSR は一度ためてから、大きなカードで見せる */
  private gridStep() {
    if (this.phase === 'done') return;
    const i = this.gridNext;
    if (i >= this.results.length) return this.gridDone();
    const d = this.results[i]; // 元の抽選順をそのまま使う
    const slot = this.grid[i];
    const r = d.rarity;
    this.gridNext++;
    const flip = () =>
      this.flipCard(slot, d, () => {
        if (this.phase === 'done') return;
        if (r === 'SSR') {
          this.next = i;
          this.phase = 'card';
          this.showCard(d);
          return;
        }
        this.time.delayedCall(this.gridFast ? 40 : r === 'SR' ? 360 : 170, () => this.gridStep());
      });
    if (r === 'SSR') {
      // ため：札が金色に震える
      this.gridFast = false;
      const aura = this.add.image(slot.x, slot.y, FX_ATLAS, 'fx_glow').setTint(0xffd84d).setBlendMode(blend.glow).setScale(2).setAlpha(0).setDepth(805);
      this.tweens.add({ targets: aura, alpha: 0.9, scale: 3.4, duration: 650 });
      this.tweens.add({ targets: slot.c, angle: { from: -4, to: 4 }, duration: 60, yoyo: true, repeat: 5, onComplete: () => slot.c.setAngle(0) });
      audio.charge(80);
      this.time.delayedCall(700, () => {
        if (this.phase === 'done') return;
        audio.charge(null);
        this.tweens.add({ targets: aura, alpha: 0, duration: 400, onComplete: () => aura.destroy() });
        flip();
      });
    } else flip();
  }

  /** 札を裏返す（横に縮めて表に替え、また広げる） */
  private flipCard(slot: (typeof this.grid)[number], d: PullResult, then: () => void) {
    const r = d.rarity;
    this.tweens.add({
      targets: slot.c,
      scaleX: 0,
      duration: this.gridFast ? 50 : 90,
      ease: 'Quad.in',
      onComplete: () => {
        slot.c.removeAll(true);
        slot.c.add(this.cardFace(d));
        slot.open = true;
        const col = SUMMON_COLORS[r];
        if (r !== 'R') {
          this.fx.emit({ tex: 'fx_ring', x: slot.x, y: slot.y, life: 0.5, scale: [0.3, r === 'SSR' ? 3 : 2], alpha: [1, 0], color: col, additive: true, depth: 1150 });
          for (let k = 0; k < (r === 'SSR' ? 30 : 14); k++) {
            const a = Math.random() * Math.PI * 2;
            const v = 120 + Math.random() * 260;
            this.fx.emit({ tex: 'fx_shell', x: slot.x, y: slot.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2, life: 0.8, scale: [0.9, 0.1], alpha: [1, 0], color: [0xffffff, col], additive: true, depth: 1150 });
          }
        }
        audio.drop(r === 'SSR' ? 2 : r === 'SR' ? 1 : 0);
        this.tweens.add({ targets: slot.c, scaleX: 1, duration: this.gridFast ? 60 : 130, ease: 'Back.out', onComplete: then });
      },
    });
  }

  /** 札の表：一枚絵の上半身・レアリティ・名前・NEW */
  private cardFace(r: PullResult): Phaser.GameObjects.GameObject[] {
    const col = SUMMON_COLORS[r.rarity];
    const out: Phaser.GameObjects.GameObject[] = [];
    const g = this.add.graphics();
    g.fillStyle(r.rarity === 'SSR' ? 0x2a1c08 : r.rarity === 'SR' ? 0x22103a : 0x0e1a30, 1).fillRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    out.push(g);
    if (r.rarity !== 'R') out.push(this.add.image(0, -10, FX_ATLAS, 'fx_glow').setTint(col).setBlendMode(blend.glow).setScale(r.rarity === 'SSR' ? 2.6 : 2).setAlpha(0.5));
    const isTank = r.banner === 'tank';
    const t = isTank ? TANKS[r.id as TankId] : null;
    const name = t ? t.name : (PILOTS[r.id as PilotId]?.name ?? '');
    const picH = GRID_H - 64;
    if (t && hasPortrait(t.id)) {
      const make = (key: string) => {
        const src = this.textures.get(key).getSourceImage() as { width: number; height: number };
        const sc = (picH * 2.3) / src.height;
        const cw = Math.min(src.width, (GRID_W - 12) / sc);
        const ch = picH / sc;
        const { x: x0, y: y0 } = portraitCrop(t.id, cw, ch);
        const img = this.add.image(0, 0, key).setOrigin(0, 0).setScale(sc);
        img.setCrop(x0, y0, cw, ch);
        img.setPosition(-(x0 + cw / 2) * sc, -GRID_H / 2 + 6 - y0 * sc);
        return img;
      };
      const key0 = portraitKey(t.id);
      if (this.textures.exists(key0)) out.push(make(key0));
      else
        loadPortrait(this, t.id, (key) => {
          const parent = g.active ? g.parentContainer : null;
          if (parent) parent.addAt(make(key), parent.getIndex(g) + (r.rarity !== 'R' ? 2 : 1));
        });
    } else if (t) {
      const pup = new Puppet(this, 0, picH / 2 - GRID_H / 2 + 60, t.id, 1.6);
      out.push(pup.img);
      this.puppets.push(pup);
    }
    if (!t) out.push(gearIcon(this, 0, -10, r.id, 128, r.rarity));
    // 下の名前の帯
    const band = this.add.graphics();
    band.fillStyle(0x0a0608, 0.85).fillRect(-GRID_W / 2 + 4, GRID_H / 2 - 58, GRID_W - 8, 54);
    band.lineStyle(r.rarity === 'SSR' ? 6 : 4, col, 1).strokeRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    out.push(band);
    out.push(textJP(this, 0, GRID_H / 2 - 30, name, name.length > 6 ? 18 : 22, RARITY_COLOR[r.rarity]).setOrigin(0.5).setStroke('#1a0e06', 5));
    out.push(textPX(this, -GRID_W / 2 + 12, -GRID_H / 2 + 8, r.rarity, r.rarity === 'SSR' ? 30 : 26, RARITY_COLOR[r.rarity]).setStroke('#1a0e06', 6));
    if (r.soulTotal !== undefined) {
      out.push(soulIcon(this, GRID_W / 2 - 31, -GRID_H / 2 + 35, 44));
      out.push(textJP(this, GRID_W / 2 - 9, -GRID_H / 2 + 61, '魂 +1', 18, COLORS.cyan).setOrigin(1, 0).setStroke('#100d24', 5));
    }
    if (r.isNew) out.push(textPX(this, GRID_W / 2 - 10, -GRID_H / 2 + 12, 'NEW', 18, COLORS.yellow).setOrigin(1, 0).setStroke('#7a1a00', 5));
    return out;
  }

  private gridDone() {
    this.gridAllOpen = true;
    this.hint.setText('札を押すと詳しく・ほかの所をタップで一覧へ');
    this.tweens.add({ targets: this.hint, alpha: 0.5, duration: 700, yoyo: true, repeat: -1 });
  }

  /** めくり終えたあと：札を押してその1体を大きく見る */
  private openFromGrid(i: number) {
    const d = this.results[i];
    if (!d) return;
    this.next = i;
    this.phase = 'card';
    this.showCard(d);
  }

  /** 後ろで回る光の筋 */
  private rays(color: number, alpha: number) {
    const g = this.add.graphics({ x: 382, y: 364 });
    g.lineStyle(2, color, 0.57).strokeCircle(0, 0, 266).strokeCircle(0, 0, 274);
    g.lineStyle(1, color, 0.43).strokeCircle(0, 0, 302);
    g.fillStyle(color, alpha);
    const n = 24;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = a0 + Math.PI / n / 2;
      const x = Math.cos(a0), y = Math.sin(a0);
      g.lineBetween(x * 276, y * 276, x * (k % 3 ? 286 : 310), y * (k % 3 ? 286 : 310));
      g.fillTriangle(0, 0, x * 266, y * 266, Math.cos(a1) * 266, Math.sin(a1) * 266);
      if (k % 3 === 0) {
        g.fillStyle(0xfff0be, 0.85).fillCircle(x * 302, y * 302, 5);
        g.fillStyle(color, alpha);
      }
    }
    g.setBlendMode(blend.glow);
    this.tweens.add({ targets: g, angle: 360, duration: 24000, repeat: -1 });
    return g;
  }

  private showCard(r: PullResult) {
    if (this.phase === 'done') return;
    const ssr = r.rarity === 'SSR';
    const col = RARITY_COLOR[r.rarity];
    const o = this.add.container(0, 0).setDepth(1000);
    o.setName('summon-card').setData('resultId', r.id).setData('rarity', r.rarity);
    this.card = o;
    if(this.scale.height>=this.scale.width){
      const skip=this.children.getByName('summon-skip') as Phaser.GameObjects.Container;
      portraitPage(this,[band(skip.y-38,skip.y+38,742,970,.38),band(0,720,68,730,.84),band(5,710,728,1265,.79)],o);
    }
    o.add(this.add.rectangle(640, 360, 2560, 1440, 0x08081e));
    o.add(this.rays(SUMMON_COLORS[r.rarity], ssr ? 0.2 : 0.11));
    const isTank = r.banner === 'tank';
    const t = isTank ? TANKS[r.id as TankId] : null;
    const name = t ? t.name : PILOTS[r.id as PilotId].name;
    // 左：一枚絵（全身）
    if (t && hasPortrait(t.id)) {
      const halo = this.add.image(400, 380, FX_ATLAS, 'fx_glow').setTint(SUMMON_COLORS[r.rarity]).setBlendMode(blend.glow).setScale(ssr ? 6 : 4.5).setAlpha(ssr ? 0.55 : 0.3);
      o.add(halo);
      if (ssr) this.tweens.add({ targets: halo, alpha: 0.85, duration: 900, yoyo: true, repeat: -1 });
      loadPortrait(this, t.id, (key) => {
        if (!o.active) return;
        const s = 690 / PORTRAIT_H;
        const img = this.add.image(545, 750, key).setOrigin(0.5, 1).setScale(s * 1.17).setAlpha(0);
        o.addAt(img, o.getIndex(halo) + 1);
        this.tweens.add({ targets: img, x: 400, y: 714, scale: s, alpha: 1, duration: ssr ? 610 : 380, ease: 'Cubic.out' });
      });
    } else if (!t) o.add(gearIcon(this, 400, 360, r.id, 300, r.rarity));
    // 右：レアリティ・名前・説明
    const rx = 760;
    const panel = this.add.graphics();
    panel.fillGradientStyle(0x100d25, 0x100d25, 0x08071b, 0x08071b, 0.86).fillRect(716, 56, 550, 608);
    panel.lineStyle(1.5, col, 0.78).strokeRect(716, 56, 550, 608).lineBetween(746, 174, 1236, 174);
    panel.fillStyle(col, 0.85).fillRect(716, 56, 5, 608);
    o.add(panel);
    const rar: Phaser.GameObjects.Image | Phaser.GameObjects.Text =
      ssr && this.textures.exists('summon_logo_ssr')
        ? this.add.image(rx, 120, 'summon_logo_ssr').setOrigin(0, 0.5).setScale(0.62)
        : textPX(this, rx, 120, r.rarity, ssr ? 84 : 64, col).setOrigin(0, 0.5).setStroke('#1a0e06', 8);
    o.add(rar);
    if (ssr) this.tweens.add({ targets: rar, scale: rar.scaleX * 1.035, duration: 500, yoyo: true, repeat: -1 });
    if (t?.epithet) o.add(textJP(this, rx, 192, t.epithet, 24, COLORS.text).setStroke('#1a0e06', 5));
    o.add(textJP(this, rx, 222, name, 48, col).setStroke('#1a0e06', 7));
    if (t) {
      o.add(starRow(this, rx + 4, 294, initialStars(t.id), 30));
      heroTypeIcon(this, t.id, 144, 82, 68, o);
      o.add(textJP(this, rx, 338, t.role, 22, COLORS.yellow).setStroke('#1a0e06', 4));
      const desc = textJP(this, rx, 376, t.description, 19, COLORS.text, { wordWrap: { width: 470, useAdvancedWrap: true }, lineSpacing: 4 }).setStroke('#1a0e06', 3);
      if (desc.height > 115) desc.setScale(115 / desc.height);
      o.add(desc);
    }
    const tag = r.isNew ? 'NEW!' : r.orbShards ? `魂 → オーブの欠片 +${r.orbShards}` : r.soulTotal !== undefined ? `魂 +1　所持 ${r.soulTotal}個` : r.refund ? `+${r.refund} 金貨` : '';
    if (r.isNew && this.textures.exists('summon_badge_new')) {
      const badge = this.add.image(rx + rar.displayWidth + 20, 120, 'summon_badge_new').setOrigin(0, 0.5).setScale(0.55).setName('summon-new');
      o.add(badge);
      this.tweens.add({ targets: badge, scale: 0.6, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } else if (tag) {
      const tt = (r.isNew ? textPX : textJP)(this, rx, 100, tag, r.isNew ? 30 : 22, r.isNew ? COLORS.yellow : COLORS.green).setOrigin(0, 0.5).setStroke('#1a0e06', 5);
      tt.setPosition(rx + rar.displayWidth + 24, 120);
      if (tt.width > 1238 - tt.x) tt.setScale((1238 - tt.x) / tt.width);
      o.add(tt);
    }
    // 右下：ドット絵（2.5頭身）が台の上で動く
    if (t) {
      const ped = this.add.ellipse(1110, 640, 190, 36, SUMMON_COLORS[r.rarity], 0.3);
      o.add(ped);
      const pup = new Puppet(this, 1110, 642, t.id, 2);
      o.add(pup.img);
      this.puppets.push(pup);
      this.time.delayedCall(ssr ? 700 : 400, () => pup.img.active && pup.play('attack'));
    }
    o.add(textPX(this, 1250, 690, `${this.next + 1} / ${this.results.length}`, 18, COLORS.dim).setOrigin(1, 1));
    o.add(textJP(this, 900, 700, this.gridOn ? 'タップで戻る' : 'タップで一覧へ', 17, COLORS.text).setOrigin(0.5, 1).setStroke('#1a0e06', 4));
    o.setAlpha(0);
    this.tweens.add({ targets: o, alpha: 1, duration: 200 });
    audio.reveal(r.rarity);
    if (ssr) {
      this.fx.perfect(1110, 560);
      this.time.addEvent({
        delay: 90,
        repeat: 30,
        callback: () => o.active && this.fx.emit({ tex: 'fx_shell', x: Math.random() * 2560 - 640, y: -10, vx: (Math.random() - 0.5) * 60, vy: 160 + Math.random() * 120, life: 3, scale: [0.8, 0.4], alpha: [1, 0], color: [0xfff4c0, 0xffd84d], additive: true, depth: 1100, rotV: 6 }),
      });
    }
    // すぐに閉じないように少し待つ
    this.cardReadyAt = this.time.now + (ssr ? 900 : 350);
  }
  private cardReadyAt = 0;

  private closeCard() {
    if (!this.card || this.time.now < this.cardReadyAt) return;
    const o = this.card;
    this.card = null;
    this.puppets = this.puppets.filter((p) => p.img.active && !o.exists(p.img));
    this.tweens.add({ targets: o, alpha: 0, duration: 150, onComplete: () => o.destroy(true) });
    if (this.gridOn) {
      // 10連：札の並びへ戻って続きをめくる
      this.phase = 'grid';
      if (!this.gridAllOpen) this.time.delayedCall(250, () => this.gridStep());
      return;
    }
    this.finish();
  }

  /** ガチャ画面の一覧へ */
  finish() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.stopRitual();
    const back = this.back.scene === 'Gacha' ? { scene: 'Gacha', data: { ...(this.back.data ?? {}), summary: this.results } } : this.back;
    this.cameras.main.fadeOut(200, 0, 0, 0);
    // 召喚の曲から、タイトルなどの曲へ戻す
    audio.playTitleBgm();
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(back.scene, back.data));
  }
}
