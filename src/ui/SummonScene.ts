import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { BackgroundThemeId } from '../data/stages';
import { summonSky } from '../data/summon';
import { BG_ART, GROUND_TILE, groundUrl } from '../data/backgroundArt';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANKS } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { PORTRAIT_H, hasPortrait, portraitKey } from '../data/portraits';
import { Effects } from '../effects/effects';
import { initialStars } from '../meta/collection';
import type { PullResult } from '../meta/gacha';
import { save } from '../meta/store';
import { blend } from '../rendering/blend';
import { FX_ATLAS } from '../rendering/sprites';
import { frameAt, sheetFor } from '../rendering/spriteSheets';
import type { AnimName, LoadedSheet } from '../rendering/spriteSheets';
import { gearIcon } from './gearIcon';
import { loadPortrait } from './portrait';
import { RARITY_COLOR } from './SelectScene';
import { services, uiOffset } from './services';
import { COLORS, NeonButton, starRow, textJP, textPX } from './widgets';

/**
 * 召喚の演出（DECISIONS 154）：専用の戦場で、キャラが宝箱へ投げる → 宝箱が開き、レアリティの色の光の柱を放つ結晶が飛び出す
 * → 1体ずつ結果（一枚絵＋ドット絵）→ ガチャ画面の一覧へ戻る。
 * SSR があると宝箱が金色になり、戦場に特別な演出（隕石・竜・虹・雷・桜・金の雨）がランダムで1つ入る。
 * 抽選はガチャ画面で済んでいる（ここは見せるだけ。演出の乱数は Math.random でよい）。
 */

/** SSR のときの戦場の特別演出 */
export const SSR_EVENTS = ['meteor', 'dragon', 'rainbow', 'thunder', 'petals', 'goldrain'] as const;
export type SsrEvent = (typeof SSR_EVENTS)[number];

const GROUND = 600;
const CHEST_X = 1040;
const THROWER_X = 230;
const PILLAR_COLOR: Record<Rarity, number> = { R: 0x6ab0ff, SR: 0xd77bff, SSR: 0xffd84d };
const RKEY: Record<Rarity, string> = { R: 'r', SR: 'sr', SSR: 'ssr' };
/** 10連の札の大きさ */
const GRID_W = 196;
const GRID_H = 262;

/** 演出の画像（docs/ART_PROMPTS_SUMMON.md。tools/summon/cut_summon.py で public/summon/ に切り出す）。無ければコードで描いた仮の絵 */
const ART = {
  sheets: [
    { key: 'summon_chest_normal', file: 'chest_normal.png', w: 204, h: 182 },
    { key: 'summon_chest_ssr', file: 'chest_ssr.png', w: 210, h: 182 },
    { key: 'summon_meteor', file: 'meteor.png', w: 155, h: 127 },
    { key: 'summon_particles', file: 'particles.png', w: 87, h: 90 },
  ],
  images: [
    ['summon_crystal_r', 'crystal_r.png'],
    ['summon_crystal_sr', 'crystal_sr.png'],
    ['summon_crystal_ssr', 'crystal_ssr.png'],
    ['summon_logo_ssr', 'logo_ssr.png'],
    ['summon_badge_new', 'badge_new.png'],
    ['summon_bg_r', 'bg_r.webp'],
    ['summon_bg_sr', 'bg_sr.webp'],
    ['summon_bg_ssr', 'bg_ssr.webp'],
  ],
} as const;

/** 戦場の上のドット絵キャラ（スプライトシートのコマを時間で送る） */
class Puppet {
  readonly img: Phaser.GameObjects.Image;
  private sheet: LoadedSheet | null;
  private anim: AnimName = 'idle';
  private t = 0;
  private then: AnimName | null = null;
  constructor(scene: Phaser.Scene, x: number, y: number, id: TankId, scale: number) {
    this.sheet = sheetFor(id);
    if (this.sheet) {
      this.img = scene.add.image(x, y, this.sheet.key, this.sheet.anims.idle.row * this.sheet.cols).setOrigin(0.5, this.sheet.def.anchorY ?? 1).setScale(scale);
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

interface Drop {
  r: PullResult;
  x: number;
  y: number;
  crystal: Phaser.GameObjects.Container;
  beams: Phaser.GameObjects.Image[];
  seen: boolean;
}

export class SummonScene extends Phaser.Scene {
  private results: PullResult[] = [];
  private back: { scene: string; data?: object } = { scene: 'Gacha' };
  private fx!: Effects;
  private puppets: Puppet[] = [];
  private drops: Drop[] = [];
  private best: Rarity = 'R';
  /** SSR のときの特別演出（テストで固定できる） */
  event: SsrEvent | null = null;
  /** 'stage'（宝箱まで）→ 'ready'（結晶が並んだ）→ 'grid'（10連：札をめくる）／'card'（1体の結果を見ている）→ 'done' */
  phase: 'stage' | 'ready' | 'grid' | 'card' | 'done' = 'stage';
  /** 10連の札（DECISIONS 423） */
  private grid: { c: Phaser.GameObjects.Container; x: number; y: number; open: boolean }[] = [];
  private gridOn = false;
  private gridAllOpen = false;
  private gridFast = false;
  private gridNext = 0;
  private next = 0;
  private card: Phaser.GameObjects.Container | null = null;
  private stageSkip: (() => void) | null = null;
  private hint!: Phaser.GameObjects.Text;

  constructor() {
    super('Summon');
  }

  init(data: { results: PullResult[]; back?: { scene: string; data?: object }; event?: SsrEvent; sky?: BackgroundThemeId }) {
    this.forceSky = data.sky ?? null;
    this.results = data.results ?? [];
    this.back = data.back ?? { scene: 'Gacha' };
    this.puppets = [];
    this.drops = [];
    this.next = 0;
    this.card = null;
    this.phase = 'stage';
    this.stageSkip = null;
    this.grid = [];
    this.gridOn = false;
    this.gridAllOpen = false;
    this.gridFast = false;
    this.gridNext = 0;
    this.best = this.results.some((r) => r.rarity === 'SSR') ? 'SSR' : this.results.some((r) => r.rarity === 'SR') ? 'SR' : 'R';
    this.event = this.best === 'SSR' ? (data.event ?? SSR_EVENTS[Math.floor(Math.random() * SSR_EVENTS.length)]) : null;
  }

  /** 始めた時刻（テスト用） */
  startedAt = 0;
  /** 今回の空（テスト用） */
  sky: BackgroundThemeId = 'dayMeadow';
  private forceSky: BackgroundThemeId | null = null;

  preload() {
    for (const sh of ART.sheets) if (!this.textures.exists(sh.key)) this.load.spritesheet(sh.key, `summon/${sh.file}`, { frameWidth: sh.w, frameHeight: sh.h });
    for (const [key, file] of ART.images) if (!this.textures.exists(key)) this.load.image(key, `summon/${file}`);
    // 読めなくても演出は続ける（コードで描いた仮の絵になる）
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, () => undefined);
  }

  create() {
    (window as unknown as { __summon?: SummonScene }).__summon = this;
    this.startedAt = this.time.now;
    audio.playBgm('summon', 'summon');
    // 演出の画像はドット絵ではないので、なめらかに縮める（ゲーム全体は pixelArt）
    for (const k of [...ART.sheets.map((x) => x.key), ...ART.images.map((x) => x[0])]) if (this.textures.exists(k)) this.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
    // 空：ふつうは明るい昼（3種からランダム）・SSR が期待できると夕焼け・SSR 確定は満天の星
    this.sky = this.forceSky ?? summonSky(this.best === 'SSR', Math.random);
    services.bg?.setTheme(this.sky);
    if (this.sky === 'starryNight') this.shootingStars();
    this.fx = new Effects(this, 900);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    // 一枚絵は先に読み込んでおく（結果を開いたときにすぐ出す）
    for (const r of this.results) if (r.banner === 'tank') loadPortrait(this, r.id as TankId, () => undefined);
    this.drawGround();
    // 投げる人：編成のリーダー
    const leader = (save.team[0]?.tank ?? 'storm') as TankId;
    const thrower = new Puppet(this, THROWER_X, GROUND + 4, leader, 1.7);
    thrower.img.setDepth(20);
    this.puppets.push(thrower);
    textJP(this, 640, 28, this.results.length > 1 ? `英雄召喚 ×${this.results.length}` : '英雄召喚', 26, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 6).setDepth(50);
    this.hint = textJP(this, 640, 700, 'タップで早送り', 17, COLORS.text).setOrigin(0.5, 1).setStroke('#1a0e06', 4).setDepth(50);
    new NeonButton(this, 1186, 40, { w: 168, h: 52, label: 'スキップ', size: 18, accent: COLORS.dim, onPress: () => this.finish() }).setName('summon-skip').setDepth(2000);

    // 宝箱はいつもふつうの箱から。SSR は揺れている途中で金の箱に化ける（DECISIONS 423）
    const chest = this.makeChest(false);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.some((o) => o.name === 'summon-skip')) return;
      this.tap(p);
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.tap());
    this.input.keyboard?.on('keydown-ENTER', () => this.tap());
    // 最初の数コマは準備（テクスチャ作り・一枚絵の読み込み）で時計が大きく進むことがあるので、落ち着いてから始める
    let frames = 0;
    const start = () => {
      if (++frames < 4) return;
      this.events.off(Phaser.Scenes.Events.UPDATE, start);
      this.startedAt = this.time.now;
      this.runStage(thrower, chest);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, start);
  }

