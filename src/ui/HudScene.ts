import { battleOpening, battleVictory } from './battleCeremony';
import { getStage } from '../data/stages';
import { TEAM_MARK, teamMark } from '../rendering/teamMark';
import { STAMINA } from '../data/turns';
import Phaser from 'phaser';
import { ATB_RATE } from '../data/atb';
import { MEDAL_HOLE, hasUi, loadUiArt, uiKey } from './uiArt';
import { isHoldGuard } from '../core/battle';
import { rtText } from '../data/realtimeText';
import { blend } from '../rendering/blend';
import { audio } from '../audio/audio';
import { PLAYER_TEAM, barrelGeometry } from '../core/battle';
import { MELEE } from '../meta/melee';
import type { BattleEvent, TankState } from '../core/types';
import { POWER_MAX, WIND_MAX } from '../data/balance';
import { TANKS, weaponDescription, weaponLabel } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { EVO_MARK, evoName, evolutionText, signatureOf } from '../data/evolutions';
import { masteryDescription } from '../data/skillMastery';
import { skillStats, statSkillText } from './skillInfo';
import { actionIcon, weaponIcon } from '../data/icons';
import { PROGRESSION } from '../meta/progression';
import { PILOTS } from '../data/pilots';
import { storyStage } from '../data/story';
import { PopNumber } from './popDigits';
import type { PopPalette } from './popDigits';
import { LINK_STACK_POWER, LINK_TIER_COLOR, LINK_TIER_NAME, linkFor, linkIconKey, linkNoteText } from '../data/links';
import type { LinkTier } from '../data/links';
import { hasPortrait } from '../data/portraits';
import { loadPortrait, portraitInBox } from './portrait';
import { PORTRAIT_SCALE, fitIcon, setUnitTexture, unitImage, UNIT_SCALE } from '../rendering/sprites';
import type { BattleScene, Popup } from './BattleScene';
import { safeInsetX, services, uiOffset } from './services';
import { dailyEventLeft } from '../meta/dailyEvents';
import { persist, save } from '../meta/store';
import { settings } from './settings';
import { haptic } from '../platform/haptics';
import { AIM_FULL_PX, DRAW_CANCEL_PX, FineAimTracker, fireHoldProgress, fireReleaseExpired, fireReleaseVerdict } from './aimFine';
import { AimFeedbackPlayer } from './aimFeedback';
import { edgeMarker } from './edgeMarker';
import { ORDER_LABEL } from './realtimeAi';
import { boundsOf, findNamed } from './guide';
import { prepareInbox } from '../net/mailbox';
import { tutFinish, tutState } from '../meta/tutorial';
import type { AllyOrder } from './realtimeAi';
import { BOSS_ARTS } from '../data/bossArts';
import { BattleLogModel, type LogContext, type LogKind } from './battleLog';
import { statusIconKey, statusMarks, type StatusMark } from '../rendering/statusIcons';
import { statusInfos } from './statusInfo';
import { COLORS, GOLD, NeonButton, css, diamond, drawBar, drawFrame, drawPill, drawRibbon, gradientRect, linkIconRow, openModal, panel, textJP, textPX } from './widgets';

const PANEL_Y = 590;
/** 開始の演出の長さ（このあいだ戦闘の時間は止まる。DECISIONS 477） */
const INTRO_MS = 1250;
/** 下の操作盤の左の枠（以前は POWER バー。DECISIONS 647 でメーターをやめ、今は下の案内の位置だけに使う） */
const POWER_FRAME = { x: 10, y: 604, w: 720, h: 112 };
const TOP_H = 64;
/** セミリアルタイム：下の操作盤の行動ゲージの一覧（名前・HP・ゲージ。DECISIONS 243）。POWER バーはその左に縮める */
/** 待機ボタン（発射ボタンのすぐ左）と、その左の行動ゲージの一覧（味方・敵は同じ幅）。DECISIONS 251 */
const ATB_END_W = 130;
/** 一覧の1列の幅。DECISIONS 648 で状態のアイコン5つ分（ATB_ICON_AREA）だけ広げた（224→308） */
const ATB_ICON_AREA = 84;
/** 行の左のキャラの姿の分（DECISIONS 658。丸い枠は付けない） */
const ATB_MEDAL_AREA = 36;
const ATB_COL_W = 224 + ATB_ICON_AREA + ATB_MEDAL_AREA;
/** 1行に並べる状態のアイコンの数（多いときは最後の1つの代わりに「+N」） */
const ATB_ICON_MAX = 5;
const ATB_LIST = { x: 524, w: ATB_COL_W * 2 + 6, y: PANEL_Y - 34, h: 150 };
const ATB_END = { x: 1027, w: ATB_END_W };
/** 戦闘ログの枠（左下、行動ゲージの一覧の左。DECISIONS 647）：top は PANEL_Y から、bottom は画面の座標。数値は仮 */
const LOG_BOX = { compactHeight: 50, bottom: 714, gap: 10, pad: 6, line: 21, font: 15, bigTop: 300 };
/** 状態のアイコンの絵が無いときの点の色（バフは緑・青系、デバフは赤・紫系） */
const STATUS_DOT: Record<StatusMark, number> = {
  poison: 0x9be05a, burn: 0xff7a3a, guard: 0x8fd0ff, ward: 0xfff0a0, decoy: 0xd8c0ff, sleep: 0xb0a0ff,
  root: 0xc08a50, slow: 0xa0c8ff, vuln: 0xff6a8a, soul: 0xb070ff, regen: 0x7aff9a, buff: 0xffd34a,
};
/** ログの行の色（種類ごと） */
const LOG_COLORS: Record<LogKind, number> = {
  turn: 0xffe08a, skill: 0xdfe8ff, hit: 0xffffff, hurt: 0xff9a8a, heal: 0x8ff0a8, down: 0xffc060, status: 0xc8b8ff, system: 0xffe08a,
};
const MINI_W = 220;
const MINI_H = 80;
/** 画面上のスティックの受け付け範囲（戦場の左下＝歩く、右下＝視点） */
const PAD_ZONE = { x: 0, y: 310, w: 460, h: 276 };
/** わざのボタン：右端に縦に並べる（左の親指で歩き、右の親指でわざを選んで引く）（DECISIONS 216・217）。中心x・幅・上端・下端・間 */
/** わざの列の中心 x（1280×720 の枠の中）。横長の画面では画面の右端までずらす */
const SKILL_COL_X = 1192;
const SKILL_COL = { x: SKILL_COL_X, w: 168, y0: 172, y1: 708, gap: 8 };
/** わざの列の下端（セミリアルタイムは発射ボタンの上） */
let skillColBottom = SKILL_COL.y1;
/** 長押しで構え、引いた指を離して発射（DECISIONS 604） */
const FIRE_BTN_X = 1192;
const FIRE_BTN = { x: FIRE_BTN_X, y: 630, r: 78 };
/** わざのボタン i 番目（n 個中）の中心と高さ */
/** 選んでいるわざの光る枠の大きさ（アイコンの絵に対する倍率） */
const SKILL_GLOW_K = 1.3;
function skillSlot(i: number, n: number) {
  // セミリアルタイムは右下に丸い発射ボタンがあるので、わざの列はその上まで
  const y1 = skillColBottom;
  const h = Math.min(170, (y1 - SKILL_COL.y0 - (n - 1) * SKILL_COL.gap) / n);
  const top = y1 - n * h - (n - 1) * SKILL_COL.gap;
  return { x: SKILL_COL.x, y: top + i * (h + SKILL_COL.gap) + h / 2, w: SKILL_COL.w, h };
}
/** つまみの倒せる半径・歩き出すしきい値・上へはじいて跳ぶしきい値 */
const STICK_R = 70;
const STICK_DEAD = 10;
/** 指をいちばん下だった所からこれだけ上へ動かすと跳ぶ（横に倒していても跳べる）（DECISIONS 217） */
const STICK_JUMP = 34;
/** 跳んだあと、これだけ指を下げるともう一度跳べる */
const STICK_REARM = 14;
interface Stick {
  pointerId: number;
  bx: number;
  by: number;
  /** 触れた所（引いた量はここから測る。bx/by は輪を描く中心で、画面からはみ出さないようずらすことがある） */
  ox: number;
  oy: number;
  kx: number;
  ky: number;
  dir: -1 | 0 | 1;
  jumped: boolean;
  /** 跳ぶ判定の基準の高さ（跳ぶ前は指のいちばん下、跳んだ後はいちばん上） */
  jumpRef: number;
}
const newStick = (): Stick => ({ pointerId: -1, bx: 0, by: 0, ox: 0, oy: 0, kx: 0, ky: 0, dir: 0, jumped: false, jumpRef: 0 });
/** フックのボタン：左の歩くパッドの上（左の親指で押す）（DECISIONS 220） */
const HOOK_BTN = { x: 74, y: 250, w: 128, h: 116 };
/** 拡大率のつまみ（左側。狙いながらもう片方の指で左右にすべらせる）（DECISIONS 213） */
/** 拡大率の範囲（BattleScene.ZOOM_MIN / ZOOM_MAX と同じ） */
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 3;
const ZOOM_BAR = { x0: 170, x1: 400, y: 200, hitH: 48, labelDy: -34 };
/** リアルタイム：左上（味方のHPの札があった所）に置く。味方のHPは下の仲間ボタンで見る（DECISIONS 219） */
const ZOOM_BAR_TOP = { x0: 50, x1: 366, y: 32, hitH: 58, labelDy: 32 };
/** 左側の操作の元の位置（1280×720 の枠の中）。横長の画面では画面の左端までずらす（DECISIONS 235） */
const LEFT_BASE = {
  pad: PAD_ZONE.x, hook: HOOK_BTN.x,
  zoom: [ZOOM_BAR.x0, ZOOM_BAR.x1], zoomTop: [ZOOM_BAR_TOP.x0, ZOOM_BAR_TOP.x1],
  power: POWER_FRAME.x,
};
/** 横長の画面で、左側の操作を左へずらした量（行動順の札など create の外で使う） */
let leftShift = 0;

/** 仲間への指示：掛け声・小見出し・色（DECISIONS 216） */
const ORDER_SHOUT: Record<AllyOrder, string> = { free: '自由に！', attack: '攻めろ！', defend: '守れ！', hide: '隠れろ！' };
const ORDER_SUB: Record<AllyOrder, string> = { free: 'いつもどおり', attack: '詰めて撃つ', defend: 'そばで守る', hide: '敵から離れる' };
const ORDER_COLOR: Record<AllyOrder, number> = { free: 0xd8c8a0, attack: 0xff8a5a, defend: 0x7ac8ff, hide: 0xa8e07a };

/** 陣営ごとのHPバーの色（味方＝若草、敵＝紅、第三勢力＝紫） */
const TEAM_HP = [0x8ad860, 0xe05a4a, 0xb070e0];
/** 陣営ごとの名前の色 */
const TEAM_NAME = [0xf6ead0, 0xffb0a0, 0xe0c0ff];

interface FloatText {
  /** 文字（数字はポップな絵の num を使い、t は無い） */
  t?: Phaser.GameObjects.Text;
  /** ポップなダメージ数字（DECISIONS 489） */
  num?: PopNumber;
  /** 数字の色の決め方：ダメージの種類（毒・炎・氷 など）。DECISIONS 489 */
  look?: Popup['look'];
  mini?: boolean;
  wx: number;
  wy: number;
  life: number;
  max: number;
  /** 重なりを避けるための上ずらし（画面のドット） */
  dy: number;
  /** 見せ方（DECISIONS 477）。無しは今までの浮かぶ文字 */
  kind?: 'damage' | 'crit' | 'heal' | 'tag' | 'stamp';
  /** 数字とハンコの、当たった所（戦場の位置）から画面での上下のずらし（DECISIONS 490：カメラが動いたら戦場と一緒に流れる） */
  sy?: number;
  /** ギザギザの印・札・ハンコの下地 */
  g?: Phaser.GameObjects.Graphics;
  /** 数え上げ：当たったキャラ・合計・いま見せている数 */
  unitId?: number;
  amount?: number;
  shown?: number;
  weight?: number;
  /** 札を順に出すための待ち（秒） */
  delay?: number;
  /** 札：下地と文字をまとめた箱 */
  box?: Phaser.GameObjects.Container;
  /** 数字の前に付ける記号（回復は +） */
  prefix?: string;
  /** 数字の大きさ（頭上に積むときの高さ） */
  size?: number;
}

/** ダメージの重さ・種類 → ポップな数字の色（DECISIONS 489） */
function popPalette(kind: 'damage' | 'crit' | 'heal', w: number, look: Popup['look'], mini?: boolean, mobWeak?: boolean): PopPalette {
  if (kind === 'crit') return 'crit';
  if (kind === 'heal') return 'heal';
  if (look) return look;
  if (mini) return mobWeak ? 'yellow' : 'white';
  return w >= 0.45 ? 'red' : w >= 0.25 ? 'orange' : w >= 0.1 ? 'yellow' : 'white';
}
/** ダメージの重さ → 数字の大きさ */
function damageSize(w: number, crit: boolean): number {
  return crit ? Math.round(Math.min(72, 48 + w * 40)) : Math.round(Math.min(58, 30 + w * 50));
}
/** 漫画の衝撃のような黄色いギザギザの印（クリティカル。DECISIONS 477） */
function drawBurst(g: Phaser.GameObjects.Graphics, r: number, seed: number) {
  g.clear();
  const spikes = 14;
  const pts = (k: number, jitter: number) => {
    const out: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const j = 1 + Math.sin(seed * 7.1 + i * 2.3) * jitter;
      const rr = (i % 2 === 0 ? r : r * 0.62) * k * j;
      out.push(new Phaser.Math.Vector2(Math.cos(a) * rr * 1.18, Math.sin(a) * rr));
    }
    return out;
  };
  g.fillStyle(0x1a0604, 1).fillPoints(pts(1.12, 0.12), true);
  g.fillStyle(0xd8301c, 1).fillPoints(pts(1.04, 0.12), true);
  g.fillStyle(0xffd23a, 1).fillPoints(pts(0.9, 0.12), true);
  g.fillStyle(0xfff4a8, 1).fillPoints(pts(0.55, 0.06), true);
}