  update(_t: number, dms: number) {
    const dt = Math.min(50, dms) / 1000;
    this.fx.update(dt);
    for (const p of this.puppets) p.update(dt);
  }

  // ---------- 戦場 ----------
  private drawGround() {
    const g = this.add.graphics().setDepth(5);
    // 生成した絵の地面（戦闘と同じ土・草の絵）が届けば、上に重ねて描く（DECISIONS 241）
    this.paintedGround(g);
    // 土と草（左右に少し起伏）
    g.fillStyle(0x4a2e1c, 1);
    g.beginPath();
    g.moveTo(-640, 1440);
    for (let x = -640; x <= 1920; x += 40) g.lineTo(x, GROUND + 6 + Math.sin(x / 140) * 6);
    g.lineTo(1920, 1440);
    g.closePath();
    g.fillPath();
    g.fillStyle(0x5e3c24, 1);
    for (let i = 0; i < 40; i++) g.fillRect(((i * 97) % 2560) - 640, GROUND + 30 + ((i * 53) % 80), 14, 6);
    g.lineStyle(8, 0x6a9a3a, 1);
    g.beginPath();
    for (let x = -640; x <= 1920; x += 40) (x === -640 ? g.moveTo(x, GROUND + 6 + Math.sin(x / 140) * 6) : g.lineTo(x, GROUND + 6 + Math.sin(x / 140) * 6));
    g.strokePath();
    g.lineStyle(3, 0x9ac85a, 1);
    g.beginPath();
    for (let x = -640; x <= 1920; x += 40) (x === -640 ? g.moveTo(x, GROUND + 3 + Math.sin(x / 140) * 6) : g.lineTo(x, GROUND + 3 + Math.sin(x / 140) * 6));
    g.strokePath();
  }

  /** 空の絵の元になったテーマの地面の絵で、草の帯と土を敷く（読み込めるまでは線で描いた地面） */
  private paintedGround(fallback: Phaser.GameObjects.Graphics) {
    const src = BG_ART[this.sky]?.from ?? this.sky;
    const art = BG_ART[src]?.ground;
    if (!art) return;
    const key = `summon_ground_${src}`;
    const build = () => {
      if (!this.sys.isActive() || !this.textures.exists(key)) return;
      const img = this.textures.get(key).getSourceImage() as HTMLImageElement;
      const T = GROUND_TILE;
      const sub = (name: string, sx: number, w: number, h: number) => {
        const k = `${key}_${name}`;
        if (!this.textures.exists(k)) {
          const cv = this.textures.createCanvas(k, w, h)!;
          cv.context.imageSmoothingEnabled = false;
          cv.context.drawImage(img, sx, 0, w, h, 0, 0, w, h);
          cv.refresh();
        }
        return k;
      };
      // 絵の並び：土・岩・木・草の帯（草の帯は上に葉先 grassTop 行ぶん高い）
      const dirt = sub('dirt', 0, T, T);
      const grass = sub('grass', T * 3, T, img.height);
      const S = 2;
      const top = GROUND + 6 - art.grassTop * S;
      this.add.tileSprite(-640, top + img.height * S - 2, 2560, 1440, dirt).setOrigin(0, 0).setTileScale(S).setDepth(5.1);
      this.add.tileSprite(-640, top, 2560, img.height * S, grass).setOrigin(0, 0).setTileScale(S).setDepth(5.2);
      fallback.setVisible(false);
    };
    if (this.textures.exists(key)) return build();
    this.load.image(key, groundUrl(src));
    this.load.once(Phaser.Loader.Events.COMPLETE, build);
    this.load.start();
  }

  /** 宝箱（SSR は金と宝石の豪華な箱）。画像があれば4コマ（閉じる→少し開く→全開→開いたまま） */
  private makeChest(rich: boolean) {
    const key = rich ? 'summon_chest_ssr' : 'summon_chest_normal';
    if (!this.textures.exists(key)) {
      const d = this.makeChestDrawn(rich);
      return { c: d.c, inner: d.inner, w: d.w, h: d.h, openLid: () => void this.tweens.add({ targets: d.lid, rotation: 1.5, duration: 260, ease: 'Back.out' }) };
    }
    const s = rich ? 1.2 : 1;
    const c = this.add.container(CHEST_X, GROUND + 6).setDepth(18);
    const shadow = this.add.ellipse(0, 0, 200 * s, 26, 0x000000, 0.35);
    const img = this.add.image(0, 4, key, 0).setOrigin(0.5, 1).setScale(s);
    const w = 200 * s;
    const h = 120 * s;
    const inner = this.add.image(0, -h * 0.75, FX_ATLAS, 'fx_glow').setTint(0xffffff).setBlendMode(blend.glow).setScale(1.5 * s, 0.6 * s).setAlpha(0);
    c.add([shadow, img, inner]);
    img.setName('summon-chest');
    if (rich) this.chestAura(w, h);
    const openLid = () => {
      img.setFrame(1);
      this.time.delayedCall(110, () => img.active && img.setFrame(2));
      this.time.delayedCall(1100, () => img.active && img.setFrame(3));
    };
    return { c, inner, w, h, openLid };
  }

  /** 金の箱：うしろの後光ときらめき */
  private chestAura(w: number, h: number) {
    const aura = this.add.image(CHEST_X, GROUND - h / 2, FX_ATLAS, 'fx_glow').setTint(0xffd84d).setBlendMode(blend.glow).setScale(3.2).setAlpha(0.5).setDepth(17);
    this.tweens.add({ targets: aura, alpha: 0.85, scale: 3.6, duration: 600, yoyo: true, repeat: -1 });
    this.time.addEvent({
      delay: 120,
      loop: true,
      callback: () => this.fx.emit({ tex: 'fx_shell', x: CHEST_X + (Math.random() - 0.5) * w, y: GROUND - Math.random() * h * 1.4, vy: -30, life: 0.8, scale: [0.6, 0], alpha: [1, 0], color: 0xfff0b0, additive: true, depth: 40 }),
    });
  }

  /** 画像が無いときの、コードで描いた宝箱 */
  private makeChestDrawn(rich: boolean) {
    const s = rich ? 1.25 : 1;
    const w = 150 * s;
    const h = 86 * s;
    const c = this.add.container(CHEST_X, GROUND + 4).setDepth(18);
    const body = rich ? 0xe0b040 : 0x8a5a2a;
    const bodyDark = rich ? 0xa8781c : 0x5e3a1a;
    const band = rich ? 0xfff0b0 : 0x6a6a78;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(0, 2, w * 1.15, 22);
    g.fillStyle(bodyDark, 1);
    g.fillRect(-w / 2, -h, w, h);
    g.fillStyle(body, 1);
    g.fillRect(-w / 2 + 6, -h + 6, w - 12, h - 12);
    if (rich) {
      g.fillStyle(0xb8202a, 1);
      g.fillRect(-w / 2 + 6, -h + 26 * s, w - 12, 16 * s);
    }
    g.fillStyle(band, 1);
    for (const bx of [-w / 2 + 16 * s, w / 2 - 28 * s]) g.fillRect(bx, -h, 12 * s, h);
    g.fillRect(-w / 2, -h, w, 7 * s);
    g.fillRect(-w / 2, -8 * s, w, 8 * s);
    // 錠前（SSR は大きな宝石）
    g.fillStyle(rich ? 0xff3060 : 0xc8b070, 1);
    g.fillRoundedRect(-14 * s, -h + 14 * s, 28 * s, 30 * s, 6);
    g.fillStyle(0xffffff, 0.6);
    g.fillRect(-8 * s, -h + 18 * s, 6 * s, 8 * s);
    if (rich) {
      for (const [gx, col] of [[-w / 2 + 22 * s, 0x40c8ff], [w / 2 - 22 * s, 0x60ff90]] as [number, number][]) {
        g.fillStyle(col, 1);
        g.fillCircle(gx, -h / 2, 7 * s);
        g.fillStyle(0xffffff, 0.7);
        g.fillCircle(gx - 2, -h / 2 - 2, 2.5 * s);
      }
    }
    // ふた（奥の上の辺を軸に開く）
    const lid = this.add.container(w / 2, -h);
    const lg = this.add.graphics();
    lg.fillStyle(bodyDark, 1);
    lg.fillRoundedRect(-w, -40 * s, w, 42 * s, { tl: 26 * s, tr: 26 * s, bl: 0, br: 0 });
    lg.fillStyle(body, 1);
    lg.fillRoundedRect(-w + 6, -34 * s, w - 12, 32 * s, { tl: 20 * s, tr: 20 * s, bl: 0, br: 0 });
    lg.fillStyle(band, 1);
    for (const bx of [-w + 16 * s, -28 * s]) lg.fillRect(bx, -40 * s, 12 * s, 42 * s);
    if (rich) {
      lg.fillStyle(0xff3060, 1);
      lg.fillCircle(-w / 2, -22 * s, 9 * s);
      lg.fillStyle(0xffffff, 0.7);
      lg.fillCircle(-w / 2 - 3, -25 * s, 3 * s);
    }
    lid.add(lg);
    // 中の光（開いたときに見える）
    const inner = this.add.image(0, -h, FX_ATLAS, 'fx_glow').setTint(PILLAR_COLOR[this.best]).setBlendMode(blend.glow).setScale(1.4 * s, 0.5 * s).setAlpha(0);
    c.add([g, inner, lid]);
    if (rich) {
      // 金の箱：うしろの後光ときらめき
      const aura = this.add.image(CHEST_X, GROUND - h / 2, FX_ATLAS, 'fx_glow').setTint(0xffd84d).setBlendMode(blend.glow).setScale(3.2).setAlpha(0.5).setDepth(17);
      this.tweens.add({ targets: aura, alpha: 0.85, scale: 3.6, duration: 600, yoyo: true, repeat: -1 });
      this.time.addEvent({
        delay: 120,
        loop: true,
        callback: () => this.fx.emit({ tex: 'fx_shell', x: CHEST_X + (Math.random() - 0.5) * w, y: GROUND - Math.random() * h * 1.4, vy: -30, life: 0.8, scale: [0.6, 0], alpha: [1, 0], color: 0xfff0b0, additive: true, depth: 40 }),
      });
    }
    return { c, lid, inner, w, h };
  }