export class HudScene extends Phaser.Scene {
  private bs!: BattleScene;
  private g!: Phaser.GameObjects.Graphics;
  private dyn!: Phaser.GameObjects.Graphics;
  private cards: { name: Phaser.GameObjects.Text; hp: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image; x: number; y: number; w: number; h: number; tank: TankState }[] = [];
  private windText!: Phaser.GameObjects.Text;
  private turnText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private moveText!: Phaser.GameObjects.Text;
  private orderIcons: { icon: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; medal?: Phaser.GameObjects.Image }[] = [];
  /** UI の絵（読み込めたら作る。DECISIONS 233） */
  private art: {
    fire?: Phaser.GameObjects.Image;
    skillGlow?: Phaser.GameObjects.Image;
  } = {};
  private controls: NeonButton[] = [];
  private weaponBtns: NeonButton[] = [];
  private skillLocks: Phaser.GameObjects.Text[] = [];
  private floats: FloatText[] = [];
  private miniTex!: Phaser.Textures.CanvasTexture;
  private miniVersion = -1;
  private miniLarge = false;
  private miniImage!: Phaser.GameObjects.Image;
  private miniFrame!: Phaser.GameObjects.Graphics;
  private miniZone!: Phaser.GameObjects.Zone;
  private perfText!: Phaser.GameObjects.Text;
  private pauseLayer: Phaser.GameObjects.Container | null = null;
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
    this.autoTags = [];
    this.swarmCount = undefined;
    this.swarmWave = undefined;
    this.controls = [];
    this.weaponBtns = [];
    this.skillLocks = [];
    this.floats = [];
    this.linkInfo = null;
    this.mapUntil = 0;
    this.miniVersion = -1;
    this.miniLarge = false;
    this.pauseLayer = null;
    this.coachStep = -1;
    this.offscreen = [];
  }

  /** 戦闘の場面の知らせを受け取る。この HUD が終わるときに外す（残すと次の戦闘で前の戦闘を見てしまう） */
  private playIntro() {
    const cfg = this.bs.config;
    const st = cfg.story ? storyStage(cfg.story.stageId) : undefined;
    const place = st ? `${st.id}  ${st.name}` : cfg.expedition ? `遠征  深度 ${cfg.expedition.depth ?? 1}`
      : cfg.melee ? (cfg.melee.conquest ? '陣取り' : '混戦') : cfg.arena ? `対戦  ${cfg.arena.name}`
      : cfg.event ? 'イベント' : getStage(this.bs.battle.setup.stageId).name;
    battleOpening(this, place, this.bs.cameras.main, INTRO_MS);
  }

  private playVictory() {
    const b = this.bs.battle;
    // 黒帯から操作ボタンやミニマップがはみ出さないようにする。とどめの数字は見せる。
    const keep = new Set<Phaser.GameObjects.GameObject>(this.letterbox);
    for (const f of this.floats) {
      if (!f.num) continue;
      keep.add(f.num);
      if (f.g) keep.add(f.g);
    }
    this.cameras.main.ignore(this.children.list.filter(o => !keep.has(o)));
    battleVictory(this, !!b.setup.ffa && b.placements[PLAYER_TEAM] === 1, !!b.setup.conquest);
  }

  private onBattle(ev: string, fn: (...args: never[]) => void) {
    this.bs.events.on(ev, fn);
    this.events.once('shutdown', () => this.bs.events.off(ev, fn));
  }

  /** 番のはじめの操作の案内（1つだけ出す） */
  private turnTip: Phaser.GameObjects.Container | null = null;

  private dangerLabel?: Phaser.GameObjects.Text;

  create() {
    this.dangerLabel = undefined;
    this.turnTip = null;
    this.fireHold = null;
    this.blockPinch = false;
    this.pullTracker = null;
    // わざの列と発射ボタンは、横長の画面でも画面の右端に寄せる（1280×720 の枠の外へ。DECISIONS 234）
    // 画面の角の丸み・ノッチにかからないよう、端に寄せる物は安全な範囲の内側まで（DECISIONS 404）。背景の帯は画面の端まで
    const full = uiOffset(this).x;
    const edge = full - safeInsetX(this);
    SKILL_COL.x = SKILL_COL_X + edge;
    FIRE_BTN.x = FIRE_BTN_X + edge;
    // 左側（歩くスティック・フック・拡大率のつまみ・行動順）も同じく画面の左端へ（DECISIONS 235）
    leftShift = edge;
    PAD_ZONE.x = LEFT_BASE.pad - edge;
    HOOK_BTN.x = LEFT_BASE.hook - edge;
    [ZOOM_BAR.x0, ZOOM_BAR.x1] = [LEFT_BASE.zoom[0] - edge, LEFT_BASE.zoom[1] - edge];
    [ZOOM_BAR_TOP.x0, ZOOM_BAR_TOP.x1] = [LEFT_BASE.zoomTop[0] - edge, LEFT_BASE.zoomTop[1] - edge];
    POWER_FRAME.x = LEFT_BASE.power - edge;
    // セミリアルタイム：右から 発射ボタン → 待機 → 行動ゲージの一覧 と詰め、POWER バーは左端から一覧の手前まで広げる（DECISIONS 243・251）
    const fireLeft = FIRE_BTN.x - FIRE_BTN.r * 1.22;
    ATB_END.x = Math.round(fireLeft - 6 - ATB_END_W / 2);
    ATB_LIST.x = Math.round(ATB_END.x - ATB_END_W / 2 - 10 - ATB_LIST.w);
    POWER_FRAME.w = this.bs.fortressAim ? ATB_LIST.x - 8 - POWER_FRAME.x : 720;
    // シーンは使い回されるので、前の戦闘の状態を消す（DECISIONS 190・191）。とどめの演出中に戦闘が終わると集中線が残った
    this.cine = false;
    // 前の戦闘で触ったまま終わった指（スティック）は、新しい戦闘では離したことにする（残ると次の指を受け付けず、歩けない・狙えない）
    this.pad = newStick();
    this.jog = newStick();
    this.padAction = null;
    this.pinch = null;
    this.skillInfo = null;
    this.coachBox = null;
    this.cutins = [null, null];
    const b = this.bs.battle;
    this.jogPending = false;
    // 狙いに入るまでは、キャラの上からでも戦場をなぞって視点移動。
    const field = this.add.zone(640, (TOP_H + PANEL_Y) / 2, 2560, PANEL_Y - TOP_H).setInteractive();
    field.setName('field');
    let pan: { x: number; y: number } | null = null;
    // 短く触れて離した（ほぼ動かさない）＝タップ：敵ならターゲット指定
    let tap: { x: number; y: number; at: number } | null = null;
    let hookTap: { id: number; x: number; y: number; at: number } | null = null;
    field.on('pointerdown', (p: Phaser.Input.Pointer) => {
      audio.resume();
      // 右クリック：狙いの取り消し。右ボタンで引きずると視点（マウスには2本指が無いので）
      if (p.rightButtonDown()) {
        this.releaseAim();
        pan = { x: p.x, y: p.y };
        return;
      }
      if (this.stickOf(p.id)) return;
      // フックの印の上で押した：動かさずに離したら（タップ）そこへフックを撃つ。引きずったら今までどおり（DECISIONS 249）
      hookTap = this.jog.pointerId === -1 && this.bs.hookMarkAt(p.x, p.y) ? { id: p.id, x: p.x, y: p.y, at: this.time.now } : null;
      // 2本目の指：引き始めたばかり（ほとんど引いていない）なら狙いをやめて、2本指の視点移動・拡大へ
      if (this.jog.pointerId !== -1) {
        if (Math.hypot(this.jog.kx - this.jog.bx, this.jog.ky - this.jog.by) < 24) this.releaseAim();
        return;
      }
      if (this.canPull()) {
        pan = tap = null;
        this.stickStart(this.jog, p);
        return;
      }
      pan = { x: p.x, y: p.y };
      tap = { x: p.x, y: p.y, at: this.time.now };
    });
    this.input.mouse?.disableContextMenu();
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      if (this.logDrag && p.id === this.logDrag.id) return this.dragBattleLog(p);
      if (p.id === this.firePtr) {
        this.checkHold();
        if (this.holdingAim && this.jog.pointerId === p.id) this.stickMove(this.jog, p);
        else if (this.twoHandedAim && this.pullReady && !this.fineOn) {
          const finger = this.local(p);
          const { x, y, r } = this.aimBtnPos();
          if (Math.hypot(finger.x - x, finger.y - y) <= r + 10) this.enterFine();
        }
        return;
      }
      if (p.id === this.zoomBarId) return this.zoomBarSet(p);
      const st = this.stickOf(p.id);
      if (st) return this.stickMove(st, p);
      if (pan) {
        this.mapUntil = this.time.now + 1500;
        this.bs.pan(p.x - pan.x, p.y - pan.y);
        pan = { x: p.x, y: p.y };
      }
    });
    // 画面外・OS が中断したタッチは確定に使わない。
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => {
      if (this.logDrag && p.id === this.logDrag.id) return void (this.logDrag = null);
      if (p.id === this.firePtr || p.id === this.jog.pointerId) this.releaseAim();
      pan = tap = hookTap = null;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.logDrag && p.id === this.logDrag.id) return this.endBattleLogDrag(p);
      if (p.id === this.firePtr || (this.holdingAim && p.id === this.jog.pointerId)) return this.fireUp(p);
      if (hookTap && hookTap.id === p.id) {
        const h = hookTap;
        hookTap = null;
        if (Math.hypot(p.x - h.x, p.y - h.y) < 14 && this.time.now - h.at < 500 && this.bs.tapHookMark(h.x, h.y)) {
          const st0 = this.stickOf(p.id);
          if (st0) this.releaseAim();
          pan = null;
          tap = null;
          return;
        }
      }
      if (p.id === this.zoomBarId) {
        this.zoomBarId = -1;
        return;
      }
      const st = this.stickOf(p.id);
      if (st) return this.stickEnd(st, p);
      pan = null;
      if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) < 12 && this.time.now - tap.at < 350) this.bs.tapTarget(p.x, p.y);
      tap = null;
    });
    // マウスホイールで角度の微調整
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (this.overBattleLog(p)) return this.scrollBattleLog(dy < 0 ? 1 : -1);
      // Ctrl（トラックパッドのピンチ）＋ホイールで拡大率、ホイールだけなら角度
      if ((p.event as WheelEvent | undefined)?.ctrlKey) this.bs.setZoom(this.bs.zoomLevel * (dy > 0 ? 0.92 : 1.08));
      else this.bs.cmdAngle(dy > 0 ? -1 : 1);
    });
    // 2本指のピンチで拡大率（狙い中なら取り消す）
    this.input.addPointer(1);
    // 操作盤が消えた間だけ新しいタップを受け止める。既に触れていた指の解放は通常通り扱う。
    this.specialCover = this.add.zone(640, 360, 4096, 2160).setDepth(10000).setInteractive().setName('special-cover');
    this.specialCover.input!.enabled = false;

    this.g = this.add.graphics();
    this.dyn = this.add.graphics().setDepth(5);
    // セミリアルタイムの上部は、帯・札の背景なし（HP バー・風・メニューだけ。行動順・視点・速さのボタンは出さない。DECISIONS 252）
    const slimTop = this.bs.fortressAim;
    // 上部：暗い帯に、味方・中央・敵の3枚の札
    if (!slimTop) {
      const g = this.g;
      gradientRect(g, -6 - full, -6, 1292 + 2 * full, TOP_H + 8, 0x2a2040, 0x0e0a18, 0.92, 0);
      const plate = (x: number, w: number, edge: number) => {
        gradientRect(g, x, 3, w, TOP_H - 6, 0x2e2446, 0x161022, 0.95, 7);
        g.fillStyle(edge, 0.08);
        g.fillRoundedRect(x, 3, w, TOP_H - 6, 7);
        g.lineStyle(2, edge, 0.75);
        g.strokeRoundedRect(x + 1, 4, w - 2, TOP_H - 8, 7);
      };
      plate(6 - edge, 404, 0x8ad860);
      plate(870 + edge, 404, 0xe05a4a);
      plate(548, 184, GOLD);
      g.lineStyle(2, GOLD, 0.95);
      g.lineBetween(-640 - full, TOP_H + 1, 1920 + full, TOP_H + 1);
      g.lineStyle(1, 0x5e4a6e, 1);
      g.lineBetween(-640 - full, TOP_H + 4, 1920 + full, TOP_H + 4);
      g.fillStyle(GOLD, 1);
      for (const dx of [6 - edge, 410 - edge, 548, 732, 870 + edge, 1274 + edge]) diamond(g, dx, TOP_H + 1, 5);
    }

    const allies = b.tanks.filter((t) => t.team === PLAYER_TEAM);
    // 群れの雑魚は札にしない（数が多い。右上には残りの数と波を出す。DECISIONS 338）
    const enemies = b.tanks.filter((t) => t.team !== PLAYER_TEAM && !t.mob);
    const layout = (list: TankState[], x0: number, width: number) => {
      if (list.length === 1) return this.addCard(list[0], x0, 6, width, 52);
      const cols = list.length > 3 ? 2 : 1;
      const rows = Math.ceil(list.length / cols);
      const rh = Math.floor(58 / rows);
      const cw = Math.floor(width / cols) - (cols > 1 ? 4 : 0);
      list.forEach((t, i) => this.addCard(t, x0 + Math.floor(i / rows) * (cw + 8), 4 + (i % rows) * rh, cw, rh));
    };
    // リアルタイムは左上に味方の札を出さず、拡大率のバーを置く（味方のHP・交代は下の仲間ボタン）
    // セミリアルタイムは HP を下の一覧だけに出す（上と下で二重にしない。DECISIONS 477）。左上の札は名前と連鎖の印だけ
    if (!this.bs.realtime) layout(allies, 14 - edge, 392);
    this.zb = this.bs.realtime ? ZOOM_BAR_TOP : ZOOM_BAR;
    if (b.swarm) {
      const cw = enemies.length ? 170 : 392;
      const cx = 874 + edge + (enemies.length ? 392 - cw : 0);
      this.swarmCount = textJP(this, cx + cw / 2, 8, '', 24, 0xffc0b0).setOrigin(0.5, 0).setStroke('#1a0e06', 5).setDepth(6);
      this.swarmWave = textJP(this, cx + cw / 2, 38, '', 15, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 4).setDepth(6);
      if (enemies.length && !slimTop) layout(enemies, 874 + edge, 392 - cw - 8);
    } else if (!slimTop) layout(enemies, 874 + edge, 392);

    // 中央：ターンと風
    this.turnText = textJP(this, 640, 6, 'ターン 1', 15, COLORS.dim).setOrigin(0.5, 0).setVisible(!slimTop);
    this.windText = textJP(this, 640, slimTop ? 14 : 26, '', slimTop ? 22 : 17, COLORS.text).setOrigin(0.5, 0);
    if (slimTop) this.windText.setStroke('#1a0e06', 5);
    this.statusText = textJP(this, 640, 76, '', 22, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 5).setDepth(6);
    this.cancelText = textJP(this, 640, 270, '', 17, COLORS.text, { align: 'center' }).setOrigin(0.5).setDepth(21).setVisible(false);

    // 行動順（メダル）
    const rt = this.bs.realtime;
    const noOrder = rt || slimTop;
    if (!noOrder) {
      const g = this.g;
      gradientRect(g, 8 - edge, 72, 340, 70, 0x2a2040, 0x120c1c, 0.82, 10);
      g.lineStyle(1.5, GOLD, 0.6);
      g.strokeRoundedRect(8 - edge, 72, 340, 70, 10);
    }
    textJP(this, 16 - edge, 74, '行動順', 14, COLORS.yellow).setVisible(!noOrder);
    for (let i = 0; i < (slimTop ? 0 : 5); i++) {
      const icon = this.add.image(84 - edge + i * 54, 112, '__WHITE').setOrigin(0.5, 1).setScale(UNIT_SCALE).setDepth(6);
      const label = textJP(this, 84 - edge + i * 54, 116, '', 14, COLORS.dim).setOrigin(0.5, 0).setStroke('#1a0e06', 3).setDepth(7);
      this.orderIcons.push({ icon, label });
    }

    // 地図（タップ・ドラッグでその場所を見る）
    const mk = 'minimap';
    if (this.textures.exists(mk)) this.textures.remove(mk);
    this.miniTex = this.textures.createCanvas(mk, MINI_W, MINI_H)!;
    this.miniFrame = this.add.graphics().setDepth(2);
    this.miniImage = this.add.image(0, 0, mk).setOrigin(0, 0).setDepth(3);
    const mz = this.miniZone = this.add.zone(0, 0, MINI_W, MINI_H)
      .setInteractive({ useHandCursor: true }).setName('minimap').setDepth(4);
    this.layoutMinimap();
    let mapFinger = -1;
    let moved = false;
    const look = (p: Phaser.Input.Pointer) => {
      const t = this.bs.battle.terrain;
      const q = this.local(p);
      this.mapUntil = this.time.now + 1500;
      const map = this.miniImage;
      this.bs.lookAt(Phaser.Math.Clamp((q.x - map.x) / map.displayWidth, 0, 1) * t.width,
        Phaser.Math.Clamp((q.y - map.y) / map.displayHeight, 0, 1) * t.height);
    };
    mz.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.mapUntil = this.time.now + 1800;
      mapFinger = p.id;
      moved = false;
    });
    mz.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.isDown && p.id === mapFinger && p.getDistance() > 6) {
        moved = true;
        look(p);
      }
    });
    mz.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.id !== mapFinger) return;
      mapFinger = -1;
      if (moved) return;
      if (this.miniLarge) look(p);
      this.miniLarge = !this.miniLarge;
      this.layoutMinimap();
    });

    // 下部：木の操作盤
    // 右端はわざの列が下まで伸びるので、操作盤はその手前まで
    const bottomPanel = panel(this, 6 - full, PANEL_Y, 1032 + 2 * full, 126, COLORS.line, 0.94);
    // セミリアルタイムは下の操作盤の窓を出さない（戦場が下まで見える。DECISIONS 251）
    bottomPanel.setVisible(!this.bs.fortressAim);
    // UI の絵：読み込めたら、下の操作盤・発射ボタン・パワーバー・選んだわざの光る枠を絵に（DECISIONS 233）
    loadUiArt(this, () => this.buildArt(bottomPanel));
    const by = PANEL_Y + 68;
    const mkBtn = (x: number, y: number, w: number, h: number, label: string, fn: () => void, opts: Partial<ConstructorParameters<typeof NeonButton>[3]> = {}) => {
      const btn = new NeonButton(this, x, y, { w, h, label, onPress: fn, ...opts });
      this.controls.push(btn);
      return btn;
    };
    // 戦場の上に透けたスティック：左下＝歩く（触れた所が中心・左右で歩く・上へはじくと跳ぶ）、右下＝視点を動かすジョグ
    this.padG = this.add.graphics().setDepth(20);
    this.padLabels = ['歩く', ''].map((s) => textJP(this, 0, 0, s, 16, COLORS.text).setOrigin(0.5, 0).setDepth(20).setStroke('#1a0e06', 4));
    const stickZone = (z: typeof PAD_ZONE, name: string, st: () => Stick) =>
      this.add
        .zone(z.x + z.w / 2, z.y + z.h / 2, z.w, z.h)
        .setInteractive()
        .setName(name)
        .on('pointerdown', (p: Phaser.Input.Pointer) => {
          // フックの狙い待ち：左のパッドの上を押したらそこへ撃つ。右のパッドは引いて向きを決める
          if (this.bs.hookMode && name === 'pad') return this.bs.cmdHookAt(p.x, p.y);
          this.stickStart(st(), p);
        });
    stickZone(PAD_ZONE, 'pad', () => this.pad);
    // 狙いの「取り消し」ボタンは出さない（DECISIONS 647）。中心へ戻す・発射側の指を先に離す・Esc・右クリックで取り消す
    this.aimBtnG = this.add.graphics().setDepth(30);
    this.exitFine();
    this.moveText = textJP(this, 0, 0, '', 12, COLORS.dim).setVisible(false);
    // わざ（行動中のキャラクターの3つの技）
    this.mkBtn = mkBtn;
    skillColBottom = this.bs.fortressAim ? FIRE_BTN.y - FIRE_BTN.r - 12 : SKILL_COL.y1;
    const player = b.tanks.find((t) => t.team === PLAYER_TEAM)!;
    this.buildWeaponButtons(player);
    // フック・待機（右手側）。「跳ぶ」「放つ」のボタンは無い：跳ぶ＝左下のパッドを上へはじく、放つ＝右下のスキルパッドを引いて離す
    // （構える・斬る・刺すのように狙いの要らないわざは、選んでいるわざのボタンをもう一度押す。PC は Space）
    this.hookBtn = mkBtn(HOOK_BTN.x, HOOK_BTN.y, HOOK_BTN.w, HOOK_BTN.h, 'フック', () => this.bs.cmdHookMode(), { size: 15, accent: 0xd8c8a0, icon: actionIcon('hook'), bare: true });
    this.hookBtn.setName('hook');
    const atbList = this.bs.fortressAim;
    if (atbList) this.buildAtbList();
    this.endBtn = mkBtn(atbList ? ATB_END.x : 881, by, atbList ? ATB_END_W : 294, 100, rt ? '交代' : '待機', () => this.bs.cmdEndTurn(), { size: 22, sub: atbList ? undefined : rt ? '仲間に切り替え' : 'ターンを終える', accent: COLORS.dim, icon: actionIcon(rt ? 'swap' : 'end'), ...(atbList ? { bare: true, bareAlpha: 1 } : {}) }).setName('end-turn');
    if (this.bs.fortressAim) {
      // 角度・力の数字（下のメーターとキャラ横の札）は出さない。空いた左下は戦闘ログ（DECISIONS 647）
      this.powerHint = textJP(this, POWER_FRAME.x + 14, PANEL_Y - 4, '', 15, COLORS.text).setOrigin(0, 1).setDepth(6).setStroke('#1a0e06', 4);
      this.buildBattleLog();
      // 狙い中は左右の余白、操作盤やスキルの上も引き始めに使う。下のボタンは動かさない。
      this.pullZone = this.add.zone(640, 360, 4096, 2160).setDepth(9000).setInteractive().setName('aim-pull')
        .on('pointerdown', (p: Phaser.Input.Pointer) => {
          this.checkHold();
          if (!this.holdingAim || p.id === this.firePtr) return;
          // 発射側の指を離した後（猶予の間）に触れた指では引き始めない
          if (this.fireHold?.releasedAt !== undefined) return;
          // 発射ボタンの上からは引き始めない（有輝さん「発射ボタン上は引っ張れないようにして欲しい」DECISIONS 657）
          if (this.onFireBtn(p)) return;
          // 先に発射側の指がずれても、持ち替えた指が新しく引いた距離だけを使う。
          if (this.jog.pointerId === this.firePtr) {
            this.resetPull();
            this.exitFine();
            if (this.bs.draw) {
              this.bs.draw = null;
              audio.charge(null);
            }
          }
          if (this.jog.pointerId === -1) this.stickStart(this.jog, p);
        });
      this.pullZone.input!.enabled = false;
      const interrupt = () => {
        if (this.fireHold) this.releaseAim();
        pan = tap = hookTap = null;
      };
      this.game.events.on('blur', interrupt);
      this.game.events.on('hidden', interrupt);
      this.events.once('shutdown', () => {
        this.game.events.off('blur', interrupt);
        this.game.events.off('hidden', interrupt);
      });
      this.fireLabel = textJP(this, FIRE_BTN.x, FIRE_BTN.y, '発射', 28, COLORS.text).setOrigin(0.5).setDepth(8).setStroke('#1a0e06', 5);
      this.fireZone = this.add
        .zone(FIRE_BTN.x, FIRE_BTN.y, FIRE_BTN.r * 2, FIRE_BTN.r * 2)
        .setInteractive(new Phaser.Geom.Circle(FIRE_BTN.r, FIRE_BTN.r, FIRE_BTN.r + 8), Phaser.Geom.Circle.Contains)
        .setName('fire-btn')
        .setDepth(8)
        .on('pointerdown', (p: Phaser.Input.Pointer) => {
          audio.resume();
          if (this.startFire(p)) pan = tap = hookTap = null;
        });
    }
    // リアルタイム：下に仲間のボタン（押すと 交代・攻めろ・守れ・隠れろ・自由 の指示）（DECISIONS 216）
    this.allySlots = [];
    this.orderMenu = null;
    if (rt) this.buildAllySlots();
    this.onBattle('order', (id: number, order: AllyOrder) => {
      const t = this.bs.battle.tanks[id];
      this.bs.popups.push({ x: t.x, y: t.y - 62, text: ORDER_SHOUT[order], color: ORDER_COLOR[order], big: false });
    });
    this.onBattle('aimCancel', () => this.flash('狙いを取り消しました'));
    // 味方をタップ・味方の札の鎖の印を押す：その味方の連鎖を見せる
    this.onBattle('linkInfo', (id: number) => this.showLinkInfo(id));
    // 連鎖のカットイン（全員）。一枚絵は先に読み込んでおく
    for (const t of b.tanks) {
      const d = TANKS[t.defId];
      if (d && !d.monster && hasPortrait(d.id)) loadPortrait(this, d.id, () => undefined);
    }
    this.onBattle('linkCutin', (e: { unitId: number; name: string; count: number; tier: LinkTier; awaken?: boolean; desc?: string; label?: string }) => this.linkCutin(e));
    this.onBattle('focus', (id: number) => {
      const t = this.bs.battle.tanks[id];
      this.buildWeaponButtons(t);
      this.banner(`${this.bs.battle.defOf(t).name}を操作`, COLORS.yellow, false);
    });
    // 引っぱり中の角度・強さ
    this.aimText = textJP(this, 0, 0, '', 18, COLORS.yellow).setOrigin(0.5, 1).setDepth(8).setStroke('#1a0e06', 5);

    // メニュー・視点・練習モード
    new NeonButton(this, slimTop ? 520 : 436, 34, { w: 60, h: 56, label: '≡', size: 26, accent: COLORS.dim, onPress: () => this.togglePause() }).setName('menu');
    if (!slimTop) new NeonButton(this, 506, 34, { w: 72, h: 56, label: '視点', size: 17, accent: COLORS.dim, onPress: () => this.bs.toggleZoom() }).setName('zoom');
    // セミリアルタイム：戦闘速度（1・2・3倍）。ゲージが溜まる間と弾が飛ぶ間だけ速くなる（上部を細くしたときはメニューの中）
    if (this.bs.battle.atb && !slimTop) {
      const sb: NeonButton = new NeonButton(this, this.bs.config.mode === 'practice' ? 900 : 790, 34, { w: 64, h: 56, label: `×${this.bs.atbSpeed}`, size: 20, accent: COLORS.yellow, onPress: () => sb.setLabel(`×${this.bs.cycleAtbSpeed()}`) });
      sb.setName('atb-speed');
    }
    // 拡大率は左のバー・ピンチ・Ctrl+ホイール・－／＝キーで（地図の下の －／＋ ボタンは、わざのボタンを大きくするため外した）（DECISIONS 218）
    // 拡大率のつまみ（左）：狙って引いている間も、もう片方の指で左右にすべらせて拡大率を変えられる
    this.zoomBarG = this.add.graphics().setDepth(19);
    const ZB = this.zb;
    this.zoomBarText = textJP(this, 0, ZB.y + ZB.labelDy, '', 14, COLORS.yellow).setOrigin(0.5, 0.5).setDepth(19).setStroke('#1a0e06', 4).setVisible(false);
    this.zoomBarId = -1;
    this.zoomZone = this.add
      .zone((ZB.x0 + ZB.x1) / 2, ZB.y, ZB.x1 - ZB.x0 + 60, ZB.hitH)
      .setInteractive()
      .setName('zoom-bar')
      .setDepth(19)
      .on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.zoomBarId = p.id;
        this.zoomBarSet(p);
      });
    if (this.bs.config.mode === 'practice') {
      const pb = new NeonButton(this, 790, 32, {
        w: 132,
        h: 46,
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

    this.perfText = textPX(this, 1268, 172, '', 9, COLORS.green).setOrigin(1, 0);
    this.speedLines = this.add.graphics().setDepth(94);
    this.letterbox = [
      // 横長・縦長の画面でも端まで覆うよう大きく取り、内側の縁（上の帯は下端・下の帯は上端）を y で動かす
      this.add.rectangle(640, 0, 2560, 820, 0x000000, 1).setOrigin(0.5, 1).setDepth(96),
      this.add.rectangle(640, 720, 2560, 820, 0x000000, 1).setOrigin(0.5, 0).setDepth(96),
    ];
    this.onBattle('cinematic', (on: boolean) => {
      this.cine = on;
      this.tweens.killTweensOf(this.letterbox);
      this.tweens.add({ targets: this.letterbox[0], y: on ? 90 : 0, duration: on ? 140 : 300, ease: 'Cubic.out' });
      this.tweens.add({ targets: this.letterbox[1], y: on ? 630 : 720, duration: on ? 140 : 300, ease: 'Cubic.out' });
      if (!on) this.speedLines.clear();
    });

    this.onBattle('playerShot', () => {
      if (this.bs.fortressAim && this.coachBox) this.endCoach();
    });
    this.onBattle('turnStart', (e: Extract<BattleEvent, { type: 'turnStart' }>) => this.onTurnStart(e));
    this.onBattle('unitInfo', (id: number) => this.showUnitInfo(id));
    this.unitCard = null;
    // キャラごとの手動／オートを切り替えたとき（DECISIONS 335）
    // 群れ：次の波（DECISIONS 338）
    this.onBattle('wave', (wave: number, waves: number) => {
      const boss = this.bs.battle.tanks.some((t) => t.alive && t.team !== PLAYER_TEAM && !t.mob && t.wave === wave - 1);
      this.banner(wave >= waves ? (boss ? `最後の波 ${wave}/${waves}　強敵が来る！` : `最後の波 ${wave}/${waves}`) : `第${wave}波 ${wave}/${waves}`, wave >= waves ? 0xff7060 : COLORS.yellow, false);
    });
    this.onBattle('autoChanged', (id: number, on: boolean, later: boolean) => {
      const n = this.bs.battle.defOf(this.bs.battle.tanks[id]).name;
      audio.select();
      this.banner(on ? `${n}：オート` : later ? `${n}：次の手番から手動` : `${n}：手動`, on ? COLORS.cyan : COLORS.yellow, false);
    });
    if (rt) for (const o of this.orderIcons) {
      o.icon.setVisible(false);
      o.label.setVisible(false);
    }
    this.onBattle('battleShow', (win: boolean) => {
      if (win) this.playVictory();
    });
    this.onBattle('perfect', () => {
      // 頭へのクリティカル：白い閃光＋大きな見出し（DECISIONS 474 で「会心の一撃」から呼び名を変えた）
      // DECISIONS 477：文字の帯はやめ、当たった所の黄色いギザギザの印（数字の見せ方）で見せる。白い閃光だけ残す
      const fl = this.add.rectangle(640, 360, 2560, 1440, 0xffffff, 0.5).setDepth(98).setBlendMode(blend.glow);
      this.tweens.add({ targets: fl, alpha: 0, duration: 220, onComplete: () => fl.destroy() });
    });
    this.onBattle('baseCaptured', (e: Extract<BattleEvent, { type: 'baseCaptured' }>) => {
      this.banner(`${TEAM_MARK[e.team]} ${this.teamName(e.team)}が拠点${'ABC'[e.base]}を占領`, MELEE.colors[e.team], false);
    });
    this.onBattle('destroyed', (e: Extract<BattleEvent, { type: 'destroyed' }>) => {
      const t = b.tanks[e.unitId];
      if (t.mob) return; // 群れの雑魚は帯を出さない（数が多い。DECISIONS 338）
      const n = this.bs.battle.defOf(t).name;
      if (t.reviveTurn !== undefined && b.phase !== 'over') {
        this.banner(`${n}　${t.reviveTurn - b.turn}手番後に復活`, COLORS.yellow, false);
        return;
      }
      // 陣取り：倒れても戻ってくる（DECISIONS 496）
      if (t.backTurn !== undefined) {
        this.banner(`${n} ${e.cause === 'fall' ? '転落' : t.team === PLAYER_TEAM ? '倒れる' : '討伐'}（${t.backTurn - this.bs.battle.turn}手番後に戻る）`, t.team === PLAYER_TEAM ? COLORS.red : COLORS.yellow, false);
        return;
      }
      this.banner(e.cause === 'fall' ? ((this.bs.battle.realtime || this.bs.battle.atb) && (t.respawnIn ?? 0) > 0 ? (t.respawnTurnSec ? `${n} 転落（${Math.ceil((t.respawnIn ?? 0) / t.respawnTurnSec - 1e-6)}ターン後に戻る）` : `${n} 転落（${Math.round(t.respawnIn ?? 0)}秒後に戻る）`) : `${n} 転落`) : t.team === PLAYER_TEAM ? `${n} 倒れる` : `${n} 討伐`, t.team === PLAYER_TEAM ? COLORS.red : COLORS.yellow, false);
    });
    if (b.atb && b.phase === 'charging') {
      // セミリアルタイム：まだ誰の番でもない。ゲージが満ちたキャラから動く
      const first = b.tanks.find((t) => t.team === PLAYER_TEAM && t.controller === 'human');
      if (first) this.buildWeaponButtons(first);
      // 開始演出のあいだ戦闘の時間は止める
      const story = this.bs.config.story;
      if (!(settings.skipRepeat && story && save.story?.stars[story.stageId])) {
        this.bs.holdFor(INTRO_MS);
        this.playIntro();
      }
    } else this.onTurnStart({ type: 'turnStart', tick: 0, unitId: b.activeId, wind: b.wind, turn: b.turn });
    this.setupKeyboard();
  }

  private mkBtn!: (x: number, y: number, w: number, h: number, label: string, fn: () => void, opts?: Partial<ConstructorParameters<typeof NeonButton>[3]>) => NeonButton;

  /** 下の操作盤の仲間ボタン（リアルタイム） */
  private allySlots: { tank: TankState; x: number; y: number; w: number; h: number; pw: number; icon: Phaser.GameObjects.Image | Phaser.GameObjects.Container; name: Phaser.GameObjects.Text; order: Phaser.GameObjects.Text }[] = [];
  private orderMenu: Phaser.GameObjects.Container | null = null;

  private buildAllySlots() {
    const b = this.bs.battle;
    const allies = b.tanks.filter((t) => t.team === PLAYER_TEAM && t.controller !== 'dummy');
    const x0 = 16;
    const x1 = 726;
    const gap = 10;
    const w = Math.min(236, (x1 - x0 - (allies.length - 1) * gap) / Math.max(1, allies.length));
    const h = 104;
    const y = PANEL_Y + 12;
    allies.forEach((t, i) => {
      const x = x0 + i * (w + gap);
      // 立ち絵（上半身）を左に大きく。絵の無い仲間はドット絵
      const pw = Math.min(104, Math.round(w * 0.44));
      const tx = x + pw + 10;
      let icon: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
      if (hasPortrait(t.defId)) {
        const pc = this.add.container(0, 0).setDepth(6);
        portraitInBox(this, pc, t.defId, x + 3, y + 3, pw, h - 6, { focusY: 0.01, zoom: 2.3 });
        icon = pc;
      } else {
        const im = unitImage(this, x + 3 + pw / 2, y + h / 2 + 18, t.defId, 0, UNIT_SCALE).setDepth(6);
        fitIcon(im, pw - 12, 70);
        icon = im;
      }
      const name = textJP(this, tx, y + 10, TANKS[t.defId].name, 17, COLORS.text).setDepth(6).setStroke('#1a0e06', 3);
      if (name.width > x + w - tx - 6) name.setScale((x + w - tx - 6) / name.width);
      const order = textJP(this, tx, y + 62, '', 15, COLORS.dim).setDepth(6).setStroke('#1a0e06', 3);
      this.add
        .zone(x + w / 2, y + h / 2, w, h)
        .setInteractive({ useHandCursor: true })
        .setName(`ally-slot-${i}`)
        .setDepth(6)
        .on('pointerdown', () => {
          audio.click();
          haptic('tap');
          this.toggleOrderMenu(t, x + w / 2);
        });
      this.allySlots.push({ tank: t, x, y, w, h, pw, icon, name, order });
    });
  }

  /** 仲間ボタンを押した：その上に指示の札（交代・攻めろ・守れ・隠れろ・自由）を出す。もう一度押すと閉じる */
  private toggleOrderMenu(t: TankState, cx: number) {
    const prev = this.orderMenu;
    this.closeOrderMenu();
    if (prev && prev.getData('unit') === t.id) return;
    if (!t.alive || this.bs.battle.phase !== 'live') return;
    const ai = this.bs.rtAi;
    const cur = ai.orderOf(t.id);
    const items: { label: string; sub: string; color: number; on: () => void; name: string; sel?: boolean; off?: boolean }[] = [
      { label: '交代！', sub: '操作する', color: COLORS.yellow, name: 'order-swap', off: t.id === this.bs.battle.activeId, on: () => this.bs.cmdFocus(t.id) },
      ...(['attack', 'defend', 'hide', 'free'] as AllyOrder[]).map((o) => ({ label: ORDER_SHOUT[o], sub: ORDER_SUB[o], color: ORDER_COLOR[o], name: `order-${o}`, sel: cur === o, on: () => this.bs.cmdOrder(t.id, o) })),
    ];
    const bw = 112;
    const bh = 78;
    const gap = 8;
    const W = items.length * bw + (items.length - 1) * gap + 20;
    const x = Phaser.Math.Clamp(cx, W / 2 + 8, 1272 - W / 2);
    const y = PANEL_Y - bh / 2 - 22;
    const c = this.add.container(x, y).setDepth(60).setData('unit', t.id);
    const g = this.add.graphics();
    drawFrame(g, -W / 2, -bh / 2 - 34, W, bh + 44, 0.96, 0x241c34);
    g.fillStyle(GOLD, 1);
    const ax = Phaser.Math.Clamp(cx - x, -W / 2 + 20, W / 2 - 20);
    g.fillTriangle(ax - 10, bh / 2 + 10, ax + 10, bh / 2 + 10, ax, bh / 2 + 22);
    c.add(g);
    c.add(textJP(this, -W / 2 + 14, -bh / 2 - 30, `${TANKS[t.defId].name}への指示`, 15, COLORS.yellow).setStroke('#1a0e06', 3));
    items.forEach((it, i) => {
      const btn = new NeonButton(this, -W / 2 + 10 + bw / 2 + i * (bw + gap), 2, {
        w: bw,
        h: bh,
        label: it.label,
        sub: it.sub,
        size: 19,
        accent: it.color,
        onPress: () => {
          it.on();
          this.closeOrderMenu();
        },
      });
      btn.setName(it.name);
      if (it.off) btn.setEnabled(false);
      if (it.sel) btn.setSelected(true);
      c.add(btn);
    });
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 110 });
    this.orderMenu = c;
    this.time.delayedCall(5000, () => this.orderMenu === c && this.closeOrderMenu());
  }

  private closeOrderMenu() {
    this.orderMenu?.destroy(true);
    this.orderMenu = null;
  }

  /** 仲間ボタンの絵（毎フレーム）：HP・いまの指示・操作中の印 */
  private powerHint: Phaser.GameObjects.Text | null = null;
  /** UI の絵を読み込めた：下の操作盤・パワーバー・発射ボタン・選んだわざの光る枠を絵に（DECISIONS 233） */
  private buildArt(bottomPanel: Phaser.GameObjects.Graphics) {
    if (hasUi(this, 'panel_big') && !this.bs.fortressAim) {
      this.add.nineslice(6 + 516, PANEL_Y + 63, uiKey('panel_big'), undefined, 1032 + 2 * leftShift, 126, 40, 40, 30, 30).setDepth(-1);
      bottomPanel.setVisible(false);
    }
    if (this.bs.fortressAim) {
      // 下のパワーメーターの絵は出さない。強さはキャラのまわりの弧で見る（DECISIONS 647）
      if (hasUi(this, 'fire_btn_0')) {
        const d = FIRE_BTN.r * 2 * 1.22;
        this.art.fire = this.add.image(FIRE_BTN.x, FIRE_BTN.y, uiKey('fire_btn_0')).setDisplaySize(d, d).setDepth(4.9);
      }
    }
    if (hasUi(this, 'skill_frame_1')) this.art.skillGlow = this.add.image(0, 0, uiKey('skill_frame_1')).setDepth(3).setVisible(false);
  }
  /** 選んでいるわざのボタンに、光る枠の絵を重ねる */
  private updateSkillGlow() {
    const glow = this.art.skillGlow;
    if (!glow) return;
    const a = this.bs.battle.active;
    const t = a && a.team === PLAYER_TEAM ? a : null;
    const list = t ? this.bs.battle.defOf(t).weapons : [];
    const i = t ? list.indexOf(t.weaponId) : -1;
    const btn = this.weaponBtns[i];
    if (!t || i < 0 || !btn || !btn.visible || this.bs.battle.fieldLock(t, t.weaponId) || this.bs.battle.turnCdLeft(t, t.weaponId) > 0) return void glow.setVisible(false);
    // 枠はアイコンの絵に合わせる（ボタンの中心は名前の分だけ下にあるので、そこに置くとずれる）
    const ic = btn.iconImg;
    const sl = skillSlot(i, list.length);
    const cx = btn.x + (ic ? ic.x * btn.scaleX : 0);
    const cy = btn.y + (ic ? ic.y * btn.scaleY : 0);
    const d = ic ? ic.displayWidth * btn.scaleX * SKILL_GLOW_K : Math.min(sl.w, sl.h) * 1.25;
    glow.setVisible(true).setPosition(cx, cy).setDisplaySize(d, d).setAlpha(0.75 + Math.sin(this.time.now / 180) * 0.25);
  }
  /** 発射ボタンを押した指で構える。弦を引く指は jog が追跡する。 */
  private fireHold: {
    pointer: Phaser.Input.Pointer; since: number; mode: 'tap' | 'pending' | 'aim';
    unit: number; turn: number; weapon: WeaponId;
    releasedAt?: number;
  } | null = null;
  private pullZone?: Phaser.GameObjects.Zone;
  private fireLabel: Phaser.GameObjects.Text | null = null;
  private pullTracker: FineAimTracker | null = null;
  private fineOn = false;
  private blockPinch = false;
  private fineFeedback = new AimFeedbackPlayer(0);
  private fineEntered = 0;
  private holdProgress = 0;
  private get firePtr() { return this.fireHold?.pointer.id ?? -1; }
  private get holdingAim() { return this.fireHold?.mode === 'aim'; }
  private get twoHandedAim() {
    return this.holdingAim && this.jog.pointerId !== -1 && this.jog.pointerId !== this.firePtr;
  }

  private startFire(p: Phaser.Input.Pointer): boolean {
    const bs = this.bs, b = bs.battle, a = b.active;
    if (!a || !bs.isPlayerTurn || this.fireHold || this.pauseLayer || this.cine ||
        this.jog.pointerId !== -1 || this.pad.pointerId !== -1 || this.pinch || this.zoomBarId !== -1 ||
        bs.jumpMode || bs.hookMode || p.rightButtonDown()) return false;
    if (b.fieldLock(a, a.weaponId) || b.turnCdLeft(a, a.weaponId) > 0 || (bs.aimable && (!a.grounded || b.phase !== 'aiming' || !b.canAfford(a, a.weaponId)))) return false;
    if (bs.powerCharge) bs.powerRelease(false);
    this.fireHold = { pointer: p, since: performance.now(), mode: bs.aimable ? 'pending' : 'tap',
      unit: a.id, turn: b.turn, weapon: a.weaponId };
    this.pullZone!.input!.enabled = true;
    // 押した瞬間に狙いモードへ（DECISIONS 671）。次の描画を待たない
    this.checkHold();
    return true;
  }

  /** 描画と入力の両方で判定し、低フレームレートでも境界で離した操作を取りこぼさない。 */
  private checkHold() {
    const h = this.fireHold;
    if (!h) return;
    const bs = this.bs, b = bs.battle, a = b.active;
    if (!a || !bs.isPlayerTurn || a.id !== h.unit || b.turn !== h.turn || a.weaponId !== h.weapon ||
        this.pauseLayer || this.cine || bs.jumpMode || bs.hookMode || bs.powerCharge ||
        (h.mode === 'tap' ? bs.aimable : !bs.aimable || !a.grounded || b.phase !== 'aiming' ||
          !b.canAfford(a, a.weaponId) || b.fieldLock(a, a.weaponId) || b.turnCdLeft(a, a.weaponId) > 0)) return this.releaseAim();
    if (h.mode !== 'pending' || fireHoldProgress(performance.now() - h.since) < 1) return;
    h.mode = 'aim';
    bs.beginHeldAim();
    haptic('light');
    // 発射ボタンより先に触れていた指（視点を動かしていた指など）は、今の位置から引く指として拾う
    if (this.jog.pointerId === -1) {
      const early = this.input.manager.pointers.find((q) => q.isDown && !q.wasCanceled && q.id !== h.pointer.id &&
        q.id !== this.pad.pointerId && q.id !== this.zoomBarId && q.id !== this.logDrag?.id && !this.onFireBtn(q));
      if (early) this.stickStart(this.jog, early);
    }
    // 発射ボタンを押している指は構えるだけで、弦は引かない（DECISIONS 657。以前は同じ指で引けた：596）。引くのはもう一方の指
  }

  /** 発射ボタンの上（絵の円の範囲）か */
  private onFireBtn(p: Phaser.Input.Pointer) {
    const { x, y } = this.local(p);
    return Math.hypot(x - FIRE_BTN.x, y - FIRE_BTN.y) <= FIRE_BTN.r * 1.22;
  }

  private resetPull() {
    this.jogPending = false;
    this.pullTracker = null;
    this.holdProgress = 0;
    Object.assign(this.jog, newStick());
  }

  private clearHold() {
    this.fireHold = null;
    if (this.pullZone?.input) this.pullZone.input.enabled = false;
    this.exitFine();
    this.resetPull();
    this.bs.aiming = false;
  }

  private fireUp(raw: Phaser.Input.Pointer) {
    if (raw.wasCanceled) return this.releaseAim();
    this.checkHold();
    const h = this.fireHold;
    if (!h) return;
    if (h.mode === 'aim') {
      if (raw.id !== this.jog.pointerId) {
        // 引く指が無ければ待つものは無い：撃たずに戻す
        if (this.jog.pointerId === -1) return this.cancelAim();
        // 両指をほぼ同時に離しても、発射側の touchend が少し先に届くことがある。
        // FIRE_RELEASE_GRACE_MS の間に引く指が離れれば撃つ。過ぎても引いたままなら取り消す（update）。
        h.releasedAt = raw.upTime || performance.now();
        return;
      }
      if (fireReleaseVerdict(h.releasedAt, raw.upTime || performance.now()) === 'cancel') return this.cancelAim();
      this.stickMove(this.jog, raw);
      if (!this.holdingAim) return; // 最後の移動で中心に戻った
      if (this.jogPending || !this.pullReady) return this.cancelAim();
      this.clearHold();
      this.bs.drawEnd(true);
      return;
    }
    this.clearHold();
    if (h.mode === 'tap' && Math.hypot(raw.x - raw.downX, raw.y - raw.downY) < 14) {
      const a = this.bs.battle.active!;
      const i = this.bs.battle.defOf(a).weapons.indexOf(a.weaponId);
      if (i >= 0) this.pressWeapon(i, a.weaponId);
    }
  }

  private get pullReady() { return this.bs.drawReady; }

  private enterFine() {
    const a = this.bs.battle.active;
    if (!a || !this.holdingAim || !this.pullReady) return;
    this.fineOn = true;
    this.holdProgress = 0;
    this.fineFeedback = new AimFeedbackPlayer(a.angle);
    this.fineEntered = this.time.now;
    this.bs.aimFine = a.angle;
    haptic('light');
    audio.fx('click');
    const j = this.jog;
    if (j.pointerId !== -1) this.pullTracker = new FineAimTracker(j.kx, j.ky, a, 14, settings.fineSensitivity);
  }

  private exitFine() {
    this.fineOn = false;
    this.holdProgress = 0;
    this.bs.aimFine = null;
  }

  private updateFineAim() {
    const j = this.jog;
    const tracker = this.pullTracker;
    if (tracker && !this.fineOn && this.pullReady) {
      this.holdProgress = tracker.holdProgress(j.bx - j.kx, j.by - j.ky, this.time.now, settings.fineHold);
      if (this.holdProgress >= 1) this.enterFine();
    }
    this.drawAimBtn();
  }

  /** 引いた指を離さず、構えている指を発射ボタンから照準まで滑らせて精密に入れる。 */
  private aimBtnG!: Phaser.GameObjects.Graphics;
  private drawAimBtn() {
    const g = this.aimBtnG.clear();
    if (!this.twoHandedAim || !this.pullReady || this.fineOn) return;
    const { x, y, r } = this.aimBtnPos();
    g.fillStyle(0x000000, 0.4);
    g.fillCircle(x + 2, y + 4, r + 2);
    g.fillStyle(0x0e2230, 0.88);
    g.fillCircle(x, y, r);
    g.lineStyle(3, 0x8ff0ff, 0.95);
    g.strokeCircle(x, y, r);
    // 照準の印（スコープ：二重の丸・十字・中心の点）。文字は出さない（DECISIONS 512）
    const cy = y;
    g.lineStyle(3, 0x8ff0ff, 1);
    g.strokeCircle(x, cy, 18);
    g.lineStyle(1.5, 0x8ff0ff, 0.6);
    g.strokeCircle(x, cy, 9);
    g.lineStyle(3, 0x8ff0ff, 1);
    g.lineBetween(x - 29, cy, x - 11, cy);
    g.lineBetween(x + 11, cy, x + 29, cy);
    g.lineBetween(x, cy - 29, x, cy - 11);
    g.lineBetween(x, cy + 11, x, cy + 29);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(x, cy, 3);
  }
  private aimBtnPos() {
    // 敵を収める領域の下端と待機ボタンの間。横長の画面でも発射ボタンの左上に置く。
    return { x: FIRE_BTN.x - 132, y: FIRE_BTN.y - 68, r: 36 };
  }
  /** 発射ボタン：外の輪に今の角度の印、パワーが動いている間は輪が光る */
  private fireZone?: Phaser.GameObjects.Zone;
  private get enemyTurn() {
    const b = this.bs.battle;
    return this.bs.fortressAim && !b.realtime && !!b.active && b.active.team !== PLAYER_TEAM;
  }
  private drawFireBtn(g: Phaser.GameObjects.Graphics) {
    const bs = this.bs;
    const a = bs.battle.active;
    const waiting = bs.waitingForSkills;
    const mine = bs.isPlayerTurn && !waiting;
    const { x, y, r } = FIRE_BTN;
    const show = !this.enemyTurn;
    this.fireZone?.setVisible(show);
    this.fireLabel?.setVisible(show);
    this.art.fire?.setVisible(show);
    if (!show) return;
    const live = this.holdingAim || !!bs.powerCharge;
    const pressing = this.fireHold?.mode === 'pending';
    const img = this.art.fire;
    if (img) {
      // 絵：ふだん・押している・パワーが動いている
      const pressed = this.firePtr !== -1;
      img.setTexture(uiKey(live ? 'fire_btn_2' : pressed ? 'fire_btn_1' : 'fire_btn_0')).setAlpha(mine ? 1 : 0.55);
      const d = FIRE_BTN.r * 2 * 1.22 * (live ? 1 + Math.sin(this.time.now / 70) * 0.025 : 1);
      img.setDisplaySize(d, d);
    } else {
      g.fillStyle(0x000000, 0.45);
      g.fillCircle(x + 2, y + 4, r + 4);
      g.fillStyle(live ? 0x7a2a18 : mine ? 0x5a1e2a : 0x2a2234, mine ? 0.9 : 0.6);
      g.fillCircle(x, y, r);
      g.fillStyle(0xffffff, 0.08);
      g.fillEllipse(x, y - r * 0.45, r * 1.3, r * 0.6);
      g.lineStyle(live ? 6 : 4, live ? 0xffd34a : mine ? GOLD : 0x6a5a48, live ? 0.7 + Math.sin(this.time.now / 70) * 0.3 : 0.9);
      g.strokeCircle(x, y, r);
      g.lineStyle(1.5, 0xffffff, 0.25);
      g.strokeCircle(x, y, r - 10);
    }
    if (mine && a && bs.aimable) {
      if (bs.aimFine !== null) {
        g.lineStyle(3, 0x8ff0ff, 0.55 + Math.sin(this.time.now / 120) * 0.25);
        g.strokeCircle(x, y, r - 18);
      }
      // 長押しが成立するまでは残り時間、その後は強さを示す。
      const k = pressing ? fireHoldProgress(performance.now() - this.fireHold!.since) : bs.shownPower / POWER_MAX;
      if (live || k > 0) {
        g.lineStyle(7, live ? 0xffd34a : 0x9ad8ff, live || pressing ? 1 : 0.5);
        g.beginPath();
        g.arc(x, y, r + 8, Math.PI / 2, Math.PI / 2 + Math.PI * 2 * k, false);
        g.strokePath();
      }
    }
    const label = waiting ? '準備中' : !mine ? '発射' : !bs.aimable ? '発動' : this.holdingAim
      ? this.twoHandedAim ? '離すと\n取消' : this.pullReady ? '離して\n発射' : '引いて\n狙う'
      : pressing ? 'そのまま' : '押して\n狙う';
    this.fireLabel?.setText(label).setAlpha(mine || waiting ? 1 : 0.5);
    const fs = mine && bs.aimable ? '23px' : '28px';
    if (this.fireLabel && this.fireLabel.style.fontSize !== fs) this.fireLabel.setFontSize(fs).setAlign('center');
  }
  /** セミリアルタイム：下の行動ゲージの一覧の行（左＝味方、右＝敵） */
  /** 群れ：右上の「残り N体」と「波 1/3」（DECISIONS 338） */
  private swarmCount?: Phaser.GameObjects.Text;
  private swarmWave?: Phaser.GameObjects.Text;
  /** 混戦の組の呼び名（自分は「あなた」、相手は組の名前） */
  private teamName(team: number): string {
    return team === PLAYER_TEAM ? 'あなた' : (this.bs.config.melee?.names[team - 1] ?? `陣営${team}`);
  }
  private teamColor(team: number) {
    return this.bs.battle.setup.ffa ? MELEE.colors[team] : TEAM_HP[Math.min(2, team)];
  }

  /** 4組の順番は固定。倒し合いでは生存人数、陣取りでは得点を表示する。 */
  private scoreTexts: Phaser.GameObjects.Text[] = [];
  private drawMeleeScores(): void {
    const b = this.bs.battle;
    if (!b.setup.ffa) return;
    const conquest = b.setup.conquest;
    if (!this.scoreTexts[0]?.active) {
      const g = this.add.graphics().setDepth(59);
      this.scoreTexts = MELEE.colors.map((color, team) => {
        const x = 640 + (team - 1.5) * 148 - (conquest ? 46 : 0);
        g.fillStyle(0x0e1128, 0.91).fillRoundedRect(x - 72, 67, 144, 29, 8);
        g.lineStyle(1.5, color, 0.86).strokeRoundedRect(x - 72, 67, 144, 29, 8);
        teamMark(g, team, x - 57, 81, 9);
        return textJP(this, x - 42, 81, '', 17, color).setOrigin(0, 0.5).setDepth(60).setName(`conquest-score-${team}`);
      });
      if (conquest) this.scoreTexts.push(textJP(this, 899, 81, '', 16, COLORS.text).setOrigin(0, 0.5).setStroke('#120822', 4).setDepth(60).setName('conquest-left'));
    }
    this.scoreTexts.forEach((label, team) => {
      if (team === MELEE.colors.length) {
        label.setText(`残り${Math.max(0, (b.setup.ffaTurns ?? 0) - b.turn)}手番`);
        return;
      }
      let count = 0;
      if (!conquest) for (const t of b.tanks) if (t.team === team && t.alive && !t.mob) count++;
      const value = conquest ? `${b.scores[team] ?? 0}点` : `${count}人`;
      const s = `${this.teamName(team).slice(0, 5)} ${value}`;
      if (label.text !== s) label.setText(s).setScale(Math.min(1, 108 / label.width), 1);
    });
  }

  private drawSwarmCount(): void {
    const b = this.bs.battle;
    if (!this.swarmCount || !b.swarm) return;
    const left = b.tanks.filter((t) => t.team !== PLAYER_TEAM && (t.alive || t.dormant) && !b.isTreasure(t)).length;
    this.swarmCount.setText(`残り ${left}体`);
    this.swarmWave?.setText(b.waves > 1 ? `波 ${b.waveNow + 1} / ${b.waves}` : '');
  }
  private atbRows: { unitId: number; name: Phaser.GameObjects.Text; hp?: Phaser.GameObjects.Text; auto?: Phaser.GameObjects.Text; zone?: Phaser.GameObjects.Zone; icons: Phaser.GameObjects.Image[]; more: Phaser.GameObjects.Text; face: Phaser.GameObjects.Image; mx: number; md: number; x: number; y: number; w: number; barX: number; barW: number; h: number }[] = [];
  private buildAtbList() {
    this.atbRows.forEach((r) => (r.name.destroy(), r.hp?.destroy(), r.auto?.destroy(), r.zone?.destroy(), r.icons.forEach((i) => i.destroy()), r.more.destroy(), r.face.destroy()));
    this.atbRows = [];
    const b = this.bs.battle;
    const allies = b.tanks.filter((t) => t.team === PLAYER_TEAM);
    const foes = b.tanks.filter((t) => t.team !== PLAYER_TEAM && !t.mob);
    const L = ATB_LIST;
    const aw = ATB_COL_W;
    const col = (list: typeof allies, x: number, w: number, ally: boolean) => {
      const rh = Math.min(50, L.h / Math.max(1, list.length));
      const fs = rh >= 36 ? 18 : rh >= 24 ? 16 : 13;
      list.forEach((t, i) => {
        const y = L.y + L.h - rh * (list.length - i);
        const def = b.defOf(t);
        const ty = y + rh / 2 - (rh >= 30 ? 3 : 0);
        // 行の左：そのキャラの姿。丸い枠は付けず、その分大きく（有輝さん「キャラアイコンは丸いフレーム要らないのでその分大きくして」DECISIONS 658）
        const md = Math.min(ATB_MEDAL_AREA, rh - 2);
        const mx = x + 4 + ATB_MEDAL_AREA / 2;
        const stage = b.setup.units[t.id]?.bossStage;
        const face = setUnitTexture(this.add.image(mx, y + rh / 2, '__DEFAULT').setDepth(6.1), t.defId, Math.min(2, t.team), UNIT_SCALE, stage).setFlipX(!ally);
        if (stage) face.setName('boss-hp-icon');
        // シートのコマは武器の分だけ横に余白があるので、高さを基準に大きめに（横は少しはみ出しても透明）
        face.setScale(stage ? Math.min(rh - 3, ATB_MEDAL_AREA) / face.frame.height
          : Math.min((rh - 3) * 1.3 / face.frame.height, (ATB_MEDAL_AREA + 4) * 1.9 / face.frame.width));
        face.setY(y + rh - 2);
        const name = textJP(this, x + 10 + ATB_MEDAL_AREA, ty, b.setup.ffa ? TEAM_MARK[t.team] + def.name : def.name, fs, b.setup.ffa ? MELEE.colors[t.team] : ally ? COLORS.text : 0xffc0b0).setOrigin(0, 0.5).setDepth(6).setStroke('#1a0e06', 3);
        const barW = 60;
        const barX = x + w - barW - 8;

        // HP の数字は敵にも出す（上の札を出さなくなったので、ここだけで分かるように。DECISIONS 477）
        const hp = textJP(this, barX - 9, ty, '', fs, COLORS.text).setOrigin(1, 0.5).setDepth(6).setStroke('#1a0e06', 3);
        // 名前が長いときは縮める（HP の数字・ゲージに重ねない）
        const room = barX - 64 - ATB_ICON_AREA - name.x;
        if (name.width > room) name.setScale(room / name.width, 1);
        if (rh < fs + 1) name.scaleY = hp.scaleY = rh / (fs + 1);
        // 味方の行：押すと手動／オートを切り替え。オートのときはゲージの上に「AUTO」（DECISIONS 335）
        let auto: Phaser.GameObjects.Text | undefined;
        let zone: Phaser.GameObjects.Zone | undefined;
        if (ally && !this.bs.realtime && t.controller !== 'dummy') {
          auto = textPX(this, barX + barW / 2, y + rh / 2, 'AUTO', 12, COLORS.cyan).setOrigin(0.5).setDepth(7).setStroke('#0a0610', 4).setVisible(false);
          let owner = -1;
          zone = this.add
            .zone(x + w / 2, y + rh / 2, w, rh)
            .setInteractive({ useHandCursor: true })
            .setName(`auto-${t.id}`)
            .on('pointerdown', (p: Phaser.Input.Pointer) => { if (owner < 0) owner = p.id; })
            .on('pointerout', (p: Phaser.Input.Pointer) => { if (owner === p.id) owner = -1; })
            .on('pointerup', (p: Phaser.Input.Pointer) => {
              if (owner !== p.id) return;
              owner = -1;
              // 押すと効果の説明の札（オートの切り替えは札のボタンで確かめてから。DECISIONS 657）
              if (!p.wasCanceled && p.getDistance() < 20) this.showUnitInfo(t.id);
            });
        }
        // かかっているバフ・デバフ（頭上の印と同じアイコン。DECISIONS 648）。HP の数字のすぐ左に並べる
        const icons = Array.from({ length: ATB_ICON_MAX }, () => this.add.image(0, ty, '__DEFAULT').setDepth(6).setVisible(false));
        const more = textJP(this, 0, ty, '', Math.max(11, fs - 4), COLORS.text).setOrigin(1, 0.5).setDepth(6).setStroke('#1a0e06', 3).setVisible(false);
        this.atbRows.push({ unitId: t.id, name, hp, auto, zone, icons, more, face, mx, md, x, y, w, barX, barW, h: rh });
      });
    };
    col(allies, L.x, aw, true);
    col(foes, L.x + aw + 4, L.w - aw - 4, false);
    // 案内で指すための目印（押せない）
    if (!findNamed(this, 'atb-list')) this.add.zone(L.x + L.w / 2, L.y + L.h / 2, L.w, L.h).setName('atb-list');
  }
  /** 一覧の行に、かかっているバフ・デバフのアイコンを並べる（HP の数字の左。絵が無ければ色の点） */
  private drawAtbIcons(g: Phaser.GameObjects.Graphics, r: HudScene['atbRows'][number], marks: StatusMark[]) {
    const size = Math.min(15, Math.max(9, r.h - 18));
    const gap = 2;
    const right = (r.hp ? r.hp.x - r.hp.displayWidth : r.barX - 9) - 6;
    const cy = r.hp ? r.hp.y : r.y + r.h / 2;
    const extra = marks.length > ATB_ICON_MAX ? marks.length - (ATB_ICON_MAX - 1) : 0;
    const shown = extra ? marks.slice(0, ATB_ICON_MAX - 1) : marks;
    let x = right;
    if (extra) {
      r.more.setText(`+${extra}`).setPosition(x, cy).setVisible(true);
      x -= r.more.displayWidth + gap;
    } else r.more.setVisible(false);
    // HP の数字の左に、左から順に並べる
    const keys = shown.map((m) => statusIconKey(this, m));
    const startX = x - shown.length * (size + gap) + gap;
    r.icons.forEach((img, i) => {
      const key = keys[i];
      if (i >= shown.length || !key) return void img.setVisible(false);
      if (img.texture.key !== key) img.setTexture(key);
      img.setDisplaySize(size, size).setPosition(startX + i * (size + gap) + size / 2, cy).setVisible(true);
    });
    // 絵が無い印は色の点
    shown.forEach((m, i) => {
      if (keys[i]) return;
      g.fillStyle(STATUS_DOT[m], 0.95).fillCircle(startX + i * (size + gap) + size / 2, cy, size * 0.32);
    });
  }
  /** 一覧の地（列の板・手番の光）。行動ゲージの金の枠の絵より奥に描く */
  // 狙いから着弾までは地形を優先。頭上のHPと戦闘ログの記録は残す。
  private get clearShotView(): boolean {
    return this.bs.fortressAim && (this.holdingAim || this.bs.focusing || this.bs.battle.projectiles.length > 0);
  }

  private atbBg: Phaser.GameObjects.Graphics | null = null;
  private drawAtbList(g: Phaser.GameObjects.Graphics) {
    const b = this.bs.battle;
    const L = ATB_LIST;
    const aw = ATB_COL_W;
    const bottom = L.y + L.h;
    if (!this.atbBg || !this.atbBg.active) this.atbBg = this.add.graphics().setDepth(4.8);
    const bg = this.atbBg.clear();
    const tucked = this.clearShotView;
    for (const x of [L.x, L.x + aw + 4]) {
      if (tucked) break;
      const first = this.atbRows.find((row) => row.x === x);
      if (!first) continue;
      const own = x === L.x;
      const top = first.y - 3, h = bottom - first.y + 6, w = first.w;
      // 枠線は引かない（DECISIONS 648）。ほかの UI の紫の石板に合わせ、上から下へ暗くなる板と影、上の淡い光（DECISIONS 658）
      bg.fillStyle(0x000000, 0.16).fillRoundedRect(x + 2, top + 4, w, h, 12);
      gradientRect(bg, x, top, w, h, own ? 0x2b2350 : 0x40203a, own ? 0x120d24 : 0x1c0a18, 0.65, 12);
      bg.fillStyle(0xffffff, 0.05).fillRoundedRect(x + 4, top + 2, w - 8, 6, 3);
    }
    for (const r of this.atbRows) {
      const t = b.tanks[r.unitId];
      const hidden = tucked || !!t.dormant;
      r.zone?.setVisible(!hidden);
      r.name.setVisible(!hidden);
      r.hp?.setVisible(!hidden);
      r.face.setVisible(!hidden);
      if (hidden) {
        r.auto?.setVisible(false);
        r.icons.forEach((i) => i.setVisible(false));
        r.more.setVisible(false);
        continue;
      }
      const out = !t.alive;
      const active = b.activeId === t.id && b.phase !== 'charging';
      const team = b.setup.ffa ? MELEE.colors[t.team] : t.team === PLAYER_TEAM ? 0x58c8ff : 0xff8270;
      if (active) {
        // 手番のキャラ：行の地を左から右へ薄れる金色で脈打たせる（枠は引かない）
        const pulse = 0.26 + Math.sin(this.time.now / 150) * 0.08;
        bg.fillGradientStyle(0xffd34a, 0xffd34a, 0xffd34a, 0xffd34a, pulse, 0, pulse, 0).fillRect(r.x + 2, r.y + 1, r.w - 4, r.h - 2);
      }
      // キャラの姿：足元にチームの色の淡い光（手番は金）。戦闘不能は暗く
      bg.fillStyle(active ? 0xffd34a : team, out ? 0.04 : active ? 0.3 : 0.16).fillEllipse(r.mx, r.y + r.h - 4, r.md * 0.95, 8);
      r.face.setAlpha(out ? 0.35 : 1).setTint(out ? 0x777788 : 0xffffff);
      // HP の帯：名前の下に、溝と、つやのある中身（多い：緑、半分：黄、少ない：赤）
      if (r.h >= 30) {
        const life = Phaser.Math.Clamp(t.hp / t.maxHp, 0, 1);
        const x0 = r.name.x;
        const w = r.barX - 14 - x0;
        const y = r.y + r.h - 10;
        g.fillStyle(0x05040c, 0.9).fillRoundedRect(x0, y, w, 6, 3);
        if (life && !out) {
          const col = life < 0.25 ? 0xff5c4e : life < 0.5 ? 0xffd34a : 0x7fe08a;
          g.fillStyle(col, 1).fillRoundedRect(x0, y, Math.max(4, w * life), 6, 3);
          g.fillStyle(0xffffff, 0.35).fillRect(x0 + 2, y + 1, Math.max(0, w * life - 4), 1.5);
        }
      }
      r.name.setAlpha(out ? 0.4 : 1);
      r.auto?.setVisible(this.bs.isAuto(t.id)).setAlpha(out ? 0.4 : 0.85 + Math.sin(this.time.now / 260) * 0.15);
      if (r.hp) {
        const tint = out ? '#c08a80' : t.hp / t.maxHp < 0.25 ? '#ff8a6a' : active ? '#ffe9a8' : '#f2e8f6';
        if (r.hp.style.color !== tint) r.hp.setColor(tint);
        const value = out && t.reviveTurn !== undefined && b.phase !== 'over' ? `復活${t.reviveTurn - b.turn}` : out ? (t.respawnIn ?? 0) > 0 ? '復帰中' : '戦闘不能' : `${Math.max(0, Math.round(t.hp))}`;
        if (r.hp.text !== value) {
          r.hp.setText(value);
          r.hp.scaleX = Math.min(1, 54 / r.hp.width);
          // 短いHP表示の余白は長い名前に戻す。戦闘不能・復活待ちにも追従する。
          r.name.scaleX = Math.min(1, (r.hp.x - r.hp.displayWidth - 6 - ATB_ICON_AREA - r.name.x) / r.name.width);
        }
        r.hp.setAlpha(out ? 0.7 : 1);
      }
      this.drawAtbIcons(g, r, out ? [] : statusMarks(t));
      // 行動ゲージ：満ちたら金色に光る。手番のキャラは満ちたまま
      const k = out ? 0 : b.gauge(t);
      const bh = Math.min(12, r.h * 0.42);
      const by = r.y + r.h / 2 - bh / 2;
      // 溝（暗い地）と、つやのある中身。縁取りの線は引かない
      g.fillStyle(0x05040c, 0.85).fillRoundedRect(r.barX - 2, by - 2, r.barW + 4, bh + 4, (bh + 4) / 2);
      const ready = k >= 1;
      if (k > 0) {
        g.fillStyle(ready ? 0xffd34a : team, out ? 0.3 : 1).fillRoundedRect(r.barX, by, Math.max(bh, r.barW * k), bh, bh / 2);
        g.fillStyle(0xffffff, ready && !out ? 0.3 + Math.sin(this.time.now / 120) * 0.2 : 0.22).fillRoundedRect(r.barX + 2, by + 1, Math.max(0, r.barW * k - 4), bh * 0.35, bh * 0.17);
      }
    }
  }

  // ---------- 戦闘ログ（左下。DECISIONS 647） ----------
  private logModel = new BattleLogModel();
  private logTexts: Phaser.GameObjects.Text[] = [];
  private logMore: Phaser.GameObjects.Text | null = null;
  private logBox = { x: 0, y: 0, w: 0, h: 0 };
  private logSmall = { x: 0, y: 0, w: 0, h: 0 };
  private logBig = { x: 0, y: 0, w: 0, h: 0 };
  /** タップで広げた大きな表示か（DECISIONS 648） */
  private logExpanded = false;
  private logZone: Phaser.GameObjects.Zone | null = null;
  /** 下（最新）から何行さかのぼって見ているか */
  private logScroll = 0;
  private logDrag: { id: number; y: number; scroll: number; moved: boolean } | null = null;
  private logShown = '';
  private logBg!: Phaser.GameObjects.Graphics;

  /** 左下の透けた枠に、起きた出来事を文字で流す。指で上下になぞるとさかのぼれる */
  private buildBattleLog() {
    this.logModel = new BattleLogModel();
    this.logScroll = 0;
    this.logDrag = null;
    this.logShown = '';
    const x = POWER_FRAME.x;
    const y = LOG_BOX.bottom - LOG_BOX.compactHeight;
    const w = Math.max(200, ATB_LIST.x - LOG_BOX.gap - x);
    this.logSmall = { x, y, w, h: LOG_BOX.bottom - y };
    this.logBig = { x, y: LOG_BOX.bigTop, w, h: LOG_BOX.bottom - LOG_BOX.bigTop };
    this.logExpanded = false;
    this.logBox = this.logBig;
    const rows = this.logRows();
    this.logBox = this.logSmall;
    this.logTexts = [];
    for (let i = 0; i < rows; i++) {
      this.logTexts.push(textJP(this, x + LOG_BOX.pad, 0, '', LOG_BOX.font, COLORS.text).setOrigin(0, 1).setDepth(6).setStroke('#08060e', 3).setVisible(false));
    }
    // 広げた表示の背景（ほかの HUD より手前に出す）
    this.logBg = this.add.graphics().setDepth(29);
    this.logMore = textJP(this, x + this.logBox.w - 8, y + this.logBox.h - 4, '▼', 14, COLORS.yellow).setOrigin(1, 1).setDepth(6).setVisible(false);
    this.logZone = this.add.zone(x + this.logBox.w / 2, y + this.logBox.h / 2, this.logBox.w, this.logBox.h)
      .setInteractive().setName('battle-log').setDepth(6)
      .on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.logDrag = { id: p.id, y: this.local(p).y, scroll: this.logScroll, moved: false };
      });
    const ctx: LogContext = {
      name: (id) => {
        const b = this.bs.battle;
        const t = b.tanks[id];
        return t ? (b.setup.ffa ? TEAM_MARK[t.team] : '') + b.defOf(t).name : '？';
      },
      ally: (id) => this.bs.battle.tanks[id]?.team === PLAYER_TEAM,
      mob: (id) => !!this.bs.battle.tanks[id]?.mob,
      weaponName: (id, wid) => {
        const b = this.bs.battle;
        const t = b.tanks[id];
        const fallback = WEAPONS[wid]?.name ?? '攻撃';
        return t ? weaponLabel(b.defOf(t), wid, fallback) : fallback;
      },
    };
    this.onBattle('battleLog', (e: BattleEvent) => this.logModel.push(e, ctx));
  }

  private logRows() {
    return Math.max(1, Math.floor((this.logBox.h - LOG_BOX.pad * 2 + 2) / LOG_BOX.line));
  }

  private overBattleLog(p: Phaser.Input.Pointer) {
    if (!this.logTexts.length || this.clearShotView) return false;
    const { x, y } = this.local(p);
    const b = this.logBox;
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  private scrollBattleLog(lines: number) {
    const max = Math.max(0, this.logModel.lines.length - this.logRows());
    this.logScroll = Phaser.Math.Clamp(this.logScroll + lines, 0, max);
  }

  /** 下へなぞると古い行へ（紙を下に引く向き） */
  private dragBattleLog(p: Phaser.Input.Pointer) {
    const d = this.logDrag!;
    const dy = this.local(p).y - d.y;
    if (Math.abs(dy) > 6) d.moved = true;
    const max = Math.max(0, this.logModel.lines.length - this.logRows());
    this.logScroll = Phaser.Math.Clamp(d.scroll + Math.round(dy / LOG_BOX.line), 0, max);
  }

  /** なぞらずに触れて離した：大きく広げる／広げていたら閉じる。どちらも最新の行に戻る（DECISIONS 648） */
  private endBattleLogDrag(_p: Phaser.Input.Pointer) {
    if (this.logDrag && !this.logDrag.moved) this.setLogExpanded(!this.logExpanded);
    this.logDrag = null;
  }

  private setLogExpanded(on: boolean) {
    this.logScroll = 0;
    this.logShown = '';
    if (this.logExpanded === on) return;
    this.logExpanded = on;
    this.logBox = on ? this.logBig : this.logSmall;
    const b = this.logBox;
    this.logZone?.setPosition(b.x + b.w / 2, b.y + b.h / 2).setSize(b.w, b.h).setDepth(on ? 30 : 6);
    this.logTexts.forEach((t) => t.setDepth(on ? 31 : 6));
    this.logMore?.setPosition(b.x + b.w - 8, b.y + b.h - 4).setDepth(on ? 31 : 6);
  }

  private drawBattleLog(g: Phaser.GameObjects.Graphics) {
    if (!this.logTexts.length) return;
    const m = this.logModel;
    if (this.clearShotView) {
      if (this.logZone?.visible) {
        this.logDrag = null;
        this.setLogExpanded(false);
        this.logZone.setVisible(false);
        this.logBg.clear();
        this.logTexts.forEach(t => t.setVisible(false));
        this.logMore?.setVisible(false);
      }
      return;
    }
    this.logZone?.setVisible(true);
    const box = this.logBox;
    if (this.logExpanded) {
      this.logBg.clear().fillStyle(0x05060f, 0.6).fillRoundedRect(box.x, box.y, box.w, box.h, 10)
        .lineStyle(1.5, 0xffe08a, 0.5).strokeRoundedRect(box.x, box.y, box.w, box.h, 10);
    } else {
      this.logBg.clear();
      g.fillStyle(0x05060f, 0.4).fillRoundedRect(box.x, box.y, box.w, box.h, 12);
    }
    const rows = this.logRows();
    const max = Math.max(0, m.lines.length - rows);
    if (this.logScroll > max) this.logScroll = max;
    const key = `${m.version}:${this.logScroll}`;
    if (key === this.logShown) return;
    this.logShown = key;
    const end = m.lines.length - this.logScroll;
    const room = box.w - LOG_BOX.pad * 2 - 14;
    for (let i = 0; i < this.logTexts.length; i++) {
      const t = this.logTexts[i];
      const line = i < rows ? m.lines[end - 1 - i] : undefined;
      if (!line) {
        t.setVisible(false);
        continue;
      }
      if (t.text !== line.text) t.setText(line.text).setScale(1);
      t.setScale(t.width > room ? room / t.width : 1, 1);
      const tint = css(LOG_COLORS[line.kind]);
      if (t.style.color !== tint) t.setColor(tint);
      const inset = this.logExpanded ? LOG_BOX.pad : (box.h - t.height) / 2;
      t.setPosition(box.x + LOG_BOX.pad, box.y + box.h - inset - i * LOG_BOX.line)
        .setAlpha(this.logExpanded && i === rows - 1 && end > rows ? 0.5 : 0.95)
        .setVisible(true);
    }
    this.logMore?.setText(this.logExpanded || this.logScroll > 0 ? '▼' : '▲')
      .setY(box.y + box.h - (this.logExpanded ? 4 : 15)).setVisible(true);
  }

  /**
   * セミリアルタイムの狙いの案内（DECISIONS 647）。下のパワーメーターと角度・力の数字はやめ、
   * 強さはキャラのまわりの弧（BattleScene.drawAimArc）で見る。ここでは下の一行の案内と、
   * 精密狙いへ切り替わるまでの進み具合・切り替わった瞬間の輪をキャラのまわりに描く。
   */
  private drawAimHint(g: Phaser.GameObjects.Graphics) {
    const bs = this.bs;
    const a = bs.battle.active;
    const on = bs.aimable;
    const iai = bs.iaiBodies;
    this.drawFineRing(g, a);
    if (!this.powerHint) return;
    const waiting = bs.waitingForSkills;
    const hint = !bs.isPlayerTurn || this.coachBox?.visible ? '' :
      waiting ? '移動したら「待機」で次の手番へ' :
      this.twoHandedAim && this.pullReady && !this.fineOn ? '右指を照準マークへ滑らせると精密狙い' :
      this.twoHandedAim ? '「発射」を先に離すと取り消し' :
      this.fineOn ? (iai ? '精密狙い　向きを微調整' : '精密狙い　引く長さで強さを調整') :
      this.holdingAim ? (this.pullReady ? '中心に戻すと狙いを終了' : '押したまま、左手で弦を引こう') :
      a?.weaponId === 'bloom' ? '弱体2個目・3個目で威力大アップ' :
      a?.weaponId === 'grand_finale' ? '撃てる使い魔が2体以上で初撃強化' : !on ? '発動ボタンをタップ' :
      bs.powerCharge ? 'スペースキーで決定' : '';
    if (this.powerHint.text !== hint) this.powerHint.setText(hint);
  }

  /** 精密狙いへ切り替わるまでの進み具合（キャラを囲む水色の輪が満ちる）と、切り替わった瞬間の広がる輪 */
  private drawFineRing(g: Phaser.GameObjects.Graphics, a: TankState | undefined) {
    const bs = this.bs;
    if (!bs.focusing || !a) return;
    if (this.turnBanner?.active) this.turnBanner.setVisible(false);
    const pos = this.worldToScreen(a.x, barrelGeometry(a).muzzleY);
    const zoom = bs.cameras.main.zoom;
    const radius = Math.max(58, bs.battle.defOf(a).hitbox.h * 0.9 * zoom);
    const col = 0x8ff0ff;
    const flash = this.fineOn ? Math.max(0, 1 - (this.time.now - this.fineEntered) / 260) : 0;
    if (flash > 0) g.lineStyle(3, col, flash).strokeCircle(pos.x, pos.y, radius + (1 - flash) * 36);
    if (this.holdProgress > 0) {
      const r = radius + 14;
      g.lineStyle(7, 0x090e22, 0.7).strokeCircle(pos.x, pos.y, r);
      g.lineStyle(4, col, 1).beginPath();
      g.arc(pos.x, pos.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.holdProgress), false);
      g.strokePath();
    }
  }

  private drawAllySlots(g: Phaser.GameObjects.Graphics) {
    const b = this.bs.battle;
    for (const s of this.allySlots) {
      const t = s.tank;
      const active = b.activeId === t.id;
      gradientRect(g, s.x, s.y, s.w, s.h, active ? 0x4a3a20 : 0x2e2446, 0x161022, 0.95, 8);
      g.lineStyle(active ? 3 : 1.5, active ? GOLD : 0x8a7a60, active ? 0.6 + Math.sin(this.time.now / 150) * 0.3 : 0.8);
      g.strokeRoundedRect(s.x, s.y, s.w, s.h, 8);
      // 立ち絵の後ろの淡い台
      g.fillStyle(active ? 0x6a5228 : 0x3c3058, 0.7);
      g.fillRoundedRect(s.x + 3, s.y + 3, s.pw, s.h - 6, 6);
      drawBar(g, s.x + s.pw + 10, s.y + 38, s.w - s.pw - 18, 14, t.hp / t.maxHp, t.alive ? this.teamColor(t.team) : 0x4a3a30);
      s.icon.setAlpha(t.alive ? 1 : 0.35);
      s.name.setAlpha(t.alive ? 1 : 0.45);
      const o = this.bs.rtAi.orderOf(t.id);
      s.order.setText(!t.alive ? ((t.respawnIn ?? 0) > 0 ? (t.respawnTurnSec ? `転落 あと${Math.ceil((t.respawnIn ?? 0) / t.respawnTurnSec - 1e-6)}ターン` : `転落 あと${Math.ceil(t.respawnIn ?? 0)}秒`) : '戦闘不能') : active ? '◆ 操作中' : `指示：${ORDER_LABEL[o]}`);
      const tint = css(!t.alive ? COLORS.dim : active ? COLORS.yellow : ORDER_COLOR[o]);
      if (s.order.style.color !== tint) s.order.setColor(tint);
    }
  }

  /** 行動中の自機に合わせて武器ボタンを作り直す（3台それぞれ武器が違う） */
  private buildWeaponButtons(t: TankState) {
    const b = this.bs.battle;
    for (const old of this.weaponBtns) {
      this.controls.splice(this.controls.indexOf(old), 1);
      old.destroy();
    }
    this.weaponBtns = [];
    for (const lock of this.skillLocks) lock.destroy();
    this.skillLocks = [];
    const list = b.defOf(t).weapons;
    this.formMove = b.fieldFormOf(t)?.normal.move;
    list.forEach((wid, i) => {
      const move = wid === 'normal' ? this.formMove : undefined;
      const icon = weaponIcon(b.defOf(t), move ?? wid);
      const sl = skillSlot(i, list.length);
      const w = b.weaponFor(t, wid);
      // ターン制：クールダウン（0＝毎回使える）。リアルタイム：秒のクールタイム
      const cd = b.turnCooldown(w);
      const cdText = this.bs.realtime ? `${b.weaponCooldown(t, w).toFixed(1)}秒` : w.guard ? (cd === 0 ? '手番は続く' : `手番は続く・${cd}ターン毎`) : cd === 0 ? '毎ターン' : `${cd}ターン毎`;
      const btn = this.mkBtn(sl.x, sl.y, sl.w, sl.h, evoName(move ? w.name : weaponLabel(b.defOf(t), wid, WEAPONS[wid].name), b.evoTier(t, wid), ''), () => this.pressWeapon(i, wid), {
        size: 18,
        // アイコン付きは文字の場所が狭いので短く
        sub: icon
          ? w.hideSelf ? '身を隠す' : w.decoy && !this.bs.realtime ? '分身を残す' : w.guard ? (this.bs.realtime && isHoldGuard(w) ? '押している間守る' : '守る') : cdText
          : w.hideSelf ? '身を隠す' : w.guard ? (this.bs.realtime ? (w.decoy ? '分身を残す' : w.revive ? '仲間を起こす' : '押している間守る') : '次の手番まで守る') : cdText,
        accent: w.fx.color,
        icon,
        bare: true,
      });
      btn.setName(`weapon-${i}`);
      // 絵付きのボタンは副題がない。残りは絵の上に重ね、ボタンの薄さに影響されないようにする。
      if (!b.realtime) this.skillLocks.push(textJP(this, sl.x, sl.y - 11, '', 18, 0xffefb4)
        .setOrigin(0.5).setDepth(7).setStroke('#160f22', 5).setVisible(false).setName('skill-wait-' + i));
      // 長押し：スキルの効果を表示（離すと消える）
      let timer: Phaser.Time.TimerEvent | null = null;
      btn.on('destroy', () => timer?.remove());
      const hide = () => {
        timer?.remove();
        timer = null;
        this.hideSkillInfo();
      };
      // リアルタイムの構え（盾・反撃）：押している間だけ構える（DECISIONS 211）。長押しの説明は出さない
      if (this.bs.realtime && isHoldGuard(w)) {
        btn.on('pointerdown', () => this.bs.guardPress(i));
        btn.on('pointerup', () => this.bs.guardRelease());
        btn.on('pointerout', () => this.bs.guardRelease());
        this.weaponBtns.push(btn);
        return;
      }
      btn.on('pointerdown', () => {
        hide();
        timer = this.time.delayedCall(380, () => this.showSkillInfo(t, wid, btn.y));
      });
      btn.on('pointerup', hide);
      btn.on('pointerout', hide);
      this.weaponBtns.push(btn);
    });
    this.weaponsFor = t.id;
  }
  private weaponsFor = -1;
  private formMove?: WeaponId;
  private skillInfo: Phaser.GameObjects.Container | null = null;

  /** わざの効果（長押しで表示）：名前・スキルLv・説明・威力などの数値 */
  private showSkillInfo(t: TankState, wid: WeaponId, by: number) {
    this.hideSkillInfo();
    const b = this.bs.battle;
    const def = b.defOf(t);
    const w = b.weaponFor(t, wid);
    const move = wid === 'normal' ? b.fieldFormOf(t)?.normal.move : undefined;
    const detail = masteryDescription(move ? w.description : weaponDescription(def, w), w);
    const lv = b.skillLevel(t, wid);
    const fp = b.firepowerOf(t);
    const sig = signatureOf(def) === wid;
    const stats = skillStats(w, { firepower: fp, lv, starMult: b.starSkillMult(t), ...(this.bs.realtime ? { cooldown: b.weaponCooldown(t, w) } : { turnCd: b.turnCooldown(w) }) });
    if (w.mastery) stats.push('★ Lv5　' + w.mastery.label);
    // 字は大きめ（DECISIONS 356）
    const W = 580;
    const c = this.add.container(SKILL_COL.x - SKILL_COL.w / 2 - 16 - W / 2, 0).setDepth(150);
    const title = textJP(this, -W / 2 + 22, 0, `${sig ? '★' : ''}${evoName(move ? w.name : weaponLabel(def, wid, WEAPONS[wid].name), b.evoTier(t, wid))}`, 27, sig ? COLORS.yellow : COLORS.text).setStroke('#1a0e06', 4);
    const lvT = textJP(this, W / 2 - 22, 4, `${b.starSkillMult(t) > 1 ? `赤星×${b.starSkillMult(t).toFixed(2)}　` : ''}スキルLv ${lv}/${PROGRESSION.skillMax}`, 20, lv > 1 ? COLORS.green : COLORS.dim).setOrigin(1, 0);
    const tier = b.evoTier(t, wid);
    const desc = textJP(this, -W / 2 + 22, 40, rtText((statSkillText(def.statSkill, wid) ? `${statSkillText(def.statSkill, wid)}\n` : '') + (tier ? `${detail}\n【${EVO_MARK[tier]}】${evolutionText(move ?? wid, tier)}` : detail), this.bs.realtime), 21, COLORS.text, { wordWrap: { width: W - 44, useAdvancedWrap: true }, lineSpacing: 4 });
    const st = textJP(this, -W / 2 + 22, 50 + desc.height, stats.join('　'), 21, COLORS.yellow, { wordWrap: { width: W - 44, useAdvancedWrap: true } });
    const H = 82 + desc.height + st.height;
    for (const o of [title, lvT, desc, st]) o.y -= H - 14;
    // わざの列の左に、押したボタンの高さに合わせて出す（はみ出す所は内側へ）
    c.y = Phaser.Math.Clamp(by + H / 2, TOP_H + 8 + H, PANEL_Y - 6);
    const g = this.add.graphics();
    drawFrame(g, -W / 2, -H, W, H, 0.97, 0x241c34);
    g.fillStyle(GOLD, 1);
    const ay = Phaser.Math.Clamp(by - c.y, -H + 16, -16);
    g.fillTriangle(W / 2 - 2, ay - 10, W / 2 - 2, ay + 10, W / 2 + 10, ay);
    c.add([g, title, lvT, desc, st]);
    c.setAlpha(0).setScale(0.95);
    this.tweens.add({ targets: c, alpha: 1, scale: 1, duration: 120 });
    this.skillInfo = c;
  }
  private hideSkillInfo() {
    this.skillInfo?.destroy(true);
    this.skillInfo = null;
  }

  /** ターン制の味方の札の「AUTO」の印 */
  private autoTags: { tag: Phaser.GameObjects.Text; id: number }[] = [];
  private addCard(t: TankState, x: number, y: number, w: number, h = 52) {
    const def = this.bs.battle.defOf(t);
    const pilot = t.pilotId ? PILOTS[t.pilotId] : null;
    const ci = Math.min(2, t.team);
    const big = h > 30;
    const icon = unitImage(this, x + (big ? 22 : 12), y + h / 2 + (big ? 8 : 5), t.defId, ci, UNIT_SCALE, this.bs.battle.setup.units[t.id]?.bossStage);
    fitIcon(icon, big ? 40 : 22, big ? 40 : 20);
    // 表示はキャラクター（職業）名。装備品は名前の後ろに小さく
    const label = big ? `${t.name}  ${def.name}${pilot ? `（${pilot.name}）` : ''}` : `${t.name} ${def.name}`;
    const name = textJP(this, x + (big ? 46 : 26), y + (big ? 2 : Math.max(0, h / 2 - 9)), label, big ? 16 : 14, (this.bs.battle.setup.ffa ? MELEE.colors[t.team] : TEAM_NAME[ci])).setStroke('#1a0e06', 3);
    const hp = textJP(this, x + w, y + (big ? 4 : Math.max(0, h / 2 - 9)), '', big ? 14 : 13, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 3);
    this.cards.push({ name, hp, icon, x, y, w, h, tank: t });
    // 味方の札：名前の後ろに鎖の印（押すとその味方の連鎖の説明）
    const clk = linkFor(def.id, def.base);
    const markKey = clk && this.textures.exists(linkIconKey(clk.kind)) ? linkIconKey(clk.kind) : 'link_mark';
    if (t.team === PLAYER_TEAM && clk && this.textures.exists(markKey)) {
      const sz = big ? 22 : 16;
      const lx = name.x + name.width + 4 + sz / 2;
      const ly = name.y + name.height / 2;
      this.add
        .image(lx, ly, markKey)
        .setDisplaySize(sz, sz)
        .setDepth(6)
        .setInteractive({ useHandCursor: true })
        .setName(`link-${t.id}`)
        .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
          ev.stopPropagation();
          this.showLinkInfo(t.id);
        });
    }
    // ターン制：味方の札を押すと手動／オートを切り替え（DECISIONS 335）。オートのときは札に「AUTO」
    if (!this.bs.realtime && t.team === PLAYER_TEAM && t.controller !== 'dummy' && !this.bs.fortressAim) {
      const tag = textPX(this, x + (big ? 22 : 12), y + h - 2, 'AUTO', big ? 11 : 9, COLORS.cyan).setOrigin(0.5, 1).setDepth(7).setStroke('#0a0610', 3);
      this.autoTags.push({ tag, id: t.id });
      this.add
        .zone(x + w / 2, y + h / 2, w, h)
        .setInteractive({ useHandCursor: true })
        .setName(`auto-${t.id}`)
        .on('pointerdown', () => this.showUnitInfo(t.id));
    }
    // リアルタイム：味方のカードを押すとそのキャラクターに切り替え
    if (this.bs.realtime && t.team === PLAYER_TEAM) {
      this.add
        .zone(x + w / 2, y + h / 2, w, h)
        .setInteractive({ useHandCursor: true })
        .setName(`ally-${t.id}`)
        .on('pointerdown', () => this.bs.cmdFocus(t.id));
    }
  }

  /**
   * わざのボタン：押すとそのわざを選ぶ。狙いの要らないわざ（構える・斬る・刺す）は、選んでいるときにもう一度押すと発動
   * （「放つ」ボタンは無いので。狙うわざは戦場を引っぱって離す）
   */
  private pressWeapon(i: number, wid: WeaponId) {
    if (this.fireHold) this.releaseAim();
    const a = this.bs.battle.active;
    const w = a ? this.bs.battle.weaponFor(a, wid) : WEAPONS[wid];
    const lock = a && this.bs.battle.fieldLock(a, wid);
    if (lock) return this.flash(lock);
    // 押している間の構えは、押した瞬間・離した瞬間に扱う
    if (this.bs.realtime && isHoldGuard(w)) return;
    // わざはこの手番にもう使った（DECISIONS 427）
    if (a && !this.bs.realtime && this.bs.battle.turnCdLeft(a, wid) === 0 && !this.bs.battle.canAfford(a, wid)) return this.flash('わざはこの手番に1回');
    const noAim = !!(w.guard || (w.melee && !w.iaiBodies) || w.instant || w.cast);
    if (this.bs.shotPractice && noAim) return this.flash('試射中は狙って撃てるわざを使おう');
    if (a && noAim && a.weaponId === wid) {
      // 押すだけのわざで、今は使えないもの（砲台が無い・直前に動いた仲間がいない）
      const b = this.bs.battle;
      if (w.cast === 'wrathBurst' && !((a.wrath ?? 0) > 0)) return this.flash('逆鱗がまだ溜まっていない・攻撃を受けると溜まる');
      if (w.cast === 'soulChain' && !b.soulChainTargets(a, w).length) return this.flash('鎖の届く所に敵がいない・近づこう');
      if (w.cast === 'rescue' && !b.rescueTarget(a)) return this.flash('救援できる仲間がいない');
      if (w.cast === 'volley' && !b.turrets.some((q) => q.ownerId === a.id)) return this.flash('使い魔がまだいない・先にからくりの使い魔を置こう');
      if ((w.cast === 'grandVolley' || w.cast === 'tune' || w.cast === 'familiarBoost') && !b.turrets.some((q) => q.team === a.team)) return this.flash('味方の使い魔がまだいない・先に使い魔を置こう');
      if (w.cast === 'banner' && !b.flagTargets(a).length) return this.flash('隣に仲間がいない・仲間のそばへ寄ろう');
      if (w.cast === 'encore' && !b.encoreTarget(a)) return this.flash(b.realtime ? '待ち時間のある仲間がいない' : 'まだ誰も動いていない');
      this.bs.cmdFire();
      return;
    }
    if (a && a.weaponId !== wid) {
      this.exitFine();
      this.bs.aiming = false;
    }
    this.bs.cmdWeapon(i);
    if (w.breath || w.cast === 'hail') this.turnTip?.destroy();
    if (noAim) this.flash(w.instant || w.cast ? 'もう一度押すと発動' : w.guard ? 'もう一度押すと構える' : w.melee?.backstab ? 'もう一度押すと刺す' : 'もう一度押すと斬る');
  }

  /** 連鎖の説明の札（味方をタップしたとき。4秒で消える） */
  private linkInfo: Phaser.GameObjects.Container | null = null;
  showLinkInfo(id: number) {
    const t = this.bs.battle.tanks[id];
    if (!t) return;
    const def = this.bs.battle.defOf(t);
    const lk = linkFor(def.id, def.base);
    if (!lk) return;
    this.linkInfo?.destroy();
    const w = 640;
    const x = 640 - w / 2;
    const y = 150;
    const c = this.add.container(0, 0).setDepth(40);
    const g = this.add.graphics();
    c.add(g);
    // 効果ごとのアイコンと数値（DECISIONS 389）
    const row = linkIconRow(this, x + 14, y + 16, lk, 56, { gap: 6 });
    c.add(row);
    const tx = x + 14 + row.width + 14;
    c.add(textJP(this, tx, y + 10, `${TANKS[t.defId].name}のコンボ【${lk.name}】`, 19, 0x7affc8).setStroke('#0c1612', 3));
    const body = textJP(this, tx, y + 38, rtText(linkNoteText(lk), this.bs.realtime), 15, COLORS.text, { wordWrap: { width: w - (tx - x) - 16, useAdvancedWrap: true }, lineSpacing: 2 });
    c.add(body);
    // 説明の長さに合わせて枠を伸ばす
    const h = Math.max(92, Math.ceil(body.y + body.height - y) + 30);
    gradientRect(g, x, y, w, h, 0x163028, 0x0c1612, 0.94, 12);
    g.lineStyle(2, 0x7affc8, 0.9);
    g.strokeRoundedRect(x, y, w, h, 12);
    c.add(textJP(this, x + w - 12, y + h - 22, 'このキャラを通り抜けた味方の弾に乗る', 12, COLORS.dim).setOrigin(1, 0));
    const zone = this.add.zone(640, y + h / 2, w, h).setInteractive().setName('link-info');
    zone.on('pointerdown', () => close());
    c.add(zone);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 140 });
    const close = () => {
      if (this.linkInfo !== c) return;
      this.linkInfo = null;
      this.tweens.add({ targets: c, alpha: 0, duration: 200, onComplete: () => c.destroy() });
    };
    this.time.delayedCall(4200, close);
    this.linkInfo = c;
  }

  private hookBtn!: NeonButton;
  private aimText!: Phaser.GameObjects.Text;

  private onTurnStart(e: Extract<BattleEvent, { type: 'turnStart' }>) {
    const t = this.bs.battle.tanks[e.unitId];
    // ボスの大技名と手番バナーを重ねない。
    if (!t || this.bs.battle.bossStrike) return;
    if (this.bs.realtime) {
      // リアルタイム：開始の合図と操作の説明だけ
      if (t.team === PLAYER_TEAM && this.weaponsFor !== t.id) this.buildWeaponButtons(t);
      this.banner('戦闘開始！', COLORS.yellow, false);
      const tip = '左下のパッドで歩く・上へはじいて跳ぶ／戦場のどこでも引っぱって離すと放つ（引き始めた所へ戻すとやめる）／2本指（マウスは右ボタン）で視点';
      const hint = textJP(this, 640, 170, tip, 18, COLORS.text).setOrigin(0.5).setDepth(100).setStroke('#1a0e06', 5);
      this.tweens.add({ targets: hint, alpha: 0, delay: 4200, duration: 600, onComplete: () => hint.destroy() });
      return;
    }
    if (t.team === PLAYER_TEAM) {
      // オートの味方の番も、そのキャラのわざを出す（押せないだけ）。前の手動キャラのわざが残らないように（DECISIONS 405）
      if (this.weaponsFor !== t.id) this.buildWeaponButtons(t);
      const allies = this.bs.battle.tanks.filter((u) => u.team === PLAYER_TEAM).length;
      const n = this.bs.battle.defOf(t).name;
      this.turnBanner = this.bs.battle.setup.ffa
        ? this.banner(`${TEAM_MARK[t.team]} ${n}の番`, MELEE.colors[t.team], false)
        : this.banner(allies > 1 ? `${n}（${t.name}）の番` : `${n}の番`, COLORS.yellow, false);
      if (t.controller === 'human' && this.startCoach()) return;
      if (e.turn <= 3 && t.controller === 'human' && !this.bs.fortressAim) {
        const tip = 'わざを選んで戦場のどこでも引っぱり、離すと発動（やめるときは引き始めた所へ戻す）／敵をタップでターゲット／2本指（マウスは右ボタン）で視点';
        // 前の番の案内が消えきっていなければ消す（重なって読めなくなる）
        this.turnTip?.destroy();
        const hint = this.add.container(640, 172).setDepth(100);
        this.turnTip = hint;
        const ht = textJP(this, 0, 0, tip, 19, COLORS.text).setOrigin(0.5).setStroke('#1a0e06', 4);
        const hg = this.add.graphics();
        drawPill(hg, 0, 0, ht.width + 70, 40);
        hint.add([hg, ht]);
        this.tweens.add({ targets: hint, alpha: 0, delay: 2600, duration: 600, onComplete: () => hint.destroy() });
      }
    }
    else if (this.bs.battle.setup.ffa) {
      this.banner(`${TEAM_MARK[t.team]} ${this.bs.battle.defOf(t).name}の番`, MELEE.colors[t.team], false);
    } else this.banner(`${this.bs.battle.defOf(t).name}の番`, COLORS.red, false);
  }

  // ---------- はじめての案内（最初のAI戦の、最初の自分の番に1回だけ） ----------
  private coachStep = -1;
  private coachBox: Phaser.GameObjects.Container | null = null;
  private coachSteps(): { text: string; point?: { x: number; y: number; r?: number }; target?: string; y?: number; show?: () => void }[] {
    const b = this.bs.battle;
    const a = b.active;
    const foes = b.tanks.filter((t) => t.alive && t.team !== PLAYER_TEAM);
    const near = a && foes.length ? foes.reduce((p, c) => (Math.abs(c.x - a.x) < Math.abs(p.x - a.x) ? c : p)) : null;
    return [
      {
        text: 'あれが敵（魔物）。交代で1回ずつ攻撃し合い、敵を全員倒せば勝ち。\n画面の外の敵は、端の赤い印と右上の小さな地図でわかる。',
        show: () => near && this.bs.lookAt(near.x, near.y - 40),
      },
      {
        text: '戦場のどこでも、指で引っぱると点線で弾の飛ぶ向きが出る。\n引いた向きの反対へ飛び、引く長さが強さ。離すと放つ（やめるときは引き始めた所へ戻す）。視点は2本指でずらす。',
        show: () => (this.bs.manualPan = null),
      },
      {
        text: '右の札でわざを選ぶ。クールダウンのあるわざは、開幕と使用後に自分の手番を待つよ。\n手番の回ってくる速さは「素早さ」で決まる。左上の「行動順」で次に誰が動くかがわかる。',
        point: { x: SKILL_COL.x, y: skillSlot(0, 3).y, r: 64 },
      },
      {
        text: '上の旗は風。矢や魔法は風に流される。外れたら、角度と強さを少し変えてもう一度。\n左下のパッドで歩ける。さあ、敵を狙って放とう！',
        point: { x: 640, y: 30 },
        y: 150,
      },
    ];
  }
  /** 案内を始める（もう見た・リアルタイム・練習では出さない）。始めたら true */
  private startCoach(): boolean {
    if (this.bs.waitingForSkills || this.coachStep >= 0 || tutState(save, 'battle') >= 2 || this.bs.realtime || this.bs.config.mode !== 'vsAi') return false;
    // セミリアルタイムはストーリー1章の戦い（1-1 から）で案内する
    if (this.bs.battle.atb && !(this.bs.config.story?.stageId ?? '').startsWith('1-')) return false;
    this.coachStep = 0;
    if (!save.tutorial?.battle) {
      save.tutorial = { ...save.tutorial, battle: 1 };
      persist();
    }
    prepareInbox();
    if (this.bs.fortressAim) this.beginShotCoach();
    else this.showCoach();
    return true;
  }
  private shotHint?: Phaser.GameObjects.Text;
  private shotTitle?: Phaser.GameObjects.Text;
  private practiceDone?: NeonButton;

  /** 本番と同じ発射ボタンで練習する。説明を読み進めなくても、実際の操作で次の案内に替わる。 */
  private beginShotCoach() {
    this.bs.shotPractice = { count: 0, feedback: '' };
    const c = this.coachBox = this.add.container(0, 0).setDepth(120);
    const bg = this.add.graphics();
    bg.fillStyle(0x10132c, 0.94).fillRoundedRect(247, 77, 786, 116, 16);
    bg.lineStyle(2, 0xf1c36b).strokeRoundedRect(247, 77, 786, 116, 16);
    const ring = this.add.circle(FIRE_BTN.x, FIRE_BTN.y, FIRE_BTN.r + 6).setStrokeStyle(4, GOLD);
    this.tweens.add({ targets: ring, scale: 1.14, alpha: 0.25, duration: 750, repeat: -1, yoyo: true });
    this.shotTitle = textJP(this, 270, 88, '', 19, COLORS.yellow);
    this.shotHint = textJP(this, 270, 119, '', 21, COLORS.text, { lineSpacing: 4 }).setName('shot-hint');
    const skip = this.practiceDone = new NeonButton(this, 940, 135, {
      w: 138, h: 62, label: 'とばす', size: 20, accent: COLORS.dim, commitOnUp: true,
      onPress: () => { if (!this.fireHold) this.endCoach(); },
    }).setName('coach-skip');
    c.add([bg, ring, this.shotTitle, this.shotHint, skip]);
    this.updateShotCoach();
  }

  private updateShotCoach() {
    if (!this.coachBox || !this.shotHint || !this.shotTitle) return;
    this.coachBox.setVisible(this.bs.isPlayerTurn && !this.cine && !this.pauseLayer);
    if (!this.coachBox.visible) return;
    this.coachStep = this.pullReady ? 2 : this.holdingAim ? 1 : 0;
    const trial = this.bs.shotPractice;
    const tried = !!trial?.count;
    const done = tried ? '本番へ' : 'とばす';
    if (this.practiceDone && this.practiceDone.label.text !== done) this.practiceDone.setLabel(done);
    const title = this.pullReady ? '③ 引いた指を離して試し撃ち' : this.holdingAim ? '② 撃ちたい方向と逆に引こう'
      : tried ? trial.count + '回目　' + trial.feedback : '① 狙いの練習　何度でも試せます';
    const hint = !this.bs.aimable ? '右の札で、狙って撃てるわざを選ぼう'
      : !this.holdingAim ? tried ? 'もう一度「発射」を押して、角度や強さを変えよう。\n練習を終えるときは「本番へ」。'
        : '右下の「発射」を右の親指で押したままにしよう。\n練習中は敵のHPも手番も減りません。'
      : !this.pullReady ? '右指はそのまま。左指で画面を左下に引くと右上へ。\n' +
        (this.bs.iaiBodies ? '居合いは引く方向だけで狙えるよ。' : '長く引くほど強く、短く引くほど弱く飛ぶよ。')
      : this.twoHandedAim ? '左指を離すと試射。右指を先に離すと取り消し。\n' +
        (this.fineOn ? '精密狙い中。左指で少しずつ角度を調整しよう。' : '右指を照準マークまで滑らせると精密狙い。')
      : '指を離すと試射。引き始めた位置に戻すと取り消し。\n長く引くほど強く、下に引くほど高く飛ぶよ。';
    if (this.shotTitle.text !== title) this.shotTitle.setText(title);
    if (this.shotHint.text !== hint) this.shotHint.setText(hint).setScale(Math.min(1, 576 / this.shotHint.width));
  }

  private endCoach() {
    this.coachBox?.destroy();
    this.coachBox = null;
    this.bs.shotPractice = undefined;
    this.practiceDone = undefined;
    this.shotHint = this.shotTitle = undefined;
    this.coachStep = 99;
    this.bs.manualPan = null;
    tutFinish(save, 'battle');
    persist();
  }
  private showCoach() {
    this.coachBox?.destroy();
    const steps = this.coachSteps();
    const st = steps[this.coachStep];
    if (!st) return this.endCoach();
    st.show?.();
    const c = this.add.container(0, 0).setDepth(120);
    this.coachBox = c;
    // 上寄せ（画面の真ん中の敵や自分を隠さない）。左上の行動順・右上の地図の間に収める
    const W = 660;
    const x0 = 640 - W / 2;
    const y0 = st.y ?? 76;
    const body = textJP(this, 640, y0 + 46, st.text, 19, COLORS.text, { align: 'center', lineSpacing: 8, wordWrap: { width: W - 60, useAdvancedWrap: true } }).setOrigin(0.5, 0);
    const H = body.height + 120;
    const g = panel(this, x0, y0, W, H, COLORS.line, 0.95);
    const head = textJP(this, 640, y0 + 16, `はじめての案内：戦闘の基本（${this.coachStep + 1}/${steps.length}）`, 17, COLORS.yellow).setOrigin(0.5, 0);
    const last = this.coachStep === steps.length - 1;
    const next = new NeonButton(this, 640 + 130, y0 + H - 36, { w: 200, h: 48, label: last ? 'はじめる' : '次へ', size: 20, accent: GOLD, onPress: () => {
      this.coachStep++;
      this.showCoach();
    } }).setName('coach-next');
    const skip = new NeonButton(this, 640 - 150, y0 + H - 36, { w: 150, h: 44, label: 'とばす', size: 16, accent: COLORS.dim, onPress: () => this.endCoach() }).setName('coach-skip');
    c.add([g, head, body, next, skip]);
    const tb = st.target ? boundsOf(findNamed(this, st.target)) : null;
    const point = tb ? { x: tb.centerX, y: tb.centerY, r: Math.min(90, Math.max(tb.width, tb.height) / 2 + 6) } : st.point;
    if (point) {
      // 指し示す所：はねる金の矢印と、広がる輪
      const p = point;
      const below = p.y > y0 + H;
      const ring = this.add.circle(p.x, p.y, p.r ?? 34).setStrokeStyle(4, GOLD, 1);
      const ag = this.add.graphics();
      ag.fillStyle(GOLD, 1);
      const ay = below ? p.y - (p.r ?? 34) - 26 : p.y + (p.r ?? 34) + 26;
      if (below) ag.fillTriangle(p.x, ay + 26, p.x - 16, ay, p.x + 16, ay);
      else ag.fillTriangle(p.x, ay - 26, p.x - 16, ay, p.x + 16, ay);
      c.add([ring, ag]);
      this.tweens.add({ targets: ring, scale: 1.25, alpha: 0.2, duration: 900, repeat: -1 });
      this.tweens.add({ targets: ag, y: below ? -10 : 10, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 200 });
  }

  /** 短い知らせ（画面上部に一瞬） */
  // ---------- キャラの効果の説明の札（DECISIONS 657） ----------
  private unitCard: Phaser.GameObjects.Container | null = null;

  private closeUnitInfo() {
    this.unitCard?.destroy(true);
    this.unitCard = null;
  }

  /** キャラ（またはHP一覧の行）を押したとき：かかっているバフ・デバフの説明。味方はオートの切り替えもここで確かめてから */
  showUnitInfo(id: number) {
    const bs = this.bs, b = bs.battle;
    const t = b.tanks[id];
    this.closeUnitInfo();
    if (!t || !t.alive || this.fireHold || bs.aiming || bs.draw || bs.powerCharge || this.pauseLayer || this.cine) return;
    const def = b.defOf(t);
    const ally = t.team === PLAYER_TEAM;
    const infos = statusInfos(t);
    const canAuto = ally && !bs.realtime && t.controller !== 'dummy';
    const W = 600, rowH = 46, x0 = 640 - W / 2, top = 104;
    const rows = Math.max(1, infos.length);
    const H = 78 + rows * rowH + (canAuto ? 76 : 0) + 30;
    const c = this.add.container(0, 0).setDepth(60);
    // 札の外を押すと閉じる（そのタップはほかの操作に使わない）
    const block = this.add.zone(640, 360, 4096, 2160).setInteractive().setName('unit-info-close')
      .on('pointerdown', () => this.closeUnitInfo());
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x0 + 3, top + 5, W, H, 16);
    g.fillStyle(0x0d0b18, 0.94).fillRoundedRect(x0, top, W, H, 16);
    g.fillStyle(ally ? 0x58c8ff : 0xff8270, 0.9).fillRoundedRect(x0 + 14, top + 18, 5, 40, 2);
    const cardZone = this.add.zone(640, top + H / 2, W, H).setInteractive().setName('unit-info');
    const name = textJP(this, x0 + 30, top + 20, (b.setup.ffa ? TEAM_MARK[t.team] : '') + def.name, 24, COLORS.text).setOrigin(0, 0).setStroke('#08060e', 4);
    const side = textJP(this, name.x + name.width + 12, top + 26, ally ? '味方' : '敵', 16, ally ? 0x8fdcff : 0xffa08a).setOrigin(0, 0);
    const hp = textJP(this, x0 + W - 20, top + 24, `HP ${Math.max(0, Math.round(t.hp))} / ${Math.round(t.maxHp)}`, 18, COLORS.text).setOrigin(1, 0);
    c.add([block, g, cardZone, name, side, hp]);
    let y = top + 72;
    if (!infos.length) {
      c.add(textJP(this, x0 + 30, y + 12, 'かかっている効果はありません', 18, COLORS.dim).setOrigin(0, 0));
    }
    for (const info of infos) {
      const key = info.mark ? statusIconKey(this, info.mark) : null;
      if (key) c.add(this.add.image(x0 + 44, y + rowH / 2, key).setDisplaySize(30, 30));
      else g.fillStyle(info.good ? 0x7aff9a : 0xff6a8a, 0.95).fillCircle(x0 + 44, y + rowH / 2, 9);
      c.add(textJP(this, x0 + 72, y + 4, info.title, 18, info.good ? 0x9cffb4 : 0xffa0a0).setOrigin(0, 0).setStroke('#08060e', 3));
      const desc = textJP(this, x0 + 72, y + 26, info.desc, 15, COLORS.text).setOrigin(0, 0);
      if (desc.width > W - 92) desc.setScale((W - 92) / desc.width, 1);
      c.add(desc);
      y += rowH;
    }
    if (canAuto) {
      const auto = bs.isAuto(t.id);
      y += 10;
      const btn = new NeonButton(this, 640, y + 28, {
        w: 260, h: 56, label: auto ? '手動に戻す' : 'オートにする', size: 20, accent: auto ? COLORS.yellow : COLORS.cyan,
        onPress: () => {
          this.closeUnitInfo();
          bs.cmdToggleAuto(t.id);
          this.flash(bs.isAuto(t.id) ? `${def.name}をオートにしました` : `${def.name}を手動に戻します`);
        },
      }).setName('unit-info-auto');
      c.add(btn);
      y += 66;
    }
    c.add(textJP(this, 640, top + H - 22, '札の外をタップで閉じる', 13, COLORS.dim).setOrigin(0.5, 0));
    this.unitCard = c;
  }

  flash(text: string) {
    const t = textJP(this, 640, 160, text, 18, COLORS.dim).setOrigin(0.5).setDepth(100).setStroke('#1a0e06', 5);
    this.tweens.add({ targets: t, alpha: 0, y: 150, delay: 700, duration: 400, onComplete: () => t.destroy() });
  }

  private turnBanner?: Phaser.GameObjects.Container;
  private banner(text: string, color: number, big: boolean) {
    const c = this.add.container(640, 250).setDepth(100);
    const t = textJP(this, 0, 0, text, big ? 52 : 34, color).setOrigin(0.5);
    t.setStroke('#1a0e06', big ? 10 : 7);
    t.setShadow(0, 4, '#000000', 6, true, true);
    const rw = t.width + (big ? 140 : 110);
    const rh = big ? 92 : 66;
    let rg: Phaser.GameObjects.Graphics | Phaser.GameObjects.NineSlice;
    let s = 1;
    if (hasUi(this, 'ribbon')) {
      // 絵の帯（両端の房と葉の飾りはそのまま、真ん中を伸ばす）。高さに合わせて全体を拡大
      const tex = this.textures.getFrame(uiKey('ribbon'));
      s = (rh * 1.35) / tex.height;
      rg = this.add.nineslice(0, 4, uiKey('ribbon'), undefined, Math.max(tex.width * 0.6, (rw + 120) / s), tex.height, 90, 90, 0, 0);
    } else {
      rg = this.add.graphics();
      drawRibbon(rg, 0, 0, rw, rh, color);
    }
    c.add([rg, t]);
    // 帯が横に開いてから文字が現れる
    rg.setScale(0.1 * s, s);
    t.setScale(big ? 2 : 1.3).setAlpha(0);
    this.tweens.add({ targets: rg, scaleX: s, duration: 180, ease: 'Cubic.out' });
    this.tweens.add({ targets: t, scale: 1, alpha: 1, delay: 60, duration: big ? 160 : 200, ease: 'Back.out' });
    this.tweens.add({ targets: c, alpha: 0, y: 232, delay: big ? 1100 : 800, duration: 350, onComplete: () => c.destroy() });
    if (big) {
      const ring = this.add.graphics().setDepth(99);
      ring.lineStyle(4, color, 1);
      ring.strokeRect(-300, -50, 600, 100);
      ring.setPosition(640, 250);
      this.tweens.add({ targets: ring, scaleX: 1.6, scaleY: 1.6, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
    }
    return c;
  }

  private setupKeyboard() {
    const kb = this.input.keyboard;
    if (!kb) return;
    const bs = this.bs;
    const held = new Set<string>();
    kb.on('keydown', (ev: KeyboardEvent) => {
      audio.resume();
      if (this.fireHold && ev.code !== 'Escape') return;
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
          bs.cmdPower(fine);
          break;
        case 'KeyQ':
        case 'PageDown':
          bs.cmdPower(-fine);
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
        case 'KeyH':
          bs.cmdHookMode();
          break;
        case 'Tab':
          ev.preventDefault();
          bs.cmdFocus();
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
        case 'Minus':
        case 'NumpadSubtract':
          bs.zoomBy(-0.25);
          break;
        case 'Equal':
        case 'NumpadAdd':
          bs.zoomBy(0.25);
          break;
        case 'Escape':
          if (this.bs.draw || this.fireHold) this.releaseAim();
          else this.togglePause();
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
    if (this.fireHold) this.releaseAim();
    if (this.bs.iaiBodies) {
      this.exitFine();
      this.bs.powerRelease(false);
      this.bs.aiming = false;
    }
    this.scene.pause('Battle');
    const speedIn = this.bs.fortressAim && this.bs.battle.atb;
    const m = openModal(this, 'ひと休み', { w: 520, h: speedIn ? 500 : 420, closable: false });
    m.root.setDepth(200);
    const c = m.c;
    if (speedIn) {
      // 戦闘速度（1・2・3倍）。上部のボタンを外したのでここで変える（DECISIONS 252）
      const sb: NeonButton = new NeonButton(this, 640, 550, { w: 320, h: 64, label: `戦闘の速さ ×${this.bs.atbSpeed}`, size: 22, accent: COLORS.yellow, onPress: () => sb.setLabel(`戦闘の速さ ×${this.bs.cycleAtbSpeed()}`) });
      sb.setName('atb-speed');
      c.add(sb);
    }
    c.add(new NeonButton(this, 640, 280, { w: 320, h: 64, label: '再開', size: 24, onPress: () => this.togglePause() }));
    const daily = this.bs.config.dailyEvent;
    const left = daily ? dailyEventLeft(save) : 0;
    c.add(
      new NeonButton(this, 640, 370, {
        w: 320,
        h: 64,
        label: daily ? left ? '1回使って再挑戦' : '今日の回数を使い切りました' : 'リトライ',
        sub: daily ? `残り ${left} 回` : undefined,
        commitOnUp: true,
        size: daily ? 20 : 24,
        accent: COLORS.yellow,
        onPress: () => {
          if (daily && dailyEventLeft(save) <= 0) return;
          const cfg = { ...this.bs.config, seed: undefined };
          this.scene.stop('Battle');
          this.scene.start('Battle', { config: cfg });
        },
      }).setName('pause-retry').setEnabled(!daily || left > 0),
    );
    c.add(
      new NeonButton(this, 640, 460, {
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
    this.pauseLayer = m.root;
  }

  private zoomBarG!: Phaser.GameObjects.Graphics;
  private zoomBarText!: Phaser.GameObjects.Text;
  /** つまみを動かしている指（-1＝触れていない） */
  private mapUntil = 0;
  private zoomZone!: Phaser.GameObjects.Zone;
  private zoomBarId = -1;
  /** 拡大率 ⇔ つまみの位置（0〜1）。拡大率の比で均等（×0.75→×1.5 と ×1.5→×3 が同じ幅） */
  private static zoomToU(z: number) {
    return Math.log(z / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN);
  }
  private zoomBarSet(p: Phaser.Input.Pointer) {
    const u = Phaser.Math.Clamp((this.local(p).x - this.zb.x0) / (this.zb.x1 - this.zb.x0), 0, 1);
    this.bs.setZoom(ZOOM_MIN * Math.pow(ZOOM_MAX / ZOOM_MIN, u), true);
  }
  private drawZoomBar() {
    const g = this.zoomBarG;
    g.clear();
    if (this.pinch || this.zoomBarId !== -1) this.mapUntil = this.time.now + 1500;
    const show = !this.holdingAim && (!this.bs.fortressAim || this.mapUntil > this.time.now);
    this.zoomZone.setVisible(show);
    if (!show) {
      this.zoomBarText.setVisible(false);
      return;
    }
    const { x0, x1, y } = this.zb;
    const held = this.zoomBarId !== -1;
    g.fillStyle(0x120a10, held ? 0.75 : 0.23);
    g.fillRoundedRect(x0 - 26, y - 16, x1 - x0 + 52, 32, 16);
    g.lineStyle(4, 0x6e5a7e, 0.9);
    g.lineBetween(x0, y, x1, y);
    const u = HudScene.zoomToU(this.bs.zoomLevel);
    const kx = x0 + (x1 - x0) * u;
    g.lineStyle(4, GOLD, 0.95);
    g.lineBetween(x0, y, kx, y);
    // 「－」「＋」の印
    g.lineStyle(2, COLORS.text, 0.8);
    g.lineBetween(x0 - 18, y, x0 - 8, y);
    g.lineBetween(x1 + 8, y, x1 + 18, y);
    g.lineBetween(x1 + 13, y - 5, x1 + 13, y + 5);
    g.fillStyle(held ? 0xffffff : GOLD, 1);
    g.fillCircle(kx, y, held ? 13 : 11);
    g.lineStyle(2, 0x1a0e06, 1);
    g.strokeCircle(kx, y, held ? 13 : 11);
    // 動かしている間だけ、つまみの上に拡大率
    this.zoomBarText.setVisible(held).setText(`×${this.bs.zoomLevel.toFixed(2)}`).setX(kx);
  }
  /** 拡大率のバーの位置（ターン制は左、リアルタイムは左上） */
  private zb: typeof ZOOM_BAR = ZOOM_BAR;
  private pinch: { d0: number; z0: number; mx: number; my: number } | null = null;

  /** 2本指のピンチ */
  private updatePinch() {
    const p1 = this.input.pointer1;
    const p2 = this.input.pointer2;
    if (!p1?.isDown || !p2?.isDown) this.blockPinch = false;
    if (!this.blockPinch && p1?.isDown && p2?.isDown && this.firePtr === -1 && !this.stickOf(p1.id) && !this.stickOf(p2.id) && p1.id !== this.zoomBarId && p2.id !== this.zoomBarId) {
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      if (!this.pinch) {
        this.pinch = { d0: Math.max(10, d), z0: this.bs.zoomLevel, mx, my };
        this.bs.drawEnd(false);
      } else {
        this.bs.setZoom(this.pinch.z0 * (d / this.pinch.d0), true);
        // 2本指をそろえて動かす：視点をずらす
        this.bs.pan(mx - this.pinch.mx, my - this.pinch.my);
        this.pinch.mx = mx;
        this.pinch.my = my;
      }
    } else this.pinch = null;
  }

  // ── 画面上のスティック：左＝歩く（ぷにコン）・右＝視点を動かすジョグ ──
  private pad: Stick = newStick();
  private jog: Stick = newStick();
  private padG!: Phaser.GameObjects.Graphics;
  private stickOf(id: number): Stick | null {
    return this.pad.pointerId === id ? this.pad : this.jog.pointerId === id ? this.jog : null;
  }

  /** 指の位置を、この画面（1280×720 の枠）の中の位置へ。横長の画面では枠が真ん中に寄るので、そのずれを引く */
  private local(p: Phaser.Input.Pointer): { id: number; x: number; y: number } {
    const o = uiOffset(this);
    return { id: p.id, x: p.x - o.x, y: p.y - o.y };
  }

  /** ジャンプ・フックと発射ボタンのない戦闘は従来どおり直接引ける。 */
  private canPull(): boolean {
    const bs = this.bs;
    if (!bs.isPlayerTurn) return false;
    if (bs.jumpMode && bs.canJump) return true;
    if (bs.hookMode && bs.canHook) return true;
    if (bs.fortressAim) return false;
    return !!bs.battle.active?.grounded;
  }
  /** 引いていた指を離したことにする（放たない。2本指の操作へ移るとき） */
  private releaseAim() {
    const quiet = !!this.fireHold;
    if (this.fireHold) {
      // 中心に戻した瞬間にモードを抜けても、残った2本の指をピンチとして拾わない。
      this.blockPinch = !!(this.input.pointer1?.isDown && this.input.pointer2?.isDown);
      this.clearHold();
    } else this.resetPull();
    if (this.padAction) this.bs.hookAim = null;
    this.padAction = null;
    if (quiet || this.bs.draw) this.bs.drawEnd(false, quiet);
  }

  private stickStart(st: Stick, raw: Phaser.Input.Pointer) {
    const p = this.local(raw);
    audio.resume();
    if (st.pointerId !== -1) return;
    Object.assign(st, newStick(), { pointerId: p.id, bx: p.x, by: p.y, ox: p.x, oy: p.y, kx: p.x, ky: p.y, jumpRef: p.y });
    if (st === this.jog && this.holdingAim) {
      this.pullTracker = new FineAimTracker(p.x, p.y, null, 12, settings.aimSensitivity);
    } else if (st === this.jog) {
      // 狙っている間の大きな輪（半径 AIM_FULL_PX）が画面の端や下の操作盤からはみ出さないよう、輪の中心だけ内側へ
      const m = AIM_FULL_PX + 10;
      st.bx = Phaser.Math.Clamp(p.x, m, 1280 - m);
      st.by = Phaser.Math.Clamp(p.y, TOP_H + m - 40, PANEL_Y - m);
      st.kx = st.bx;
      st.ky = st.by;
    }
    // 戦場の引き：指が少し動いてから狙い始める（動かさずに離せばタップ＝ターゲット指定。触れただけで視点が動かないように）
    if (st === this.jog) this.jogPending = true;
    if (st === this.pad) this.padDownAt = this.time.now;
  }
  /** 歩くパッドに触れた時刻（動かさずに短く離したら、その下のキャラをタップしたことにする。DECISIONS 403） */
  private padDownAt = 0;
  /** 戦場に触れたが、まだ引き始めていない（タップかもしれない） */
  private jogPending = false;
  /** 引き始め：触れた所を中心に、引っぱった向きの反対へ狙う */
  private beginPull() {
    const st = this.jog;
    this.jogPending = false;
    // ジャンプ・フックの狙い待ちなら、その向き（と強さ）を決める。そうでなければスキルの狙い
    if (this.bs.jumpMode && this.bs.canJump) this.padAction = 'jump';
    else if (this.bs.hookMode && this.bs.canHook) this.padAction = 'hook';
    if (this.padAction) this.bs.frameTarget();
    else {
      this.padAction = null;
      this.bs.drawStart(st.bx, st.by);
    }
  }
  /** 戦場の引きで狙っているもの（スキル以外） */
  private padAction: 'jump' | 'hook' | null = null;
  /** 戦場の今の引き：放つ向き（単位ベクトル）と長さ */
  private padPull() {
    const j = this.jog;
    const vx = j.bx - j.kx;
    const vy = j.by - j.ky;
    const len = Math.hypot(vx, vy);
    return { ux: len > 0 ? vx / len : 0, uy: len > 0 ? vy / len : -1, len };
  }
  /** ジャンプの向き：ほぼ真上なら 0、それ以外は左右 */
  private jumpDir(ux: number): -1 | 0 | 1 {
    return Math.abs(ux) < 0.35 ? 0 : ux > 0 ? 1 : -1;
  }

  private stickMove(st: Stick, raw: Phaser.Input.Pointer) {
    const p = this.local(raw);
    if (st === this.jog && this.holdingAim) {
      this.checkHold();
      if (!this.holdingAim) return;
    }
    if (st === this.jog && this.jogPending) {
      if (Math.hypot(p.x - st.ox, p.y - st.oy) < 12) return;
      this.beginPull();
    }
    const bow = st === this.jog && this.holdingAim;
    let dx = p.x - st.ox;
    let dy = p.y - st.oy;
    const len = Math.hypot(dx, dy);
    if (bow && len < DRAW_CANCEL_PX && this.pullReady) return this.cancelAim();
    const lim = st === this.jog ? AIM_FULL_PX : STICK_R;
    if (len > lim) {
      dx = (dx / len) * lim;
      dy = (dy / len) * lim;
    }
    st.kx = st.bx + dx;
    st.ky = st.by + dy;
    if (st === this.jog) {
      if (this.bs.draw) {
        const tracker = this.pullTracker;
        if (tracker?.fine) {
          const angle = tracker.pullAngleAt(st.kx, st.ky);
          if (angle !== null && this.bs.aimSet(angle)) this.fineFeedback.move(angle, this.time.now);
          // 精密で細かくするのは角度だけ。強さは止めた後も弦の長さから決める。
          this.bs.drawMove(st.kx, st.ky, null);
        } else {
          tracker?.move(st.kx, st.ky);
          const aim = tracker?.coarseAt(-dx, -dy, this.time.now, this.bs.battle.active!.facing);
          this.bs.drawMove(st.kx, st.ky, aim);
        }
      }
      // フックの狙い：引いた向きの反対へ。中心に近い間は出さない
      if (this.padAction === 'hook') {
        const { ux, uy, len } = this.padPull();
        this.bs.hookAim = len >= DRAW_CANCEL_PX ? { ux, uy } : null;
      }
      return;
    }
    if (st !== this.pad) return;
    // 指が輪の外まで横に行ったら、輪の中心もついてくる（逆へ歩くとき、少し戻すだけで向きが変わる）
    const fx = p.x - st.ox;
    if (Math.abs(fx) > STICK_R) {
      st.ox += fx - Math.sign(fx) * STICK_R;
      st.bx = st.ox;
      st.kx = p.x;
    }
    const hx = p.x - st.ox;
    const dir: -1 | 0 | 1 = hx > STICK_DEAD ? 1 : hx < -STICK_DEAD ? -1 : 0;
    if (dir !== st.dir) {
      st.dir = dir;
      this.bs.cmdMove(dir);
    }
    // 上へはじく：跳ぶ。指のいちばん下からの上がり幅で見る（歩きながら＝横に倒したままでも跳べる）。
    // 跳んだ後は、少し指を下げればもう一度跳べる
    if (!st.jumped) {
      if (p.y > st.jumpRef) st.jumpRef = p.y;
      else if (st.jumpRef - p.y > STICK_JUMP) {
        st.jumped = true;
        st.jumpRef = p.y;
        this.bs.cmdJump();
      }
    } else if (p.y < st.jumpRef) st.jumpRef = p.y;
    else if (p.y - st.jumpRef > STICK_REARM) {
      st.jumped = false;
      st.jumpRef = p.y;
    }
  }

  /** 狙っている最中か */
  private get aimingNow() {
    return (!!this.bs.draw || !!this.padAction) && this.bs.isPlayerTurn && this.jog.pointerId !== -1;
  }
  /** 狙いの取り消し（Esc・右クリック・発射側の指を先に離す等）：放たずに狙いをやめる（スキル・ジャンプ・フックの狙い） */
  cancelAim() {
    if (this.fireHold || this.bs.powerCharge) {
      audio.fx('cancel');
      this.releaseAim();
      this.bs.powerRelease(false);
      this.flash('狙いを取り消しました');
      return;
    }
    if (!this.aimingNow) return;
    audio.fx('cancel');
    if (this.padAction) {
      this.padAction = null;
      this.bs.hookAim = null;
      this.flash('狙いを取り消しました');
    }
    this.bs.cancelAim();
    // 引いていた指は、離しても何もしない
    Object.assign(this.jog, newStick());
  }

  private stickEnd(st: Stick, raw?: Phaser.Input.Pointer) {
    const p = raw && this.local(raw);
    // 動かさずに離した＝タップ：フックの狙い待ちならその場所へ撃つ。そうでなければ、その下の敵をターゲットに
    if (st === this.jog && this.jogPending) {
      this.jogPending = false;
      const o = uiOffset(this);
      const [x, y] = [st.ox + o.x, st.oy + o.y];
      Object.assign(st, newStick());
      if (this.bs.hookMode && this.bs.canHook) this.bs.cmdHookAt(x, y);
      else this.bs.tapTarget(x, y);
      return;
    }
    if (st === this.pad && st.dir !== 0) this.bs.cmdMove(0);
    // 歩くパッドの上でも、動かさずに短く離した＝タップ：その下の味方のオート切り替え・敵のターゲット指定（DECISIONS 403）
    if (st === this.pad && p && Math.hypot(p.x - st.ox, p.y - st.oy) < 12 && this.time.now - this.padDownAt < 350) {
      const o = uiOffset(this);
      this.bs.tapTarget(st.ox + o.x, st.oy + o.y);
    }
    // 中心近くへ戻して離すと取り消し（BattleScene.drawEnd が短い引きを取り消す）
    if (st === this.jog && this.bs.draw) this.bs.drawEnd(true, this.bs.fortressAim);
    if (st === this.jog) this.bs.hookAim = null;
    if (st === this.jog && this.padAction) {
      const { ux, uy, len } = this.padPull();
      if (len >= DRAW_CANCEL_PX) {
        if (this.padAction === 'jump') this.bs.cmdJumpAim(this.jumpDir(ux), Math.min(100, (len / AIM_FULL_PX) * 100));
        else this.bs.cmdHookDir(ux, uy);
      }
      this.padAction = null;
    }
    Object.assign(st, newStick());
  }

  /** ジョグ：倒した向きへ、倒した量に応じた速さで視点を流す */
  private updateJog(dt: number) {
    const j = this.jog;
    if (j.pointerId === -1) return;
    const vx = (j.kx - j.bx) / STICK_R;
    const vy = (j.ky - j.by) / STICK_R;
    const m = Math.hypot(vx, vy);
    if (m < 0.12) return;
    // 右のパッドはスキルの狙いに使う（視点は画面スワイプ）
    void dt;
  }

  private drawSticks() {
    const g = this.padG;
    g.clear();
    this.padLabels[0].setVisible(!this.holdingAim && !this.enemyTurn);
    if (this.enemyTurn) return;
    if (!this.holdingAim) this.drawStick(g, this.pad, PAD_ZONE, true);
    // 狙いの輪は、引いている間だけ（触れた所に出る）
    if (this.holdingAim) {
      if (this.jogPending || this.jog.pointerId === -1) return;
      // 中心に戻す範囲と弦を描く。弓の両端は引くほど手前へしなる。
      const j = this.jog;
      const single = j.pointerId === this.firePtr;
      const dx = j.kx - j.bx, dy = j.ky - j.by, len = Math.hypot(dx, dy);
      const ratio = this.bs.shownPower / POWER_MAX;
      const color = ratio >= 1 ? 0xff9850 : this.fineOn ? 0x8ff0ff : GOLD;
      const r = DRAW_CANCEL_PX;
      if (!single) {
        g.lineStyle(6, 0x1b1018, .64).strokeCircle(j.bx, j.by, r);
        g.lineStyle(2, color, .8).strokeCircle(j.bx, j.by, r);
      }
      if (!ratio || !len) return;
      const ux = dx / len, uy = dy / len;
      const half = (single ? 38 : 57) - 10 * ratio;
      const bend = 7 + 13 * ratio;
      for (const side of [-1, 1]) {
        const tx = j.bx + bend * ux - side * half * uy;
        const ty = j.by + bend * uy + side * half * ux;
        g.lineStyle(5, 0x1b1018, .78).lineBetween(tx, ty, j.kx, j.ky);
        g.lineStyle(2, 0xfff3cf, .95).lineBetween(tx, ty, j.kx, j.ky);
        if (!single) {
          const ax = j.bx - side * r * uy, ay = j.by + side * r * ux;
          g.lineStyle(8, 0x291722, .88).lineBetween(ax, ay, tx, ty);
          g.lineStyle(4, color, 1).lineBetween(ax, ay, tx, ty);
          g.fillStyle(0xfff4da).fillCircle(tx, ty, 3);
        }
      }
      if (!single) g.lineStyle(5, color, 1).beginPath().arc(j.bx, j.by, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * ratio).strokePath();
      g.fillStyle(0x261a27, .94).fillCircle(j.kx, j.ky, 15);
      g.lineStyle(3, color, 1).strokeCircle(j.kx, j.ky, 15);
      g.fillStyle(0xfff4da, 1).fillCircle(j.kx, j.ky, 7);
    } else if (this.jog.pointerId !== -1 && !this.jogPending) this.drawStick(g, this.jog, { x: this.jog.bx, y: this.jog.by, w: 0, h: 0 }, false);
  }

  private drawStick(g: Phaser.GameObjects.Graphics, st: Stick, zone: { x: number; y: number; w: number; h: number }, walk: boolean) {
    const active = st.pointerId !== -1;
    // 使っていないときは定位置に薄く、触れている間は少し濃く（どちらも透けて見える）
    const cx = active ? st.bx : zone.x + zone.w / 2;
    const cy = active ? st.by : zone.y + zone.h / 2;
    const kx = active ? st.kx : cx;
    const ky = active ? st.ky : cy;
    const usable = this.bs.isPlayerTurn;
    const a = (active ? 0.75 : 0.38 * (1 - 0.72 * this.bs.aimFocus)) * (usable ? 1 : 0.5);
    const R = walk || !active ? STICK_R + 14 : this.padAction === 'hook' ? STICK_R + 14 : AIM_FULL_PX;
    // スキルパッド：強さを輪で示す
    if (!walk && active && (this.bs.draw || this.padAction)) {
      const vx = cx - kx;
      const vy = cy - ky;
      const len = Math.hypot(vx, vy);
      if (len > 4) {
        const t = Math.min(1, len / AIM_FULL_PX);
        g.lineStyle(7, t >= 1 ? 0xff7060 : GOLD, 0.85 * a);
        g.beginPath();
        g.arc(cx, cy, R + 8, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2, false);
        g.strokePath();
      }
    }
    g.fillStyle(0x1a0e08, 0.28 * a);
    g.fillCircle(cx, cy, R);
    g.lineStyle(5, 0x000000, 0.3 * a);
    g.strokeCircle(cx, cy, R + 2);
    g.lineStyle(3, GOLD, 0.85 * a);
    g.strokeCircle(cx, cy, R);
    g.lineStyle(1, 0xffe8a8, 0.5 * a);
    g.strokeCircle(cx, cy, R - 5);
    g.lineStyle(1, GOLD, 0.4 * a);
    g.strokeCircle(cx, cy, STICK_DEAD + 6);
    const arrow = (ang: number, lit: boolean) => {
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const tx = cx + ux * (R - 6);
      const ty = cy + uy * (R - 6);
      g.fillStyle(GOLD, (lit ? 1 : 0.55) * a);
      g.fillTriangle(tx, ty, tx - ux * 14 - uy * 10, ty - uy * 14 + ux * 10, tx - ux * 14 + uy * 10, ty - uy * 14 - ux * 10);
    };
    if (walk && !this.bs.focusing) {
      arrow(Math.PI, st.dir === -1);
      arrow(0, st.dir === 1);
      arrow(-Math.PI / 2, st.jumped);
    }
    // つまみ：ぷにっと伸びる胴と丸い頭
    const d = Math.hypot(kx - cx, ky - cy);
    if (d > 2) {
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        g.fillStyle(walk ? 0xd8a040 : 0x8ab8d8, 0.5 * a);
        g.fillCircle(cx + (kx - cx) * t, cy + (ky - cy) * t, 30 - 10 * t * Math.min(1, d / STICK_R));
      }
    }
    g.fillStyle(0x000000, 0.3 * a);
    g.fillCircle(kx + 2, ky + 4, 36);
    g.fillStyle(walk ? 0xb08030 : 0x5a88a8, 0.75 * a);
    g.fillCircle(kx, ky, 36);
    g.fillStyle(walk ? 0xe8b850 : 0x9ac8e8, 0.75 * a);
    g.fillCircle(kx, ky - 4, 30);
    g.lineStyle(2.5, 0xffe8a8, 0.8 * a);
    g.strokeCircle(kx, ky, 36);
    g.fillStyle(0xffffff, 0.35 * a);
    g.fillEllipse(kx - 8, ky - 16, 30, 14);
    this.padLabels[walk ? 0 : 1].setPosition(cx, cy + STICK_R + 18).setAlpha(Math.min(1, a * 1.6));
    // 歩ける残り（足あと）
    if (walk) {
      const b = this.bs.battle;
      const t = b.active;
      if (t && this.bs.isPlayerTurn && !b.realtime) {
        // 歩ける残り（DECISIONS 427：スタミナは歩く分だけ。わざを使うと 0）
        const k = b.staminaLeft(t) / STAMINA.max;
        const lab = active || k < 1 ? `歩く・残り${Math.floor(b.staminaLeft(t))}%` : '歩く';
        if (this.padLabels[0].text !== lab) this.padLabels[0].setText(lab);
        g.lineStyle(5, COLORS.green, 0.8 * a + 0.2);
        g.beginPath();
        g.arc(cx, cy, R + 6, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * k));
        g.strokePath();
      }
    }
  }
  private padLabels: Phaser.GameObjects.Text[] = [];

  /** 狙っている間：上に撃ち方の案内を出す（取り消しボタンは DECISIONS 647 でやめた） */
  private drawCancelZone(g: Phaser.GameObjects.Graphics) {
    const charge = !!this.bs.powerCharge && !this.aimingNow;
    const show = this.holdingAim || this.aimingNow || charge;
    this.cancelText.setVisible(show && !charge && !this.coachBox?.visible);
    if (!show || charge) return;
    // 「取り消し」ボタンは出さない（DECISIONS 647）。狙いは中心へ戻すか、発射側の指を先に離すとやめられる
    const j = this.jog;
    const len = Math.hypot(j.kx - j.bx, j.ky - j.by);
    const cancel = len < DRAW_CANCEL_PX;
    if (this.holdingAim) {
      if (this.coachBox?.visible) return;
      const msg = this.fineOn ? '精密狙い　引いた指を離して撃つ'
        : this.pullReady ? '引いた指を離して撃つ' : this.bs.iaiBodies ? '斬る向きと逆に引く' : '長く引くほど強く飛びます';
      const y = 91;
      this.cancelText.setOrigin(.5).setPosition(640, y).setScale(1.18);
      if (this.cancelText.text !== msg) this.cancelText.setText(msg);
      const tint = '#fff0ba';
      if (this.cancelText.style.color !== tint) this.cancelText.setColor(tint);
      const w = this.cancelText.displayWidth + 44;
      g.fillStyle(0x100d1b, .9).fillRoundedRect(640 - w / 2, y - 23, w, 46, 23);
      g.lineStyle(2, GOLD, .88).strokeRoundedRect(640 - w / 2, y - 23, w, 46, 23);
      return;
    }
    this.cancelText.setScale(1)
      .setOrigin(1, 0.5)
      .setPosition(Math.max(200, j.bx - AIM_FULL_PX - 18), j.by)
      .setText(cancel ? 'もっと引いて狙う' : this.padAction === 'jump' ? '離すとジャンプ！' : this.padAction === 'hook' ? '離すとフックを撃つ！' : '離すと発動！');
    const tint = cancel ? '#ffd0c8' : '#ffe8a8';
    if (this.cancelText.style.color !== tint) this.cancelText.setColor(tint);
  }
  private cancelText!: Phaser.GameObjects.Text;

  private specialCover!: Phaser.GameObjects.Zone;
  private endBtn?: NeonButton;
  update(_t: number, deltaMs: number) {
    const warning = this.bs.battle.bossWarning;
    if (!warning) this.dangerLabel?.setVisible(false);
    else {
      const label = this.dangerLabel ??= textJP(this, 640, 146, '', 17, 0xfff3d3)
        .setOrigin(.5, 0).setBackgroundColor('#481422').setPadding(10, 4).setDepth(9).setName('boss-warning');
      const advice = warning.mode === '固定' ? '赤い範囲から出よう' : warning.mode === '追尾' ? '仲間と離れよう' : '回復・盾で備えよう';
      label.setColor(warning.weakened ? '#adffdf' : '#fff3d3').setBackgroundColor(warning.weakened ? '#143736' : warning.ready ? '#872436' : '#481422');
      label.setVisible(!this.pauseLayer).setText(`${warning.ready ? '次のボス手番' : '大技予告'}　${BOSS_ARTS[warning.stage].name}【${warning.mode}】${warning.weakened ? '威力半減中' : advice + ' ／ ボスに一撃で威力半減'}`);
    }
    const alpha = this.pauseLayer || this.bs.battle.result ? 1 : this.bs.specialHudAlpha;
    this.cameras.main.setAlpha(alpha);
    this.specialCover.input!.enabled = alpha < 0.5;
    if (this.bs.fortressAim) {
      if (fireReleaseExpired(this.fireHold?.releasedAt, performance.now())) this.cancelAim();
      else this.checkHold();
      if (this.coachBox) this.updateShotCoach();
    }
    if (this.bs.battle.result === 'victory') {
      this.updateFloats(Math.min(50, deltaMs) / 1000);
      return;
    }
    for (const a of this.autoTags) a.tag.setVisible(this.bs.isAuto(a.id));
    this.drawSwarmCount();
    this.drawMeleeScores();
    const b = this.bs.battle;
    // 星門の2発目待ち：「待機」は今の狙いで撃つので「撃つ」と出す（DECISIONS 384）
    if (this.endBtn && !b.realtime) {
      const want = b.mustShoot ? '撃つ' : '待機';
      if (this.endBtn.label.text !== want) {
        this.endBtn.setLabel(want);
        const ic = actionIcon(b.mustShoot ? 'fire' : 'end');
        if (ic && this.endBtn.iconImg && this.textures.exists(ic)) {
          const { displayWidth: w, displayHeight: h } = this.endBtn.iconImg;
          this.endBtn.iconImg.setTexture(ic).setDisplaySize(w, h);
        }
      }
    }
    this.updatePinch();
    this.updateJog(Math.min(50, deltaMs) / 1000);
    this.drawSticks();
    // 左の照準と取り消しが、切り替えたフレームから同じ状態を参照する。
    if (this.bs.fortressAim) this.updateFineAim();
    this.drawCancelZone(this.padG);
    this.drawZoomBar();
    const dt = Math.min(50, deltaMs) / 1000;
    const g = this.dyn;
    g.clear();
    if (this.allySlots.length) this.drawAllySlots(g);
    if (this.bs.fortressAim) {
      this.drawAimHint(g);
      this.drawBattleLog(g);
      this.drawAtbList(g);
      this.drawFireBtn(g);
    }
    this.updateSkillGlow();
    // 体力（HP）
    for (const c of this.cards) {
      const t = c.tank;
      // 後の波でまだ出ていない敵は札を見せない（DECISIONS 338）
      c.icon.setVisible(!t.dormant);
      c.name.setVisible(!t.dormant);
      // セミリアルタイム：HP は下の一覧だけ（DECISIONS 477）
      const hpHere = !this.bs.fortressAim;
      c.hp.setVisible(!t.dormant && hpHere);
      if (t.dormant) continue;
      const big = c.h > 30;
      const col = t.alive ? this.teamColor(t.team) : 0x4a3a30;
      if (!hpHere) {
        /* 札は名前だけ */
      } else if (big) drawBar(g, c.x + 46, c.y + 26, c.w - 46, 16, t.hp / t.maxHp, col);
      else {
        const bx = c.x + Math.min(Math.max(124, c.name.width + 32), c.w * 0.6);
        drawBar(g, bx, c.y + 3, c.w - (bx - c.x) - 48, Math.max(6, c.h - 7), t.hp / t.maxHp, col);
      }
      c.hp.setText(t.alive ? (big ? `${t.hp}/${t.maxHp}` : `${t.hp}`) : t.reviveTurn !== undefined && b.phase !== 'over' ? `復活${t.reviveTurn - b.turn}` : t.deathCause === 'fall' ? '転落' : '戦闘不能');
      c.icon.setAlpha(t.alive ? 1 : 0.35);
      c.name.setAlpha(t.alive ? 1 : 0.45);
      if (b.activeId === t.id && b.phase !== 'over') {
        g.lineStyle(2, GOLD, 0.5 + Math.sin(this.time.now / 150) * 0.35);
        g.strokeRoundedRect(c.x - 4, c.y - 1, c.w + 8, c.h, 4);
      }
    }
    // 風（旗の向きと強さ）
    const wind = b.wind;
    const dir = wind === 0 ? '' : wind > 0 ? '→' : '←';
    this.windText.setText(wind === 0 ? '風 なし' : `風 ${dir} ${Math.abs(wind)}`);
    const fx = 574;
    const fy = 34;
    if (wind) {
      const k = Math.abs(wind) / WIND_MAX;
      const sign = Math.sign(wind);
      const cycle = (this.time.now * (0.001 + k * 0.0015)) % 1;
      for (let i = 0; i < 3; i++) {
        const phase = (cycle + i / 3) % 1;
        const x = fx + sign * (phase - 0.5) * 33;
        const alpha = Math.sin(phase * Math.PI);
        for (const width of [6, 3]) {
          g.lineStyle(width, width === 6 ? 0x130e23 : 0xffe6a1, alpha);
          g.beginPath().moveTo(x - sign * 6, fy - 7).lineTo(x, fy).lineTo(x - sign * 6, fy + 7).strokePath();
        }
      }
    }
    if (b.atb) {
      // セミリアルタイム：戦闘の時計（止まっている間は進まない）
      const sec = Math.floor(b.clock / ATB_RATE);
      this.turnText.setText(`戦闘 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
    } else if (this.bs.realtime) {
      const sec = Math.floor((b.tick * 1) / 120);
      this.turnText.setText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
    } else this.turnText.setText(`ターン ${b.turn}`);

    // 状態表示
    const a = b.active;
    const mine = this.bs.isPlayerTurn;
    let status = '';
    if (b.phase === 'over') status = b.result === 'victory' ? '勝利!' : '敗北…';
    else if (this.bs.hookMode) status = 'フック：戦場を引いて向きを決める（撃ちたい所を押してもよい）';
    else if (this.bs.jumpMode) status = 'ジャンプ：戦場を引いて向きと強さを決める';
    else if (b.realtime && a && (a.slow?.sec ?? 0) > 0) status = `${b.defOf(a).name}はスロウ（動きが遅い）`;
    else if (b.atb && mine) status = '';
    else if (b.atb && b.phase === 'charging') status = '';
    // AI の手番の「様子をうかがっている／狙いを定めている」は出さない（DECISIONS 336）
    this.statusText.setText(status);
    if (status && b.phase !== 'over') drawPill(g, 640, 76 + this.statusText.height / 2, this.statusText.width + 70, this.statusText.height + 12, COLORS.yellow);

    // 行動順（メダル）
    const fc = b.realtime ? [] : b.forecast(5);
    if (!b.realtime) this.orderIcons.forEach((o, i) => {
      const e = fc[i];
      if (!e) {
        o.icon.setVisible(false);
        o.medal?.setVisible(false);
        o.label.setText('');
        return;
      }
      const t = b.tanks[e.unitId];
      const ci = Math.min(2, t.team);
      const cx = o.icon.x;
      // セミリアルタイムでゲージが溜まっている間は、先頭は「次」（まだ誰も動いていない）
      const k = b.phase === 'charging' ? i + 1 : i;
      // 絵のメダル（今の番は王冠、味方は銀、敵は赤）
      const mk = k === 0 ? 'medal_now' : t.team === PLAYER_TEAM ? 'medal_ally' : 'medal_enemy';
      if (hasUi(this, mk)) {
        if (!o.medal) o.medal = this.add.image(cx, 96, uiKey(mk)).setDepth(5.5);
        const m = o.medal.setVisible(true).setTexture(uiKey(mk));
        m.setOrigin(0.5, MEDAL_HOLE[mk].cy).setScale((k === 0 ? 58 : 50) / m.frame.width).setPosition(cx, 96);
      } else if (i === 0) {
        g.fillStyle(GOLD, 0.18 + Math.sin(this.time.now / 200) * 0.08);
        g.fillCircle(cx, 96, 30);
      }
      if (o.medal?.visible) {
        // メダルの穴の奥（暗い地とチームの色）
        g.fillStyle(0x1e1630, 0.95);
        g.fillCircle(cx, 96, 13);
        g.fillStyle(this.teamColor(t.team), 0.2);
        g.fillCircle(cx, 93, 11);
      } else {
        g.fillStyle(0x000000, 0.5);
        g.fillCircle(cx + 1, 99, 24);
        g.fillStyle(0x1e1630, 0.95);
        g.fillCircle(cx, 96, 23);
        g.fillStyle(this.teamColor(t.team), 0.16);
        g.fillCircle(cx, 92, 19);
        g.fillStyle(0xffffff, 0.08);
        g.fillEllipse(cx, 84, 30, 12);
        g.lineStyle(i === 0 ? 3.5 : 2.5, i === 0 ? GOLD : this.teamColor(t.team), i === 0 ? 1 : 0.85);
        g.strokeCircle(cx, 96, 23);
        g.lineStyle(1, 0xffffff, 0.2);
        g.strokeCircle(cx, 96, 19);
      }
      setUnitTexture(o.icon.setVisible(true), t.defId, ci, UNIT_SCALE, b.setup.units[t.id]?.bossStage).setFlipX(t.team !== PLAYER_TEAM);
      fitIcon(o.icon, 40, 36);
      // 「待ち」の数字は出さない（順番だけ）：今・次・3番目…
      o.label.setText(k === 0 ? '今' : k === 1 ? '次' : `${k + 1}`);
      const tint = css(i === 0 ? COLORS.yellow : (this.bs.battle.setup.ffa ? MELEE.colors[t.team] : TEAM_NAME[ci]));
      if (o.label.style.color !== tint) o.label.setColor(tint);
    });

    // 操作盤
    for (const c of this.controls) if (!this.weaponBtns.includes(c)) c.setEnabled(mine);
    this.endBtn?.setVisible(!this.enemyTurn);
    this.hookBtn.setVisible(!this.enemyTurn).setEnabled(mine && this.bs.canHook).setSelected(this.bs.hookMode);
    if (a) {
      const human = b.tanks.find((t) => t.team === PLAYER_TEAM)!;
      // 札に出しているわざの持ち主（自分の番ならそのキャラ）。クールダウンの表示もこのキャラで見る（DECISIONS 405）
      const shown = mine ? a : (b.tanks[this.weaponsFor] ?? human);
      if (this.formMove !== b.fieldFormOf(shown)?.normal.move) {
        this.hideSkillInfo();
        this.buildWeaponButtons(shown);
      }
      this.moveText.setText('');
      const hdef = b.defOf(shown);
      this.weaponBtns.forEach((btn, i) => {
        const wid = hdef.weapons[i];
        const left = b.turnCdLeft(shown, wid);
        const field = b.fieldLock(shown, wid);
        const selected = !field && !left && wid === shown.weaponId;
        btn.setEnabled(mine && !field && (b.realtime || b.usable(shown, wid))).setSelected(selected);
        if (btn.iconImg) btn.iconImg.setAlpha(selected ? 1 : 1 - this.bs.aimFocus * 0.65);
        btn.sub?.setAlpha(selected ? 1 : 1 - this.bs.aimFocus * 0.55);
        // 使用できる技の切り替えは残し、待ち時間中の札だけ退避。
        if (this.bs.fortressAim) btn.setVisible(!this.enemyTurn && (!this.clearShotView || selected || (mine && !field && b.usable(shown, wid))));
        const lock = this.skillLocks[i];
        if (!lock) return;
        const want = left > 0 ? `あと${left}ターン` : field ?? (mine && !b.canAfford(shown, wid) ? '使用済み' : '');
        if (lock.text !== want) lock.setText(want);
        lock.setVisible(!!want && btn.visible).setAlpha(mine ? 1 : 0.65);
      });
      // リアルタイム：わざの札にクールタイムの影
      if (this.bs.realtime && mine) {
        hdef.weapons.forEach((w, i) => {
          const left = b.cooldownLeft(a, w);
          if (left <= 0) return;
          const total = Math.max(0.01, b.weaponCooldown(a, b.weaponFor(a, w)));
          const k = Math.min(1, left / total);
          const sl = skillSlot(i, hdef.weapons.length);
          // 枠なしのボタン：アイコンの四角の上に、残り時間ぶんの暗い影
          const is = Math.min(sl.w - 8, sl.h - 26);
          const bx = sl.x - is / 2;
          const byy = sl.y - 11 - is / 2;
          g.fillStyle(0x0e0804, 0.38);
          g.fillRect(bx, byy + is * (1 - k), is, is * k);
        });
      }
      // 引っぱり照準：弦（引いた位置から押した位置へ）と、角度・強さ
      const d = this.bs.draw;
      if (d && mine && !this.holdingAim) {
        const len = Math.hypot(d.sx - d.x, d.sy - d.y);
        const ok = len >= DRAW_CANCEL_PX;
        g.lineStyle(6, 0x1a0e08, 0.6);
        g.lineBetween(d.sx, d.sy, d.x, d.y);
        g.lineStyle(3, ok ? GOLD : 0x8a7a60, 1);
        g.lineBetween(d.sx, d.sy, d.x, d.y);
        g.lineStyle(2, GOLD, 0.6);
        g.strokeCircle(d.sx, d.sy, 10);
        g.fillStyle(ok ? COLORS.yellow : 0x8a7a60, 1);
        g.fillCircle(d.x, d.y, 6);
        this.aimText
          .setVisible(true)
          .setPosition(Phaser.Math.Clamp(d.x, 90, 1190), Phaser.Math.Clamp(d.y - 16, 100, PANEL_Y - 10))
          .setText(ok ? `${a.angle}°  強さ ${Math.round(a.power)}` : 'もっと引いて狙う');
      } else this.aimText.setVisible(false);
    }

    this.drawMinimap(g);
    if (this.cine && alpha === 1) {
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

  /** 右上の定位置で拡大。わざの列（y=172〜）に重ならない高さに収める。 */
  private layoutMinimap() {
    const scale = this.miniLarge ? 1.1 : 0.75;
    const w = Math.round(MINI_W * scale);
    const h = Math.round(MINI_H * scale);
    const x = 1280 - w - 14 + leftShift;
    const y = 74;
    this.miniImage.setPosition(x, y).setDisplaySize(w, h);
    this.miniZone.setPosition(x + w / 2, y + h / 2).setSize(w, h, true);
    this.miniFrame.clear();
    drawFrame(this.miniFrame, x - 6, y - 6, w + 12, h + 12, 0.9);
  }

  private drawMinimap(g: Phaser.GameObjects.Graphics) {
    const show = !this.bs.fortressAim || this.miniLarge || (!this.holdingAim && this.time.now < this.mapUntil);
    this.miniZone.setVisible(show);
    this.miniImage.setVisible(show);
    this.miniFrame.setVisible(show);
    if (!show) return;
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
          // 古地図風：土は茶、空は羊皮紙色
          img.data[o] = solid ? 122 : 226;
          img.data[o + 1] = solid ? 84 : 204;
          img.data[o + 2] = solid ? 52 : 160;
          img.data[o + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
      this.miniTex.refresh();
    }
    const { x: ox, y: oy, displayWidth: w, displayHeight: h } = this.miniImage;
    const v = this.bs.cameras.main.worldView;
    const x = (wx: number) => ox + Phaser.Math.Clamp(wx / terr.width, 0, 1) * w;
    const y = (wy: number) => oy + Phaser.Math.Clamp(wy / terr.height, 0, 1) * h;
    g.lineStyle(1.5, 0x3a2414, 0.9);
    g.strokeRect(x(v.x), y(v.y), x(v.right) - x(v.x), y(v.bottom) - y(v.y));
    for (const t of b.tanks) {
      if (!t.alive || t.dormant) continue;
      const tx = Math.round(x(t.x)), ty = Math.round(y(t.y)) - 3;
      const active = t === b.active;
      if (active) g.lineStyle(1.5, 0xffec94).strokeCircle(tx, ty, 8);
      if (b.setup.ffa) teamMark(g, t.team, tx, ty, 5);
      else {
        g.fillStyle(0x27182a).fillRect(tx - 4, ty - 4, 8, 8);
        g.fillStyle(this.teamColor(t.team)).fillRect(tx - 3, ty - 3, 6, 6);
      }
      if (active) g.fillStyle(0xfffbea).fillRect(tx - 2, ty - 2, 4, 4);
    }
    for (const p of b.projectiles) {
      g.fillStyle(0x3a2414, 1);
      g.fillRect(x(p.x) - 1, y(p.y) - 1, 3, 3);
    }
  }

  private worldToScreen(wx: number, wy: number, withShake = false) {
    const cam = this.bs.cameras.main;
    const v = cam.worldView;
    const o = uiOffset(this);
    // 戦場の揺れにも合わせる（数字・印・札が揺れる戦場から浮いて見えないように。DECISIONS 490）
    const sh = withShake ? (cam.shakeEffect as unknown as { isRunning: boolean; _offsetX: number; _offsetY: number }) : null;
    const kx = sh?.isRunning ? sh._offsetX : 0;
    const ky = sh?.isRunning ? sh._offsetY : 0;
    return { x: (wx - v.x) * cam.zoom - o.x + kx, y: (wy - v.y) * cam.zoom - o.y + ky };
  }

  private updateFloats(dt: number) {
    const pop = this.bs.popups;
    while (pop.length) {
      const p = pop.shift()!;
      if (this.bs.battle.result === 'victory' && p.kind !== 'damage' && p.kind !== 'crit' && p.kind !== 'heal') continue;
      if (p.kind) {
        this.spawnFloat(p);
        continue;
      }
      const t = textJP(this, 0, 0, p.text, p.big ? 30 : 18, p.color).setOrigin(0.5).setDepth(90);
      t.setStroke('#1a0e06', 5);
      // 同じ所にまだ浮いている文字があれば、上へずらして重ならないように
      // （近くの文字の今の高さを見て、空いている高さまで上へずらす）
      const h = p.big ? 30 : 22;
      const zoom = this.bs.cameras.main.zoom;
      const occupied = this.floats
        .filter((f) => !f.kind && Math.abs(f.wx - p.x) < 60 && Math.abs(f.wy - p.y) < 30)
        .map((f) => -(f.life / f.max) * 40 + f.dy + (f.wy - p.y) * zoom);
      let dy = 0;
      for (let tries = 0; tries < 8 && occupied.some((y) => Math.abs(y - dy) < h); tries++) dy -= h;
      this.floats.push({ t, wx: p.x, wy: p.y, life: 0, max: p.big ? 1.9 : 1.4, dy });
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      if (f.kind) {
        if (this.stepFloat(f, dt)) this.floats.splice(i, 1);
        continue;
      }
      f.life += dt;
      const t = f.t!;
      const s = this.worldToScreen(f.wx, f.wy, true);
      const k = f.life / f.max;
      // 画面の外で起きたことの文字は出さない（端に寄せると重なって読めないため）
      const off = s.x < -20 || s.x > 1300 || s.y < 40 || s.y > PANEL_Y + 20;
      t.setVisible(!off);
      t.setPosition(Phaser.Math.Clamp(s.x, 110, 1170), Phaser.Math.Clamp(s.y - k * 40 + f.dy, 130, PANEL_Y - 20));
      t.setAlpha(k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25);
      t.setScale(f.life < 0.1 ? 1.6 - f.life * 6 : 1);
      if (f.life >= f.max) {
        t.destroy();
        this.floats.splice(i, 1);
      }
    }
  }

  /**
   * 数字が主役の見せ方（DECISIONS 477）。
   * damage：弾んで出る数字。重いほど大きく白→黄→橙→赤。同じ相手に続けて当たると合計を数え上げる。出た所（画面）に約2秒止まる。
   * crit：黄色いギザギザの印の中に特大の数字。tag：状態の小さな札を相手の横に順に並べる。stamp：撃破のハンコ。
   */
  private spawnFloat(p: import('./BattleScene').Popup) {
    if (p.kind === 'damage' || p.kind === 'crit' || p.kind === 'heal') {
      // ポップな数字（DECISIONS 489）：絵の数字。合計の数え上げ・重さで大きさと色
      const crit = p.kind === 'crit';
      const heal = p.kind === 'heal';
      const look = heal ? undefined : p.look;
      const mobWeak = p.mini && p.color === 0xffe060;
      // 同じ相手に続けて当たった：合計を数え上げる（多段・連射・連鎖）。回復は回復どうしだけ
      const prev = p.unitId === undefined ? undefined : this.floats.find((f) => f.num && f.unitId === p.unitId && f.life < 0.75 && (f.kind === 'heal') === heal);
      if (prev && prev.num) {
        prev.amount = (prev.amount ?? 0) + (p.amount ?? 0);
        prev.weight = Math.min(1, (prev.weight ?? 0) + (p.weight ?? 0));
        prev.life = Math.min(prev.life, 0.1);
        if (crit && prev.kind !== 'crit') {
          prev.kind = 'crit';
          prev.max = 2.2;
          prev.g ??= this.add.graphics().setDepth(89);
        }
        const w = prev.weight ?? 0;
        const k = prev.kind === 'crit' ? 'crit' : prev.kind === 'heal' ? 'heal' : 'damage';
        prev.num.setPalette(popPalette(k, w, prev.look, prev.mini, mobWeak)).setHeight(prev.mini ? 24 : damageSize(w, k === 'crit'));
        if (prev.g && prev.kind === 'crit') drawBurst(prev.g, 40 + w * 30, prev.unitId ?? 0);
        return;
      }
      const w = p.weight ?? 0;
      const k = crit ? 'crit' : heal ? 'heal' : 'damage';
      const num = new PopNumber(this, '0', popPalette(k, w, look, p.mini, mobWeak), p.mini ? 24 : damageSize(w, crit)).setDepth(90);
      // 種類ごとの小さな飾り（毒の泡・炎の火の粉・氷の結晶・雷の火花・瘴気の煙・反撃の斬撃・回復の＋）
      if (!p.mini) num.decorate(heal ? 'heal' : look);
      let g: Phaser.GameObjects.Graphics | undefined;
      if (crit) {
        g = this.add.graphics().setDepth(89);
        drawBurst(g, 40 + w * 30, (p.unitId ?? 0) + p.x);
      }
      const pre = heal ? '+' : '';
      // 頭上に出す（DECISIONS 491）。同じキャラにまだ数字が出ていれば、その上に積んで読めるように
      // 爆風で隣り合う別の敵にも同時に当たる。画面上の幅で近い数字を別段にする。
      const nearby = this.floats.filter(f => f.num && f.life < f.max - .25 &&
        ((p.unitId !== undefined && f.unitId === p.unitId) ||
          (Math.abs(f.wx - p.x) * this.bs.cameras.main.zoom < 105 && Math.abs(f.wy - p.y) * this.bs.cameras.main.zoom < 65)));
      const size = p.mini ? 24 : damageSize(w, crit);
      const lift = nearby.reduce((v, f) => Math.max(v, -(f.sy ?? -14) + Math.max(size, f.size ?? 24) + (crit || f.kind === 'crit' ? 28 : 8)), 14);
      this.floats.push({ num, g, kind: p.kind, wx: p.x, wy: p.y, sy: -lift, life: 0, max: p.mini ? 1.3 : crit ? 2.2 : 2.0, dy: 0, size, unitId: p.unitId, amount: p.amount, shown: 0, weight: w, look, mini: p.mini, prefix: pre });
      return;
    }
    if (p.kind === 'tag') {
      // 細かい数字や説明（「（3ターン）」など）は札では省く。くわしくはキャラの説明で
      const text = p.text.replace(/（[^）]*）/g, '').trim();
      const near = this.floats.filter((f) => f.kind === 'tag' && Math.abs(f.wx - p.x) < 50 && f.life < f.max - 0.3);
      const t = textJP(this, 0, 0, text, 16, p.color).setOrigin(0, 0.5).setDepth(91);
      t.setStroke('#120a10', 4);
      const g = this.add.graphics().setDepth(90);
      const w = t.width + 18;
      g.fillStyle(0x140c18, 0.86).fillRoundedRect(-8, -14, w, 28, 8);
      g.lineStyle(2, p.color, 0.95).strokeRoundedRect(-8, -14, w, 28, 8);
      g.fillStyle(p.color, 1).fillCircle(2, 0, 3);
      t.setX(10);
      const box = this.add.container(0, 0, [g, t]).setDepth(90);
      // 札は下地と文字を箱ごと動かす。近くに札があれば少しずつ遅らせて、上へ順に積む
      box.setAlpha(0);
      this.floats.push({ t, g, box, kind: 'tag', wx: p.x, wy: p.y, life: 0, max: 1.9, dy: near.length * 30, delay: near.length * 0.14 });
      return;
    }
    // stamp：撃破のハンコ
    const t = textJP(this, 0, 0, p.text, 40, p.color).setOrigin(0.5).setDepth(92);
    t.setStroke('#1a0406', 7);
    const g = this.add.graphics().setDepth(91);
    const w = t.width + 34;
    const h = 64;
    g.fillStyle(0x1a0608, 0.55).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(5, p.color, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(2, p.color, 0.7).strokeRoundedRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 8);
    this.floats.push({ t, g, kind: 'stamp', wx: p.x, wy: p.y, sy: -30, life: 0, max: 1.9, dy: 0 });
  }

  /** 新しい見せ方の1コマ。消えたら true */
  private stepFloat(f: FloatText, dt: number): boolean {
    if (f.delay && f.delay > 0) {
      f.delay -= dt;
      return false;
    }
    f.life += dt;
    const L = f.life;
    const fade = L > f.max - 0.35 ? Math.max(0, (f.max - L) / 0.35) : 1;
    if (f.num) {
      // 数え上げ：見せている数を合計へ近づける
      const target = f.amount ?? 0;
      f.shown = (f.shown ?? 0) + (target - (f.shown ?? 0)) * Math.min(1, dt * 16);
      if (Math.abs(target - f.shown) < 1) f.shown = target;
      f.num.setValue(`${f.prefix ?? ''}${Math.round(f.shown)}`, false);
      // ボンと弾む：一気に大きく → 少し縮む → 落ち着く。最初に少し跳ね上がる
      const sc = L < 0.07 ? 0.3 + (L / 0.07) * 1.5 : L < 0.2 ? 1.8 - ((L - 0.07) / 0.13) * 0.92 : L < 0.3 ? 0.88 + ((L - 0.2) / 0.1) * 0.12 : 1;
      const peak = f.kind === 'crit' ? 36 : f.kind === 'damage' ? 22 + 8 * (f.weight ?? 0) : 22;
      const hop = L < 0.25 ? Math.sin((L / 0.25) * Math.PI) * peak : 0;
      const rise = L > f.max - 0.35 ? (L - (f.max - 0.35)) * 40 : 0;
      // ダメージを受けたキャラの頭上（HP の帯の上）に留める（DECISIONS 491）。吹き飛んで動いても頭上についていく。
      // カメラが動けば戦場と一緒に流れ、画面の外へ出たら見せない（DECISIONS 490）
      const ut = f.unitId !== undefined ? this.bs.battle.tanks[f.unitId] : undefined;
      if (ut && !ut.fellOut) {
        f.wx = ut.x;
        f.wy = ut.y - TANKS[ut.defId].hitbox.h - 12;
      }
      const w = this.worldToScreen(f.wx, f.wy, true);
      // 頭上へ少しずつ浮き上がる
      const lift = Math.min(1, L / f.max) * 26;
      const off = w.x < -40 || w.x > 1320 || w.y < 20 || w.y > PANEL_Y + 40;
      f.num.setVisible(!off);
      f.g?.setVisible(!off);
      const x = w.x;
      const y = w.y + (f.sy ?? 0) - hop - rise - lift - (f.kind === 'crit' ? 18 : 0);
      f.num.setPosition(x, y).setScale(f.mini ? Math.min(sc, 1.3) : sc).setAlpha(fade);
      if (f.g) {
        const gs = L < 0.09 ? (L / 0.09) * 1.4 : L < 0.22 ? 1.4 - ((L - 0.09) / 0.13) * 0.4 : 1 + Math.sin(L * 9) * 0.03;
        f.g.setPosition(x, y + 2).setScale(gs).setRotation(L < 0.22 ? -0.5 + (L / 0.22) * 0.5 : Math.sin(L * 3) * 0.04).setAlpha(fade);
      }
    } else if (f.kind === 'tag' && f.box) {
      const s = this.worldToScreen(f.wx, f.wy, true);
      const off = s.x < -20 || s.x > 1300 || s.y < 40 || s.y > PANEL_Y + 20;
      const slide = L < 0.15 ? (1 - L / 0.15) * 18 : 0;
      f.box.setVisible(!off).setPosition(Phaser.Math.Clamp(s.x + 30 + slide, 110, 1120), Phaser.Math.Clamp(s.y - 20 - f.dy, 130, PANEL_Y - 24)).setAlpha(Math.min(1, L / 0.12) * fade);
    } else if (f.kind === 'stamp') {
      // ハンコ：大きく傾いて落ちてきて、ドンと止まる
      const sc = L < 0.13 ? 2.6 - (L / 0.13) * 1.75 : L < 0.22 ? 0.85 + ((L - 0.13) / 0.09) * 0.15 : 1;
      const rot = -0.14 + (L < 0.13 ? (1 - L / 0.13) * -0.25 : 0);
      const w = this.worldToScreen(f.wx, f.wy, true);
      const off = w.x < -40 || w.x > 1320 || w.y < 20 || w.y > PANEL_Y + 40;
      for (const o of [f.t!, f.g!]) o.setVisible(!off).setPosition(w.x, w.y + (f.sy ?? 0)).setScale(sc).setRotation(rot).setAlpha(Math.min(1, L / 0.06) * fade);
    }
    if (L >= f.max) {
      f.t?.destroy();
      f.num?.destroy();
      f.g?.destroy();
      f.box?.destroy();
      return true;
    }
    return false;
  }

  /** 画面外の敵・弾の方向表示 */
  private drawOffscreen() {
    const b = this.bs.battle;
    const g = this.dyn;
    let n = 0;
    const ox = uiOffset(this).x;
    const L = -ox;
    const R = 1280 + ox;
    const show = (wx: number, wy: number, color: number, label: string, team?: number) => {
      const s = this.worldToScreen(wx, wy);
      const inX = s.x >= L && s.x <= R;
      const inY = s.y >= TOP_H && s.y <= PANEL_Y;
      if (inX && inY) return;
      // 右上は小さな地図と拡大ボタンがあるので、その下から
      // 右端はわざの列があるので、その手前まで
      const side = s.x < L ? -1 : s.x > R ? 1 : 0;
      const left = L + 40, right = Math.min(R - 40, SKILL_COL.x - SKILL_COL.w / 2 - 42);
      const top = s.x > R - 180 ? 262 : 140, bottom = PANEL_Y - 40;
      const marker = edgeMarker(
        Phaser.Math.Clamp(s.x, left, right) - side * 6, Phaser.Math.Clamp(s.y, top, bottom),
        side, side ? top : left, side ? bottom : right, this.offscreen, n,
      );
      g.fillStyle(0x120a10, 0.88).fillCircle(marker.x, marker.y, 19);
      g.lineStyle(2, color, 0.95).strokeCircle(marker.x, marker.y, 19);
      if (b.setup.ffa && team !== undefined) teamMark(g, team, marker.x - 15, marker.y - 14, 7);
      const y = marker.y;
      let t = this.offscreen[n];
      if (!t) {
        t = textJP(this, 0, 0, '', 17, 0xffffff, { stroke: '#120a10', strokeThickness: 3 }).setOrigin(0.5).setDepth(7);
        this.offscreen.push(t);
      }
      if (t.text !== label) t.setText(label).setScale(Math.min(1, 35 / t.width));
      t.setPosition(marker.x, y).setVisible(true);
      n++;
    };
    const a = b.active;
    for (const t of b.tanks) {
      if (!t.alive || t.dormant || t.team === PLAYER_TEAM) continue;
      const dist = a ? Math.round(Math.abs(t.x - a.x)) : 0;
      show(t.x, t.y - 8, this.teamColor(t.team), `${dist}`, t.team);
    }
    for (const p of b.projectiles) if (p.y < -10) show(p.x, p.y, 0xffffff, `↑${Math.round(-p.y)}`);
    for (let i = n; i < this.offscreen.length; i++) this.offscreen[i].setVisible(false);
  }

  /** 出ているカットイン：0 = 上の帯、1 = 下の帯（2人の連鎖が重ならないように。DECISIONS 320） */
  private cutins: (Phaser.GameObjects.Container | null)[] = [null, null];
  linkCutin(e: { unitId: number; name: string; count: number; tier: LinkTier; awaken?: boolean; desc?: string; label?: string }) {
    const t = this.bs.battle.tanks[e.unitId];
    if (!t) return;
    // 連鎖・覚醒・固有スキルとも画面いっぱいの帯で見せる（頭上の小さな札から元に戻した。DECISIONS 242）
    const def = this.bs.battle.defOf(t);
    // 前のカットインがまだ出ている＝続けて起きた：上の帯が出ていれば下の帯に出し、重ねない（DECISIONS 320）。
    // 見せる時間は短く（テンポを崩さない。DECISIONS 317）。上下とも出ていれば下を差し替える
    const quick = !!this.cutins[0] || !!this.cutins[1];
    const slot = !this.cutins[0] ? 0 : 1;
    this.cutins[slot]?.destroy(true);
    const tier = e.tier;
    const col = LINK_TIER_COLOR[tier];
    const big = tier === 'SSR';
    // 帯は画面の上の方に細めに出す（真ん中の演出・ズームした先を隠さない。DECISIONS 318）
    const bandH = tier === 'SSR' ? 150 : tier === 'SR' ? 124 : 104;
    // 上の帯は上の黒帯のすぐ下、下の帯は下の操作欄のすぐ上。真ん中（ズームした先）は空ける
    const cy = slot === 0 ? 92 + bandH / 2 : 586 - bandH / 2;
    const o = this.add.container(0, 0).setDepth(900).setName('link-cutin');
    this.cutins[slot] = o;
    const band = this.add.container(0, cy);
    o.add(band);
    const g = this.add.graphics();
    const slant = 40;
    g.fillStyle(0x0c0812, 0.92);
    g.fillPoints([new Phaser.Math.Vector2(-40, -bandH / 2), new Phaser.Math.Vector2(1320, -bandH / 2), new Phaser.Math.Vector2(1320 - slant, bandH / 2), new Phaser.Math.Vector2(-40 - slant, bandH / 2)], true);
    g.fillStyle(col, big ? 0.35 : 0.22);
    g.fillRect(-40, -bandH / 2, 1360, bandH * 0.18);
    g.lineStyle(big ? 5 : 3, col, 1);
    g.lineBetween(-40, -bandH / 2, 1320, -bandH / 2);
    g.lineBetween(-40 - slant, bandH / 2, 1320 - slant, bandH / 2);
    band.add(g);
    // SR・SSR：帯の中を流れる線
    if (tier !== 'R') {
      for (let k = 0; k < (big ? 16 : 10); k++) {
        const ly = -bandH / 2 + 10 + Math.random() * (bandH - 20);
        const line = this.add.rectangle(1300 + Math.random() * 400, ly, 80 + Math.random() * 160, 2, col, 0.5);
        band.add(line);
        this.tweens.add({ targets: line, x: -200, duration: 500 + Math.random() * 400, repeat: -1 });
      }
    }
    // 一枚絵（顔から胸まで）を帯の左に
    const pw = big ? 300 : tier === 'SR' ? 250 : 210;
    if (hasPortrait(def.id)) {
      const pc = this.add.container(0, 0);
      band.add(pc);
      portraitInBox(this, pc, def.id, 80, -bandH / 2 + 3, pw, bandH - 6, { focusY: 0.02 });
      pc.x = -260;
      this.tweens.add({ targets: pc, x: 0, duration: 260, ease: 'Cubic.out' });
    } else {
      // 一枚絵の無い魔物：ドット絵を大きく（右向きの絵なので、帯の右へ向かせる）
      const big = !!def.boss;
      const img = unitImage(this, 80 + pw / 2 - 260, bandH / 2 - 6, def.id, 0, (big ? 1.6 : 3.2) * PORTRAIT_SCALE, this.bs.battle.setup.units[t.id]?.bossStage).setOrigin(0.5, 1);
      const hh = img.displayHeight;
      if (hh > bandH - 8) img.setScale((img.scaleX * (bandH - 8)) / hh);
      band.add(img);
      this.tweens.add({ targets: img, x: 80 + pw / 2, duration: 260, ease: 'Cubic.out' });
    }
    // 文字：段階・連鎖の名前・ひとこと・重ねがけ
    const tx = 80 + pw + 36;
    const lk = linkFor(def.id, def.base);
    const lab = textJP(this, tx, -bandH / 2 + 14, `${e.label ?? 'コンボ・' + LINK_TIER_NAME[tier]}　${def.epithet ? def.epithet + ' ' : ''}${def.name}`, big ? 22 : 18, col).setStroke('#0c0812', 4);
    const name = textJP(this, tx, -bandH / 2 + (big ? 42 : 36), e.name, big ? 44 : tier === 'SR' ? 36 : 30, 0xffffff).setStroke('#0c0812', 7);
    band.add([lab, name]);
    if (e.desc || lk) {
      // 連鎖の帯：効果のアイコンと数値をひとことの前に（DECISIONS 389）
      let dx = tx;
      if (lk && !e.desc) {
        const isz = big ? 34 : 28;
        const row = linkIconRow(this, tx, name.y + name.height + 2, lk, isz, { tags: false });
        band.add(row);
        dx = tx + row.width + 8;
      }
      const dt = textJP(this, dx, name.y + name.height + 2, rtText(e.desc ?? linkNoteText(lk!).split('\n')[0], this.bs.realtime), big ? 20 : 17, COLORS.text).setStroke('#0c0812', 4);
      if (dt.width > 1220 - tx) dt.setScale((1220 - tx) / dt.width);
      band.add(dt);
    }
    if (e.count > 1) {
      const st = textJP(this, 1230, 0, `コンボ×${e.count}\n威力+${Math.round(LINK_STACK_POWER * 100)}%`, big ? 34 : 30, COLORS.yellow, { align: 'right' }).setOrigin(1, 0.5).setStroke('#2a1400', 7);
      band.add(st);
      st.setScale(2.2).setAlpha(0);
      this.tweens.add({ targets: st, scale: 1, alpha: 1, delay: 160, duration: 220, ease: 'Back.out' });
    }
    // SSR：光の筋が回る・きらめき
    if (big) {
      const rays = this.add.graphics({ x: 80 + pw / 2, y: cy }).setBlendMode(blend.glow);
      rays.fillStyle(col, 0.1);
      for (let k = 0; k < 14; k++) {
        const a0 = (k / 14) * Math.PI * 2;
        rays.fillTriangle(0, 0, Math.cos(a0) * 260, Math.sin(a0) * 260, Math.cos(a0 + 0.12) * 260, Math.sin(a0 + 0.12) * 260);
      }
      o.addAt(rays, 1);
      this.tweens.add({ targets: rays, angle: 90, duration: 1600 });
    }
    // 帯が横から飛び込み、少し見せて抜ける
    band.x = 1400;
    band.setAlpha(1);
    const hold = (big ? 1150 : tier === 'SR' ? 800 : 560) * (quick ? 0.8 : 1);
    this.tweens.add({ targets: band, x: 0, duration: 180, ease: 'Cubic.out' });
    this.tweens.add({ targets: band, x: -1400, delay: 180 + hold, duration: 200, ease: 'Cubic.in' });
    this.tweens.add({
      targets: o,
      alpha: 0,
      delay: 180 + hold + 120,
      duration: 160,
      onComplete: () => {
        if (this.cutins[slot] === o) this.cutins[slot] = null;
        o.destroy(true);
      },
    });
  }
}