  /**
   * 投げる → 当たる → 宝箱が揺れる（白）→ SR 以上なら紫に光ってもう一度揺れる → SSR なら一瞬止まって金の箱に化け、
   * 戦場の特別演出 → 開いて結晶が飛び出し、光の柱（DECISIONS 423：結果がわかるのは揺れの途中から）
   */
  private runStage(thrower: Puppet, chest0: ReturnType<SummonScene['makeChest']>) {
    const timers: Phaser.Time.TimerEvent[] = [];
    const at = (ms: number, fn: () => void) => timers.push(this.time.delayedCall(ms, fn));
    let ch = chest0;
    let opened = false;
    let promoted = false;
    const open = () => {
      if (opened) return;
      opened = true;
      this.tweens.killTweensOf(ch.c);
      ch.c.setAngle(0).setScale(1);
      ch.openLid();
      const col = PILLAR_COLOR[this.best];
      ch.inner.setTint(col);
      this.tweens.add({ targets: ch.inner, alpha: 1, duration: 200 });
      this.fx.explosion(CHEST_X, GROUND - ch.h, this.best === 'SSR' ? 110 : 70, col, [], 0);
      this.cameras.main.flash(this.best === 'SSR' ? 420 : 200, 255, 255, 255);
      if (this.best !== 'R') this.cameras.main.shake(this.best === 'SSR' ? 600 : 260, this.best === 'SSR' ? 0.012 : 0.006);
      services.bg?.flash(this.best === 'SSR' ? 1 : 0.5);
      audio.explosion(this.best === 'SSR' ? 3 : 2);
      this.burstOut(ch.h);
    };
    /** 金の箱に化ける（SSR） */
    const promote = (withEvent: boolean) => {
      if (promoted) return;
      promoted = true;
      this.tweens.killTweensOf(ch.c);
      const at0 = ch.c;
      this.fx.explosion(CHEST_X, GROUND - ch.h / 2, 120, 0xffd84d, [], 0);
      for (let k = 0; k < 28; k++) {
        const a = -Math.PI * Math.random();
        const v = 260 + Math.random() * 380;
        this.fx.emit({ tex: 'fx_shell', x: CHEST_X, y: GROUND - ch.h / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2, life: 1, scale: [1, 0.2], alpha: [1, 0], color: [0xffffff, 0xffd84d], additive: true, depth: 40 });
      }
      at0.destroy(true);
      ch = this.makeChest(true);
      ch.c.setScale(1.35);
      this.tweens.add({ targets: ch.c, scale: 1, duration: 420, ease: 'Back.out' });
      this.cameras.main.flash(500, 255, 240, 190);
      this.cameras.main.shake(650, 0.014);
      services.bg?.flash(1);
      audio.perfect();
      if (withEvent && this.event) this.playEvent(this.event);
    };
    /** 揺れ（n 往復・振れ幅 amp 度） */
    const shake = (n: number, amp: number, speed: number, then: () => void) =>
      this.tweens.add({ targets: ch.c, angle: { from: -amp, to: amp }, duration: speed, yoyo: true, repeat: n * 2 - 1, onComplete: () => { ch.c.setAngle(0); then(); } });
    /** 箱の中の光の色を変えて、隙間から漏らす */
    const leak = (col: number, a: number) => {
      ch.inner.setTint(col);
      this.tweens.killTweensOf(ch.inner);
      this.tweens.add({ targets: ch.inner, alpha: { from: a * 0.4, to: a }, duration: 140, yoyo: true, repeat: -1 });
      for (let k = 0; k < 10; k++) this.fx.emit({ tex: 'fx_shell', x: CHEST_X + (Math.random() - 0.5) * ch.w * 0.8, y: GROUND - ch.h * 0.7, vx: (Math.random() - 0.5) * 120, vy: -80 - Math.random() * 160, life: 0.7, scale: [0.8, 0], alpha: [1, 0], color: col, additive: true, depth: 40 });
    };
    this.stageSkip = () => {
      timers.forEach((t) => t.remove());
      this.tweens.killTweensOf(thrower.img);
      if (this.best === 'SSR') promote(true);
      open();
      this.time.delayedCall(10, () => this.drops.forEach((d) => this.landNow(d)));
    };
    at(500, () => {
      thrower.play('aim', null);
      audio.charge(60);
    });
    at(1000, () => {
      audio.charge(null);
      thrower.play('attack');
      audio.capsule();
      // 光の玉が放物線で宝箱へ
      const orb = this.add.image(THROWER_X + 40, GROUND - 70, FX_ATLAS, 'fx_core').setScale(0.9).setDepth(30).setBlendMode(blend.glow);
      const glow = this.add.image(orb.x, orb.y, FX_ATLAS, 'fx_glow').setTint(0xfff0c0).setScale(1.4).setBlendMode(blend.glow).setDepth(29);
      const sx = orb.x;
      const sy = orb.y;
      const ex = CHEST_X;
      const ey = GROUND - ch.h;
      const prog = { t: 0 };
      this.tweens.add({
        targets: prog,
        t: 1,
        duration: 850,
        ease: 'Sine.inOut',
        onUpdate: () => {
          const x = sx + (ex - sx) * prog.t;
          const y = sy + (ey - sy) * prog.t - Math.sin(Math.PI * prog.t) * 260;
          orb.setPosition(x, y);
          glow.setPosition(x, y);
          this.fx.emit({ tex: 'fx_shell', x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.5, scale: [0.7, 0.1], alpha: [0.9, 0], color: [0xffffff, 0xffd080], additive: true, depth: 28 });
        },
        onComplete: () => {
          orb.destroy();
          glow.destroy();
          this.fx.explosion(ex, ey, 50, 0xfff0c0, [], 0);
          audio.hit();
          // 1段目：白い光が漏れて揺れる（ここまではみな同じ）
          leak(0xfff4d0, 0.5);
          shake(2, 6, 90, () => {
            if (this.best === 'R') return open();
            // 2段目（SR 以上）：紫に光って大きく揺れる
            at(120, () => {
              leak(PILLAR_COLOR.SR, 0.85);
              this.cameras.main.shake(260, 0.006);
              audio.charge(70);
              shake(3, 9, 70, () => {
                audio.charge(null);
                if (this.best === 'SR') return open();
                // 3段目（SSR）：一瞬すべてが止まり、暗くなって……金の箱に化ける
                const dim = this.add.rectangle(640, 360, 2560, 1440, 0x000000, 0).setDepth(16);
                this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 160 });
                this.tweens.killTweensOf(ch.inner);
                ch.inner.setAlpha(0);
                at(520, () => {
                  promote(true);
                  this.tweens.add({ targets: dim, fillAlpha: 0, duration: 500, onComplete: () => dim.destroy() });
                  at(1700, () => shake(2, 7, 80, open));
                });
              });
            });
          });
        },
      });
    });
  }

  /** 結晶が宝箱から飛び出して地面に落ち、光の柱を立てる */
  private burstOut(chestH: number) {
    const n = this.results.length;
    this.results.forEach((r, i) => {
      // 並び：単発は宝箱の前、10連は左から右へ2段
      const x = n === 1 ? 760 : 380 + (i % 5) * 150 + (i >= 5 ? 75 : 0);
      const y = n === 1 ? GROUND + 10 : i >= 5 ? GROUND + 46 : GROUND + 4;
      const crystal = this.makeCrystal(r.rarity);
      crystal.setPosition(CHEST_X, GROUND - chestH).setDepth(25 + (i >= 5 ? 2 : 0)).setScale(0.3);
      const d: Drop = { r, x, y, crystal, beams: [], seen: false };
      this.drops.push(d);
      const prog = { t: 0 };
      const sx = CHEST_X;
      const sy = GROUND - chestH;
      this.tweens.add({
        targets: prog,
        t: 1,
        delay: (i % 5) * 25, // 10体分がまとめて飛び出す
        duration: 650,
        ease: 'Quad.in',
        onStart: () => crystal.setScale(1),
        onUpdate: () => {
          crystal.setPosition(sx + (x - sx) * prog.t, sy + (y - 16 - sy) * prog.t - Math.sin(Math.PI * prog.t) * (220 + (i % 3) * 40));
        },
        onComplete: () => this.landNow(d),
      });
    });
  }

  private landNow(d: Drop) {
    if (d.beams.length) return;
    this.tweens.killTweensOf(d.crystal);
    d.crystal.setPosition(d.x, d.y - 16).setScale(1);
    this.tweens.add({ targets: d.crystal, y: d.y - 24, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    d.beams = this.pillar(d.x, d.y, d.r.rarity);
    if (this.drops.every((o) => o.beams.length)) this.ready();
  }

  /** 縦の光のテクスチャ（戦闘の装備ドロップと同じ作り） */
  private beamTexture(): string {
    const key = 'drop_beam';
    if (this.textures.exists(key)) return key;
    const tex = this.textures.createCanvas(key, 32, 256)!;
    const ctx = tex.getContext();
    const v = ctx.createLinearGradient(0, 0, 0, 256);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    v.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 32, 256);
    const img = ctx.getImageData(0, 0, 32, 256);
    for (let yy = 0; yy < 256; yy++)
      for (let xx = 0; xx < 32; xx++) img.data[(yy * 32 + xx) * 4 + 3] *= Math.pow(1 - Math.abs(xx - 15.5) / 16, 1.3);
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    return key;
  }

  private pillar(x: number, y: number, rarity: Rarity) {
    const color = PILLAR_COLOR[rarity];
    const tier = rarity === 'SSR' ? 2 : rarity === 'SR' ? 1 : 0;
    const key = this.beamTexture();
    const h = 360 + tier * 200;
    const halo = this.add.image(x, y, key).setOrigin(0.5, 1).setDisplaySize(110 + tier * 50, h * 0.8).setTint(color).setBlendMode(blend.glow).setAlpha(0.35).setDepth(22);
    const outer = this.add.image(x, y, key).setOrigin(0.5, 1).setDisplaySize(56 + tier * 26, h).setTint(color).setBlendMode(blend.glow).setAlpha(0.85).setDepth(22);
    const core = this.add.image(x, y, key).setOrigin(0.5, 1).setDisplaySize(12 + tier * 6, h * 0.95).setTint(0xffffff).setBlendMode(blend.glow).setDepth(23);
    const pool = this.add.image(x, y, FX_ATLAS, 'fx_glow').setTint(color).setBlendMode(blend.glow).setScale(1 + tier * 0.4, 0.35 + tier * 0.1).setDepth(21);
    for (const o of [halo, outer, core]) {
      const full = o.displayHeight;
      o.displayHeight = 4;
      this.tweens.add({ targets: o, displayHeight: full, duration: 380, ease: 'Cubic.out' });
    }
    this.tweens.add({ targets: [outer, halo], alpha: { from: 0.95, to: tier === 2 ? 0.7 : 0.4 }, duration: 900 - tier * 200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const extra: Phaser.GameObjects.Image[] = [];
    if (tier === 2) {
      // SSR：色の芯を足して金色をはっきり
      const tint = this.add.image(x, y, key).setOrigin(0.5, 1).setDisplaySize(44, h).setTint(color).setBlendMode(blend.glow).setDepth(22);
      const full = tint.displayHeight;
      tint.displayHeight = 4;
      this.tweens.add({ targets: tint, displayHeight: full, duration: 380, ease: 'Cubic.out' });
      extra.push(tint);
    }
    this.fx.emit({ tex: 'fx_ring', x, y: y - 6, life: 0.6, scale: [0.1, 0.9 + tier * 0.5], alpha: [1, 0], color, additive: true, depth: 24 });
    if (tier === 2) {
      this.fx.perfect(x, y - 80);
      this.cameras.main.shake(300, 0.008);
    }
    audio.drop(tier);
    return [halo, outer, core, pool, ...extra];
  }

  /** 光の柱の根元に浮かぶ結晶 */
  private makeCrystal(rarity: Rarity) {
    const col = PILLAR_COLOR[rarity];
    const c = this.add.container(0, 0);
    const key = `summon_crystal_${RKEY[rarity]}`;
    if (this.textures.exists(key)) {
      const glow = this.add.image(0, 0, FX_ATLAS, 'fx_glow').setTint(col).setBlendMode(blend.glow).setScale(rarity === 'SSR' ? 1.5 : 1);
      const img = this.add.image(0, 0, key);
      img.setScale((rarity === 'SSR' ? 92 : rarity === 'SR' ? 70 : 58) / img.height);
      c.add([glow, img]);
      return c;
    }
    const glow = this.add.image(0, 0, FX_ATLAS, 'fx_glow').setTint(col).setBlendMode(blend.glow).setScale(rarity === 'SSR' ? 1.3 : 0.9);
    const g = this.add.graphics();
    const s = rarity === 'SSR' ? 1.4 : rarity === 'SR' ? 1.15 : 1;
    g.fillStyle(col, 1);
    g.fillPoints([new Phaser.Math.Vector2(0, -26 * s), new Phaser.Math.Vector2(13 * s, -4 * s), new Phaser.Math.Vector2(0, 20 * s), new Phaser.Math.Vector2(-13 * s, -4 * s)], true);
    g.fillStyle(0xffffff, 0.55);
    g.fillPoints([new Phaser.Math.Vector2(0, -26 * s), new Phaser.Math.Vector2(-13 * s, -4 * s), new Phaser.Math.Vector2(-2 * s, -4 * s)], true);
    g.lineStyle(2, 0xffffff, 0.9);
    g.strokePoints([new Phaser.Math.Vector2(0, -26 * s), new Phaser.Math.Vector2(13 * s, -4 * s), new Phaser.Math.Vector2(0, 20 * s), new Phaser.Math.Vector2(-13 * s, -4 * s)], true);
    c.add([glow, g]);
    return c;
  }

  private ready() {
    if (this.phase !== 'stage') return;
    this.phase = 'ready';
    this.stageSkip = null;
    this.hint.setText(this.results.length > 1 ? 'タップで札をめくる' : 'タップで確認');
    this.tweens.add({ targets: this.hint, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
  }

  private tap(p?: Phaser.Input.Pointer) {
    if (this.phase === 'stage') return this.stageSkip?.();
    if (this.phase === 'ready') return this.results.length > 1 ? this.openGrid() : this.reveal();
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
    this.tweens.killTweensOf(this.hint);
    this.hint.setAlpha(1).setText('タップで早送り').setDepth(900);
    const o = this.add.container(0, 0).setDepth(800).setName('summon-grid');
    const dim = this.add.rectangle(640, 360, 2560, 1440, 0x08050c, 0);
    o.add(dim);
    this.tweens.add({ targets: dim, fillAlpha: 0.8, duration: 300 });
    const n = this.drops.length;
    const cols = Math.min(5, n);
    const rows = Math.ceil(n / 5);
    this.drops.forEach((d, i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const inRow = row === rows - 1 ? n - row * 5 : cols;
      const x = 640 + (col - (inRow - 1) / 2) * (GRID_W + 30);
      const y = rows === 1 ? 360 : row === 0 ? 212 : 500;
      const c = this.add.container(d.x, d.y - 20).setScale(0.15).setAlpha(0);
      c.add(this.cardBack(d.r.rarity));
      o.add(c);
      this.grid.push({ c, x, y, open: false });
      // 結晶が飛び上がって札になる
      d.crystal.setVisible(false);
      this.tweens.add({ targets: c, x, y, scale: 1, alpha: 1, delay: 120 + i * 45, duration: 380, ease: 'Back.out' });
    });
    this.gridNext = 0;
    this.time.delayedCall(120 + n * 45 + 420, () => this.gridStep());
  }

  /** 札の裏（レアリティの色の縁と結晶） */
  private cardBack(rarity: Rarity) {
    const col = PILLAR_COLOR[rarity];
    const g = this.add.graphics();
    g.fillStyle(0x1c1230, 1).fillRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    g.lineStyle(rarity === 'SSR' ? 6 : 4, col, 1).strokeRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    g.lineStyle(2, col, 0.45).strokeRoundedRect(-GRID_W / 2 + 10, -GRID_H / 2 + 10, GRID_W - 20, GRID_H - 20, 10);
    const glow = this.add.image(0, 0, FX_ATLAS, 'fx_glow').setTint(col).setBlendMode(blend.glow).setScale(rarity === 'SSR' ? 2.4 : 1.7).setAlpha(0.6);
    const cr = this.makeCrystal(rarity).setScale(1.1);
    this.tweens.add({ targets: cr, y: -6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return [glow, g, cr];
  }

  /** 次の札をめくる。SSR は一度ためてから、大きなカードで見せる */
  private gridStep() {
    if (this.phase === 'done') return;
    const i = this.gridNext;
    if (i >= this.drops.length) return this.gridDone();
    const d = this.drops[i];
    const slot = this.grid[i];
    const r = d.r.rarity;
    this.gridNext++;
    const flip = () =>
      this.flipCard(slot, d, () => {
        if (r === 'SSR') {
          this.next = i;
          this.phase = 'card';
          this.ssrIntro(d, () => this.showCard(d));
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
        audio.charge(null);
        this.tweens.add({ targets: aura, alpha: 0, duration: 400, onComplete: () => aura.destroy() });
        flip();
      });
    } else flip();
  }

  /** 札を裏返す（横に縮めて表に替え、また広げる） */
  private flipCard(slot: (typeof this.grid)[number], d: Drop, then: () => void) {
    const r = d.r.rarity;
    this.tweens.add({
      targets: slot.c,
      scaleX: 0,
      duration: this.gridFast ? 50 : 90,
      ease: 'Quad.in',
      onComplete: () => {
        slot.c.removeAll(true);
        slot.c.add(this.cardFace(d));
        slot.open = true;
        const col = PILLAR_COLOR[r];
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
  private cardFace(d: Drop): Phaser.GameObjects.GameObject[] {
    const r = d.r;
    const col = PILLAR_COLOR[r.rarity];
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
        const img = this.add.image(0, -GRID_H / 2 + 6, key).setOrigin(0.5, 0).setScale(sc);
        img.setCrop((src.width - cw) / 2, 0, cw, picH / sc);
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
    // 下の名前の帯
    const band = this.add.graphics();
    band.fillStyle(0x0a0608, 0.85).fillRect(-GRID_W / 2 + 4, GRID_H / 2 - 58, GRID_W - 8, 54);
    band.lineStyle(r.rarity === 'SSR' ? 6 : 4, col, 1).strokeRoundedRect(-GRID_W / 2, -GRID_H / 2, GRID_W, GRID_H, 14);
    out.push(band);
    out.push(textJP(this, 0, GRID_H / 2 - 30, name, name.length > 6 ? 18 : 22, RARITY_COLOR[r.rarity]).setOrigin(0.5).setStroke('#1a0e06', 5));
    out.push(textPX(this, -GRID_W / 2 + 12, -GRID_H / 2 + 8, r.rarity, r.rarity === 'SSR' ? 30 : 26, RARITY_COLOR[r.rarity]).setStroke('#1a0e06', 6));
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
    const d = this.drops[i];
    if (!d) return;
    this.next = i;
    this.phase = 'card';
    this.showCard(d);
  }

  // ---------- 1体ずつの結果 ----------
  private reveal() {
    const d = this.drops[this.next];
    if (!d) return this.finish();
    this.phase = 'card';
    d.seen = true;
    // 結晶がはじけて、柱が強く光る
    const col = PILLAR_COLOR[d.r.rarity];
    this.fx.explosion(d.x, d.y - 20, d.r.rarity === 'SSR' ? 90 : 50, col, [], 0);
    this.tweens.killTweensOf(d.crystal);
    this.tweens.add({ targets: d.crystal, scale: 2.2, alpha: 0, duration: 260, onComplete: () => d.crystal.setVisible(false) });
    if (d.r.rarity === 'SSR') this.ssrIntro(d, () => this.showCard(d));
    else this.time.delayedCall(220, () => this.showCard(d));
  }

  /** SSR：白く光って、大きな「SSR」が落ちてくる */
  private ssrIntro(d: Drop, then: () => void) {
    const o = this.add.container(0, 0).setDepth(900);
    this.card = o;
    this.cameras.main.flash(500, 255, 250, 220);
    this.cameras.main.shake(700, 0.014);
    services.bg?.flash(1);
    audio.perfect();
    const dim = this.add.rectangle(640, 360, 2560, 1440, 0x0a0604, 0).setOrigin(0.5);
    const rays = this.rays(0xffd84d, 0.35);
    rays.setAlpha(0);
    const bigArt: Phaser.GameObjects.Image | Phaser.GameObjects.Text = this.textures.exists('summon_logo_ssr')
      ? this.add.image(0, 0, 'summon_logo_ssr').setScale(1.6)
      : textPX(this, 0, 0, 'SSR', 150, RARITY_COLOR.SSR).setOrigin(0.5).setStroke('#3a1a00', 14);
    const big = this.add.container(640, 330, [bigArt]).setScale(4).setAlpha(0);
    o.add([dim, rays, big]);
    this.tweens.add({ targets: dim, fillAlpha: 0.85, duration: 300 });
    this.tweens.add({ targets: rays, alpha: 1, duration: 400 });
    this.tweens.add({
      targets: big,
      scale: 1,
      alpha: 1,
      duration: 380,
      ease: 'Back.out',
      onComplete: () => {
        this.fx.perfect(640, 330);
        for (let k = 0; k < 40; k++) {
          const a = Math.random() * Math.PI * 2;
          const v = 200 + Math.random() * 400;
          this.fx.emit({ tex: 'fx_shell', x: 640, y: 330, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2, life: 1.2, scale: [1, 0.2], alpha: [1, 0], color: [0xffffff, 0xffd84d], additive: true, depth: 950 });
        }
      },
    });
    void d;
    this.time.delayedCall(1300, () => {
      this.tweens.add({ targets: big, alpha: 0, scale: 1.6, duration: 260 });
      this.time.delayedCall(240, () => {
        o.destroy(true);
        this.card = null;
        then();
      });
    });
  }

  /** 後ろで回る光の筋 */
  private rays(color: number, alpha: number) {
    const g = this.add.graphics({ x: 640, y: 360 });
    g.fillStyle(color, alpha);
    const n = 16;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = a0 + Math.PI / n / 1.4;
      g.fillTriangle(0, 0, Math.cos(a0) * 900, Math.sin(a0) * 900, Math.cos(a1) * 900, Math.sin(a1) * 900);
    }
    g.setBlendMode(blend.glow);
    this.tweens.add({ targets: g, angle: 360, duration: 24000, repeat: -1 });
    return g;
  }

  private showCard(d: Drop) {
    const r = d.r;
    const ssr = r.rarity === 'SSR';
    const col = RARITY_COLOR[r.rarity];
    const o = this.add.container(0, 0).setDepth(1000);
    o.setName('summon-card');
    this.card = o;
    o.add(this.add.rectangle(640, 360, 2560, 1440, 0x0a0608, 0.88));
    // 下に魔法陣の背景（画像があれば）。上の端は暗く溶かす
    const bgKey = `summon_bg_${RKEY[r.rarity]}`;
    if (this.textures.exists(bgKey)) {
      const bg = this.add.image(640, 720, bgKey).setOrigin(0.5, 1);
      bg.setScale(Math.max(this.scale.width, 1280) / bg.width);
      const fade = this.add.graphics();
      fade.fillGradientStyle(0x0a0608, 0x0a0608, 0x0a0608, 0x0a0608, 1, 1, 0, 0);
      fade.fillRect(-640, 720 - bg.displayHeight - 2, 2560, 110);
      o.add([bg, fade]);
    }
    o.add(this.rays(PILLAR_COLOR[r.rarity], ssr ? 0.22 : 0.07));
    const isTank = r.banner === 'tank';
    const t = isTank ? TANKS[r.id as TankId] : null;
    const name = t ? t.name : PILOTS[r.id as PilotId].name;
    // 左：一枚絵（全身）
    if (t && hasPortrait(t.id)) {
      const halo = this.add.image(400, 380, FX_ATLAS, 'fx_glow').setTint(PILLAR_COLOR[r.rarity]).setBlendMode(blend.glow).setScale(ssr ? 6 : 4.5).setAlpha(ssr ? 0.55 : 0.3);
      o.add(halo);
      if (ssr) this.tweens.add({ targets: halo, alpha: 0.85, duration: 900, yoyo: true, repeat: -1 });
      loadPortrait(this, t.id, (key) => {
        if (!o.active) return;
        const s = 690 / PORTRAIT_H;
        const img = this.add.image(ssr ? 300 : 360, 714, key).setOrigin(0.5, 1).setScale(s).setAlpha(0);
        o.addAt(img, o.getIndex(halo) + 1);
        this.tweens.add({ targets: img, x: 400, alpha: 1, duration: ssr ? 520 : 320, ease: 'Cubic.out' });
      });
    } else if (!t) o.add(gearIcon(this, 400, 360, r.id, 300, r.rarity));
    // 右：レアリティ・名前・説明
    const rx = 760;
    const rar: Phaser.GameObjects.Image | Phaser.GameObjects.Text =
      ssr && this.textures.exists('summon_logo_ssr')
        ? this.add.image(rx, 120, 'summon_logo_ssr').setOrigin(0, 0.5).setScale(0.62)
        : textPX(this, rx, 120, r.rarity, ssr ? 84 : 64, col).setOrigin(0, 0.5).setStroke('#1a0e06', 8);
    o.add(rar);
    if (ssr) this.tweens.add({ targets: rar, scale: 1.08, duration: 500, yoyo: true, repeat: -1 });
    if (t?.epithet) o.add(textJP(this, rx, 192, t.epithet, 24, COLORS.text).setStroke('#1a0e06', 5));
    o.add(textJP(this, rx, 222, name, 48, col).setStroke('#1a0e06', 7));
    if (t) {
      o.add(starRow(this, rx + 4, 294, initialStars(t.id), 30));
      o.add(textJP(this, rx, 338, t.role, 22, COLORS.yellow).setStroke('#1a0e06', 4));
      o.add(textJP(this, rx, 376, t.description, 19, COLORS.text, { wordWrap: { width: 470, useAdvancedWrap: true }, lineSpacing: 4 }).setStroke('#1a0e06', 3));
    }
    const tag = r.isNew ? 'NEW!' : r.orbShards ? `育成済みなのでオーブの欠片 +${r.orbShards}` : r.owned !== undefined ? `${r.owned}体目（覚醒の素材に）` : r.refund ? `+${r.refund} 金貨` : '';
    if (r.isNew && this.textures.exists('summon_badge_new')) {
      const badge = this.add.image(rx + rar.displayWidth + 20, 120, 'summon_badge_new').setOrigin(0, 0.5).setScale(0.55).setName('summon-new');
      o.add(badge);
      this.tweens.add({ targets: badge, scale: 0.6, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    } else if (tag) {
      const tt = (r.isNew ? textPX : textJP)(this, rx, 100, tag, r.isNew ? 30 : 22, r.isNew ? COLORS.yellow : COLORS.green).setOrigin(0, 0.5).setStroke('#1a0e06', 5);
      tt.setPosition(rx + rar.displayWidth + 24, 120);
      o.add(tt);
    }
    // 右下：ドット絵（2.5頭身）が台の上で動く
    if (t) {
      const ped = this.add.ellipse(1110, 640, 190, 36, PILLAR_COLOR[r.rarity], 0.3);
      o.add(ped);
      const pup = new Puppet(this, 1110, 642, t.id, 2.6);
      o.add(pup.img);
      this.puppets.push(pup);
      this.time.delayedCall(ssr ? 700 : 400, () => pup.img.active && pup.play('attack'));
    }
    o.add(textPX(this, 1250, 690, `${this.next + 1} / ${this.drops.length}`, 18, COLORS.dim).setOrigin(1, 1));
    o.add(textJP(this, 900, 700, this.gridOn ? 'タップで戻る' : this.next + 1 < this.drops.length ? 'タップで次へ' : 'タップで一覧へ', 17, COLORS.text).setOrigin(0.5, 1).setStroke('#1a0e06', 4));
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
    // 確認した柱は暗く
    const d = this.drops[this.next];
    d?.beams.forEach((b) => {
      this.tweens.killTweensOf(b);
      this.tweens.add({ targets: b, alpha: 0.12, duration: 300 });
    });
    this.next++;
    this.phase = 'ready';
    if (this.next >= this.drops.length) this.time.delayedCall(200, () => this.finish());
  }

  /** ガチャ画面の一覧へ */
  finish() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    const back = this.back.scene === 'Gacha' ? { scene: 'Gacha', data: { ...(this.back.data ?? {}), summary: this.results } } : this.back;
    this.cameras.main.fadeOut(200, 0, 0, 0);
    // 召喚の曲から、タイトルなどの曲へ戻す
    audio.playTitleBgm();
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(back.scene, back.data));
  }

  // ---------- SSR の戦場の特別演出 ----------
  playEvent(ev: SsrEvent) {
    const night = (a: number) => {
      const r = this.add.rectangle(640, 360, 2560, 1440, 0x060410, 0).setDepth(4);
      this.tweens.add({ targets: r, fillAlpha: a, duration: 600 });
      return r;
    };
    const label = { meteor: '星が降る……！', dragon: '竜が空を渡る……！', rainbow: '虹がかかった……！', thunder: '雷鳴がとどろく……！', petals: '花が舞い上がる……！', goldrain: '黄金が降りそそぐ……！' }[ev];
    const t = textJP(this, 640, 90, label, 30, 0xfff0b0).setOrigin(0.5).setStroke('#2a1400', 6).setDepth(60).setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 300, hold: 1600, yoyo: true, onComplete: () => t.destroy() });
    if (ev === 'meteor') {
      night(0.5);
      for (let k = 0; k < 9; k++) {
        this.time.delayedCall(250 + k * 260, () => {
          const sx = 700 + Math.random() * 700;
          const art = this.textures.exists('summon_meteor');
          const m = art ? this.add.image(sx, -30, 'summon_meteor', 0).setScale(0.55 + Math.random() * 0.3).setDepth(6) : this.add.image(sx, -30, FX_ATLAS, 'fx_core').setTint(0xffb060).setBlendMode(blend.glow).setScale(0.7).setDepth(6);
          const ex = sx - 500 - Math.random() * 200;
          const ey = 380 + Math.random() * 120;
          this.tweens.add({
            targets: m,
            x: ex,
            y: ey,
            duration: 700,
            ease: 'Quad.in',
            onUpdate: (tw: Phaser.Tweens.Tween) => {
              if (art) m.setFrame(Math.min(7, Math.floor(tw.progress * 8)));
              else this.fx.emit({ tex: 'fx_shell', x: m.x, y: m.y, life: 0.5, scale: [1, 0.2], alpha: [0.9, 0], color: [0xffffff, 0xff8040], additive: true, depth: 6 });
            },
            onComplete: () => {
              m.destroy();
              this.fx.explosion(ex, ey, 30, 0xffa040, [], 0);
            },
          });
        });
      }
    } else if (ev === 'dragon') {
      night(0.25);
      const sh = sheetFor('dragon');
      if (sh) {
        const p = new Puppet(this, -200, 260, 'dragon' as TankId, 2.4);
        p.img.setDepth(7).setFlipX(true).setAlpha(0.9);
        p.play('walk', 'walk');
        this.puppets.push(p);
        this.tweens.add({ targets: p.img, x: 1500, y: 200, duration: 3200, ease: 'Sine.inOut', onComplete: () => p.img.destroy() });
        this.time.delayedCall(1300, () => {
          this.cameras.main.shake(500, 0.01);
          audio.explosion(3);
        });
      }
    } else if (ev === 'rainbow') {
      const g = this.add.graphics().setDepth(6).setAlpha(0);
      const cols = [0xff4040, 0xff9a30, 0xffe040, 0x50d060, 0x40a0ff, 0x5060e0, 0xa050e0];
      cols.forEach((c, k) => {
        g.lineStyle(14, c, 0.55);
        g.beginPath();
        g.arc(640, 760, 560 - k * 14, Math.PI, Math.PI * 2);
        g.strokePath();
      });
      this.tweens.add({ targets: g, alpha: 1, duration: 900 });
      this.time.addEvent({ delay: 80, repeat: 40, callback: () => this.fx.emit({ tex: 'fx_shell', x: 100 + Math.random() * 1080, y: 120 + Math.random() * 300, life: 1, scale: [0.8, 0], alpha: [1, 0], color: 0xffffff, additive: true, depth: 8 }) });
    } else if (ev === 'thunder') {
      night(0.55);
      for (let k = 0; k < 6; k++) {
        this.time.delayedCall(200 + k * 330, () => {
          const x = 300 + Math.random() * 900;
          this.fx.lightning(x + (Math.random() - 0.5) * 200, -20, x, GROUND, 0xa0d0ff);
          services.bg?.flash(0.9);
          this.cameras.main.flash(120, 200, 220, 255);
          audio.explosion(1);
        });
      }
    } else if (ev === 'petals') {
      if (this.textures.exists('summon_particles')) this.drift('petals');
      else this.time.addEvent({ delay: 30, repeat: 120, callback: () => this.fx.emit({ tex: 'fx_shell', x: -20, y: 100 + Math.random() * 500, vx: 260 + Math.random() * 200, vy: (Math.random() - 0.5) * 80, life: 4, scale: [1.6, 1.1], alpha: [1, 0.3], color: [0xffc0d8, 0xff80b0], depth: 8, rot: Math.random() * 6, rotV: 4 }) });
    } else if (ev === 'goldrain') {
      night(0.3);
      if (this.textures.exists('summon_particles')) this.drift('coins');
      else this.time.addEvent({ delay: 25, repeat: 140, callback: () => this.fx.emit({ tex: 'fx_shell', x: Math.random() * 2560 - 640, y: -20, vy: 260 + Math.random() * 200, vx: (Math.random() - 0.5) * 40, life: 3, scale: [1.5, 1.1], alpha: [1, 0.4], color: [0xfff0a0, 0xffc020], additive: true, depth: 8, rotV: 8 }) });
    }
  }

  /** 桜の花びら（左から舞う）・金貨（上から回りながら降る）。小物シートの 0〜3＝花びら、4〜7＝金貨の回転 */
  private drift(kind: 'petals' | 'coins') {
    const n = kind === 'petals' ? 90 : 110;
    for (let k = 0; k < n; k++) {
      this.time.delayedCall(k * 30, () => {
        const petal = kind === 'petals';
        const img = this.add.image(petal ? -30 - uiOffset(this).x : Math.random() * 2560 - 640, petal ? 60 + Math.random() * 520 : -30, 'summon_particles', petal ? k % 4 : 4).setDepth(8);
        img.setScale(petal ? 0.32 + Math.random() * 0.2 : 0.3 + Math.random() * 0.15).setRotation(Math.random() * 6);
        const life = petal ? 2600 + Math.random() * 1400 : 1800 + Math.random() * 900;
        this.tweens.add({
          targets: img,
          x: petal ? 1320 : img.x + (Math.random() - 0.5) * 120,
          y: petal ? img.y + (Math.random() - 0.3) * 260 : 760,
          rotation: img.rotation + (petal ? 4 : 0),
          duration: life,
          ease: petal ? 'Sine.inOut' : 'Quad.in',
          onUpdate: (tw: Phaser.Tweens.Tween) => {
            if (!petal) img.setFrame(4 + (Math.floor(tw.elapsed / 90 + k) % 4));
          },
          onComplete: () => img.destroy(),
        });
      });
    }
  }

  /** 満天の星のとき：ときどき流れ星 */
  private shootingStars() {
    this.time.addEvent({
      delay: 700,
      loop: true,
      callback: () => {
        const x = 300 + Math.random() * 900;
        const y = 30 + Math.random() * 160;
        const len = 140 + Math.random() * 120;
        const g = this.add.graphics().setDepth(3).setBlendMode(blend.glow);
        const prog = { t: 0 };
        this.tweens.add({
          targets: prog,
          t: 1,
          duration: 520,
          onUpdate: () => {
            g.clear();
            const hx = x - len * prog.t;
            const hy = y + len * 0.45 * prog.t;
            for (let k = 0; k < 8; k++) {
              const f = k / 8;
              g.lineStyle(3 - f * 2, 0xe8f0ff, (1 - f) * (1 - prog.t * 0.6));
              g.lineBetween(hx + f * 60, hy - f * 27, hx + (f + 0.125) * 60, hy - (f + 0.125) * 27);
            }
          },
          onComplete: () => g.destroy(),
        });
      },
    });
  }
}
