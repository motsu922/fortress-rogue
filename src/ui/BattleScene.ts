import { teamMark } from '../rendering/teamMark';
import { flowerHint } from './flowerHint';
import { HeroSpecial, signatureAccent, SPECIAL_BACKDROP_DEPTH, BLOOM_SPEED, FLASH_SPEED, NIGHT_MS, castBeat } from './heroSpecial';
import { requestSkillFilms, filmSprite, filmFrame } from './signatureArt';
import { MELEE } from '../meta/melee';
import { CONQUEST } from '../data/conquest';
import { storyStage } from '../data/story';
import { PropViews } from './propViews';
import { rollRare } from '../data/rare';
import { MOBS } from '../data/swarm';
import { expeditionProps, mirroredProps, storyProps, swarmEventProps } from '../data/props';
import { STAMINA } from '../data/turns';
import { REALTIME } from '../data/realtime';
import { REACT_COLOR, REACT_TEXT } from '../data/reactions';
import { awakening, unitLevel } from '../meta/progression';
import { aimGuidePath, crossedPower, drawPower, RELEASE_STEADY, steadyReleaseAim, type AimSample } from './aimFine';
import { haptic } from '../platform/haptics';
import Phaser from 'phaser';
import { liveOps } from '../net/ops';
import { blend } from '../rendering/blend';
import { audio } from '../audio/audio';
import { IMPACT_SFX, launchSfx, shotSfx } from '../data/sfx';
import { simulateShot, spawnShot } from '../combat/shot';
import { breathCone, breathContact, breathFront, type BreathCone } from '../physics/breath';
import { accelerationOf, isStraightShot, launchVelocity, straightRange } from '../physics/projectile';
import { Battle, GATE, PLAYER_TEAM, barrelGeometry, hookRange, hookTurnCost } from '../core/battle';
import type { BattleEvent, BattleSetup, TankState, UnitSetup } from '../core/types';
import { ANGLE_MAX, ANGLE_MIN, FIXED_DT, JUMP_COST_PX, POWER_MAX, POWER_MIN } from '../data/balance';
import { BOSS_STAGE, STAGES, battleStageScale, getStage } from '../data/stages';
import { bgmForStage } from '../data/bgm';
import { chapterBossKey, loadChapterBoss } from '../rendering/chapterBoss';
import { bossMotif } from './bossMotifs';
import { bossArt, BOSS_ARTS } from '../data/bossArts';
import { BOSS_KITS, storyBossKit } from '../data/storyBosses';
import type { BossKitId } from '../data/storyBosses';
import { LINK_STACK_POWER, LINK_TIER_COLOR, LINK_TIER_NAME, linkFor, linkIconKey, linkLookKey, linkShort, lookOf, STORY_MOB_LINK } from '../data/links';
import { BOSSES, ENEMY_ATTACKERS, ENEMY_SUPPORTS, TANKS, weaponLabel } from '../data/tanks';
import { STORY_SWARM, SWARM } from '../data/swarm';
import { STORY_ENEMY_DAMAGE } from '../data/storyDesign';
import { ENEMY_DAMAGE } from '../data/difficulty';
import { initialStars, isAutoUnit, setAutoUnit, unitById } from '../meta/collection';
import { tutState } from '../meta/tutorial';
import { traineeOf } from '../meta/training';
import { insightEye } from '../rendering/insightEye';
import { persist, save } from '../meta/store';
import { dailyEventKinds, spendDailyEvent } from '../meta/dailyEvents';
import { DROP_COLOR, LEGEND_COLOR, dropLevel, legendChance, rollDrop } from '../meta/drops';
import type { GearDrop } from '../meta/drops';
import { PILOTS } from '../data/pilots';
import { DROP_LEGEND_KEY, gearIcon } from './gearIcon';
import { FONT_JP, css, textJP } from './widgets';
import { loadPortrait } from './portrait';
import { PortraitStrike } from './portraitStrike';
import { portraitKey, portraitUrl, hasPortrait } from '../data/portraits';
import { SSR_FILMS } from '../data/skillFilms';
import type { TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { flashTarget, iaiHits, iaiRoute, smokeLanding } from '../combat/iai';
import { simulateLeap, slashBox } from '../combat/melee';
import type { WeaponDef, WeaponId } from '../data/weapons';
import { Effects } from '../effects/effects';
import { TerrainPainter } from '../rendering/terrainRenderer';
import { loadImage, pixelsOf } from '../rendering/artLoader';
import { StageAir } from '../background/stageAir';
import { groundOf, GROUND_TILE, groundUrl } from '../data/backgroundArt';
import { battleTheme } from '../data/stageThemes';
import { StageEffects } from '../rendering/stageEffects';
import { sceneryTheme } from '../background/pixelScenery';
import { FX_ATLAS, UNIT_SCALE } from '../rendering/sprites';
import { releaseFamiliars, releaseSheets, requestFamiliars, requestSheets } from '../rendering/sheetLoader';
import { familiarKindsOf } from '../meta/familiarKinds';
import { RealtimeAi } from './realtimeAi';
import { AutoTraverse, hookSpots } from '../ai/traverse';
import type { HookSpot } from '../ai/traverse';
import { actionIcon } from '../data/icons';
import type { AllyOrder } from './realtimeAi';
import { animStart, effectSheet, familiarAnimKey, familiarSheet, projectileImage } from '../rendering/spriteSheets';
import { heroShot, heroShotArtKey } from '../data/heroShots';
import { KEG_ART_KEY, KEG_FUSE_TIP, KEG_W } from '../rendering/kegArt';
import { ASTRAL, impactArt, waveWidth, type AstralBurst } from '../effects/astralFx';
import { defeatFx, launchFx, launchKind, passGap, shotImpact, shotTrail, strikeFx } from '../effects/shotFx';
import type { FamiliarAnim } from '../rendering/spriteSheets';
import { TankView } from '../rendering/tankView';
import { heroTypeIcon } from './heroType';
import { Material } from '../terrain/terrain';
import { setAiLight } from '../ai/ai';
import { AiController } from './aiController';
import { safeInsetX, services, uiOffset } from './services';
import type { BattleConfig } from './services';
import { battleModeNow, powerSaveMaxOn, powerSaveOn, saveSettings, settings } from './settings';
import { battleDetail, setBattleCalm } from './power';
import { ATB } from '../data/atb';
import { PVP, pvpTune } from '../data/pvp';
import { ATB_GROOVE, hasUi, uiKey } from './uiArt';
import { ZONE_PARTICLE, fieldArtKey, hasFieldArt, particleArt, zoneArtLook } from './fieldArt';
import { ABYSS_RAID_SHEET, flyRaid, raidLook } from './airRaid';
import { sheetFor as unitSheet } from '../rendering/spriteSheets';
import { drawMeteor } from '../rendering/meteorArt';
import type { ZoneKind } from './fieldArt';

const DEBRIS: Record<number, number[]> = {
  [Material.Grass]: [0x56b04a, 0xa6e85c, 0x3f8f3a],
  [Material.Dirt]: [0x8a5a36, 0x9e6a40, 0x6f4529],
  [Material.Rock]: [0x6b6f7d, 0x83889a, 0x4f5260],
  [Material.Sand]: [0xc9a66b],
  [Material.Wood]: [0x9a6432, 0xb87c40, 0x6a4020],
  [Material.Shield]: [0x7af0ff, 0x3ab8d8],
};

const HUD_TOP = 64;
/** 場（火の海・結界・吹雪）の絵の濃さ。中のキャラが透けて見えるように（DECISIONS 353） */
const ZONE_ART_ALPHA = 0.45;
/**
 * 出場者の通常・変身シートだけ読む。大技は背景の連番を使う。
 * 空爆が「冥」の名前の者（ザカールなど）がいれば冥竜の群れの絵も読む（起動時には読まない。DECISIONS 682）。
 * 名前はストーリーのわざの作り変え（bossKit）を優先する。読めていなければ飛竜の絵を紫に染めて出す（airRaid.ts）。
 */
function battleSheetKeys({ tankId, bossKit }: { tankId: TankId; bossKit?: BossKitId }) {
  const def = TANKS[tankId];
  const form = def.fieldForm;
  const keys: string[] = form ? [tankId, form.sheet] : [tankId];
  const raidName = (bossKit ? BOSS_KITS[bossKit]?.weaponNames?.airstrike : undefined) ?? def.weaponNames?.airstrike;
  if (def.weapons.includes('airstrike') && raidLook(raidName) === 'abyss') keys.push(ABYSS_RAID_SHEET);
  return keys;
}

/** 対戦の釣り合いの表を1人分の設定に（DECISIONS 352） */
function pvpSetup(id: TankId): { hpMult: number; firepowerMult: number; noExecute?: boolean } {
  const t = pvpTune(id);
  return { hpMult: t.hp, firepowerMult: t.dmg, ...(PVP.noExecute ? { noExecute: true } : {}) };
}
/** デバッグ/自動テスト用：?auto=1 でプレイヤーもAI操作, ?speed=N で実行速度N倍 */
/**
 * 全滅の白黒（DECISIONS 505）：戦場（#game）と後ろの景色（#bg）を、CSS の色の効果で1.6秒かけて白黒にする。
 * 描き直しは要らず、絵も足さない。戦闘の画面を出るときに必ず戻す
 */
function setDefeatGray(on: boolean): void {
  if (typeof document === 'undefined') return;
  for (const id of ['game', 'bg']) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (on) {
      el.style.transition = 'filter 1.6s ease-out';
      el.style.filter = 'grayscale(1) brightness(0.85)';
    } else {
      el.style.transition = '';
      el.style.filter = '';
    }
  }
}

const PARAMS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const AUTO_PLAYER = PARAMS.get('auto') === '1';
/** 確認用：?enemies=troll,harpy,wisp で敵の顔ぶれを固定（英雄も可） */
const FORCED_ENEMIES = (PARAMS.get('enemies') ?? '').split(',').filter((id) => !!TANKS[id as TankId]) as TankId[];
/** この時間（ms）以内に次の連鎖が起きたら「続けて」とみなす */
const LINK_CHAIN_MS = 2500;
const SIM_SPEED = Math.max(1, Math.min(16, Number(PARAMS.get('speed')) || 1));
const HUD_BOTTOM = 160;

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: number;
  big?: boolean;
  /**
   * 見せ方（DECISIONS 477）。damage：数字が主役（弾んで出る・大きいほど大きく赤く・続けて当たると合計を数え上げる）、
   * crit：黄色いギザギザの印の中に特大の数字、tag：状態の小さな札（横の列に順に出す）、stamp：撃破のハンコ。無しは今までの文字
   */
  kind?: 'damage' | 'crit' | 'heal' | 'tag' | 'stamp';
  /** ダメージの種類ごとの見た目（DECISIONS 489）：毒の泡・炎の火の粉・氷の結晶・雷の火花・瘴気の煙・反撃の斬撃 */
  look?: 'poison' | 'fire' | 'ice' | 'miasma' | 'chain' | 'counter';
  /** damage / crit：当たったキャラ（合計を数え上げる相手） */
  unitId?: number;
  /** damage / crit：ダメージの量 */
  amount?: number;
  /** damage / crit：相手の最大HPに対する重さ（0〜1）。数字の大きさと色を決める */
  weight?: number;
  /** 雑魚への小さな数字（DECISIONS 489） */
  mini?: boolean;
}

/** 戦闘シーン：ロジック(Battle)を固定ステップで進め、イベントから描画・演出を生成する */
export class BattleScene extends Phaser.Scene {
  battle!: Battle;
  config!: BattleConfig;
  effects!: Effects;
  ai!: AiController;
  private painter!: TerrainPainter;
  private terrainTex!: Phaser.Textures.CanvasTexture;
  private views: TankView[] = [];
  private stageEffects?: StageEffects;
  /** 再生中の着弾エフェクト（画像素材） */
  private fxSprites: { img: Phaser.GameObjects.Image; t: number; fps: number; frames: number; start?: number }[] = [];
  private astralKey = '';
  private astralLive = 0;
  /** 置かれた爆薬樽の絵 */
  private kegViews = new Map<number, Phaser.GameObjects.Image>();
  /** 戦場の仕掛けの見た目（DECISIONS 477） */
  private propViews?: PropViews;
  /** からくり砲台（DECISIONS 195）：本体と、HPの帯 */
  /** 使い魔の見た目：本体（コンテナ）・HPの帯・絵（シートがあれば。DECISIONS 265）・左右の倍率・HPの帯の高さ */
  private turretViews = new Map<number, { body: Phaser.GameObjects.Container; bar: Phaser.GameObjects.Graphics; maxHp: number; sprite?: Phaser.GameObjects.Sprite; kind: 'cannon' | 'soldier' | 'knight' | 'shadow'; base: number; top: number }>();
  private projViews = new Map<number, { core: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; comet?: Phaser.GameObjects.Image; lx: number; ly: number; look?: string; held?: boolean; heroArt?: boolean }>();
  /** クリティカル／撃破時のズーム演出 */
  cinematic: { x: number; y: number; until: number; zoom: number } | null = null;
  private slowSpeed = 0.3;
  private guide!: Phaser.GameObjects.Graphics;
  /** 初回だけの試射。戦闘の弾・HP・地形には書き込まない。 */
  shotPractice?: { count: number; feedback: string };
  private practiceTrace?: { start: number; paths: { x: number; y: number }[][]; hit: boolean };

  private tryShot(a: TankState) {
    const practice = this.shotPractice;
    if (!practice || !this.aimable) return;
    const b = this.battle, w = b.weaponFor(a, a.weaponId), def = b.defOf(a);
    let paths: { x: number; y: number }[][];
    let hit = false;
    if (w.iaiBodies) {
      const route = iaiRoute(b.terrain, a, def, a.angle, a.facing, w.iaiBodies);
      paths = [[{ x: a.x, y: a.y - def.hitbox.h / 2 }, { x: route.x, y: route.y - def.hitbox.h / 2 }]];
      hit = b.tanks.some(t => t.alive && t.team !== a.team && iaiHits(route, def, t, b.defOf(t)));
    } else if (w.leap) {
      paths = [simulateLeap(b.terrain, a, w, a.angle, a.power, a.facing).path];
    } else {
      const geo = barrelGeometry(a);
      let id = 1;
      const shot = spawnShot(w, geo.muzzleX, geo.muzzleY, a.angle, a.power, a.facing, a.id, def.windScale ?? 1, () => id++);
      const tr = simulateShot(b.env(), shot, true, 2);
      paths = tr.paths;
      hit = tr.impacts.some(im => b.tanks.some(t => t.alive && t.team !== a.team &&
        (b.hitFor(a, t, im.x, im.y, im.tankId, im.warhead, w.id, { dir: im.dir, preview: true })?.damage ?? 0) > 0));
    }
    practice.count++;
    practice.feedback = (hit ? '命中！' : '試射') + '　角度 ' + a.angle.toFixed(1) + '°' +
      (w.iaiBodies ? '' : '　強さ ' + Math.round(100 * a.power / POWER_MAX) + '％');
    this.practiceTrace = { start: this.time.now, paths, hit };
    haptic('light');
  }

  private drawTrial(g: Phaser.GameObjects.Graphics) {
    const trace = this.practiceTrace;
    if (!trace) return;
    const age = this.time.now - trace.start;
    if (!this.shotPractice || this.aiming || age > 1900) { this.practiceTrace = undefined; return; }
    const px = 1 / this.cameras.main.zoom;
    const color = trace.hit ? 0x80ffbe : 0xffd37d;
    const alpha = Math.min(1, (1900 - age) / 500);
    const progress = Math.min(1, age / 650);
    for (const path of trace.paths) {
      if (!path.length) continue;
      const last = path.length - 1;
      const i = Math.floor(progress * last), p = path[i], q = path[Math.min(last, i + 1)];
      const f = progress * last - i;
      const x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
      g.lineStyle(2 * px, color, .8 * alpha).beginPath().moveTo(path[0].x, path[0].y);
      for (let j = 1; j <= i; j++) g.lineTo(path[j].x, path[j].y);
      g.lineTo(x, y).strokePath();
      g.fillStyle(color, alpha).fillCircle(x, y, 5 * px);
      if (progress === 1) g.lineStyle(3 * px, color, alpha).strokeCircle(x, y, 15 * px);
    }
  }
  private acc = 0;
  private hitStop = 0;
  private special?: HeroSpecial;
  private portraitStrike?: PortraitStrike;
  /** 溜めの間、同じ手の発射・効果・数字をまとめて待たせる。 */
  private castEvents?: BattleEvent[];
  private flashCues: ((progress: number) => void)[] = [];
  private lastSpecial = -Infinity;
  /** 直前の連鎖の時刻（続けて起きた連鎖は画面を止めない） */
  private lastLinkAt = -1e9;
  /**
   * 使い魔（からくり砲台）の射撃の見せ場（DECISIONS 263）。撃つ出来事が来たら戦闘を止め、
   * 使い魔へカメラを寄せる → 構える → 弾が山なりに飛ぶのを追う → 当たり（その後の出来事）を出す、を1発ずつ順に見せる。
   * 中身は「撃つ出来事から始まる、その1発ぶんの出来事」の列。null なら見せ場ではない
   */
  private turretShow: BattleEvent[][] | null = null;
  private slowMo = 0;
  private camPoint = new Phaser.Math.Vector2();
  private focus: { x: number; y: number; until: number } | null = null;
  /** 手番が替わって次のキャラへ視点を移している間（少し速く追う） */
  private turnPanUntil = 0;
  manualPan: { x: number; y: number } | null = null;
  zoomLevel = 2;
  /** 最後に攻撃したユニットの種類（空爆演出の見た目に使う） */
  private lastShooterDef: TankId = 'striker';
  private lastShooterId = -1;
  startedAt = 0;
  endedAt = 0;
  showPrediction = true;
  private preview: { fine: boolean; guideMult: number; paths: ReturnType<typeof aimGuidePath>[] } | null = null;
  private predictionKey = '';
  private predictionPaths: { x: number; y: number }[][] = [];
  /** 狙いの線が通り抜けて連鎖する味方 */
  private predictionLinks: number[] = [];
  /** 連鎖する味方の頭の上の印（画像） */
  private linkMarks = new Map<number, Phaser.GameObjects.Image>();
  /** 連鎖する味方の頭の上の名前とひとこと */
  private linkLabels = new Map<number, Phaser.GameObjects.Text>();
  private flowerLabels = new Map<number, Phaser.GameObjects.Text>();
  terrainVersion = 0;
  /** HUDへ渡す演出イベント */
  readonly popups: Popup[] = [];
  private counterShownAt = new Map<number, number>();
  perf = { fps: 0, simMs: 0, frameMs: 0 };
  /** preload で作った戦闘の設定（create で使う） */
  private built: { setup: BattleSetup; stageId: string; seed: number } | null = null;

  constructor() {
    super('Battle');
  }

  init(data: { config: BattleConfig }) {
    this.config = { ...data.config, dropMultiplier: liveOps().drop };
    this.killBurst = { n: 0, at: 0, x: 0, y: 0 };
    this.swarmKills = 0;
    this.views = [];
    this.fxSprites = [];
    this.astralLive = 0;
    this.projViews = new Map();
    // 戦闘ごとに作り直す（シーンは使い回されるので、前の戦闘の軌道・場・樽の表示が残らないように）
    this.lastShots.clear();
    this.pass = null;
    this.finishAt = -Infinity;
    this.lastAim.clear();
    this.aiming = false;
    this.aimFine = null;
    this.aimFocus = 0;
    this.powerCharge = null;
    this.atbFrames.clear();
    this.zoneViews.clear();
    this.gateViews.clear();
    this.fieldViews.clear();
    this.kegViews.clear();
    this.propViews?.destroy();
    this.propViews = undefined;
    this.turretViews.clear();
    this.counterShownAt.clear();
    this.linkMarks.clear();
    this.linkLabels.clear();
    this.flowerLabels.clear();
    // 落ちた装備も戦闘ごと（新しい配列にする。前の戦闘の分を結果画面がもう一度受け取らないように）
    this.drops = [];
    this.acc = 0;
    this.lastWall = 0;
    this.hitStop = 0;
    this.bossFx = undefined;
    this.danger = undefined;
    this.special = undefined;
    this.portraitStrike = undefined;
    this.flashCues = [];
    this.castEvents = undefined;
    this.lastSpecial = -Infinity;
    this.lastLinkAt = -1e9;
    this.turretShow = null;
    this.projOwner.clear();
    this.lastHitBy.clear();
    this.slowMo = 0;
    this.focus = null;
    this.manualPan = null;
    this.zoomLevel = 2;
    this.popups.length = 0;
    this.impactHold = null;
    this.killChain = { n: 0, at: -1e9 };
    this.preview = null;
    this.shotPractice = this.practiceTrace = undefined;
    this.predictionKey = '';
    this.predictionPaths = [];
    this.predictionLinks = [];
    this.draw = null;
    this.aimBefore = null;
    this.cinematic = null;
    this.slowSpeed = 0.3;
    // 前の戦闘でタップして決めた狙いの相手（番号は戦闘ごとに振り直すので、残ると別の敵を狙う）
    this.targetId = null;
    this.lastShooterDef = 'striker';
  }

  /**
   * 戦闘の顔ぶれを決めて、出てくる魔物のシートだけ読み込む（DECISIONS 493）。
   * 前の戦闘・画面で読んだ魔物のシートのうち、この戦闘に出ないものは create の少し後で捨てる
   * （やり直しのときは前の HUD がまだ消えきっていないので、すぐには捨てない）。
   */
  preload() {
    const side = settings.quality === 'high' && !powerSaveMaxOn() ? 176 : 96;
    this.astralKey = 'astral_' + side;
    const oldKey = side === 176 ? 'astral_96' : 'astral_176';
    if (this.textures.exists(oldKey)) this.textures.remove(oldKey);
    if (!this.textures.exists(this.astralKey)) {
      this.load.spritesheet(this.astralKey, 'fields/' + this.astralKey + '.webp', { frameWidth: side, frameHeight: side });
    }
    for (const id of ['victory', 'clash']) {
      if (!this.textures.exists('banner_' + id)) this.load.image('banner_' + id, 'fields/banner_' + id + '.webp');
    }
    const built = this.buildSetup();
    this.built = built;
    for (const u of built.setup.units) if (u.bossStage) loadChapterBoss(this, u.bossStage);
    requestSkillFilms(this, built.setup.units);
    for (const id of new Set(built.setup.units.map(u => u.tankId))) {
      if (Object.hasOwn(SSR_FILMS, id) && hasPortrait(id) && !this.textures.exists(portraitKey(id))) {
        this.load.image(portraitKey(id), portraitUrl(id));
      }
    }
    requestSheets(this, built.setup.units.flatMap(battleSheetKeys), undefined, true);
    // 使い魔の絵も create の前に読む。マリオネッタのからくり騎士のように戦闘の始めに置かれる使い魔が、
    // 読み終わる前に置かれてコード描画のままになっていた（DECISIONS 686）
    requestFamiliars(this, built.setup.units.flatMap((u) => familiarKindsOf(u.tankId)), true);
  }

  /**
   * この戦闘で呼べる使い魔の絵のシートを読む（起動時には読まない。DECISIONS 682）。
   * わざ（ストーリーの作り変え・進化・装備を通した後）の使い魔の種類を集める。読み終わる前に呼ばれた使い魔は、コード描画の絵で出る。
   * 前の戦闘で読んだ種類のうち、この戦闘で使わないものは始まって1秒後に捨てる。
   */
  private requestBattleFamiliars() {
    const kinds = new Set<string>();
    for (const t of this.battle.tanks) {
      for (const wid of this.battle.defOf(t).weapons) {
        const tur = this.battle.weaponFor(t, wid)?.warhead?.turret;
        if (tur) kinds.add(tur.kind ?? 'cannon');
      }
    }
    requestFamiliars(this, kinds);
    this.time.delayedCall(1000, () => releaseFamiliars(this, kinds));
  }

  /** 戦闘の設定（敵味方の構成・戦場）を作る。 */
  private buildSetup(): { setup: BattleSetup; stageId: string; seed: number } {
    const cfg = this.config;
    const seed = cfg.seed ?? (Math.floor(Math.random() * 1e9) >>> 0);
    cfg.seed = seed;
    const stageId = cfg.formation === 'boss' && cfg.mode !== 'practice' ? BOSS_STAGE.id : cfg.stageId === 'random' ? STAGES[seed % STAGES.length].id : cfg.stageId;
    // 敵の構成（モンスター）：攻撃役を主力に、3体目は支援（壁・回復・鼓舞）、4体目はグリフィンか攻撃役
    const roll = (i: number, n: number) => ((seed >>> (i % 10)) + i * 7) % n;
    const pickMember = (i: number, k: number): TankId => {
      if (k === 2) return ENEMY_SUPPORTS[roll(i, ENEMY_SUPPORTS.length)].id;
      return ENEMY_ATTACKERS[roll(i, ENEMY_ATTACKERS.length)].id;
    };
    const pick = (i: number): TankId => ENEMY_ATTACKERS[roll(i, ENEMY_ATTACKERS.length)].id;
    // 味方：編成の枠順（練習モードはリーダー1台のみ）
    const members = cfg.mode === 'practice' ? cfg.team.slice(0, 1) : cfg.team;
    // 個体（レベル・スキル・星）。古い設定は同じ職業の最初の個体
    const hero = (m: (typeof members)[number]) => unitById(save, m.unitUid) ?? save.units.find((u) => u.tank === m.tankId);
    // キャラごとの手動／オート（DECISIONS 335）。リアルタイムは操作キャラを切り替える仕組みなので使わない。はじめての戦闘の案内中も使わない
    const autoOk = tutState(save, 'battle') >= 2;
    this.unitUids = members.map((m) => hero(m)?.uid);
    const units: UnitSetup[] = members.map((m, i) => ({
      tankId: m.tankId,
      team: PLAYER_TEAM,
      controller: AUTO_PLAYER || (cfg.allyControl === 'leader' && i > 0) || (autoOk && isAutoUnit(save, hero(m)?.uid)) ? 'ai' : 'human',
      difficulty: AUTO_PLAYER ? 'hard' : 'normal',
      name: members.length > 1 ? `P${i + 1}` : 'YOU',
      pilotId: m.pilotId ?? undefined,
      tankLimitBreak: hero(m) ? awakening(hero(m)!) : 0,
      pilotLimitBreak: 0,
      gearMods: m.gearMods,
      startHp: cfg.expedition?.startHp[i],
      level: hero(m) ? unitLevel(hero(m)!) : 1,
      skillLevels: hero(m)?.skills ?? {},
      stars: hero(m)?.stars,
      blessings: cfg.expedition?.blessings,
      relics: cfg.expedition?.relics?.[i],
      ...(cfg.arena || cfg.melee ? pvpSetup(m.tankId) : {}),
    }));
    if (cfg.mode === 'practice') {
      units.push({ tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'TARGET' });
    } else if (cfg.enemies?.length) {
      // ストーリー・対戦：決められた敵。英雄（モンスターでないもの）はレベルと星つき
      cfg.enemies.forEach((e, i) => {
        const def = TANKS[e.tankId];
        if (!def) return;
        const heroStars = def.monster ? undefined : (e.stars ?? initialStars(e.tankId));
        units.push({
          tankId: e.tankId,
          team: cfg.melee ? (e.team ?? 1) : 1,
          controller: 'ai',
          difficulty: cfg.difficulty,
          // 群れのステージの元の敵（雑魚でない敵）は少し弱く：味方は先に群れとも戦うので（DECISIONS 344）
          firepowerMult: (cfg.arena?.uid || cfg.melee ? 1 : ENEMY_DAMAGE[cfg.difficulty]) * (cfg.swarm && !e.mob ? STORY_SWARM.eliteDamage : cfg.story && !cfg.swarm ? STORY_ENEMY_DAMAGE : 1),
          // ストーリーの敵は頭に当てても一撃必殺にしない（DECISIONS 346）
          ...(cfg.story ? { noExecute: true } : {}),
          ...(cfg.story && bossArt(cfg.story.stageId, e.tankId) ? { bossStage: cfg.story.stageId } : {}),
          // ストーリーの重要な敵のわざ（DECISIONS 476）
          ...(cfg.story && storyBossKit(cfg.story.stageId, e.tankId) ? { bossKit: storyBossKit(cfg.story.stageId, e.tankId) } : {}),
          // ストーリーの雑魚の魔物は連鎖を弱める。英雄の敵とボスはそのまま（DECISIONS 434・436）
          ...(cfg.story && def.monster && !def.boss ? { mobLink: STORY_MOB_LINK.level } : {}),
          name: def.boss ? 'BOSS' : `E${i + 1}`,
          ...(e.gearMods ? { gearMods: e.gearMods } : {}),
          ...(e.mob ? { mob: e.mob } : {}),
          ...(e.wave ? { wave: e.wave } : {}),
          ...(e.mobScale ? { mobScale: e.mobScale } : {}),
          ...(e.splitFrom ? { splitFrom: e.splitFrom } : {}),
          // ストーリーの魔物もレベルつき、出撃位置・こもる・屋根の下（DECISIONS 426）
          ...(def.monster && e.level ? { level: e.level } : {}),
          ...(e.x !== undefined ? { x: e.x } : {}),
          ...(e.hold ? { hold: true } : {}),
          ...(e.dropFrom !== undefined ? { dropFrom: e.dropFrom } : {}),
          ...(heroStars !== undefined ? { level: e.level ?? 1, stars: heroStars, tankLimitBreak: Math.max(0, heroStars - initialStars(e.tankId)) } : {}),
          ...(e.skillLevels ? { skillLevels: e.skillLevels } : {}),
        });
        // 対戦：釣り合いの表（DECISIONS 352）
        if (cfg.arena || cfg.melee) {
          const u = units[units.length - 1];
          const t = pvpSetup(e.tankId);
          Object.assign(u, { ...t, firepowerMult: (u.firepowerMult ?? 1) * t.firepowerMult });
        }
      });
    } else {
      const teams = cfg.formation === '3x2' ? [3, 3] : cfg.formation === 'boss' ? [3] : [Number(cfg.formation)];
      let n = 0;
      teams.forEach((count, ti) => {
        const prefix = teams.length > 1 ? (ti === 0 ? 'A' : 'B') : 'E';
        for (let i = 0; i < count; i++) {
          n++;
          // ボス戦：1体目は大型ボス（竜・単眼の巨人・水晶ゴーレム・ヒュドラから1体）、手下は攻撃役と支援役
          const boss = cfg.formation === 'boss';
          const forced = FORCED_ENEMIES[n - 1];
          // 遠征の強敵：先頭はライバルの冒険者（英雄。レベルと星つき）
          const rival = ti === 0 && !boss ? cfg.rivals?.[i] : undefined;
          if (rival && TANKS[rival.tankId]) {
            units.push({ tankId: rival.tankId, team: ti + 1, controller: 'ai', difficulty: cfg.difficulty, firepowerMult: ENEMY_DAMAGE[cfg.difficulty], name: `${prefix}${i + 1}`, level: rival.level, stars: rival.stars, tankLimitBreak: Math.max(0, rival.stars - initialStars(rival.tankId)) });
            continue;
          }
          const id: TankId = forced ? forced : boss ? (i === 0 ? BOSSES[seed % BOSSES.length].id : i === 1 ? pick(n) : pickMember(n, 2)) : count >= 3 ? pickMember(n, i) : pick(n);
          units.push({ tankId: id, team: ti + 1, controller: 'ai', difficulty: cfg.difficulty, firepowerMult: ENEMY_DAMAGE[cfg.difficulty], name: boss && i === 0 ? 'BOSS' : count > 1 ? `${prefix}${i + 1}` : 'CPU' });
        }
      });
    }
    // レア敵（DECISIONS 478）：ストーリー・遠征・自由な戦闘で、まれに出る（種で決まる）。晶王竜は子分のトカゲを連れてくる
    const rare = cfg.mode === 'vsAi' && !cfg.arena && !cfg.melee && !cfg.event && !cfg.dailyEvent && !AUTO_PLAYER ? rollRare(seed) : null;
    if (rare) {
      const md = MOBS[rare];
      units.push({ tankId: md.look, team: 1, controller: 'ai', difficulty: cfg.difficulty, name: md.name, mob: rare });
      if (md.rare?.calls) for (let i = 0; i < md.rare.calls.count; i++) units.push({ tankId: MOBS[md.rare.calls.kind].look, team: 1, controller: 'ai', difficulty: cfg.difficulty, name: MOBS[md.rare.calls.kind].name, mob: md.rare.calls.kind });
    }
    const bmode = battleModeNow();
    const realtime = false; // リアルタイムは廃止（DECISIONS 401）
    // セミリアルタイム（ATB）：ターン制の手番を時間で溜まる行動ゲージで回す（DECISIONS 228）
    const atb = bmode === 'atb';
    // 戦場の広さ：ターン制は4台以上で1.25倍、リアルタイムは狭め（DECISIONS 214）
    const stageScale = cfg.melee ? MELEE.stageScale : battleStageScale(units.filter((u) => !u.mob).length, realtime); // 群れの雑魚は数えない（DECISIONS 338）
    // 戦場の仕掛け（DECISIONS 477）：ストーリーは部ごと、遠征はランダム、日替わりは樽多め、対戦・週替わりは左右対称
    const props = cfg.mode === 'practice' ? [] : cfg.story ? storyProps(cfg.story.stageId, !!storyStage(cfg.story.stageId)?.boss) : cfg.dailyEvent ? swarmEventProps(seed) : cfg.arena || cfg.melee || cfg.event ? mirroredProps(seed) : expeditionProps(seed, cfg.expedition?.depth ?? 0);
    const setup: BattleSetup = { seed, stageId, mode: cfg.mode, units, stageScale, realtime, atb, playerFirst: !!cfg.story, ...(cfg.melee ? { ffa: true, ffaTurns: cfg.melee.conquest ? CONQUEST.turns : MELEE.turns, ...(cfg.melee.conquest ? { conquest: true } : {}) } : {}), ...(cfg.field ? { field: cfg.field } : {}), ...(cfg.wind !== undefined ? { wind: cfg.wind } : {}), ...(props.length ? { props } : {}) }; // ストーリーは必ず味方から（DECISIONS 324）。地形・風は DECISIONS 426
    return { setup, stageId, seed };
  }

  create() {
    this.baseLabels = [];
    this.hookMarks = [];
    this.hookScan = 0;
    const cfg = this.config;
    const { setup, stageId, seed } = this.built ?? this.buildSetup();
    this.built = null;
    // 読み込み完了後に一度だけ消費。日をまたいだ古い編成や残り0回からの入場も防ぐ。
    if (cfg.dailyEvent && cfg.mode === 'vsAi' && !AUTO_PLAYER) {
      const { kind, tier } = cfg.dailyEvent;
      if (!dailyEventKinds().includes(kind) || !spendDailyEvent(save)) {
        this.scene.start('DailyEvent', { kind });
        return;
      }
      cfg.dailyEvent = { kind, tier, paid: true };
      persist();
    }
    const keep = new Set<string>([...setup.units.flatMap(battleSheetKeys), ...setup.units.flatMap(u => u.bossStage ? [chapterBossKey(u.bossStage)] : [])]);
    this.time.delayedCall(1000, () => releaseSheets(this.textures, keep));
    this.battle = new Battle(setup);
    this.requestBattleFamiliars();
    this.ai = new AiController(this.battle);
    this.ai.thinkBudgetMs = 8; // 考えるのを数フレームに分けて、画面を止めない（DECISIONS 322。毎フレーム update で合わせる）
    setAiLight(powerSaveMaxOn()); // 省電力「強」：考える計算を軽く（DECISIONS 445）
    this.rtAi = new RealtimeAi(this.battle);
    const stage = getStage(stageId);
    // 背景は章・遠征の深さで変わる（DECISIONS 479）。対戦・日替わり・週替わりは元のまま
    const theme = battleTheme(stage.theme, { storyId: cfg.story?.stageId, expeditionDepth: cfg.expedition ? (cfg.expedition.depth ?? 0) : undefined, free: cfg.mode === 'vsAi' && !cfg.story && !cfg.expedition && !cfg.arena && !cfg.melee && !cfg.event && !cfg.dailyEvent, seed });
    services.bg?.setTheme(theme);
    this.stageTheme = theme;

    // 地形（ピクセルマスク → キャンバステクスチャ）
    const key = 'terrain';
    if (this.textures.exists(key)) this.textures.remove(key);
    const scenery = powerSaveMaxOn() ? undefined : sceneryTheme(theme);
    if (scenery) {
      this.stageEffects = new StageEffects(this, scenery, stageId);
    }
    this.painter = new TerrainPainter(this.battle.terrain, undefined, scenery);
    this.terrainTex = this.textures.addCanvas(key, this.painter.canvas)!;
    // 地形と同じテクスチャで、崩れた断面や橋の下にも影を落とす。
    if (!powerSaveMaxOn()) this.add.image(1, 3, key).setOrigin(0, 0).setTint(0x090724).setAlpha(0.36).setDepth(9);
    this.add.image(0, 0, key).setOrigin(0, 0).setDepth(10);
    this.battle.terrain.dirty = null;
    this.applyGroundArt(theme);

    this.battle.tanks.forEach((t, i) => {
      const symbol = heroTypeIcon(this, t.defId, 0, 0, 12)?.setDepth(40);
      const view = new TankView(this, t, Math.min(2, t.team), !!this.battle.setup.ffa, symbol, this.battle.setup.units[t.id]?.bossStage);
      this.views.push(view);
      const insight = traineeOf(save, this.unitUids[i])?.insight;
      if (insight) insightEye(view.body, t.defId, insight.q, () => t.alive && view.atRest);
    });
    // 省電力「強」は、画質「低」と同じだけ演出の粒を減らす（DECISIONS 445）
    const richFx = settings.quality === 'high' && !powerSaveMaxOn();
    this.air = new StageAir(this, theme, richFx, powerSaveMaxOn());
    this.effects = new Effects(this, richFx ? 1100 : 450);
    this.baseIntensity = richFx ? 1 : 0.55;
    this.effects.intensity = this.baseIntensity;
    for (const key of [this.astralKey, 'banner_clash', 'banner_victory']) {
      if (this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.guide = this.add.graphics().setDepth(45);
    this.aimShade = this.add.rectangle(0, 0, 1, 1, 0x070c24).setDepth(16).setAlpha(0);

    const cam = this.cameras.main;
    // 群れ：大群が見えるように少し引いて始める（DECISIONS 338）
    if (this.battle.swarm) {
      this.zoomLevel = 1.5;
      this.userZoom = 1.5;
    }
    cam.setZoom(this.zoomLevel);
    // 右端は少し先まで見られるように
    const rightRoom = 420 / 0.8;
    // 下は地形の下端より少し先まで（狙うときキャラを画面の下寄りに映せるよう）
    cam.setBounds(-60, -260, this.battle.terrain.width + 120 + rightRoom, this.battle.terrain.height + 460);
    cam.setRoundPixels(true);
    const a = this.battle.active!;
    this.camPoint.set(a.x, a.y - 30);
    this.centerCamera();
    // 画面全体の発光（ブルーム）は重いので、省電力では切る（DECISIONS 321）
    if (settings.quality === 'high' && !powerSaveOn()) {
      try {
        Phaser.Actions.AddEffectBloom(cam, { threshold: 0.72, blurRadius: 2, blurSteps: 3, blurQuality: 1, blendAmount: 0.55 });
      } catch {
        /* ブルーム非対応環境では発光スプライトのみ */
      }
    }
    this.startedAt = this.time.now;
    this.endedAt = 0;
    // レア敵（DECISIONS 478）：出たことを大きく知らせ、ひと目でレアとわかるように光らせる
    // 体の写しを加算で重ねて脈打たせ（TankView.setRare）、足元に後光、まわりに十字のきらめき、頭上に「★レア」
    const rares = this.battle.tanks.filter((t) => t.mob && MOBS[t.mob.kind].rare);
    if (rares.length) {
      const lead = rares.find((t) => !t.dormant);
      if (lead) this.time.delayedCall(900, () => this.popup({ x: lead.x, y: lead.y - 70, text: `レア出現！ ${this.battle.defOf(lead).name}`, color: 0xffe060, big: true }));
      const tierColor = (t: TankState): number | 'rainbow' => {
        const tier = MOBS[t.mob!.kind].rare!.tier;
        return tier >= 3 ? 'rainbow' : tier === 2 ? 0x60e0ff : 0xffd84a;
      };
      const colorNow = (c: number | 'rainbow', k = 0) => (c === 'rainbow' ? Phaser.Display.Color.HSVToRGB((this.time.now / 2800 + k) % 1, 0.6, 1).color : c);
      const deco = rares.map((t) => {
        this.views[this.battle.tanks.indexOf(t)]?.setRare(tierColor(t));
        const tier = MOBS[t.mob!.kind].rare!.tier;
        const aura = this.add.image(t.x, t.y, FX_ATLAS, 'fx_glow').setDepth(19).setBlendMode(blend.glow);
        const tag = this.add
          .text(t.x, t.y, `${'★'.repeat(tier)}レア`, { fontFamily: '"DotGothic16", monospace', fontSize: '10px', color: '#ffffff' })
          .setOrigin(0.5, 1)
          .setDepth(41)
          .setResolution(4)
          .setStroke('#1a0e06', 3);
        return { t, aura, tag, color: tierColor(t) };
      });
      const follow = () => {
        const now = this.time.now / 1000;
        for (const d of deco) {
          const on = d.t.alive && !d.t.dormant;
          d.aura.setVisible(on);
          d.tag.setVisible(on);
          if (!on) continue;
          const h = this.battle.defOf(d.t).hitbox;
          const pulse = 0.5 + 0.5 * Math.sin(now * 3.2);
          d.aura.setPosition(d.t.x, d.t.y - h.h * 0.45).setScale((h.w * 2.1) / 64, (h.h * 1.9) / 64).setTint(colorNow(d.color)).setAlpha(0.35 + 0.25 * pulse);
          d.tag.setPosition(d.t.x, d.t.y - h.h - 16 - Math.sin(now * 3) * 2).setTint(colorNow(d.color, 0.3));
        }
      };
      this.events.on(Phaser.Scenes.Events.UPDATE, follow);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, follow));
      this.time.addEvent({
        delay: 90,
        loop: true,
        callback: () => {
          for (const d of deco) {
            const t = d.t;
            if (!t.alive || t.dormant) continue;
            const h = this.battle.defOf(t).hitbox;
            const c = colorNow(d.color, Math.random() * 0.3);
            // 体の上で瞬く十字の光
            this.effects.emit({ tex: 'fx_star', x: t.x + (Math.random() - 0.5) * h.w * 1.1, y: t.y - Math.random() * h.h * 1.1, life: 0.45, scale: [0.9 + Math.random() * 0.5, 0], alpha: [1, 0], color: [0xffffff, c], additive: true, depth: 31 });
            // ふわっと昇る光の粒
            if (Math.random() < 0.6) this.effects.emit({ tex: 'fx_glow', x: t.x + (Math.random() - 0.5) * h.w * 1.4, y: t.y - Math.random() * h.h * 0.5, vy: -30 - Math.random() * 30, life: 0.9, scale: [0.16, 0.02], alpha: [0.9, 0], color: [c, 0xffffff], additive: true, depth: 31 });
          }
        },
      });
    }
    this.propViews = new PropViews(this, () => this.effects, (x, y, text, color, big) => this.popup({ x, y, text, color, big }), (r, g, b) => this.cameras.main.flash(140, r, g, b, true));
    this.handleEvents(this.battle.drainEvents());
    this.scene.launch('Hud', { battle: this });
    this.scene.bringToTop('Hud');
    // 戦闘のBGM：ステージの雰囲気に合わせた曲（ボス戦は闘技場）
    // 対戦（ランク戦・昇格戦）も闘技場の曲（DECISIONS 468）
    audio.playBgm('battle', bgmForStage(stageId, (this.config.formation === 'boss' && this.config.mode !== 'practice') || !!this.config.arena || !!this.config.melee));
    // 勝利・敗北の短い曲は、終わった瞬間に鳴らしたいので先に読み込む
    audio.preloadBgm('win');
    audio.preloadBgm('lose');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.stageEffects) services.bg?.setStageWind?.(null);
      this.stageEffects = undefined;
      setDefeatGray(false);
      setBattleCalm(false);
      audio.moveHum(false);
      audio.charge(null);
      this.scene.stop('Hud');
    });
    (window as unknown as { __battleScene?: BattleScene }).__battleScene = this;
  }

  get isPlayerTurn(): boolean {
    const a = this.battle.active;
    if (this.battle.realtime) return !AUTO_PLAYER && !!a && a.alive && a.team === PLAYER_TEAM && this.battle.phase === 'live';
    return !!a && a.controller === 'human' && this.battle.phase === 'aiming' && !this.turretShow;
  }
  get realtime(): boolean {
    return this.battle.realtime;
  }
  /** セミリアルタイムの戦闘速度（1・2・3倍） */
  get atbSpeed(): number {
    const s = settings.atbSpeed ?? 1;
    return (ATB.SPEEDS as readonly number[]).includes(s) ? s : 1;
  }
  cycleAtbSpeed(): number {
    const list = ATB.SPEEDS as readonly number[];
    settings.atbSpeed = list[(list.indexOf(this.atbSpeed) + 1) % list.length];
    saveSettings();
    return settings.atbSpeed;
  }
  /** リアルタイム：AI */
  rtAi!: RealtimeAi;
  /** 段差・壁を自動で越える手助け（操作中のキャラ） */
  private traverse = new AutoTraverse();
  /** フックを撃てる所の印（タップで撃つ。自動では撃たない。DECISIONS 249） */
  private hookMarks: { spot: HookSpot; ring: Phaser.GameObjects.Arc; icon: Phaser.GameObjects.Image | Phaser.GameObjects.Text }[] = [];
  private hookScan = 0;
  /** フックの狙い待ち（次にフィールドを押した場所へ撃つ） */
  hookMode = false;
  /** 表示中のロープ */
  private ropes: { unitId: number; ax: number; ay: number; hit: boolean; until: number }[] = [];

  /** 味方の各キャラの個体 uid（編成の枠順。キャラごとの手動／オートを保存するため） */
  unitUids: (string | undefined)[] = [];
  /** 手番の途中でオート→手動にしたキャラ（その手番は AI が終えて、次の手番から手動） */
  private pendingManual = new Set<number>();
  /** そのキャラがオートか（次の手番から手動にする予定のキャラは手動として見せる） */
  isAuto(id: number): boolean {
    const t = this.battle.tanks[id];
    return !!t && t.controller === 'ai' && !this.pendingManual.has(id);
  }
  /** キャラごとの手動／オートを切り替える（DECISIONS 335）。保存もする */
  cmdToggleAuto(id: number) {
    const b = this.battle;
    const t = b.tanks[id];
    if (!t || t.team !== PLAYER_TEAM || b.realtime || AUTO_PLAYER || t.controller === 'dummy') return;
    const on = !this.isAuto(id);
    const acting = b.activeId === id && b.phase === 'aiming';
    if (on) {
      this.pendingManual.delete(id);
      if (t.controller !== 'ai') {
        t.controller = 'ai';
        // 自分の手番の途中なら、そこから AI が引き継ぐ
        if (acting) this.ai.begin(id);
      }
    } else if (acting && t.controller === 'ai') {
      this.pendingManual.add(id);
    } else {
      t.controller = 'human';
    }
    const uid = this.unitUids[b.tanks.filter((u) => u.team === PLAYER_TEAM).indexOf(t)];
    if (uid) {
      setAutoUnit(save, uid, on);
      persist();
    }
    this.events.emit('autoChanged', id, on, acting && !on);
  }

  /** リアルタイム：仲間に指示を出す（攻めろ・守れ・隠れろ・自由）（DECISIONS 216） */
  cmdOrder(id: number, order: AllyOrder) {
    const b = this.battle;
    const t = b.tanks[id];
    if (!b.realtime || b.phase !== 'live' || !t?.alive || t.team !== PLAYER_TEAM) return;
    this.rtAi.setOrder(id, order);
    this.events.emit('order', id, order);
  }

  /** リアルタイム：操作するキャラクターを替える（id 省略で次の仲間） */
  cmdFocus(id?: number) {
    const b = this.battle;
    if (!b.realtime || b.phase !== 'live') return;
    const allies = b.tanks.filter((t) => t.team === PLAYER_TEAM && t.alive);
    if (allies.length === 0) return;
    const cur = allies.findIndex((t) => t.id === b.activeId);
    const next = id !== undefined ? b.tanks[id] : allies[(cur + 1) % allies.length];
    if (!next || !next.alive || next.team !== PLAYER_TEAM || next.id === b.activeId) return;
    this.drawEnd(false);
    this.hookMode = false;
    this.jumpMode = false;
    const prev = b.active;
    if (prev?.alive) b.apply({ type: 'move', dir: 0 }, prev.id);
    audio.moveHum(false);
    this.rtAi.release(next.id);
    b.setFocus(next.id);
    this.manualPan = null;
    audio.turn(true);
    this.events.emit('focus', next.id);
  }

  /** ジャンプの狙い待ち（戦場の引きで向きと強さを決めて跳ぶ） */
  jumpMode = false;
  /** フック：ボタンで狙い待ちにし、右のパッドの向き（または画面で押した場所）へ撃つ */
  cmdHookMode() {
    if (!this.isPlayerTurn || !this.canHook) return;
    this.hookMode = !this.hookMode;
    if (this.hookMode) this.jumpMode = false;
  }
  cmdJumpMode() {
    if (!this.isPlayerTurn) return;
    this.jumpMode = !this.jumpMode;
    if (this.jumpMode) this.hookMode = false;
  }
  /** 戦場の引きで決めた向き（画面上の単位ベクトル）へフックを撃つ */
  cmdHookDir(ux: number, uy: number) {
    this.hookMode = false;
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a || !this.canHook) return;
    this.cmdMove(0);
    const oy = a.y - this.battle.defOf(a).hitbox.h * 0.6;
    const range = hookRange(this.battle.defOf(a));
    this.battle.apply({ type: 'hook', x: a.x + ux * range, y: oy + uy * range });
  }
  /** 戦場の引きで決めた向き（-1/0/1）と強さ（0〜100）で跳ぶ */
  cmdJumpAim(dir: -1 | 0 | 1, power: number) {
    this.jumpMode = false;
    if (!this.canJump) return;
    this.battle.apply({ type: 'jump', dir, power: Math.round(power) });
  }
  cmdHookAt(screenX: number, screenY: number) {
    this.hookMode = false;
    if (!this.isPlayerTurn) return;
    const p = this.cameras.main.getWorldPoint(screenX, screenY);
    this.cmdMove(0);
    this.battle.apply({ type: 'hook', x: p.x, y: p.y });
  }
  /** フックを撃てる所に印を出す（自分の番・地上・狙っていない間。少しおきに探し直す） */
  private updateHookMarks(dt: number) {
    const a = this.battle.active;
    const show = !!a && !AUTO_PLAYER && this.isPlayerTurn && !this.draw && !this.aiming && !this.hookMode && this.canHook && a.grounded;
    this.hookScan -= dt;
    if (!show) {
      if (this.hookMarks.length) this.setHookMarks([]);
      return;
    }
    if (this.hookScan <= 0) {
      this.hookScan = 0.15;
      this.setHookMarks(hookSpots(this.battle, a!.id));
    }
    const z = this.cameras.main.zoom;
    const k = 1 + Math.sin(this.time.now / 180) * 0.12;
    for (const m of this.hookMarks) {
      m.ring.setScale(k / z).setAlpha(0.55 + Math.sin(this.time.now / 180) * 0.25);
      m.icon.setScale((m.icon instanceof Phaser.GameObjects.Image ? 34 / m.icon.width : 1) / z);
    }
  }
  private setHookMarks(spots: HookSpot[]) {
    // 同じ所（近い点）なら作り直さない
    const same = spots.length === this.hookMarks.length && spots.every((s, i) => Math.hypot(s.ax - this.hookMarks[i].spot.ax, s.ay - this.hookMarks[i].spot.ay) < 6);
    if (same) {
      spots.forEach((s, i) => (this.hookMarks[i].spot = s));
      return;
    }
    for (const m of this.hookMarks) {
      m.ring.destroy();
      m.icon.destroy();
    }
    this.hookMarks = spots.map((spot) => {
      const ring = this.add.circle(spot.ax, spot.ay, 24, 0x1a1028, 0.55).setStrokeStyle(3, 0xffd870, 1).setDepth(60);
      const key = actionIcon('hook');
      const icon = key && this.textures.exists(key) ? this.add.image(spot.ax, spot.ay, key).setDepth(61) : textJP(this, spot.ax, spot.ay, '⚓', 26, 0xffd870).setOrigin(0.5).setDepth(61);
      ring.setName('hook-mark');
      return { spot, ring, icon };
    });
  }
  /** フックの印をタップした：そこへ撃つ。戻り値：印に当たったか */
  private hookMarkHit(screenX: number, screenY: number) {
    if (!this.hookMarks.length || !this.canHook) return undefined;
    const p = this.cameras.main.getWorldPoint(screenX, screenY);
    const r = 34 / this.cameras.main.zoom + 6;
    return this.hookMarks.find((h) => Math.hypot(p.x - h.spot.ax, p.y - h.spot.ay) <= r);
  }
  /** 画面のこの点にフックの印があるか（撃たない） */
  hookMarkAt(screenX: number, screenY: number): boolean {
    return !!this.hookMarkHit(screenX, screenY);
  }
  tapHookMark(screenX: number, screenY: number): boolean {
    const m = this.hookMarkHit(screenX, screenY);
    if (!m) return false;
    this.cmdMove(0);
    const ok = this.battle.apply({ type: 'hook', x: m.spot.x, y: m.spot.y });
    this.setHookMarks([]);
    this.hookScan = 0.5;
    return ok;
  }
  /** いま出ているフックの印（テスト・確かめ用） */
  get hookMarkSpots(): HookSpot[] {
    return this.hookMarks.map((m) => m.spot);
  }
  get canHook(): boolean {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn || a.hook || this.battle.defOf(a).flying) return false;
    if (this.battle.realtime) return (a.hookCd ?? 0) <= 0;
    return this.battle.moveLeft(a) >= hookTurnCost(this.battle.defOf(a));
  }

  // ---------- 入力（HUD/キーボードから） ----------
  cmdAngle(delta: number) {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    this.battle.apply({ type: 'aim', angle: a.angle + delta });
  }
  cmdPower(delta: number) {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    this.battle.apply({ type: 'power', power: a.power + delta });
  }
  cmdSetPower(p: number) {
    if (!this.isPlayerTurn) return;
    this.battle.apply({ type: 'power', power: p });
  }
  /** パッド・キーで押している向き（フックで歩きが止まっても、押したままなら着いた後にまた歩く） */
  private heldDir: -1 | 0 | 1 = 0;
  cmdMove(dir: -1 | 0 | 1) {
    this.heldDir = dir;
    if (!this.isPlayerTurn && dir !== 0) return;
    if (this.battle.realtime ? (this.battle.active?.moveDir ?? 0) === dir : this.battle.moveInput === dir) return;
    if (this.battle.apply({ type: 'move', dir })) {
      audio.moveHum(dir !== 0);
      if (dir !== 0) this.manualPan = null;
    }
  }
  /** ジャンプできる状態か（地上・移動力が残っている） */
  get canJump(): boolean {
    const a = this.battle.active;
    if (this.battle.realtime) return !!a && this.isPlayerTurn && a.grounded && !a.hook && !this.battle.defOf(a).flying;
    return !!a && this.isPlayerTurn && a.grounded && this.battle.moveLeft(a) >= JUMP_COST_PX;
  }
  /** ジャンプ（移動ボタンを押したままなら、その方向へ跳ぶ） */
  cmdJump() {
    if (!this.canJump) return;
    this.battle.apply({ type: 'jump' });
  }
  cmdFlip() {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    this.battle.apply({ type: 'face', facing: a.facing === 1 ? -1 : 1 });
  }
  cmdWeapon(i: number) {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    const id = this.battle.defOf(a).weapons[i];
    if (!id) return;
    if (id !== a.weaponId) this.powerRelease(false);
    const switching = id !== a.weaponId;
    const old = this.battle.weaponOf(a);
    const resetFocus = old.cast === 'bloom' || old.breath || old.cast === 'hail';
    if (!this.battle.apply({ type: 'weapon', weaponId: id }) || !switching) return;
    if (id === 'bloom') {
      const frame = this.specialFrame();
      this.setZoom(frame.zoom, false, true);
      this.focus = null;
      this.lookAt(frame.x, frame.y);
    } else if (this.battle.weaponOf(a).cast === 'hail') {
      const radius = this.battle.weaponOf(a).warhead.zone!.radius;
      this.setZoom(Math.min(this.userZoom, 255 / radius), false, true);
      this.focus = null;
      this.lookAt(a.x, a.y - 8);
    } else if (this.battle.weaponOf(a).breath) {
      this.frameTarget();
    } else if (resetFocus) {
      this.manualPan = null;
      this.setZoom(this.userZoom, false, true);
    }
  }

  /** 開花と夜空は敵味方の位置を保ったまま全体を映す。花火は合図の地点も入れる。 */
  private specialFrame(flare?: { x: number; y: number }) {
    const actors = this.battle.tanks.filter(t => t.alive && !t.dormant);
    const xs = actors.map(u => u.x), ys = actors.map(u => u.y - 32);
    if (flare) {
      xs.push(flare.x);
      ys.push(flare.y - 65);
    }
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const z = Math.min(this.userZoom, 1.6, 954 / (right - left + 88), 396 / (bottom - top + 90));
    return { x: (left + right) / 2, y: (top + bottom) / 2, zoom: Math.max(BattleScene.ZOOM_MIN, z) };
  }

  /**
   * 引っぱり照準（UI側の状態）。画面を後ろへ引っぱると、引いた向きの反対へ・引いた長さの強さで狙い、離すと放つ。
   * 角度・強さ・向きは通常のコマンド（aim / power / face）として記録されるので、リプレイ・AIと同じ扱いになる。
   */
  draw: { sx: number; sy: number; x: number; y: number; power: number; fullNotified: boolean } | null = null;
  get drawReady(): boolean {
    return (this.draw?.power ?? 0) > 0;
  }

  /** 引く前は前回の強さを表示しない。斬り抜けは距離固定。 */
  get shownPower(): number {
    if (this.aimBefore?.view && !this.drawReady) return 0;
    return this.iaiBodies ? POWER_MAX : this.battle.active?.power ?? 0;
  }

  /** 長押し成立時、視点を動かす前に一度だけ退避する。 */
  beginHeldAim() {
    const a = this.battle.active!;
    this.cmdMove(0);
    this.aimBefore = { unit: a.id, turn: this.battle.turn, angle: a.angle, power: a.power, facing: a.facing,
      view: { pan: this.manualPan, zoom: this.zoomLevel, focus: this.focus } };
    this.aiming = true;
    this.frameTarget();
  }

  /** 狙いの取り消し（中心へ戻す・発射側の指を先に離す・Esc・右クリック。ボタンは DECISIONS 647 でやめた）：放たずに、狙いを引く前に戻す */
  cancelAim() {
    if (this.aimBefore) this.drawEnd(false);
  }

  drawStart(x: number, y: number) {
    if (!this.isPlayerTurn || !this.battle.active?.grounded) return false;
    // 発射ボタンのある戦闘では、長押しが成立した時点で既に視点を合わせている。
    if (!this.fortressAim) this.frameTarget();
    this.cmdMove(0);
    const a = this.battle.active!;
    this.draw = { sx: x, sy: y, x, y, power: 0, fullNotified: false };
    // 長押しから別の指へ持ち替えても、取り消しの基準は構える前。
    this.aimBefore ??= { unit: a.id, turn: this.battle.turn, angle: a.angle, power: a.power, facing: a.facing };
    this.aiming = true;
    return true;
  }

  drawMove(x: number, y: number, aim?: { angle: number; facing: 1 | -1 } | null) {
    const d = this.draw;
    const a = this.battle.active;
    if (!d || !a || !this.isPlayerTurn) return;
    d.x = x;
    d.y = y;
    const vx = d.sx - x;
    const vy = d.sy - y;
    const previous = d.power;
    const power = drawPower(Math.hypot(vx, vy));
    d.power = power;
    if (!power) return;
    // 引きの感度を反映した照準があれば使う。null は指ぶれの範囲なので角度を保つ。
    const facing = aim === undefined ? (Math.abs(vx) < 3 ? a.facing : vx > 0 ? 1 : -1) : aim?.facing ?? a.facing;
    const angle = aim === undefined ? Math.round(Phaser.Math.Clamp((Math.atan2(-vy, Math.abs(vx)) * 180) / Math.PI, ANGLE_MIN, ANGLE_MAX) * 2) / 2 : aim?.angle ?? a.angle;
    if (facing !== a.facing) this.battle.apply({ type: 'face', facing });
    if (angle !== a.angle) this.battle.apply({ type: 'aim', angle });
    if (!this.iaiBodies && power !== previous) {
      // 最大付近で指がぶれても、弦を引き切った合図を繰り返さない。
      const mark = this.lastAim.get(a.id)?.power;
      if (power === POWER_MAX && !d.fullNotified) {
        d.fullNotified = true;
        haptic('light');
      } else if (mark !== POWER_MAX && crossedPower(previous, power, mark)) haptic('light');
      if (power !== a.power) this.battle.apply({ type: 'power', power });
      audio.charge(power);
    }
  }

  // ---------- セミリアルタイムの照準（DECISIONS 596・601） ----------
  /** 長押しの発射ボタンを使う戦闘。キーボードでは従来の時間式も使える。 */
  get fortressAim(): boolean {
    return this.battle.atb && !AUTO_PLAYER;
  }
  /** 全技が準備中のときも、移動と待機はできる。 */
  get waitingForSkills(): boolean {
    const a = this.battle.active;
    return !!a && !this.realtime && this.isPlayerTurn && this.battle.turnCdLeft(a, a.weaponId) > 0
      && this.battle.defOf(a).weapons.every(id => this.battle.turnCdLeft(a, id) > 0);
  }
  /** いまのわざが角度と強さで狙うものか（構え・斬撃・押すだけのわざは狙わない） */
  get aimable(): boolean {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn || this.battle.fieldLock(a, a.weaponId) || this.battle.turnCdLeft(a, a.weaponId) > 0) return false;
    const w = this.battle.weaponFor(a, a.weaponId);
    return !(w.guard || (w.melee && !w.iaiBodies) || w.instant || w.cast);
  }
  /** 前に放ったときの角度と強さ（キャラごと。弧とバーに印を出す） */
  readonly lastAim = new Map<number, { angle: number; power: number; facing: 1 | -1 }>();
  /** 斬り抜けは距離固定。引く向きだけを使う。 */
  get iaiBodies(): number | undefined {
    const a = this.battle.active;
    return a && this.battle.weaponFor(a, a.weaponId).iaiBodies;
  }
  /** 1回目のタップを別の手番・わざの確定に使わない。 */
  powerCharge: { t0: number; turn: number; unitId: number; weaponId: WeaponId } | null = null;
  private chargeMatches(a: TankState): boolean {
    const c = this.powerCharge;
    return !!c && c.turn === this.battle.turn && c.unitId === a.id && c.weaponId === a.weaponId;
  }
  /** POWER が 0 → 最大まで動く秒数（最大で止まらず戻ってくる）。1.3 → 1.8 秒（DECISIONS 515） */
  static readonly POWER_FILL_SEC = 1.8;
  /** POWER バーを押した：1回目で動き出し、2回目でその強さに止めて放つ（タイミングで止める） */
  powerTap() {
    if (this.powerCharge) this.powerRelease();
    else this.powerHold();
  }
  /** 戦場を指でなぞる：キャラから指の方へ向きと角度を合わせる */
  aimToward(wx: number, wy: number) {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn || !this.aimable) return;
    const geo = barrelGeometry(a);
    const dx = wx - a.x;
    const dy = geo.muzzleY - wy;
    if (Math.hypot(dx, dy) < 6) return;
    const facing: 1 | -1 = Math.abs(dx) < 3 ? a.facing : dx > 0 ? 1 : -1;
    const angle = Math.round(Phaser.Math.Clamp((Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI, ANGLE_MIN, ANGLE_MAX));
    if (facing !== a.facing) this.battle.apply({ type: 'face', facing });
    if (angle !== a.angle) this.battle.apply({ type: 'aim', angle });
    this.aiming = true;
  }
  /** 射撃を操作中だけ背景を落とす。演出用の濃さは入力や弾道に使わない。 */
  private aimShade!: Phaser.GameObjects.Rectangle;
  aimFocus = 0;
  get focusing(): boolean {
    return this.fortressAim && this.aimable && !this.hookAim && (this.aiming || !!this.powerCharge || this.aimFine !== null);
  }

  /** 精密目盛りの中心。通常の狙いでは null。 */
  aimFine: number | null = null;
  /** 角度をそのまま合わせる（微調整）。変わったら true */
  aimSet(angle: number): boolean {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn || !this.aimable) return false;
    const v = Phaser.Math.Clamp(angle, ANGLE_MIN, ANGLE_MAX);
    if (v === a.angle) return false;
    this.battle.apply({ type: 'aim', angle: v });
    return true;
  }
  /** 角度を少しずつ変える（弧の横の ▲▼・キー） */
  aimNudge(d: number) {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn) return;
    this.battle.apply({ type: 'aim', angle: Math.round(Phaser.Math.Clamp(a.angle + d, ANGLE_MIN, ANGLE_MAX)) });
  }
  /** POWER バーを押した：溜め始める */
  powerHold() {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn || !this.aimable || !a.grounded || this.powerCharge) return;
    this.cmdMove(0);
    this.frameTarget();
    this.powerCharge = { t0: this.time.now, turn: this.battle.turn, unitId: a.id, weaponId: a.weaponId };
    this.aiming = true;
    if (this.iaiBodies) {
      haptic('light');
      return;
    }
    this.battle.apply({ type: 'power', power: POWER_MIN });
  }
  /** 溜めている間の POWER（最大まで行ったら戻る） */
  private updatePowerCharge() {
    const c = this.powerCharge;
    const a = this.battle.active;
    if (!c) return;
    if (!a || !this.isPlayerTurn || !this.chargeMatches(a) || !a.grounded || this.hookMode || this.jumpMode) {
      this.powerRelease(false);
      return;
    }
    if (this.iaiBodies) return;
    const k = (this.time.now - c.t0) / 1000 / BattleScene.POWER_FILL_SEC;
    const tri = k % 2 < 1 ? k % 2 : 2 - (k % 2);
    const power = Math.round(POWER_MIN + (POWER_MAX - POWER_MIN) * tri);
    if (power !== a.power) {
      this.battle.apply({ type: 'power', power });
      audio.charge(power);
    }
  }
  /** 狙っている間の角度・強さの記録（離す直前のぶれを戻すため。DECISIONS 648） */
  private aimTrail: AimSample[] = [];
  private recordAimTrail(now: number) {
    const a = this.battle.active;
    if (!this.aiming || !a || !this.isPlayerTurn) {
      if (this.aimTrail.length) this.aimTrail = [];
      return;
    }
    const last = this.aimTrail[this.aimTrail.length - 1];
    if (!last || last.angle !== a.angle || last.power !== a.power || last.facing !== a.facing) {
      this.aimTrail.push({ t: now, angle: a.angle, power: a.power, facing: a.facing });
    }
    while (this.aimTrail.length > 1 && now - this.aimTrail[1].t > RELEASE_STEADY.keepMs) this.aimTrail.shift();
  }
  /** 引いた指を持ち上げる瞬間の小さなぶれを戻し、離す直前まで見ていた予測線どおりに放つ（DECISIONS 648） */
  private steadyRelease() {
    const a = this.battle.active;
    if (!a) return;
    const now = performance.now();
    const back = steadyReleaseAim(this.aimTrail, now, { angle: a.angle, power: a.power, facing: a.facing });
    this.aimTrail = [];
    if (!back) return;
    if (back.angle !== a.angle) this.battle.apply({ type: 'aim', angle: back.angle });
    if (back.power !== a.power) this.battle.apply({ type: 'power', power: back.power });
  }
  /** 今の角度・強さのまま放つ（精密狙いで指を離したとき。DECISIONS 507） */
  fireAimed() {
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn || !this.aimable || !a.grounded) return;
    if (this.powerCharge) return void this.powerRelease();
    this.aiming = false;
    this.lastAim.set(a.id, { angle: a.angle, power: a.power, facing: a.facing });
    this.applyAimAssist();
    this.cmdFire();
  }
  /** POWER バーを離した：放つ */
  powerRelease(fire = true) {
    if (!this.powerCharge) return;
    const a = this.battle.active;
    const ready = a && this.chargeMatches(a);
    this.powerCharge = null;
    this.aiming = false;
    audio.charge(null);
    if (!fire || !ready || !a?.grounded || !this.isPlayerTurn || this.hookMode || this.jumpMode) return;
    this.lastAim.set(a.id, { angle: a.angle, power: a.power, facing: a.facing });
    this.applyAimAssist();
    this.cmdFire();
  }
  private aimRadius(a: TankState) {
    return Math.max(58 / this.cameras.main.zoom, this.battle.defOf(a).hitbox.h * 0.9);
  }

  /** キャラのまわりに角度の範囲、今の角度と前に放った角度に印 */
  private drawAimArc(g: Phaser.GameObjects.Graphics, a: TankState) {
    const px = 1 / this.cameras.main.zoom;
    const geo = barrelGeometry(a);
    const cx = geo.pivotX;
    const cy = geo.pivotY;
    const r = this.aimRadius(a);
    const accent = this.aimFine !== null ? 0x8ff0ff : 0xffdf78;
    const power = this.shownPower / POWER_MAX;
    const f = a.facing;
    const pt = (deg: number, rr: number) => {
      const t = (deg * Math.PI) / 180;
      return { x: cx + Math.cos(t) * rr * f, y: cy - Math.sin(t) * rr };
    };
    if (this.focusing) {
      // 照準の背面で下から上へ満たす。発射方向には重ねない。
      const at = (k: number, rad = r) => pt(235 - 110 * k, rad);
      const arc = (k: number, width: number, color: number, alpha: number) => {
        if (k <= 0) return;
        const start = at(0);
        g.lineStyle(width * px, color, alpha).beginPath().moveTo(start.x, start.y);
        for (let i = 1; i <= 32; i++) {
          const p = at(k * i / 32);
          g.lineTo(p.x, p.y);
        }
        g.strokePath();
      };
      arc(1, 12, 0x080e22, 0.88);
      arc(1, 7, 0x54627a, 0.65);
      arc(power, 8, accent, 0.9);
      arc(power, 3, 0xffffff, 0.55);
      for (let i = 0; i <= 10; i++) {
        const a0 = at(i / 10, r - 7 * px);
        const a1 = at(i / 10, r - (i % 5 ? 10 : 14) * px);
        g.lineStyle(2 * px, 0xf5f2dc, 0.85).lineBetween(a0.x, a0.y, a1.x, a1.y);
      }
      const last = this.lastAim.get(a.id);
      if (last) {
        const k = last.power / POWER_MAX;
        const p = at(k, r + 13 * px);
        const q = at(k, r + 4 * px);
        g.lineStyle(3 * px, 0xffffff).lineBetween(p.x, p.y, q.x, q.y);
        g.fillStyle(0xffffff).fillCircle(p.x, p.y, 3 * px);
      }
      const head = at(power);
      g.fillStyle(accent, 0.25).fillCircle(head.x, head.y, 11 * px);
      g.fillStyle(0xffffff).fillCircle(head.x, head.y, 4 * px);
      const glow = (5 + power * 7 + Math.sin(this.time.now / 110)) * px;
      g.fillStyle(accent, 0.16 + power * 0.18).fillCircle(geo.muzzleX, geo.muzzleY, glow);
      g.fillStyle(0xffffff, 0.6 + power * 0.4).fillCircle(geo.muzzleX, geo.muzzleY, 2.5 * px);
    }
    // 弧（下 -45° 〜 真上 90°）：外側の太い帯
    const steps = 27;
    for (let i = 0; i < steps; i++) {
      const d0 = ANGLE_MIN + ((ANGLE_MAX - ANGLE_MIN) * i) / steps;
      const d1 = ANGLE_MIN + ((ANGLE_MAX - ANGLE_MIN) * (i + 1)) / steps;
      const p0 = pt(d0, r);
      const p1 = pt(d1, r);
      g.lineStyle(7 * px, 0x10141c, 0.45);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
      g.lineStyle(3.5 * px, d0 >= 0 ? accent : 0x9baac4, 0.82);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    // 15° ごとの刻み
    for (let d = ANGLE_MIN; d <= ANGLE_MAX; d += 15) {
      const p0 = pt(d, r - 4 * px * 2);
      const p1 = pt(d, r + 4 * px * 2);
      g.lineStyle((d === 0 || d === 45 ? 2.5 : 1.5) * px, 0xffffff, 0.7);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    // 前に放った角度（同じ向きのときだけ）
    const last = this.lastAim.get(a.id);
    if (last && last.facing === f) {
      const p0 = pt(last.angle, r - 6 * px * 2);
      const p1 = pt(last.angle, r + 8 * px * 2);
      g.lineStyle(3 * px, 0xffffff, 0.85);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    // 操作していない間も、弧の内側だけで角度を読めるようにする。
    if (!this.aiming && this.aimFine === null && !(this.config.mode === 'practice' && this.showPrediction)) {
      const from = pt(a.angle, r * 0.48), to = pt(a.angle, r);
      g.lineStyle(5 * px, 0x22142b, 0.8).lineBetween(from.x, from.y, to.x, to.y);
      g.lineStyle(2.5 * px, accent).lineBetween(from.x, from.y, to.x, to.y);
      g.fillStyle(0xfff9dd).fillCircle(to.x, to.y, 3.5 * px);
    }
    if (this.aimFine !== null) this.drawFineDial(g, a, pt, r, px, last && last.facing === f ? last.angle : null);
  }

  /**
   * 真っ直ぐな弾の届く距離（DECISIONS 503）：撃つ向きに沿って、届く所まで薄い実線と、届く所に横棒。
   * 地形や敵は見ない（当たるかどうかは今まで通り狙いの線と腕前で）。強さを上げると横棒が遠くへ動く。
   */
  private drawStraightRange(g: Phaser.GameObjects.Graphics, a: TankState, sw: WeaponDef, mx: number, my: number, px: number) {
    const range = straightRange(a.power);
    const v = launchVelocity(sw, a.angle, a.power, a.facing);
    const { ay } = accelerationOf(sw, 0, 1);
    let x = mx;
    let y = my;
    let vx = v.vx;
    let vy = v.vy;
    let d = 0;
    const dt = 1 / 240;
    const color = this.aimFine === null ? 0xffe08a : 0x8ff0ff;
    let step = 0;
    g.lineStyle(2 * px, color, 0.32).beginPath().moveTo(x, y);
    while (d < range) {
      vy += ay * dt;
      const nx = x + vx * dt;
      const ny = y + vy * dt;
      d += Math.hypot(nx - x, ny - y);
      x = nx;
      y = ny;
      if (++step % 8 === 0) g.lineTo(x, y);
    }
    g.lineTo(x, y).strokePath();
    // 届く所：向きに直角な横棒（金、暗い縁どり）
    const sp = Math.hypot(vx, vy) || 1;
    const nxu = -vy / sp;
    const nyu = vx / sp;
    const h = 9 * px * 2;
    g.lineStyle(6 * px, 0x1a0e08, 0.6);
    g.lineBetween(x - nxu * h, y - nyu * h, x + nxu * h, y + nyu * h);
    g.lineStyle(3 * px, color, 0.95);
    g.lineBetween(x - nxu * h, y - nyu * h, x + nxu * h, y + nyu * h);
  }

  /**
   * 微調整の目盛り（DECISIONS 502）：弧の外に、今の角度のまわり ±FINE_SPAN° を FINE_MAG 倍に広げた目盛り。
   * 1° ごとの刻み（5° ごとに長く）と、今の角度の水色の針。前に放った角度は白の刻み。指を少し動かすと針が大きく動いて見える。
   */
  private drawFineDial(g: Phaser.GameObjects.Graphics, a: TankState, pt: (deg: number, rr: number) => { x: number; y: number }, r: number, px: number, lastAngle: number | null) {
    const SPAN = 6;
    const MAG = 6;
    // 目盛りの中心：微調整に入った角度。針が端に寄ったら目盛りごとずらす
    let c = this.aimFine ?? a.angle;
    if (a.angle - c > SPAN - 1) c = a.angle - (SPAN - 1);
    if (c - a.angle > SPAN - 1) c = a.angle + (SPAN - 1);
    this.aimFine = c;
    const vis = (deg: number) => c + (deg - c) * MAG;
    const lo = Math.max(ANGLE_MIN, c - SPAN);
    const hi = Math.min(ANGLE_MAX, c + SPAN);
    const rv = r + 30 * px * 2;
    // 帯
    const steps = 24;
    for (let i = 0; i < steps; i++) {
      const p0 = pt(vis(lo + ((hi - lo) * i) / steps), rv);
      const p1 = pt(vis(lo + ((hi - lo) * (i + 1)) / steps), rv);
      g.lineStyle(9 * px * 2, 0x0a1824, 0.55);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    // 1° ごとの刻み（5° ごとに長く・太く）
    for (let d = Math.ceil(lo); d <= hi; d++) {
      const major = d % 5 === 0;
      const h = (major ? 7 : 4) * px * 2;
      const p0 = pt(vis(d), rv - h);
      const p1 = pt(vis(d), rv + h);
      g.lineStyle((major ? 2.5 : 1.5) * px, 0xd8f6ff, major ? 0.95 : 0.6);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    // 前に放った角度
    if (lastAngle !== null && lastAngle >= lo && lastAngle <= hi) {
      const p0 = pt(vis(lastAngle), rv - 8 * px * 2);
      const p1 = pt(vis(lastAngle), rv + 10 * px * 2);
      g.lineStyle(3 * px, 0xffffff, 0.9);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
    // 精密位置は目盛りを横切る水色の線。
    const nv = vis(a.angle);
    const outer = pt(nv, rv + 16 * px), inner = pt(nv, rv - 12 * px);
    g.lineStyle(7 * px, 0x0a1824).lineBetween(outer.x, outer.y, inner.x, inner.y);
    g.lineStyle(3 * px, 0x8ff0ff).lineBetween(outer.x, outer.y, inner.x, inner.y);
    g.fillStyle(0xd5ffff).fillCircle(outer.x, outer.y, 4 * px);
  }

  /** 引っぱり始める前の狙い（取り消したら元に戻す） */
  private aimBefore: {
    unit: number; turn: number; angle: number; power: number; facing: 1 | -1;
    view?: { pan: BattleScene['manualPan']; zoom: number; focus: BattleScene['focus'] };
  } | null = null;

  /** 指を離した：十分に引いていれば放つ。fire=false または短い引きなら取り消して、狙いを引く前に戻す */
  drawEnd(fire = true, silent = false) {
    if (!this.draw && !this.aimBefore) return;
    const ready = this.drawReady;
    this.draw = null;
    this.aiming = false;
    audio.charge(null);
    const before = this.aimBefore;
    this.aimBefore = null;
    if (fire && this.isPlayerTurn && ready) {
      if (this.fortressAim) {
        this.steadyRelease();
        this.fireAimed();
      } else {
        this.applyAimAssist();
        this.cmdFire();
      }
      return;
    }
    // 取り消し：向き・角度・強さを引っぱる前に戻す
    const a = this.battle.active;
    if (before && a && a.id === before.unit && this.battle.turn === before.turn && this.isPlayerTurn) {
      if (before.view) {
        this.manualPan = before.view.pan;
        this.focus = before.view.focus;
        this.setZoom(before.view.zoom, false, true);
      }
      if (a.facing !== before.facing) this.battle.apply({ type: 'face', facing: before.facing });
      if (a.angle !== before.angle) this.battle.apply({ type: 'aim', angle: before.angle });
      if (a.power !== before.power) this.battle.apply({ type: 'power', power: before.power });
    }
    if (!silent && (fire || before)) this.events.emit('aimCancel');
  }

  /**
   * 照準の自動補正（装備）：放つ直前、今の角度から ±aimAssistDeg の範囲で、敵に当たる角度
   * （無ければ着弾点が敵にいちばん近い角度）へ寄せる。補正は 'aim' コマンドとして記録されるのでリプレイできる。
   */
  applyAimAssist(): 'hit' | 'near' | 'none' {
    const b = this.battle;
    const a = b.active;
    if (!a) return 'none';
    const def = b.defOf(a);
    const deg = def.aimAssistDeg ?? 0;
    const w = this.battle.weaponFor(a, a.weaponId);
    if (deg <= 0 || w.melee || w.leap || w.guard || w.breath || w.cast || w.instant) return 'none';
    const foes = b.tanks.filter((t) => t.alive && t.team !== a.team);
    if (foes.length === 0) return 'none';
    const geo = barrelGeometry(a);
    // 角度ごとに試し撃ち（AIと同じ弾道計算）：敵へのダメージ（直撃・爆風）と、外れた時の着弾点と敵の距離
    const trial = (angle: number) => {
      let pid = 1;
      const p = spawnShot(w, geo.muzzleX, geo.muzzleY, angle, a.power, a.facing, a.id, def.windScale ?? 1, () => pid++);
      const r = simulateShot(b.env(), p, false);
      let dmg = 0;
      let dist = Infinity;
      for (const im of r.impacts) {
        for (const f of foes) {
          dmg += b.hitFor(a, f, im.x, im.y, im.tankId, im.warhead, w.id, { dir: im.dir, preview: true })?.damage ?? 0;
          dist = Math.min(dist, Math.hypot(im.x - f.x, im.y - (f.y - b.defOf(f).hitbox.h / 2)));
        }
      }
      return { dmg, dist };
    };
    const base = trial(a.angle);
    let best = { angle: a.angle, ...base };
    for (let k = 0.5; k <= deg + 1e-9; k += 0.5) {
      for (const ang of [a.angle - k, a.angle + k]) {
        if (ang < ANGLE_MIN || ang > ANGLE_MAX) continue;
        const t = trial(ang);
        // 当たるならダメージの大きい方、当たらないなら着弾点が敵に近い方（少しでも良い時だけ動かす）
        const better = t.dmg > best.dmg || (best.dmg === 0 && t.dmg === 0 && t.dist < best.dist - 4);
        if (better) best = { angle: ang, ...t };
      }
    }
    const bestAngle = best.angle;
    if (bestAngle !== a.angle) b.apply({ type: 'aim', angle: bestAngle });
    return best.dmg > 0 ? 'hit' : bestAngle !== a.angle ? 'near' : 'none';
  }

  /** 「放つ」ボタン・Spaceキー。行動ゲージ制では1回目で構え、2回目で放つ。 */
  firePress() {
    if (this.fortressAim) return void this.powerTap();
    this.cmdFire();
  }
  fireRelease() {
    // リアルタイムの構え（Space を押している間だけ構える）
    this.guardRelease();
  }
  /** リアルタイム：構えのボタンを押した（選んで、すぐ構える） */
  guardPress(i: number) {
    if (!this.isPlayerTurn) return;
    this.cmdWeapon(i);
    this.cmdFire();
  }
  /** リアルタイム：構えのボタン・Space を離した */
  guardRelease() {
    const a = this.battle.active;
    if (this.battle.realtime && a?.guardHold) this.battle.apply({ type: 'release' });
  }

  cmdFire() {
    if (!this.isPlayerTurn) return;
    audio.moveHum(false);
    this.battle.apply({ type: 'move', dir: 0 });
    const a = this.battle.active;
    // この手番のわざはもう使った（1手番に移動＋わざ1回。DECISIONS 427）
    if (a && !this.battle.realtime && this.battle.turnCdLeft(a, a.weaponId) === 0 && !this.battle.canAfford(a, a.weaponId)) {
      (this.scene.get('Hud') as unknown as { flash?: (t: string) => void }).flash?.('わざはこの手番に1回・待機で手番を終える');
      return;
    }
    if (this.shotPractice && a) return this.tryShot(a);
    this.battle.apply({ type: 'fire' });
  }
  cmdEndTurn() {
    if (this.shotPractice) return;
    if (this.battle.realtime) return this.cmdFocus();
    if (!this.isPlayerTurn) return;
    audio.moveHum(false);
    this.battle.apply({ type: 'move', dir: 0 });
    this.battle.apply({ type: 'endTurn' });
  }
  /** 照準ボタンでスライド中（照準ガイドを長く表示する） */
  aiming = false;
  toggleZoom() {
    this.setZoom(this.zoomLevel >= 1.5 ? 1 : 2);
  }
  /** 視点の拡大率（0.75〜3、0.25刻みのボタン・ピンチで細かく） */
  static readonly ZOOM_MIN = 0.75;
  static readonly ZOOM_MAX = 3;
  /** プレイヤーが選んだ拡大率（ボタン・ピンチ）。ターゲットに合わせた自動の拡大率は手番が替わると戻す */
  userZoom = 2;
  setZoom(z: number, instant = false, auto = false) {
    const nz = Phaser.Math.Clamp(Math.round(z * 100) / 100, BattleScene.ZOOM_MIN, BattleScene.ZOOM_MAX);
    if (!auto) this.userZoom = nz;
    if (Math.abs(nz - this.zoomLevel) < 0.001) return;
    this.zoomLevel = nz;
    if (this.cinematic) return; // 演出が終わるとこの拡大率へ戻る
    if (instant) this.cameras.main.setZoom(nz);
    else this.cameras.main.zoomTo(nz, 180, 'Sine.easeOut', true);
  }
  zoomBy(step: number) {
    this.setZoom(Math.round((this.zoomLevel + step) * 4) / 4);
  }
  /**
   * 着弾エフェクトの画像素材を再生する（素材が無ければ何もしない＝コード描画のエフェクトだけ）。
   * width は戦闘座標での絵の幅。地面から立ち上がるもの（土煙・氷・毒・聖なる光）は絵の下端を (x, y) に置く。
   */
  playFx(name: string, x: number, y: number, width: number, depth = 60) {
    const fx = effectSheet(name);
    if (!fx) return;
    const img = this.add.image(x, y, fx.key, 0).setOrigin(0.5, fx.def.anchorY).setDepth(depth);
    img.setScale(Math.max(18, width) / fx.def.contentWidth);
    if (Math.random() < 0.5) img.setFlipX(true);
    this.fxSprites.push({ img, t: 0, fps: fx.def.fps, frames: fx.def.frames });
  }

  /** 新しい光は同時に高画質で8枚・低負荷で4枚まで。弾と当たり判定は従来どおり。 */
  private astral(kind: AstralBurst, x: number, y: number, width: number, tint = 0xffffff, angle = 0) {
    if (this.astralLive >= (this.effects.intensity < 1 ? 4 : 8) || !this.textures.exists(this.astralKey)) return;
    const view = this.cameras.main.worldView, r = width / 2;
    if (x + r < view.left || x - r > view.right || y + r < view.top || y - r > view.bottom) return;
    const start = ASTRAL[kind];
    const img = this.add.image(x, y, this.astralKey, start).setName('astral-' + kind).setRotation(angle);
    img.setScale(width / img.width).setTint(tint).setDepth(kind === 'blast' ? 57 : 61);
    if (kind !== 'blast') img.setBlendMode(blend.glow);
    img.setAlpha(kind === 'wave' ? 0.78 : 0.94);
    const fps = kind === 'gate' ? 32 : kind === 'wings' ? 19 : kind === 'wave' ? 23 : 21;
    this.astralLive++;
    this.fxSprites.push({ img, t: 0, fps, frames: 12, start });
  }

  private updateFxSprites(dt: number) {
    for (let i = this.fxSprites.length - 1; i >= 0; i--) {
      const f = this.fxSprites[i];
      const previous = Math.floor(f.t * f.fps);
      f.t += dt;
      const n = Math.floor(f.t * f.fps);
      if (n >= f.frames) {
        if (f.start !== undefined) this.astralLive--;
        f.img.destroy();
        this.fxSprites.splice(i, 1);
      } else if (previous !== n) f.img.setFrame((f.start ?? 0) + n);
    }
  }

  /** わざ・使い手から、着弾エフェクトの種類を選ぶ */
  private fxFor(weaponId: WeaponId, ownerId: number): string {
    const owner = this.battle.tanks[ownerId];
    const proj = owner ? this.battle.defOf(owner).projectile : undefined;
    // 固有スキルの専用エフェクト（届いていなければ下の汎用のものになる）
    const unique: Partial<Record<WeaponId, string>> = {
      meteor: 'meteor', airstrike: 'meteor', powder_keg: 'keg', cannon: 'cannon', ricochet: 'spark', triple_shot: 'spark', dice_shot: 'dice',
      thunder: 'lightning', thunder_spear: 'lightning', moon_thunder: 'moon', frost_bolt: 'frost', gold_flask: 'gold', root_arrow: 'shadow_bind',
      sleep_pollen: 'sleep', night_fireworks: 'meteor', dragon_leap: 'crack', quake: 'crack', time_sand: 'time', sakura_bless: 'sakura',
      // 新しい仕組みのわざ（DECISIONS 134）
      wind_arrow: 'spark', vine_wall: 'spark', vine_bridge: 'spark', leaf_arrow: 'spark', vine_bind: 'spark', mod_scatter: 'spark', mod_homing: 'spark', duel_shot: 'slash', flame_wave: 'burn', dark_vortex: 'shadow_bind', swap_blade: 'slash', shadow_step: 'shadow_bind',
      gold_shield: 'gold', fire_field: 'burn', sakura_field: 'sakura', blizzard: 'frost', frozen_ground: 'frost', drill_shot: 'crack', abyss_call: 'shadow_bind', soul_chain: 'shadow_bind', wrath_burst: 'burn', crimson_slash: 'burn', life_drain: 'regen',
    };
    const u = unique[weaponId];
    if (u && effectSheet(u)) return u;
    if (weaponId === 'poison') return 'poison';
    if (weaponId === 'repair' || weaponId === 'rally') return 'holy';
    if (weaponId === 'terrain' || weaponId === 'quake') return 'dirt';
    if (weaponId === 'howitzer' || weaponId === 'airstrike') return 'fire';
    if (weaponId === 'thunder' || weaponId === 'meteor' || proj === 'orb') return 'magic';
    return 'fire';
  }

  /** 戦場の引きでフックを狙っている向き（画面上の単位ベクトル。狙っていなければ null） */
  hookAim: { ux: number; uy: number } | null = null;
  /** 敵をタップして指定したターゲット（無ければ null） */
  targetId: number | null = null;

  /** 画面をタップした場所に敵がいればターゲットにする（同じ敵をもう一度タップで解除）。戻り値：敵に当たったか */
  tapTarget(screenX: number, screenY: number): boolean {
    const b = this.battle;
    // 半リアルタイムでは敵の手番中もタップできるので、陣営は常にプレイヤー側で見る
    const myTeam = PLAYER_TEAM;
    const p = this.cameras.main.getWorldPoint(screenX, screenY);
    const pad = 14 / this.cameras.main.zoom + 6;
    const hit = b.tanks.find((t) => {
      if (!t.alive || t.team === myTeam) return false;
      const h = b.defOf(t).hitbox;
      return Math.abs(p.x - t.x) <= h.w / 2 + pad && p.y <= t.y + pad && p.y >= t.y - h.h - pad;
    });
    // 狙っている間（発射を押している・引いている・溜めている）はタップで説明を出さない（有輝さん「発射ボタンを押している時は無効」DECISIONS 657）
    const quiet = this.aiming || !!this.draw || !!this.powerCharge;
    if (!hit) {
      // 味方をタップ：かかっている効果の説明の札を出す。手動／オートの切り替えは札のボタンで確かめてから（DECISIONS 657。以前はタップですぐ切り替え：403）
      const ally = b.tanks.find((t) => {
        if (!t.alive || t.team !== myTeam) return false;
        const h = b.defOf(t).hitbox;
        return Math.abs(p.x - t.x) <= h.w / 2 + pad && p.y <= t.y + pad && p.y >= t.y - h.h - pad;
      });
      if (ally && !quiet) {
        this.events.emit('unitInfo', ally.id);
        audio.select();
      }
      return false;
    }
    this.targetId = this.targetId === hit.id ? null : hit.id;
    if (!quiet) this.events.emit('unitInfo', hit.id);
    audio.select();
    return true;
  }

  /**
   * 戦場の引きで狙い始めたとき：操作キャラとターゲットが両方見える
   * いちばん大きな拡大率（最大2倍）にして、その間を映す。ターゲットを指定していなければ、いちばん近い敵を映す。
   */
  frameTarget() {
    const b = this.battle;
    const a = b.active;
    if (!a) return;
    if (this.targetId !== null && !b.tanks[this.targetId]?.alive) this.targetId = null;
    const tg = this.targetId !== null ? b.tanks[this.targetId] : this.nearestFoe(a);
    if (!tg) return;
    // 上の帯・下のわざの札にかからない「見える所」に2体を収める。
    // 画面の横いっぱい（横長の画面では広がった分も）を使う。引きの輪は半透明なので、その下の敵も見える
    const ox = uiOffset(this).x;
    // 発射ボタンがあるときは右端のわざの列と下の行動順の内側に収める。
    const edge = ox - safeInsetX(this);
    const SAFE = this.fortressAim ? { x0: 80 - edge, x1: 1060 + edge, y0: 115, y1: 530 } :
      { ...BattleScene.AIM_SAFE, x0: BattleScene.AIM_SAFE.x0 - ox, x1: BattleScene.AIM_SAFE.x1 + ox };
    // 放射は技を選んだ時点で、敵の方へ最大まで伸ばした扇を収める。
    const spec = b.weaponOf(a).breath;
    if (spec) {
      const angle = Math.atan2(tg.y - a.y, tg.x - a.x);
      const dx = Math.cos(angle), dy = Math.sin(angle), r = spec.maxRange;
      const h = r * Math.sin(spec.halfDeg * Math.PI / 180);
      const width = (r + 70) * Math.abs(dx) + 2 * h * Math.abs(dy);
      const height = (r + 70) * Math.abs(dy) + 2 * h * Math.abs(dx);
      const zoom = Math.min(this.userZoom, Math.max(.98, Math.min(932 / width, 430 / height)));
      this.setZoom(zoom, false, true);
      this.focus = null;
      this.lookAt(a.x + dx * r * .46, a.y - 18 + dy * r * .59);
      return;
    }
    // 2体が入る最低限の範囲（左右は体の幅＋少し、上は頭の上の HP の帯まで、下は足もと）。余白を取りすぎると引きすぎる
    const minX = Math.min(a.x, tg.x) - 28;
    const maxX = Math.max(a.x, tg.x) + 28;
    const minY = Math.min(a.y, tg.y) - 62;
    const maxY = Math.max(a.y, tg.y) + 12;
    const fit = Math.min((SAFE.x1 - SAFE.x0) / (maxX - minX), (SAFE.y1 - SAFE.y0) / (maxY - minY), this.userZoom);
    // 近ければ寄りすぎず（プレイヤーの拡大率まで）、遠ければ 0.8 倍まで引く
    const z = Math.max(Math.min(0.8, this.userZoom), fit);
    this.setZoom(z, false, true);
    // 手番の初めの「注目」より優先して映す
    this.focus = null;
    const fits = fit >= z - 1e-6;
    const dir = tg.x >= a.x ? 1 : -1;
    // 入るなら2体の間を見える所の真ん中へ。入りきらない時は自分を見える所の端（敵と反対側）に置いて敵の方を広く
    const sx = fits ? (SAFE.x0 + SAFE.x1) / 2 : dir > 0 ? SAFE.x0 + 70 : SAFE.x1 - 70;
    const wx = fits ? (minX + maxX) / 2 : a.x;
    // 縦は、キャラをなるべく下寄りに（足もとを見える所の下端へ。弾の山なりを描く空を広く）。入りきらない時は真ん中
    const fitsY = (maxY - minY) * z <= SAFE.y1 - SAFE.y0;
    const wy = fitsY ? maxY + (360 - SAFE.y1) / z : (minY + maxY) / 2 + (360 - (SAFE.y0 + SAFE.y1) / 2) / z;
    // centerCamera は上下の帯の差の分だけ中心をずらすので、その分を引いておく
    this.lookAt(wx + (640 - sx) / z, wy - (HUD_BOTTOM - HUD_TOP) / 2 / z);
  }
  /** 狙うときに2体を映す画面の範囲（上の帯・下の札を避ける。1280×720 の枠での位置） */
  static readonly AIM_SAFE = { x0: 40, x1: 1240, y0: 100, y1: 575 };

  /** いちばん近い（見えている）敵 */
  private nearestFoe(a: TankState): TankState | null {
    let best: TankState | null = null;
    let bd = Infinity;
    for (const t of this.battle.tanks) {
      if (!t.alive || t.team === a.team || (t.hidden ?? 0) > 0) continue;
      const d = Math.hypot(t.x - a.x, t.y - a.y);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  // ---------- 前回の軌道と着弾点（狙いの手がかり） ----------
  private finishAt = -Infinity;
  private pass: { owner: number; proj: number; gap: number; target?: TankState; ended: boolean } | null = null;

  /** 着弾後に同じ射撃のダメージが出た場合は、外れの案内を出さない。 */
  private checkPass(id: number, from: { x: number; y: number }, to: { x: number; y: number }) {
    const pass = this.pass;
    if (!pass || pass.proj !== id) return;
    for (const t of this.battle.tanks) {
      if (!t.alive || t.dormant || t.team === PLAYER_TEAM || t.mob) continue;
      const gap = passGap(from, to, t, this.battle.defOf(t).hitbox.h);
      if (gap === null || Math.abs(gap) >= Math.abs(pass.gap)) continue;
      pass.gap = gap;
      pass.target = t;
      if (gap > 0 && gap <= 10) audio.nearMiss();
    }
  }

  private showPass() {
    const pass = this.pass;
    if (!pass?.ended || this.battle.projectiles.some((p) => p.ownerId === pass.owner)) return;
    this.pass = null;
    const t = pass.target;
    if (this.config.mode !== 'practice' || !t?.alive || this.battle.phase === 'over') return;
    const dist = Math.max(1, Math.round(Math.abs(pass.gap)));
    const text = (pass.gap > 0 ? '上に' : '下に') + dist;
    this.popup({ x: t.x, y: t.y - this.battle.defOf(t).hitbox.h - 16, text, color: 0xffe3a1 });
  }

  /** ユニットごとの前回の射撃：実際に飛んだ道と着弾点 */
  private lastShots = new Map<number, { projId: number; path: { x: number; y: number }[]; impact: { x: number; y: number } | null; weaponId: WeaponId }>();
  /** 撃った直後：その一番目の弾を記録し始める（人が操作するユニットだけ） */
  private recordShot(unitId: number, weaponId: WeaponId) {
    const t = this.battle.tanks[unitId];
    if (t.controller !== 'human' || t.team !== PLAYER_TEAM) return;
    const mine = this.battle.projectiles.filter((p) => p.ownerId === unitId && p.generation === 0);
    if (mine.length === 0) return;
    const p = mine.reduce((x, y) => (x.id < y.id ? x : y));
    this.pass = { owner: unitId, proj: p.id, gap: Infinity, ended: false };
    this.lastShots.set(unitId, { projId: p.id, path: [{ x: t.x, y: t.y - 14 }, { x: p.x, y: p.y }], impact: null, weaponId });
  }
  /** 毎フレーム：記録中の弾の位置を足していく（6px ごと） */
  private trackShots() {
    for (const rec of this.lastShots.values()) {
      if (rec.impact) continue;
      const p = this.battle.projectiles.find((q) => q.id === rec.projId);
      if (!p) continue;
      const last = rec.path[rec.path.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) >= 6) {
        this.checkPass(rec.projId, last, p);
        rec.path.push({ x: p.x, y: p.y });
      }
    }
    this.showPass();
  }
  /** 弾が着いた・消えた所 */
  private endShot(projId: number, x: number, y: number) {
    for (const rec of this.lastShots.values()) {
      if (rec.projId !== projId || rec.impact) continue;
      this.checkPass(projId, rec.path[rec.path.length - 1], { x, y });
      if (this.pass?.proj === projId) this.pass.ended = true;
      rec.path.push({ x, y });
      rec.impact = { x, y };
    }
  }
  /** 狙っている間：前回の軌道をうっすらと、着弾点に小さな×と輪 */
  private drawLastShot(g: Phaser.GameObjects.Graphics, a: TankState) {
    const rec = this.lastShots.get(a.id);
    if (!rec || rec.path.length < 2) return;
    const px = 1 / this.cameras.main.zoom;
    const col = 0xc4daff;
    // 前回の射撃は細く薄く残す。
    g.lineStyle(1.6 * px, col, 0.46).beginPath().moveTo(rec.path[0].x, rec.path[0].y);
    for (let i = 1; i < rec.path.length; i++) g.lineTo(rec.path[i].x, rec.path[i].y);
    g.strokePath();
    const im = rec.impact ?? rec.path[rec.path.length - 1];
    const k = 6 * px * 1.6;
    g.fillStyle(0x0b1633, 0.52).fillCircle(im.x, im.y, k * 1.8);
    g.lineStyle(2.6 * px, col, 0.92);
    g.lineBetween(im.x - k, im.y - k, im.x + k, im.y + k);
    g.lineBetween(im.x - k, im.y + k, im.x + k, im.y - k);
    g.lineStyle(1.4 * px, col, 0.35);
    g.strokeCircle(im.x, im.y, k * 1.8);
  }

  // ---------- 残る場（火の海・桜の結界・吹雪） ----------
  private zoneViews = new Map<number, { g: Phaser.GameObjects.Graphics; timer: Phaser.Time.TimerEvent; label: Phaser.GameObjects.Text; art: Phaser.GameObjects.Image[]; at: { x: number }; x0: number }>();
  /** 押すだけの固有スキルの場の見た目（月夜の暗幕・雷雲・聖域のドーム） */
  private fieldViews = new Map<number, Phaser.GameObjects.GameObject[]>();
  /** 雷雲の浮かぶ高さ（雷はここから落ちる） */
  private stormCloudY = 30;
  /** 雷雲を呼んだ時刻（呼んだ直後の雷は、固有スキルの帯が消えてから見せる） */
  private stormPlacedAt = -1e9;
  private air!: StageAir;
  private stageTheme: import('../data/stages').BackgroundThemeId = 'skyRuins';
  private addZoneView(id: number, kind: ZoneKind, x: number, y: number, r: number) {
    const color = kind === 'fire' ? 0xff6020 : kind === 'heal' ? 0xffa0d0 : kind === 'ice' ? 0xd8f6ff : kind === 'miasma' ? 0x90d050 : kind === 'magnet' ? 0xff5070 : 0xa0e8ff;
    const at = { x };
    // 地面の光はキャラ（深さ20）の下に。絵は上に重ねるが半分以上透かして、中のキャラが見えるように（DECISIONS 353）
    const g = this.add.graphics().setDepth(17).setBlendMode(blend.glow);
    const A = (v: number) => v * ZONE_ART_ALPHA;
    const look = zoneArtLook(this, kind);
    // 地面に広がる光の楕円（脈打つ）。絵があるときは塗りをやめ、場の広さが分かる細い輪だけ残す（DECISIONS 475）
    const draw = (k: number) => {
      g.clear();
      if (!look) {
        g.fillStyle(color, 0.24 + 0.1 * k);
        g.fillEllipse(x, y + 2, r * 2, r * 0.7);
      }
      g.lineStyle(look ? 2 : 3, color, look ? 0.35 + 0.2 * k : 0.6 + 0.3 * k);
      g.strokeEllipse(x, y + 2, r * 2, r * 0.7);
    };
    draw(0);
    // 場の絵（DECISIONS 303・475）：吹雪の渦・燃える地面・桜のドーム・凍る大地・瘴気の雲。明るさを透けにした絵を重ね、2枚（片方は左右反転）を交互に明滅させて動かす
    const art: Phaser.GameObjects.Image[] = [];
    if (look) {
      g.setAlpha(0.45);
      const w = r * look.widthMul;
      for (let i = 0; i < 2; i++) {
        const im = this.add.image(x, y + r * 0.12, look.key).setOrigin(0.5, look.originY).setDepth(17).setAlpha(0).setFlipX(i === 1);
        const sc = w / im.width;
        im.setScale(sc * 0.6);
        art.push(im);
        // 出るとき：広がりながら現れる
        this.tweens.add({ targets: im, scale: sc, alpha: A(i === 0 ? 0.9 : 0.5), duration: 420, ease: 'Back.out' });
        if (look.motion === 'swirl') {
          // 渦が回って見えるよう、左右反転した2枚を入れ替えながら横に揺らす
          this.tweens.add({ targets: im, alpha: { from: A(i === 0 ? 0.9 : 0.35), to: A(i === 0 ? 0.35 : 0.9) }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
          this.tweens.add({ targets: im, scaleX: { from: sc, to: sc * 0.92 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
        } else if (look.motion === 'flicker') {
          // 炎がゆらめく：縦に伸び縮みしながら速く明滅
          this.tweens.add({ targets: im, scaleY: { from: sc, to: sc * (i === 0 ? 1.12 : 0.9) }, alpha: { from: A(i === 0 ? 0.9 : 0.5), to: A(i === 0 ? 0.6 : 0.85) }, duration: 260 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
        } else if (look.motion === 'shimmer') {
          // 凍る大地：ほとんど動かず、氷の照り返しがゆっくり入れ替わる
          this.tweens.add({ targets: im, alpha: { from: A(i === 0 ? 0.9 : 0.25), to: A(i === 0 ? 0.6 : 0.6) }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
        } else if (look.motion === 'drift') {
          // 瘴気の雲：左右反転した2枚が別々の速さで横に伸び縮みし（渦巻くように見える）、ふくらんだりしぼんだりする。
          // 横の位置は風で流れるとき（moveZoneView）に動かすので、ここでは触らない
          this.tweens.add({ targets: im, scaleX: { from: sc * (i === 0 ? 1 : 1.06), to: sc * (i === 0 ? 1.06 : 0.97) }, duration: 2200 + i * 500, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
          this.tweens.add({ targets: im, scaleY: { from: sc, to: sc * 1.07 }, alpha: { from: A(i === 0 ? 0.9 : 0.4), to: A(i === 0 ? 0.55 : 0.8) }, duration: 1500 + i * 400, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
        } else {
          // 結界：ゆっくり脈打つ
          this.tweens.add({ targets: im, alpha: { from: A(i === 0 ? 0.85 : 0.3), to: A(i === 0 ? 0.55 : 0.6) }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 420 });
        }
      }
    }
    // 舞う粒の絵（届いていれば。無ければ光る点に色を付ける）
    const pa = particleArt(this, ZONE_PARTICLE[kind]);
    const tex = (o: { scale: [number, number]; color: [number, number] }) =>
      pa ? { tex: 'fx_shell', atlas: pa.atlas, frame: pa.frame, scale: [o.scale[0] * pa.scale, o.scale[1] * pa.scale] as [number, number], color: 0xffffff, rotV: (Math.random() - 0.5) * 3 } : { tex: 'fx_shell', scale: o.scale, color: o.color };
    let ph = 0;
    // 火の粉・花びら・雪が舞い続ける
    const timer = this.time.addEvent({
      delay: 90,
      loop: true,
      callback: () => {
        ph += 0.15;
        draw((Math.sin(ph) + 1) / 2);
        const rx = at.x + (Math.random() - 0.5) * r * 1.8;
        if (kind === 'fire') this.effects.emit({ ...tex({ scale: [0.7, 0.1], color: [0xffe080, 0xff4010] }), x: rx, y: y - 2, vx: (Math.random() - 0.5) * 10, vy: -40 - Math.random() * 40, life: 0.8, alpha: [0.6, 0], additive: true, depth: 31 });
        else if (kind === 'heal') this.effects.emit({ ...tex({ scale: [0.6, 0.2], color: [0xffffff, 0xff80b0] }), x: rx, y: y - 4, vx: (Math.random() - 0.5) * 16, vy: -22 - Math.random() * 20, life: 1.3, alpha: [0.6, 0], additive: true, depth: 31 });
        else if (kind === 'miasma') this.effects.emit({ ...tex({ scale: [0.9, 1.6], color: [0xb0f070, 0x507020] }), x: rx, y: y - 10 - Math.random() * r * 0.6, vx: (Math.random() - 0.5) * 12, vy: -8 - Math.random() * 8, life: 1.4, alpha: [0.45, 0], additive: false, depth: 31 });
        else if (kind === 'magnet') {
          // 大磁石：外から中心へ吸い込まれる粒（赤と青）
          const ang = Math.random() * Math.PI * 2;
          const sx = at.x + Math.cos(ang) * r;
          const sy = y - 8 + Math.sin(ang) * r * 0.35;
          this.effects.emit({ ...tex({ scale: [0.6, 0.2], color: Math.random() < 0.5 ? [0xffffff, 0xff5070] : [0xffffff, 0x5080ff] }), x: sx, y: sy, vx: (at.x - sx) * 1.4, vy: (y - 8 - sy) * 1.4, life: 0.7, alpha: [0.8, 0], additive: true, depth: 31 });
        } else if (kind === 'ice') this.effects.emit({ ...tex({ scale: [0.5, 0.1], color: [0xffffff, 0xb0ecff] }), x: rx, y: y - 2, vx: 0, vy: -10 - Math.random() * 10, life: 0.7, alpha: [0.8, 0], additive: true, depth: 31 });
        else this.effects.emit({ ...tex({ scale: [0.5, 0.3], color: [0xffffff, 0xa0e0ff] }), x: rx, y: y - 60 - Math.random() * 30, vx: 30 + Math.random() * 20, vy: 50 + Math.random() * 30, life: 1.1, alpha: [0.6, 0], additive: true, depth: 31 });
      },
    });
    const name = kind === 'fire' ? '火の海' : kind === 'heal' ? '結界' : kind === 'ice' ? '凍る大地' : kind === 'miasma' ? '瘴気の雲' : kind === 'magnet' ? '大磁石' : '吹雪';
    const label = this.add.text(x, y + r * 0.35 + 3, name, { fontFamily: FONT_JP, fontSize: '10px', color: css(color) }).setOrigin(0.5, 0).setResolution(4).setStroke('#120a10', 3).setDepth(17.2).setAlpha(0.85);
    const prev = this.zoneViews.get(id);
    if (prev) {
      prev.timer.remove();
      for (const o of [prev.g, prev.label, ...prev.art]) o.destroy();
    }
    this.zoneViews.set(id, { g, timer, label, art, at, x0: x });
  }
  /** 風に流れる場（瘴気の雲。DECISIONS 372）：見た目ごと横へずらす */
  private moveZoneView(id: number, x: number) {
    const v = this.zoneViews.get(id);
    if (!v) return;
    const dx = x - v.at.x;
    v.at.x = x;
    this.tweens.add({ targets: v.g, x: x - v.x0, duration: 400, ease: 'Sine.inOut' });
    this.tweens.add({ targets: [v.label, ...v.art], x: `+=${dx}`, duration: 400, ease: 'Sine.inOut' });
  }
  /** 一瞬だけ出る技の絵（闇の渦：回りながら縮む・黄金の盾：広がって消える）。DECISIONS 303 */
  private flashArt(key: string, x: number, y: number, w: number, kind: 'vortex' | 'shield') {
    if (!this.textures.exists(key)) return;
    const im = this.add.image(x, y, key).setDepth(29).setAlpha(0);
    const sc = w / im.width;
    if (kind === 'vortex') {
      im.setScale(sc * 1.3);
      this.tweens.add({ targets: im, alpha: 1, duration: 150 });
      this.tweens.add({ targets: im, angle: -540, scale: sc * 0.35, duration: 1100, ease: 'Cubic.in' });
      this.tweens.add({ targets: im, alpha: 0, delay: 850, duration: 250, onComplete: () => im.destroy() });
    } else {
      im.setOrigin(0.5, 0.92).setScale(sc * 0.5);
      this.tweens.add({ targets: im, alpha: 1, scale: sc, duration: 380, ease: 'Back.out' });
      this.tweens.add({ targets: im, alpha: 0, delay: 1000, duration: 500, onComplete: () => im.destroy() });
    }
  }
  // ---------- 星門（アストレア。DECISIONS 380） ----------
  private gateViews = new Map<number, { g: Phaser.GameObjects.Graphics; timer: Phaser.Time.TimerEvent; labels: Phaser.GameObjects.Text[]; ends: { x: number; y: number }[]; art: Phaser.GameObjects.Image[] }>();
  /** 門を描く：回る星の輪（1つ目だけのときは薄く）。組になったら2つの門を点線で結ぶ */
  private drawGate(id: number, ax: number, ay: number, bx?: number, by?: number) {
    this.removeGateView(id, true);
    const R = GATE.radius;
    const g = this.add.graphics().setDepth(27).setBlendMode(blend.glow);
    const ends = [{ x: ax, y: ay }, ...(bx !== undefined && by !== undefined ? [{ x: bx, y: by }] : [])];
    const linked = ends.length === 2;
    // 星門の絵（届いていれば。DECISIONS 475）：入口は星門の絵、出口は出口の絵（無ければ入口の絵を金色に染める）。縦長の楕円の大きさに合わせる
    const art: Phaser.GameObjects.Image[] = [];
    if (hasFieldArt(this, 'gate')) {
      for (const [i, e] of ends.entries()) {
        const exitArt = i === 1 && hasFieldArt(this, 'gate_exit');
        const im = this.add.image(e.x, e.y, fieldArtKey(exitArt ? 'gate_exit' : 'gate')).setDepth(27).setBlendMode(blend.glow).setAlpha(0);
        if (i === 1 && !exitArt) im.setTint(0xffe7a0);
        const sc = (R * 2.6) / im.height;
        im.setScale(sc * 0.5);
        const al = linked ? 0.95 : 0.55;
        this.tweens.add({ targets: im, scale: sc, alpha: al, duration: 380, ease: 'Back.out' });
        // 門がゆっくり息づく（ふくらみと明るさ）
        this.tweens.add({ targets: im, scaleX: { from: sc, to: sc * 1.05 }, alpha: { from: al, to: al * 0.7 }, duration: 1100 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 380 });
        art.push(im);
      }
    }
    let ph = 0;
    const draw = () => {
      g.clear();
      if (linked) {
        // 2つの門を結ぶ星の点線（どこへつながるか分かるように）
        const [a, b] = ends;
        const n = Math.max(4, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 22));
        for (let i = 1; i < n; i++) {
          const k = (i + (ph * 2) % 1) / n;
          g.fillStyle(0xd8c8ff, 0.18);
          g.fillCircle(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 1.6);
        }
      }
      if (art.length) return;
      for (const [i, e] of ends.entries()) {
        const al = linked ? 1 : 0.55;
        g.fillStyle(0x5a3cc8, 0.28 * al);
        g.fillEllipse(e.x, e.y, R * 1.6, R * 2.2);
        g.lineStyle(3, i === 0 ? 0xb8a0ff : 0xffe7a0, 0.85 * al);
        g.strokeEllipse(e.x, e.y, R * 1.6 + Math.sin(ph * 3 + i) * 2, R * 2.2 + Math.cos(ph * 3 + i) * 2);
        // 輪を回る星
        for (let k = 0; k < 5; k++) {
          const a = ph * (i === 0 ? 2 : -2) + (k * Math.PI * 2) / 5;
          g.fillStyle(0xffffff, 0.85 * al);
          g.fillCircle(e.x + Math.cos(a) * R * 0.8, e.y + Math.sin(a) * R * 1.1, 1.8);
        }
      }
    };
    draw();
    // 門のまわりに舞う星（描いた粒があればその星）
    const star = particleArt(this, 'star');
    const timer = this.time.addEvent({
      delay: 60, loop: true, callback: () => {
        ph += 0.06;
        draw();
        const e = ends[Math.floor(Math.random() * ends.length)];
        const look = star ? { atlas: star.atlas, frame: star.frame, scale: [0.45 * star.scale, 0.1 * star.scale] as [number, number], color: 0xffffff } : { scale: [0.45, 0.1] as [number, number], color: [0xffffff, 0xb8a0ff] as [number, number] };
        this.effects.emit({ tex: 'fx_shell', ...look, x: e.x + (Math.random() - 0.5) * R, y: e.y + (Math.random() - 0.5) * R * 1.6, vx: 0, vy: -12, life: 0.6, alpha: [0.7, 0], additive: true, depth: 31 });
      },
    });
    const labels = ends.map((e, i) => this.add.text(e.x, e.y + R * 1.15 + 2, linked ? (i === 0 ? '星門・入口' : '星門・出口') : '星門（もう1つ待ち）', { fontFamily: FONT_JP, fontSize: '10px', color: css(i === 0 ? 0xb8a0ff : 0xffe7a0) }).setOrigin(0.5, 0).setResolution(4).setStroke('#120a10', 3).setDepth(35).setAlpha(0.85));
    // 両方とも通れるので、ラベルは「星門」だけにそろえる（入口・出口は向きの目安ではない）
    if (linked) for (const l of labels) l.setText('星門');
    this.gateViews.set(id, { g, timer, labels, ends, art });
  }
  private removeGateView(id: number, instant = false) {
    const v = this.gateViews.get(id);
    if (!v) return;
    v.timer.remove();
    this.gateViews.delete(id);
    for (const o of v.art) this.tweens.killTweensOf(o);
    const objs = [v.g, ...v.labels, ...v.art];
    if (instant) objs.forEach((o) => o.destroy());
    else this.tweens.add({ targets: objs, alpha: 0, duration: 450, onComplete: () => objs.forEach((o) => o.destroy()) });
  }
  /** 門をくぐった光（入った所と出た所） */
  private gateFlash(x: number, y: number) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.effects.emit({ tex: 'fx_shell', x, y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, life: 0.45, scale: [0.6, 0.1], alpha: [0.9, 0], color: [0xffffff, 0xb8a0ff], additive: true, depth: 31 });
    }
  }

  private removeZoneView(id: number) {
    const v = this.zoneViews.get(id);
    if (!v) return;
    v.timer.remove();
    for (const o of [v.g, v.label, ...v.art]) this.tweens.killTweensOf(o);
    this.tweens.add({ targets: [v.g, v.label, ...v.art], alpha: 0, duration: 500, onComplete: () => [v.g, v.label, ...v.art].forEach((o) => o.destroy()) });
    this.zoneViews.delete(id);
  }

  // ---------- 装備のドロップ（ディアブロ風の光の柱） ----------
  /** この戦闘で落ちた装備（結果画面で所持品に加える） */
  drops: GearDrop[] = [];
  private tryDrop(t: TankState) {
    // 復活前後で装備を二重に落とさない。全滅して復活しなかった場合も最初の撃破分は残す。
    if (this.drops.some((d) => d.unitId === t.id)) return;
    // AI戦のみ（練習・自動観戦は無し）
    if (this.config.mode !== 'vsAi' || AUTO_PLAYER) return;
    const terrain = this.battle.terrain;
    const x = Phaser.Math.Clamp(t.x, 12, terrain.width - 12);
    let y = Math.min(t.y, terrain.height - 4);
    // 転落したら、落ちた列の地面（無ければ最後に立っていた高さ）に落とす
    if (!t.alive && (t.y > terrain.height || t.deathCause === 'fall')) {
      const g = terrain.firstSolidBelow(Math.floor(x), 0);
      y = g >= 0 ? g : terrain.height - 40;
    }
    const boss = !!this.battle.defOf(t).boss;
    // 宝箱（ミミック）：必ず落とし、SR 以上（ボスと同じ割合。レベルと伝説の装備はふつうの敵と同じ。DECISIONS 349）
    const treasure = this.battle.isTreasure(t);
    const c = this.config;
    // 日替わりの収集イベントは週替わりイベントの段と同じ装備レベル。上級のミミックは伝説の装備も落とす（DECISIONS 470）
    const ctx = { difficulty: c.difficulty, story: c.story, expeditionDepth: c.expedition?.depth, event: c.event ?? (c.dailyEvent ? { tier: c.dailyEvent.tier } : undefined) };
    const lv = dropLevel(ctx, boss);
    const d = rollDrop(c.seed ?? 0, t.id, c.difficulty, boss || treasure, x, y, lv, legendChance(ctx, boss || (treasure && !!c.dailyEvent)), c.story?.stageId, c.dropMultiplier);
    if (!d) return;
    this.drops.push(d);
    this.time.delayedCall(650, () => this.spawnPillar(d));
  }
  /** 縦の光（下が明るく上へ消える）のテクスチャ */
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
    // 横は中心ほど明るく
    const img = ctx.getImageData(0, 0, 32, 256);
    for (let yy = 0; yy < 256; yy++)
      for (let xx = 0; xx < 32; xx++) {
        const k = 1 - Math.abs(xx - 15.5) / 16;
        img.data[(yy * 32 + xx) * 4 + 3] *= Math.pow(k, 1.3);
      }
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    return key;
  }
  private spawnPillar(d: GearDrop) {
    const color = d.legend ? LEGEND_COLOR : DROP_COLOR[d.rarity];
    const tier = d.rarity === 'SSR' ? 2 : d.rarity === 'SR' ? 1 : 0;
    const key = this.beamTexture();
    const h = 420 + tier * 140;
    // いちばん外の大きな光・外側の光・色の芯・白い芯・根元の光だまり
    const halo = this.add.image(d.x, d.y + 2, key).setOrigin(0.5, 1).setDisplaySize(130 + tier * 40, h * 0.75).setTint(color).setBlendMode(blend.glow).setAlpha(0.35).setDepth(28);
    const outer = this.add.image(d.x, d.y + 2, key).setOrigin(0.5, 1).setDisplaySize(70 + tier * 20, h).setTint(color).setBlendMode(blend.glow).setAlpha(0.8).setDepth(28);
    const coreTint = this.add.image(d.x, d.y + 2, key).setOrigin(0.5, 1).setDisplaySize(34 + tier * 8, h).setTint(color).setBlendMode(blend.glow).setAlpha(1).setDepth(29);
    const core = this.add.image(d.x, d.y + 2, key).setOrigin(0.5, 1).setDisplaySize(12 + tier * 4, h * 0.95).setTint(0xffffff).setBlendMode(blend.glow).setAlpha(0.95).setDepth(29);
    const pool = this.add.image(d.x, d.y, FX_ATLAS, 'fx_glow').setTint(color).setBlendMode(blend.glow).setScale(1.2 + tier * 0.35, 0.4 + tier * 0.1).setDepth(28);
    // 光が地面から伸びる
    for (const o of [halo, outer, core, coreTint]) {
      const full = o.displayHeight;
      o.displayHeight = 4;
      this.tweens.add({ targets: o, displayHeight: full, duration: 420, ease: 'Cubic.out' });
    }
    this.tweens.add({ targets: [outer, halo], alpha: { from: 0.85, to: 0.4 }, duration: 900 - tier * 150, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: pool, scaleX: pool.scaleX * 1.15, alpha: 0.7, duration: 700, yoyo: true, repeat: -1 });
    // 伝説の装備：絵の光の柱（立ちのぼってから脈打つ。DECISIONS 316）
    if (d.legend && this.textures.exists(DROP_LEGEND_KEY)) {
      if (!this.anims.exists('drop_legend_rise')) {
        this.anims.create({ key: 'drop_legend_rise', frames: this.anims.generateFrameNumbers(DROP_LEGEND_KEY, { start: 0, end: 3 }), frameRate: 10 });
        this.anims.create({ key: 'drop_legend_loop', frames: this.anims.generateFrameNumbers(DROP_LEGEND_KEY, { start: 3, end: 5 }), frameRate: 7, yoyo: true, repeat: -1 });
      }
      const ph = h * 0.45;
      const beam = this.add.sprite(d.x, d.y + 6, DROP_LEGEND_KEY, 0).setOrigin(0.5, 1).setDisplaySize(ph / 2, ph).setBlendMode(blend.glow).setDepth(29);
      beam.play('drop_legend_rise');
      beam.once('animationcomplete', () => beam.play('drop_legend_loop'));
      halo.setVisible(false);
      outer.setAlpha(0.35);
    }
    // 装備の絵が跳ねて落ち、その上に名前（レアリティの色）
    const icon = gearIcon(this, d.x, d.y - 60, d.id, 30, d.rarity).setDepth(34);
    this.tweens.add({ targets: icon, y: d.y - 14, duration: 520, ease: 'Bounce.out' });
    const label = this.add.text(d.x, d.y - 40, PILOTS[d.id].name, { fontFamily: FONT_JP, fontSize: '11px', color: css(color) }).setOrigin(0.5, 1).setResolution(4).setStroke('#120a10', 3).setDepth(35).setAlpha(0);
    this.tweens.add({ targets: label, alpha: 1, delay: 400, duration: 300 });
    // 光の粒が昇る
    this.effects.emit({ tex: 'fx_ring', x: d.x, y: d.y - 6, life: 0.6, scale: [0.1, 0.9 + tier * 0.4], alpha: [1, 0], color, additive: true });
    this.time.addEvent({
      delay: 160 - tier * 40,
      loop: true,
      callback: () => {
        const r = (Math.random() - 0.5) * (14 + tier * 6);
        this.effects.emit({ tex: 'fx_shell', x: d.x + r, y: d.y - 4, vx: -r * 0.2, vy: -40 - Math.random() * 40 - tier * 20, life: 1.4 + tier * 0.3, scale: [0.6, 0.15], alpha: [1, 0], color: [0xffffff, color], additive: true, depth: 30 });
      },
    });
    if (tier >= 1) this.shake(4 + tier * 3, 260);
    if (tier >= 2) services.bg?.flash(0.8);
    audio.drop(tier);
    haptic(tier >= 2 ? 'heavy' : 'light');
    this.popup({ x: d.x, y: d.y - 70, text: d.legend ? '伝説の装備！' : d.rarity === 'SSR' ? 'SSR 装備！' : d.rarity === 'SR' ? 'SR 装備！' : '装備を拾った', color, big: tier >= 2 });
  }

  /** 地図で指定した場所を見る */
  lookAt(wx: number, wy: number) {
    this.manualPan = { x: wx, y: wy };
    this.panAt = this.time.now;
  }
  pan(dxScreen: number, dyScreen: number) {
    const cam = this.cameras.main;
    const base = this.manualPan ?? { x: this.camPoint.x, y: this.camPoint.y };
    this.manualPan = { x: base.x - dxScreen / cam.zoom, y: base.y - dyScreen / cam.zoom };
    this.panAt = this.time.now;
  }
  /** 手動で視点を動かした時刻（リアルタイムでは少しすると操作キャラへ戻る） */
  private panAt = 0;

  // ---------- ループ ----------
  private lastWall = 0;

  /** 生成した絵の地面が届いているテーマは、読み込めたら地形を描き直す（DECISIONS 197） */
  private applyGroundArt(theme: import('../data/stages').BackgroundThemeId) {
    // 借りた背景は、借りた先の地面の絵（DECISIONS 479）
    const art = groundOf(theme);
    if (!art) return;
    const painter = this.painter;
    void loadImage(groundUrl(art.src)).then((img) => {
      if (!img || this.painter !== painter || !this.sys.isActive()) return;
      const px = pixelsOf(img);
      painter.setTextures({ data: px.data, width: px.width, height: px.height, tile: GROUND_TILE, grassTop: art.grassTop });
      this.terrainTex.refresh();
    });
  }

  private seenResume = 0;
  update() {
    const t0 = performance.now();
    const detail = battleDetail();
    this.effects.intensity = Math.min(this.baseIntensity, detail.particles);
    // Phaser の delta は平滑化されるため、実時間（壁時計）で進める（低FPS時も実時間どおりに進行）
    const deltaMs = this.lastWall ? Math.min(100, t0 - this.lastWall) : 16.7;
    this.lastWall = t0;
    const realDt = (deltaMs / 1000) * SIM_SPEED;
    this.recordAimTrail(t0);
    // 星門の1つ目が開いた：同じ手番でもう1発（必ず撃つ。DECISIONS 383）
    if (this.battle.resumeSeq !== this.seenResume) {
      this.seenResume = this.battle.resumeSeq;
      const a = this.battle.active;
      if (a && this.battle.mustShoot) this.popup({ x: a.x, y: a.y - 46, text: this.battle.defOf(a).doubleShot ? '二度撃ち' : 'もう1発！', color: 0xd8c8ff, big: true });
    }
    this.perf.fps = this.perf.fps * 0.9 + (1000 / Math.max(1, deltaMs)) * 0.1;
    // AI が1フレームに考える時間：コマの間隔の半分（8〜40ms）。遅い端末でも考え終わるまでが長くなりすぎない（DECISIONS 322）
    this.ai.thinkBudgetMs = Math.max(10, Math.min(40, deltaMs * 0.6)); // DECISIONS 433：0.5→0.6
    if (this.hitStop > 0) {
      this.hitStop -= deltaMs;
      if (this.hitStop <= 0 && this.castEvents) {
        const events = this.castEvents;
        this.castEvents = undefined;
        this.feedEvents(events);
      }
    } else {
      let speed = 1;
      if (this.slowMo > 0) {
        this.slowMo -= realDt;
        speed = this.slowSpeed;
      }
      // リアルタイムで引っぱって狙っている間は、時間がゆっくり流れる
      if (this.battle.realtime && this.draw) speed *= 0.35;
      // セミリアルタイム：戦闘速度（1〜3倍）。人が狙っている間は等倍。同じ固定ステップを多く回すだけ
      const fast = this.battle.atb && this.battle.phase !== 'aiming' ? this.atbSpeed : 1;
      // 倍速でも大技の間を保つ。紅月一閃は戦闘の刻みを進め、キャラと粒子だけをゆっくり動かす。
      if (this.battle.bossStrike) speed = Math.min(1.6, fast) / SIM_SPEED;
      else if (this.battle.flashProgress !== null) speed = FLASH_SPEED / SIM_SPEED;
      else if (this.battle.bloomProgress !== null) speed = BLOOM_SPEED / SIM_SPEED;
      else if (this.special?.kind === 'night') speed = 1460 / NIGHT_MS / SIM_SPEED;
      else if (this.special?.breathShot?.alive || this.battle.hailSeconds !== null) speed = 1 / SIM_SPEED;
      else if (this.special && !this.special.shared) speed /= SIM_SPEED;
      else speed *= fast;
      this.acc += realDt * speed;
      let steps = 0;
      const s0 = performance.now();
      while (this.acc >= FIXED_DT && steps < 14 * SIM_SPEED * fast && this.hitStop <= 0 && !this.turretShow) {
        this.battle.step();
        this.acc -= FIXED_DT;
        steps++;
        this.feedEvents(this.battle.drainEvents());
      }
      if (this.turretShow) this.acc = 0;
      if (steps >= 14 * SIM_SPEED * fast) this.acc = 0;
      this.perf.simMs = performance.now() - s0;
    }
    if (this.battle.realtime) this.rtAi.update(realDt * (this.draw ? 0.35 : 1), AUTO_PLAYER ? -1 : this.battle.activeId);
    else if (this.battle.phase === 'aiming' && !this.turretShow) this.ai.update(realDt * (this.battle.atb ? this.atbSpeed : 1));
    // 歩くパッド（キー）を倒したまま段差・壁で止まったら、その向きへ自動で跳ぶ・フックで登る（DECISIONS 221）
    {
      const a = this.battle.active;
      if (a && !AUTO_PLAYER && this.isPlayerTurn && !this.draw) {
        let dir = (this.battle.realtime ? (a.moveDir ?? 0) : this.battle.moveInput) as -1 | 0 | 1;
        // フックで着いた後：押したままなら歩きを続ける
        if (this.heldDir !== 0 && dir !== this.heldDir && a.grounded && !a.hook && this.battle.apply({ type: 'move', dir: this.heldDir })) dir = this.heldDir;
        // フックは自動で撃たない（印をタップで撃つ。DECISIONS 249）。跳ぶのは今までどおり自動
        this.traverse.update(this.battle, a.id, dir, realDt, this.canJump, false);
      } else this.traverse.reset();
    }
    this.updateHookMarks(realDt);
    // 地形の再描画（変化した領域のみ）
    const dirty = this.battle.terrain.dirty;
    if (dirty) {
      this.painter.paint(dirty);
      this.terrainTex.refresh();
      this.battle.terrain.dirty = null;
      this.terrainVersion++;
    }
    const active = this.battle.active;
    this.aimFocus = Phaser.Math.Clamp(this.aimFocus + realDt * (this.focusing ? 7 : -5), 0, 1);
    const cam = this.cameras.main;
    this.air.draw(cam, deltaMs / 1000, this.battle.wind, this.aimFocus, detail.air);
    const flash = this.battle.flashProgress;
    if (this.flashCues.length) {
      for (const update of this.flashCues) update(flash ?? 1);
      if (flash === null) this.flashCues.length = 0;
    }
    const motionDt = flash === null ? realDt : 0.3 * deltaMs / 1000;
    this.aimShade.setAlpha(this.aimFocus * 0.26);
    if (this.aimFocus) this.aimShade.setPosition(cam.midPoint.x, cam.midPoint.y).setDisplaySize(cam.width * 2 / cam.zoom, cam.height * 2 / cam.zoom);
    this.views.forEach((v, i) => {
      const t = this.battle.tanks[i];
      if (TANKS[t.defId].fieldForm) {
        const form = this.battle.fieldFormOf(t);
        if (v.setFieldForm(!!form) && form && !t.hidden) {
          const fire = form.element === 'fire';
          this.popup({ x: t.x, y: t.y - 48, text: form.name + '化！', color: fire ? 0xffa142 : 0x87ecff, big: true });
          this.playFx(fire ? 'fire' : 'frost', t.x, t.y - 18, 84, SPECIAL_BACKDROP_DEPTH);
          audio.buff();
        }
      }
      v.aiming = this.aiming;
      // 真上を狙っても目盛りに重ならず、角度を変えてもゲージが動かない高さ。
      v.aimTop = t === active && this.fortressAim && this.aimable && !this.hookAim
        ? barrelGeometry(t).pivotY - TANKS[t.defId].barrel.length - this.aimRadius(t) - 38 / cam.zoom - 3
        : Infinity;
      v.aimHighlight = t.team !== PLAYER_TEAM || active?.id === t.id ? this.aimFocus : 0;
      v.auto = t.team === PLAYER_TEAM && !AUTO_PLAYER && this.isAuto(t.id);
      v.stamina = this.battle.realtime || !t.alive ? -1 : this.battle.staminaLeft(t) / STAMINA.max;
      const isActive = (this.battle.phase === 'aiming' || (this.battle.phase === 'live' && !AUTO_PLAYER)) && active?.id === t.id;
      v.sync(motionDt, isActive, isActive && t.team === PLAYER_TEAM && t.controller === 'human' && !AUTO_PLAYER);
      if (isActive && this.isPlayerTurn && !AUTO_PLAYER && !this.aiming && !this.draw &&
          (this.heldDir || (this.battle.realtime ? t.moveDir : this.battle.moveInput) || t.hook || !t.grounded && v.moving)) {
        const radius = this.battle.coverRadius(t);
        if (radius) v.showCoverRange(radius, this.battle.tanks.filter(a =>
          a.alive && !a.dormant && !a.decoy && a.team === t.team && this.battle.interceptorFor(a) === t));
      }
      if (t.alive && t.charging && t.chargeWeapon && this.battle.weaponFor(t, t.chargeWeapon).leap?.passThrough) {
        const x = t.x, y = t.y - this.battle.defOf(t).hitbox.h / 2;
        // 双剣の軌跡は現在の速度に沿わせ、放物線の頂点から着地まで追う。
        for (const dy of [-4, 4]) this.effects.streak(x - (t.vx ?? 0) * 0.07, y - t.vy * 0.07 + dy, x, y + dy, dy > 0 ? 0xff77c8 : 0xfff1de, 2, 0.5);
      }
      if (t.alive && t.flameAura && t.buff) this.effects.flameAura(t.x, t.y, this.battle.defOf(t).hitbox.h * 1.3); // 燃え上がる命（DECISIONS 480）
      if (t.alive && this.battle.defOf(t).flying) this.effects.thruster(t.x - t.facing * 12, t.y - 4);
      else if (v.moving && t.grounded) this.effects.dust(t.x, t.y, t.facing);
      if (!t.alive && !t.fellOut && !t.mob && !t.dormant) this.effects.wreckSmoke(t.x, t.y);
    });
    if (this.stageEffects) {
      const daylight = !this.battle.fields.some(f => f.kind === 'night') && detail.air > 0 && !powerSaveMaxOn();
      services.bg?.setStageWind?.(daylight ? this.battle.wind : null, this.stageEffects.stage);
      this.stageEffects.draw(this.battle, this.views, motionDt, this.aimFocus, daylight, detail.air);
    }
    this.updateFxSprites(motionDt);
    this.flushKillBurst();
    this.syncProjectiles();
    this.kegSparks();
    this.trackShots();
    this.updatePowerCharge();
    this.drawGuide();
    // 決着後は物理が止まるため、最後の一撃の粒子だけを短くスローにする。
    const finishing = this.battle.result === 'victory' && this.endedAt - this.finishAt < 900 && this.time.now - this.endedAt < 360 / SIM_SPEED;
    this.effects.update(motionDt * (finishing ? 0.35 : 1));
    this.updateCamera(realDt);
    this.drawBossArt();
    if (this.portraitStrike && !this.portraitStrike.update(cam, deltaMs)) {
      this.portraitStrike.destroy();
      this.portraitStrike = undefined;
    }
    if (this.special && !this.special.update(cam, deltaMs, this.battle.bloomProgress, this.battle.hailSeconds)) {
      this.special.destroy();
      this.special = undefined;
    }
    this.updateCalm(t0);
    this.perf.frameMs = performance.now() - t0;
  }

  /** 省電力（DECISIONS 444）：画面が止まっている間は 1秒に30コマで描く。何か動けばすぐ 60 に戻す */
  private baseIntensity = 1;
  private calmSig = '';
  private busyUntil = 0;
  private updateCalm(now: number) {
    const b = this.battle;
    const cam = this.cameras.main;
    const a = b.active;
    // 全員オートなら弾が飛ぶたびに描画上限を戻さない。手動への切替予約も考慮。
    if (AUTO_PLAYER || (!b.realtime && !b.tanks.some(t => t.alive && t.team === PLAYER_TEAM && !this.isAuto(t.id)))) {
      setBattleCalm(false, true);
      return;
    }
    const sig = `${cam.scrollX.toFixed(1)},${cam.scrollY.toFixed(1)},${cam.zoom.toFixed(3)},${a ? `${a.x.toFixed(1)},${a.y.toFixed(1)},${a.angle.toFixed(1)},${a.power.toFixed(1)},${a.weaponId}` : ''}`;
    const busy =
      b.realtime ||
      b.phase !== 'aiming' ||
      b.projectiles.length > 0 ||
      sig !== this.calmSig ||
      !!this.draw ||
      !!this.hookAim ||
      !!this.turretShow ||
      !!this.special ||
      this.slowMo > 0 ||
      this.hitStop > 0 ||
      this.input.manager.pointers.some((p) => p.isDown) ||
      b.tanks.some((t) => t.alive && !t.grounded) ||
      this.views.some((v) => v.moving);
    this.calmSig = sig;
    if (busy) this.busyUntil = now + 300;
    setBattleCalm(now > this.busyUntil);
  }

  /** 置いた爆薬樽の導火線の先で、火花がぱちぱち飛ぶ（DECISIONS 481） */
  private kegSparks() {
    if (this.hitStop > 0) return;
    const view = this.cameras.main.worldView;
    for (const g of this.kegViews.values()) {
      if (g.x < view.left - 64 || g.x > view.right + 64 || g.y < view.top - 64 || g.y > view.bottom + 64) continue;
      const k = g.scaleX / (KEG_W / Math.max(1, g.width));
      const x = g.x + KEG_FUSE_TIP.x * k;
      const y = g.y + KEG_FUSE_TIP.y * k;
      this.effects.emit({ tex: 'fx_glow', x, y, life: 0.12, scale: [0.35, 0.15], alpha: [0.9, 0], color: 0xffb040, additive: true, depth: 30 });
      if (Math.random() < 0.5 * this.effects.intensity) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const v = 40 + Math.random() * 70;
        this.effects.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.2 + Math.random() * 0.25, gravity: 160, drag: 1.5, scale: [0.45, 0.1], alpha: [1, 0], color: [0xffffff, 0xff9020], additive: true, stretch: true, depth: 30 });
      }
      if (Math.random() < 0.06) this.effects.emit({ tex: 'fx_smoke', x, y: y - 2, vx: (Math.random() - 0.5) * 6, vy: -12, life: 0.8, drag: 1, scale: [0.08, 0.3], alpha: [0.4, 0], color: [0x9a9090, 0x4a4448] });
    }
  }

  private syncProjectiles() {
    const live = new Set<number>();
    for (const p of this.battle.projectiles) {
      if (p.breath) continue;
      live.add(p.id);
      let v = this.projViews.get(p.id);
      const w = WEAPONS[p.weaponId];
      const style = this.battle.defOf(this.battle.tanks[p.ownerId]).projectile ?? 'orb';
      const ownerDef = this.battle.tanks[p.ownerId]?.defId;
      const hs = ownerDef ? heroShot(ownerDef) : undefined;
      if (!v) {
        // 矢・刃・斧・岩・爆弾・羽根はドット絵、魔法は光球（分裂した子弾は小さな光）
        // 固有スキルの弾は専用の絵（あれば）、無ければ職業の弾の絵
        // 英雄ごとの投擲物の絵（DECISIONS 480）：固有わざの絵 → 英雄の絵 → 職業の絵
        const weaponArt = p.generation === 0 ? projectileImage(p.weaponId) : null;
        const heroArt = p.generation === 0 && !weaponArt && hs && ownerDef ? projectileImage(heroShotArtKey(ownerDef)) : null;
        const ext = weaponArt ?? heroArt ?? (p.generation === 0 ? projectileImage(style) : null);
        const core = heroArt && hs
          ? this.add.image(p.x, p.y, heroArt.key).setDepth(32)
          : ext
          ? this.add.image(p.x, p.y, ext.key).setDepth(32).setScale(ext.scale)
          : style !== 'orb' && p.generation === 0
            ? this.add.image(p.x, p.y, `proj_${style}`).setDepth(32).setScale(UNIT_SCALE)
            : this.add.image(p.x, p.y, FX_ATLAS, 'fx_shell').setTint(0xffffff).setScale(p.generation ? 0.6 : 0.85).setDepth(32);
        v = {
          glow: this.add.image(p.x, p.y, FX_ATLAS, 'fx_glow').setBlendMode(blend.glow).setTint(w.fx.color).setScale(p.generation ? 0.45 : style === 'orb' ? 0.75 : style === 'bomb' || style === 'rock' ? 0.45 : 0.35).setDepth(31),
          core,
          lx: p.x,
          ly: p.y,
        };
        if (w.id === 'meteor') {
          // 隕石：キャラの倍ほどの岩（溶岩のひび）。撃った直後は小さく、上るうちに大きくなる
          v.core.destroy();
          v.core = this.add.image(p.x, p.y, this.meteorTexture()).setDepth(33).setScale(0.6);
          v.glow.setScale(1.4).setTint(0xff6a20);
        }
        if (heroArt && hs) {
          v.core.setScale(hs.len / Math.max(1, v.core.width));
          v.heroArt = true;
        }
        if (!p.generation && this.effects.intensity === 1 && this.projViews.size < 6 && this.textures.exists(this.astralKey)) {
          v.comet = this.add.image(p.x, p.y, this.astralKey, ASTRAL.comet).setName('astral-comet')
            .setOrigin(0.86, 0.5).setTint(hs?.colors[0] ?? w.fx.trailColor).setDepth(30).setBlendMode(blend.glow);
        }
        this.projViews.set(p.id, v);
      }
      // 連射の2発目以降：撃つまでは見せない（DECISIONS 238）
      const held = (p.hold ?? 0) > 0;
      v.core.setVisible(!held);
      v.glow.setVisible(!held);
      if (v.comet) {
        const speed = Math.hypot(p.vx, p.vy);
        v.comet.setVisible(!held && speed > 50);
        if (v.comet.visible) {
          const len = Math.min(92, 24 + speed * 0.13, Math.max(0, p.t * speed));
          v.comet.setPosition(p.x, p.y).setRotation(Math.atan2(p.vy, p.vx)).setFrame(ASTRAL.comet + (Math.floor(p.t * 24) % 4))
            .setDisplaySize(len, 39).setAlpha(0.86);
        }
      }
      if (held) {
        v.lx = p.x;
        v.ly = p.y;
        v.held = true;
        continue;
      }
      if (v.held) {
        // 連射の次の1発を放った：音と小さな火花
        v.held = false;
        const sd = this.battle.defOf(this.battle.tanks[p.ownerId]);
        audio.shot(0, launchSfx(sd.id, sd.projectile, sd.chassis));
        this.effects.muzzleFlash(p.x, p.y, Math.atan2(p.vy, p.vx), w.fx.color, 40);
      }
      v.core.setPosition(p.x, p.y);
      if (w.id === 'meteor') {
        const grow = Math.min(1, 0.3 + p.t * 1.6);
        v.core.setScale(((2 * 32) / METEOR_TEX) * grow);
        v.core.rotation += 0.04 * (p.vx < 0 ? -1 : 1);
        v.glow.setScale(3.4 * grow).setPosition(p.x, p.y);
        if (this.hitStop <= 0) {
          // 炎の尾：進む向きの後ろへ、太く何本も
          const sp = Math.hypot(p.vx, p.vy) || 1;
          for (let k = 0; k < 4; k++) {
            const back = 6 + k * 7;
            const jx = (Math.random() - 0.5) * 18 * grow;
            const jy = (Math.random() - 0.5) * 18 * grow;
            this.effects.trail(p.x - (p.vx / sp) * back * grow + jx, p.y - (p.vy / sp) * back * grow + jy, p.vx, p.vy, k < 2 ? 0xffd060 : 0xff6a20, 0xff3000, false);
          }
          this.effects.streak(v.lx, v.ly, p.x, p.y, 0xff5010, 10 * grow, 0.35);
        }
        v.lx = p.x;
        v.ly = p.y;
        continue;
      }
      // 連鎖・変化（SR）：通り抜けた味方の弾の絵になる（光と軌跡もその色）
      const look = lookOf(p.linkDefs);
      if (look && this.textures.exists(linkLookKey(look.proj))) {
        if (v.look !== look.proj) {
          v.look = look.proj;
          v.core.clearTint().setTexture(linkLookKey(look.proj)).setOrigin(0.5);
          const h = p.generation ? 11 : 17;
          v.core.setScale(h / v.core.height);
          v.comet?.setTint(look.color);
          v.glow.setTint(look.color).setScale(p.generation ? 0.5 : 0.8);
          if (p.generation === 0) this.effects.splitBurst(p.x, p.y, look.color);
        }
        if (look.spin) v.core.rotation += 0.18 * (p.vx < 0 ? -1 : 1);
        else v.core.setRotation(Math.atan2(p.vy, p.vx));
        v.glow.setPosition(p.x, p.y).setAlpha(0.8 + Math.random() * 0.2);
        if (this.hitStop <= 0) {
          this.effects.trail(p.x, p.y, p.vx, p.vy, look.color, look.color, p.generation > 0);
          this.effects.streak(v.lx, v.ly, p.x, p.y, look.color, p.generation ? 2 : 3.5, 0.45);
        }
        v.lx = p.x;
        v.ly = p.y;
        continue;
      }
      if (v.heroArt && hs) {
        if (hs.spin === 'fast') v.core.rotation += 0.5 * (p.vx < 0 ? -1 : 1);
        else if (hs.spin === 'slow') v.core.rotation += 0.12 * (p.vx < 0 ? -1 : 1);
        else v.core.setRotation(Math.atan2(p.vy, p.vx));
      } else if (p.generation === 0 && (style === 'blade' || style === 'axe')) v.core.rotation += 0.5 * (p.vx < 0 ? -1 : 1);
      else if (p.generation === 0 && (style === 'bomb' || style === 'potion')) v.core.rotation += 0.12 * (p.vx < 0 ? -1 : 1);
      else v.core.setRotation(Math.atan2(p.vy, p.vx));
      v.glow.setPosition(p.x, p.y).setAlpha(0.75 + Math.random() * 0.25);
      if (this.hitStop <= 0) {
        const rail = w.id === 'rail';
        if (hs) {
          // 英雄ごとの尾（雷光・炎・花びら…）。狙撃の長い線は残す
          shotTrail(this.effects, hs, p.x, p.y, v.lx, v.ly, p.vx, p.vy, p.generation > 0, v.core.visible && p.generation === 0 && v.core.texture.key !== FX_ATLAS ? { key: v.core.texture.key, rot: v.core.rotation, scale: v.core.scaleX } : undefined);
          if (rail) this.effects.streak(v.lx, v.ly, p.x, p.y, w.fx.trailColor, 3, 0.7);
        } else {
          this.effects.trail(p.x, p.y, p.vx, p.vy, w.fx.color, w.fx.trailColor, p.generation > 0);
          // 発光する弾道の軌跡（レールガンは長く太く）
          this.effects.streak(v.lx, v.ly, p.x, p.y, w.fx.trailColor, rail ? 3 : p.dived ? 3 : 1.5, rail ? 0.7 : 0.3);
        }
        if (p.dived) this.effects.trail(p.x, p.y - 4, p.vx, p.vy, 0xffa040, 0xff3000, false);
        if ((p.pierceLeft ?? 0) > 0 && this.battle.terrain.isSolid(p.x, p.y)) this.effects.dust(p.x, p.y, Math.sign(p.vx) || 1);
      }
      v.lx = p.x;
      v.ly = p.y;
    }
    for (const [id, v] of this.projViews) {
      if (!live.has(id)) {
        v.core.destroy();
        v.glow.destroy();
        v.comet?.destroy();
        this.projViews.delete(id);
      }
    }
  }

  /** 隕石の岩（32×32 のドット絵を一度だけ作る。表示は2倍＝キャラの約2倍の大きさ） */
  private meteorTexture(): string {
    // 高い解像度でなめらかに描いた隕石（DECISIONS 482。以前は 32 ドットのドット絵を引き伸ばしていた）
    const key = 'meteor_rock_hd';
    if (this.textures.exists(key)) return key;
    const c = this.textures.createCanvas(key, METEOR_TEX, METEOR_TEX)!;
    drawMeteor(c.getContext(), METEOR_TEX);
    c.refresh();
    c.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }

  /**
   * 照準ガイド：狙いの向きを示す短い点線。引っぱり中は弾道の出だし（約3割）を金の点で示す。
   * 練習モードで予測線ONなら着弾点まで全部を表示する。
   */
  /** 足元の行動ゲージの絵の枠（キャラごと） */
  private atbFrames = new Map<number, Phaser.GameObjects.Image>();
  /** セミリアルタイム：各キャラの足元の行動ゲージ（満ちたら金色。手番のキャラは光る） */
  private drawAtbGauges(g: Phaser.GameObjects.Graphics) {
    const b = this.battle;
    const art = hasUi(this, 'atb_frame');
    for (const t of b.tanks) {
      const fr = this.atbFrames.get(t.id);
      if (!t.alive) {
        fr?.setVisible(false);
        continue;
      }
      const k = b.gauge(t);
      const w = Math.max(26, Math.min(60, b.defOf(t).hitbox.w));
      const x = Math.round(t.x - w / 2);
      const y = Math.round(t.y + 4);
      const ready = k >= 1;
      const col = ready ? 0xffd34a : t.team === PLAYER_TEAM ? 0x58c8ff : (b.setup.ffa ? MELEE.colors[t.team] ?? 0xff6a5a : 0xff6a5a);
      if (art) {
        // 絵の枠（金の細い枠・両端がとがっている）。溝の中に中身を描く
        const fw = w / (ATB_GROOVE.x1 - ATB_GROOVE.x0);
        const img = fr ?? this.add.image(0, 0, uiKey('atb_frame')).setDepth(44);
        if (!fr) this.atbFrames.set(t.id, img);
        const fh = (fw * img.frame.height) / img.frame.width;
        const gh = fh * (ATB_GROOVE.y1 - ATB_GROOVE.y0);
        img.setVisible(true).setDisplaySize(fw, fh).setPosition(t.x, y + gh / 2);
        g.fillStyle(col, 1);
        g.fillRect(x, y, w * k, gh);
        if (ready) {
          g.fillStyle(0xffffff, 0.35 + Math.sin(this.time.now / 120) * 0.25);
          g.fillRect(x, y, w * k, gh * 0.4);
        }
        continue;
      }
      g.fillStyle(0x000000, 0.6);
      g.fillRect(x - 1, y - 1, w + 2, 5);
      g.fillStyle(col, 1);
      g.fillRect(x, y, Math.round(w * k), 3);
      if (ready && b.activeId === t.id && b.phase !== 'charging') {
        g.lineStyle(1, 0xffffff, 0.5 + Math.sin(this.time.now / 120) * 0.4);
        g.strokeRect(x - 1.5, y - 1.5, w + 3, 6);
      }
    }
  }

  /** 陣取りの拠点の文字（A・B・C） */
  private baseLabels: Phaser.GameObjects.Text[] = [];
  /** 陣取りの拠点（DECISIONS 496）：地面の帯（拠点の広さ）・旗竿・持ち主の色の旗。誰のものでもなければ灰色 */
  private drawBases(g: Phaser.GameObjects.Graphics) {
    const r = CONQUEST.radius;
    this.battle.bases.forEach((b, i) => {
      const col = b.owner === null ? 0x9a92a8 : MELEE.colors[b.owner];
      const pulse = 0.25 + Math.sin(this.time.now / 300 + i) * 0.08;
      g.fillStyle(col, pulse);
      g.fillRect(b.x - r, b.y - CONQUEST.height, r * 2, CONQUEST.height);
      g.lineStyle(2, col, 0.9);
      g.lineBetween(b.x - r, b.y, b.x + r, b.y);
      g.lineBetween(b.x - r, b.y - 6, b.x - r, b.y + 2);
      g.lineBetween(b.x + r, b.y - 6, b.x + r, b.y + 2);
      // 旗竿と旗（少しなびく）
      g.fillStyle(0x3a2a1a, 1);
      g.fillRect(b.x - 1.5, b.y - 58, 3, 58);
      const wave = Math.sin(this.time.now / 180 + i * 2) * 3;
      g.fillStyle(col, 1);
      g.fillTriangle(b.x + 1.5, b.y - 58, b.x + 1.5, b.y - 38, b.x + 28, b.y - 48 + wave);
      g.lineStyle(1, 0x1a0e06, 0.8);
      g.strokeTriangle(b.x + 1.5, b.y - 58, b.x + 1.5, b.y - 38, b.x + 28, b.y - 48 + wave);
      if (b.owner !== null) teamMark(g, b.owner, b.x + 9, b.y - 48 + wave * 0.25, 4.5);
      let t = this.baseLabels[i];
      if (!t) {
        t = textJP(this, b.x, b.y - 72, '拠点' + 'ABC'[i], 13, 0xffffff).setOrigin(0.5).setStroke('#1a0e06', 4).setDepth(40).setName(`base-${i}`);
        this.baseLabels[i] = t;
      }
      t.setPosition(b.x, b.y - 72);
      const color = '#' + col.toString(16).padStart(6, '0');
      if (t.style.color !== color) t.setColor(color);
    });
  }

  /** 手動のフローラだけ。カメラを引いても種の数と開花の効果を読める大きさに保つ。 */
  private showFlowerHints(a: TankState) {
    const px = 1 / this.cameras.main.zoom;
    for (const t of this.battle.tanks) {
      const label = flowerHint(this.battle, a, t);
      if (!label) continue;
      let text = this.flowerLabels.get(t.id);
      if (!text) {
        text = this.add.text(0, 0, '', { fontFamily: FONT_JP, fontSize: '19px', fontStyle: 'bold' })
          .setName('flower-hint').setResolution(2).setOrigin(0.5, 1).setDepth(58).setStroke('#260f2d', 5);
        this.flowerLabels.set(t.id, text);
      }
      if (text.text !== label) text.setText(label).setColor(t === a ? '#8affbd' : '#ffcede');
      const top = Math.min(t.y - this.battle.defOf(t).hitbox.h - 9, this.views[t.id]?.aimTop ?? Infinity);
      text.setScale(px).setPosition(t.x, top - (t === a ? 12 : 5) - 3 * px).setVisible(true);
    }
  }

  /** 扇の縁と円弧。構えた時と専用演出が出ない時の両方に使う。 */
  private drawBreath(g: Phaser.GameObjects.Graphics, c: BreathCone, radius: number, preview: boolean) {
    if (radius <= 0) return;
    const px = 1 / this.cameras.main.zoom;
    const start = c.angle - c.half, end = c.angle + c.half;
    g.fillStyle(0xff6420, preview ? .19 : .5).lineStyle(2 * px, 0xffad40, .93);
    g.beginPath().moveTo(c.x, c.y).lineTo(c.x + Math.cos(start) * radius, c.y + Math.sin(start) * radius)
      .arc(c.x, c.y, radius, start, end).closePath().fillPath().strokePath();
    g.lineStyle(3 * px, 0xffeda2, .95).beginPath().arc(c.x, c.y, radius, start, end).strokePath();
    if (!preview) return;
    const a = this.battle.active!;
    for (const t of this.battle.tanks) {
      if (!t.alive || t.team === a.team || t.hidden) continue;
      const h = this.battle.defOf(t).hitbox;
      if (!breathContact(c, { x: t.x, y: t.y, w: h.w, h: h.h })) continue;
      g.lineStyle(2 * px, 0xffdb6e, 1).strokeEllipse(t.x, t.y - h.h / 2, h.w + 12 * px, h.h + 10 * px);
    }
  }

  private bossFx?: { layer: Phaser.GameObjects.Container; marks: Phaser.GameObjects.Graphics; films: (Phaser.GameObjects.Image | undefined)[]; fired: boolean };

  private danger?: Phaser.GameObjects.Graphics;
  private drawBossArt() {
    const warning = this.battle.bossWarning;
    if (!warning) {
      this.danger?.clear().setVisible(false);
    } else {
      const g = (this.danger ??= this.add.graphics().setDepth(17).setName('boss-danger')).clear().setVisible(true);
      const color = warning.weakened ? 0xffb44d : 0xff4357;
      g.lineStyle(2, color, .95).fillStyle(color, .19);
      for (const z of warning.zones) {
        const f = z.film ?? BOSS_ARTS[warning.stage].film;
        const c = z.cone;
        if (c) g.beginPath().moveTo(c.x,c.y).arc(c.x,c.y,c.reach,c.angle-c.half,c.angle+c.half).closePath().fillPath().strokePath();
        else if (f === 'venom' || f === 'shatter') g.fillCircle(z.x,z.y,z.rx).strokeCircle(z.x,z.y,z.rx);
        else g.fillRect(z.x-z.rx,z.y-z.ry,z.rx*2,z.ry*2).strokeRect(z.x-z.rx,z.y-z.ry,z.rx*2,z.ry*2);
      }
      const { x, y } = warning.aim;
      const pulse = powerSaveOn() ? 0 : Math.sin(this.time.now / (warning.ready ? 78 : 175));
      const radius = 21 + pulse * 3;
      g.lineStyle(warning.ready ? 3 : 2, warning.weakened ? 0x90ffe1 : 0xffebba, 1).strokeCircle(x, y, radius);
      // 追尾は照準、固定は内向きの印。必中は盾を描く。
      if (warning.mode === '追尾') {
        for (const d of [-1, 1]) {
          g.lineBetween(x + 10*d, y, x + 30*d, y);
          g.lineBetween(x, y + 10*d, x, y + 30*d);
        }
      } else if (warning.mode === '固定') {
        g.fillStyle(0xfff2ae).fillTriangle(x - 7, y - 36, x + 7, y - 36, x, y - 25);
      } else {
        g.beginPath().moveTo(x - 9,y - 9).lineTo(x + 9,y - 9).lineTo(x + 8,y + 4).lineTo(x,y + 12).lineTo(x - 8,y + 4).closePath().strokePath();
      }
    }
    const strike = this.battle.bossStrike;
    if (!strike) {
      if (this.bossFx) {
        this.bossFx.layer.destroy(true);
        this.bossFx = undefined;
        this.focus = null;
        this.setZoom(this.userZoom, false, true);
      }
      return;
    }
    const film = BOSS_ARTS[strike.stage].film;
    if (!this.bossFx) {
      const layer = this.add.container(0, 0).setDepth(SPECIAL_BACKDROP_DEPTH).setName('boss-art');
      const marks = this.add.graphics();
      layer.add(marks);
      const films = strike.zones.map(z => {
        const im = filmSprite(this, z.film ?? film);
        const pattern = BOSS_ARTS[strike.stage].pattern;
        if (pattern === 'vortex') im?.setTint(0xff4879);
        if (pattern === 'mirror') im?.setTint(0x994aff);
        if (pattern === 'fangs') im?.setTint(0xdc80ff);
        if (pattern === 'extinction') im?.setTint(0xffc090);
        if (im) layer.add(im);
        return im;
      });
      this.bossFx = { layer, marks, films, fired: false };
    }
    const fx = this.bossFx, elapsed = strike.ticks * FIXED_DT;
    const g = fx.marks.clear();
    const intensity = Math.max(0, Math.min(1, elapsed * 5, (1.69 + Math.max(...strike.zones.map(z => z.delay)) - elapsed) * 4));
    g.fillStyle(0x0b061f, .66 * intensity).fillRect(-2000, -2000, 6000, 5000);
    if (!fx.fired && elapsed >= (film === 'amethyst' ? .49 : film === 'cleave' ? .37 : .62)) {
      fx.fired = true;
      this.views[strike.owner.id]?.fire(true);
      this.shake(6, 230);
      audio.impactBass(95);
      audio.impact(film === 'shatter' ? 'hit_ice' : 'hit_flame', .8);
    }
    strike.zones.forEach((z, i) => {
      const film = z.film ?? BOSS_ARTS[strike.stage].film;
      const t = (elapsed - z.delay) / 1.69;
      const im = fx.films[i];
      im?.setVisible(t >= 0 && t < 1);
      if (t < 0 || t >= 1) return;
      const frame = filmFrame(t);
      const alpha = Math.min(1, t * 10, (1-t)*4);
      im?.setPosition(z.x, z.y).setFrame(frame).setAlpha(alpha);
      if (z.cone) {
        const c = z.cone;
        const front = (u: number) => Math.min(1, Math.max(0, (u-.29)*1.69/.52));
        const baked = front((frame+.5)/24);
        const width = c.reach * 16/12 * (baked ? front(t)/baked : 1);
        im?.setOrigin(2.3/16,.5).setRotation(c.angle).setDisplaySize(width,width*9/16);
      } else if (film === 'venom' || film === 'shatter') {
        im?.setDisplaySize(z.rx*4,z.rx*2.25);
      } else {
        if (film === 'eclipse') im?.setDisplaySize(z.rx*9,z.ry*2.25);
        else if (film === 'quake') im?.setOrigin(.5,.34).setDisplaySize(z.rx*2.15,z.ry*3);
        else im?.setDisplaySize(z.rx*2.46,z.ry*3);
      }
      bossMotif(g, strike.stage, z, t, alpha);
    });
  }

  private drawGuide() {
    const g = this.guide;
    g.clear();
    this.drawTrial(g);
    for (const p of this.battle.projectiles) {
      if (p.breath && p !== this.special?.breathShot) this.drawBreath(g, p.breath, breathFront(p.breath, p.t), false);
    }
    // 行動ゲージは下の操作盤の一覧に出す（DECISIONS 243）。足元のゲージは一覧の無い自動操作のときだけ
    if (this.battle.atb && !this.fortressAim) this.drawAtbGauges(g);
    if (this.battle.bases.length) this.drawBases(g);
    // フックのロープ
    this.ropes = this.ropes.filter((r) => {
      const t = this.battle.tanks[r.unitId];
      if (this.time.now > r.until || !t?.alive || (r.hit && !t.hook)) return false;
      const sx = t.x;
      const sy = t.y - this.battle.defOf(t).hitbox.h * 0.6;
      g.lineStyle(1, 0xd8c8a0, 1);
      g.lineBetween(sx, sy, r.ax, r.ay);
      g.fillStyle(0x9aa3b8, 1);
      g.fillRect(Math.round(r.ax) - 1, Math.round(r.ay) - 1, 3, 3);
      return true;
    });
    // ターゲット（タップで指定した敵）：回る照準の輪と「ターゲット」の印
    if (this.targetId !== null) {
      const tg = this.battle.tanks[this.targetId];
      if (!tg?.alive) this.targetId = null;
      else {
        const px = 1 / this.cameras.main.zoom;
        const h = this.battle.defOf(tg).hitbox;
        const cx = tg.x;
        const cy = tg.y - h.h / 2;
        const r = Math.max(h.w, h.h) * 0.75 + 6;
        const t = this.time.now / 1000;
        g.lineStyle(5 * px, 0x1a0e08, 0.6);
        g.strokeCircle(cx, cy, r);
        g.lineStyle(2.5 * px, 0xff5a4a, 1);
        g.strokeCircle(cx, cy, r);
        // 回る4つの刻み
        for (let k = 0; k < 4; k++) {
          const ang = t * 1.6 + (k * Math.PI) / 2;
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          g.lineStyle(3 * px, 0xff5a4a, 1);
          g.lineBetween(cx + ux * (r - 5 * px * 2), cy + uy * (r - 5 * px * 2), cx + ux * (r + 6 * px * 2), cy + uy * (r + 6 * px * 2));
        }
        g.fillStyle(0xff5a4a, 1);
        g.fillCircle(cx, cy, 2 * px * 1.5);
      }
    }
    // 連鎖の印はいったん隠す（狙いの線を描くときに、連鎖する味方の分だけまた出す）
    for (const m of this.linkMarks.values()) m.setVisible(false);
    for (const l of this.linkLabels.values()) l.setVisible(false);
    for (const l of this.flowerLabels.values()) l.setVisible(false);
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn) return;
    // 練習場の全軌道も、準備中のわざでは表示しない。移動用のフックは独立。
    if (!this.hookAim && (this.battle.fieldLock(a, a.weaponId) || this.battle.turnCdLeft(a, a.weaponId) > 0)) return;
    if (a.defId === 'flower_fairy' && !this.hookAim && !this.hookMode) this.showFlowerHints(a);
    // 前回の軌道と着弾点（飛び道具で狙っている間・構えている間）
    const cur = this.battle.weaponFor(a, a.weaponId);
    if (cur.cast === 'hail' && !this.hookAim && !this.hookMode) {
      const r = cur.warhead.zone!.radius, px = 1 / this.cameras.main.zoom;
      g.fillStyle(0x57d9ff, .15).fillCircle(a.x, a.y - 8, r);
      g.lineStyle(2 * px, 0xbafaff, .95).strokeCircle(a.x, a.y - 8, r);
      for (const o of this.battle.hailTargets(a, cur)) {
        const h = this.battle.defOf(o).hitbox;
        g.strokeEllipse(o.x, o.y - h.h / 2, h.w + 12 * px, h.h + 10 * px);
      }
    }
    // 練習場でも狙いのない技の静止した弾を追跡しない。
    if (!this.hookAim && (cur.cast || cur.instant)) return;
    if (!this.hookAim && !cur.melee && !cur.guard && !cur.leap && !cur.breath) this.drawLastShot(g, a);
    // フックを戦場の引きで狙っている間：ロープの行き先（届く距離・刺さる所）を見せる
    if (this.hookAim) {
      const px = 1 / this.cameras.main.zoom;
      const c = this.battle.hookCast(a, a.x + this.hookAim.ux * 100, a.y - this.battle.defOf(a).hitbox.h * 0.6 + this.hookAim.uy * 100);
      const col = c.hit ? 0x8ae860 : 0xff7060;
      // 届く距離いっぱいの薄い線、刺さる所までは太いロープ
      g.lineStyle(1.5 * px, 0xd8c8a0, 0.35);
      const full = hookRange(this.battle.defOf(a));
      g.lineBetween(c.ox, c.oy, c.ox + c.dx * full, c.oy + c.dy * full);
      g.lineStyle(5 * px, 0x1a0e08, 0.6).lineBetween(c.ox, c.oy, c.ax, c.ay);
      g.lineStyle(2.5 * px, col).lineBetween(c.ox, c.oy, c.ax, c.ay);
      // 先：刺さるなら爪（輪と十字）、届かないなら ×
      if (c.hit) {
        g.lineStyle(2.5 * px, col, 1);
        g.strokeCircle(c.ax, c.ay, 6 * px * 2);
        g.fillStyle(col, 1);
        g.fillCircle(c.ax, c.ay, 2.5 * px * 2);
      } else {
        const k = 5 * px * 2;
        g.lineStyle(3 * px, col, 1);
        g.lineBetween(c.ax - k, c.ay - k, c.ax + k, c.ay + k);
        g.lineBetween(c.ax - k, c.ay + k, c.ax + k, c.ay - k);
      }
      return;
    }
    if (this.fortressAim && this.aimable && !this.hookMode) this.drawAimArc(g, a);
    if (this.aimBefore?.view && !this.drawReady) return;
    const geo = barrelGeometry(a);
    const sw = this.battle.weaponFor(a, a.weaponId);
    // 跳躍は自分が飛ぶ軌跡なので着地点まで全部見せる
    const full = (this.config.mode === 'practice' && this.showPrediction) || (!!sw.leap && this.aiming);
    // 線の太さは画面上で一定に見えるよう、拡大率で割る
    const px = 1 / this.cameras.main.zoom;
    if (sw.breath) {
      if (this.aiming || full || this.aimFine !== null) {
        const cone = breathCone(sw.breath, geo.muzzleX, geo.muzzleY, a.angle, a.power, a.facing);
        this.drawBreath(g, cone, cone.reach, true);
      }
      return;
    }
    if (sw.guard) return; // 盾を構える：狙いは無い
    if (sw.iaiBodies) {
      if (!this.aiming && !full && this.aimFine === null) return;
      const def = this.battle.defOf(a);
      const r = iaiRoute(this.battle.terrain, a, def, a.angle, a.facing, sw.iaiBodies);
      const h = def.hitbox.h / 2;
      g.lineStyle(5 * px, sw.fx.color, 0.65).lineBetween(a.x, a.y - h, r.x, r.y - h);
      g.lineStyle(2 * px, 0xffefe5, 1).lineBetween(a.x, a.y - h, r.x, r.y - h);
      g.lineStyle(2 * px, sw.fx.color, 1).strokeEllipse(r.x, r.y, 30, 9);
      for (const o of this.battle.tanks) {
        if (!o.alive || o.hidden || o.team === a.team) continue;
        const od = this.battle.defOf(o);
        if (iaiHits(r, def, o, od)) g.lineStyle(2 * px, sw.fx.color, 0.95).strokeEllipse(o.x, o.y - od.hitbox.h / 2, od.hitbox.w + 14, od.hitbox.h + 10);
      }
      return;
    }
    if (sw.melee) {
      // 斬撃：狙いは不要。引っぱっている間だけ届く範囲を薄く示す（待機中は何も出さない）
      if (!this.aiming) return;
      const box = slashBox(a.x, a.y, a.facing, this.battle.defOf(a), sw);
      g.lineStyle(2 * px, 0xe8f0ff, 0.55);
      g.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      return;
    }
    // 予測線は操作中と練習のときだけ。
    if (!this.aiming && !full && this.aimFine === null) return;
    const key = `${a.x.toFixed(1)}|${a.y}|${a.angle}|${a.power}|${a.weaponId}|${a.facing}|${this.battle.wind}|${this.terrainVersion}`;
    if (key !== this.predictionKey) {
      this.predictionKey = key;
      this.preview = null;
      this.predictionLinks = [];
      if (sw.leap) {
        this.predictionPaths = [simulateLeap(this.battle.terrain, a, sw, a.angle, a.power, a.facing).path];
      } else {
        let pid = 1;
        const p = spawnShot(sw, geo.muzzleX, geo.muzzleY, a.angle, a.power, a.facing, a.id, this.battle.defOf(a).windScale ?? 1, () => pid++);
        // 狙いの線にはエイムアシストを入れない（曲がるのは放ってから。うまく狙えた感じを残す。DECISIONS 237）
        const env = this.battle.env();
        const tr = simulateShot({ ...env, tanks: env.tanks.map((t) => ({ ...t, assist: false })) }, p, true, 4);
        this.predictionPaths = tr.paths;
        this.predictionLinks = [...new Set(tr.links.map((l) => l.tankId))];
      }
    }
    // 連鎖する味方：体のまわりに緑の輪と、頭の上に鎖の印（この狙いだと効果が乗る）
    for (const id of this.predictionLinks) {
      const t = this.battle.tanks[id];
      if (!t?.alive) continue;
      const h = this.battle.defOf(t).hitbox.h;
      const pulse = 0.75 + 0.25 * Math.sin(this.time.now / 140);
      g.lineStyle(2.5 * px, 0x7affc8, 0.9 * pulse);
      g.strokeEllipse(t.x, t.y - h / 2, 30, h + 14);
      const cy = t.y - h - 16;
      const mlk = linkFor(this.battle.defOf(t).id, this.battle.defOf(t).base);
      const mkey = mlk && this.textures.exists(linkIconKey(mlk.kind)) ? linkIconKey(mlk.kind) : 'link_mark';
      if (this.textures.exists(mkey)) {
        let m = this.linkMarks.get(id);
        if (!m) this.linkMarks.set(id, (m = this.add.image(0, 0, mkey).setDepth(58)));
        // 頭の上の印：その味方の連鎖の効果アイコン（DECISIONS 389）
        if (m.texture.key !== mkey) m.setTexture(mkey);
        m.setPosition(t.x, cy - 2 + Math.sin(this.time.now / 220) * 1.5).setDisplaySize(30, 30).setAlpha(pulse).setVisible(true);
        // 名前とひとこと（例「騎士の加護　威力+30%」）
        const def = this.battle.defOf(t);
        const lk = linkFor(def.id, def.base);
        if (lk) {
          let lb = this.linkLabels.get(id);
          if (!lb) {
            lb = this.add.text(0, 0, '', { fontFamily: FONT_JP, fontSize: '10px', color: '#7affc8', align: 'center' }).setOrigin(0.5, 1).setResolution(4).setStroke('#120a10', 3).setDepth(59);
            this.linkLabels.set(id, lb);
          }
          // 段階（付与・変化・覚醒）と名前・ひとこと。2人目は重ねがけ（威力+25%）
          const second = this.predictionLinks.indexOf(id) === 1;
          const rest = lk.also?.length ? `　＋${linkShort({ ...lk, kind: lk.also[0].kind, value: lk.also[0].value, also: lk.also.slice(1) })}` : '';
          const txt = `【${LINK_TIER_NAME[def.rarity]}】${lk.name}${rest}${second ? `\nコンボ×2！ 威力+${Math.round(LINK_STACK_POWER * 100)}%` : ''}`;
          if (lb.text !== txt) lb.setText(txt).setColor('#' + LINK_TIER_COLOR[def.rarity].toString(16).padStart(6, '0'));
          lb.setPosition(t.x, cy - 16).setVisible(true);
        }
      } else {
        g.lineStyle(1.8 * px, 0x7affc8, 1);
        g.strokeCircle(t.x - 4, cy, 5);
        g.strokeCircle(t.x + 4, cy, 5);
      }
    }
    if (!sw.leap && isStraightShot(sw) && a.power < POWER_MAX) this.drawStraightRange(g, a, sw, geo.muzzleX, geo.muzzleY, px);
    // 角度を変えずに精密に切り替えたときも表示だけを更新。静止中は距離を測り直さない。
    const fine = this.aimFine !== null;
    const guideMult = this.battle.defOf(a).guideMult ?? 1;
    let paths: readonly ReturnType<typeof aimGuidePath>[] = this.predictionPaths;
    if (!full) {
      if (!this.preview || this.preview.fine !== fine || this.preview.guideMult !== guideMult) {
        const first = this.predictionPaths[0] ?? [];
        this.preview = { fine, guideMult, paths: [aimGuidePath(first, guideMult, fine)] };
      }
      paths = this.preview.paths;
    }
    for (const path of paths) {
      const n = path.length;
      if (n < 2) continue;
      // 金色の実線。精密時は水色にして、予測の終わりは薄くする。
      const color = this.aimFine !== null ? 0x8ff0ff : sw.leap?.passThrough ? sw.fx.color : 0xffde58;
      const start = full ? n - 1 : Math.floor((n - 1) * 0.76);
      const stroke = (w: number, tint: number, alpha: number) => {
        g.lineStyle(w * px, tint, alpha).beginPath().moveTo(path[0].x, path[0].y);
        for (let i = 1; i <= start; i++) g.lineTo(path[i].x, path[i].y);
        g.strokePath();
        for (let i = start + 1; i < n; i++) {
          const fade = (n - i) / (n - start);
          g.lineStyle(w * px, tint, alpha * fade).lineBetween(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y);
        }
      };
      stroke(6, 0x28142c, 0.55);
      stroke(3.6, color, 0.96);
      stroke(1.4, 0xfffdec, 0.9);
      const end = path[path.length - 1];
      if (sw.smoke && end && (full || path.length === this.predictionPaths[0]?.length)) {
        const at = smokeLanding(this.battle.terrain, a, end);
        if (!at) continue;
        const color = 'boost' in sw.smoke ? 0x61ffcf : 0xc69aff;
        g.lineStyle(2 * px, color, 1).strokeEllipse(at.x, at.y, 30, 9);
        if ('radius' in sw.smoke) {
          const cy = at.y - this.battle.defOf(a).hitbox.h / 2;
          g.lineStyle(1.5 * px, color, 0.65).strokeCircle(at.x, cy, sw.smoke.radius);
          const o = flashTarget(at, a, this.battle.tanks, sw.smoke.radius, (t) => this.battle.defOf(t));
          if (o) {
            const h = this.battle.defOf(o).hitbox.h;
            g.lineStyle(2 * px, 0xffc557, 1).strokeEllipse(o.x, o.y - h / 2, h + 5, h + 10);
          }
        }
      } else if (full && end) {
        g.lineStyle(2.5 * px, 0xd8484a, 1);
        g.strokeCircle(end.x, end.y, 5);
      }
    }
  }

  /** クリティカル・撃破時：着弾点へズームアップしてスロー演出 */
  startCinematic(x: number, y: number, zoom: number, ms: number, slow: number) {
    if (!this.evMine) return;
    const now = this.time.now;
    const until = now + ms;
    if (this.cinematic && this.cinematic.zoom >= zoom && this.cinematic.until > until) return;
    this.cinematic = { x, y, until, zoom };
    this.camPoint.set(this.camPoint.x + (x - this.camPoint.x) * 0.6, this.camPoint.y + (y - this.camPoint.y) * 0.6);
    this.slowMo = Math.max(this.slowMo, (ms / 1000) * 0.9);
    this.slowSpeed = slow;
    this.cameras.main.zoomTo(zoom, 170, 'Cubic.easeOut', true);
    this.events.emit('cinematic', true);
  }

  private endCinematic() {
    this.cinematic = null;
    this.slowSpeed = 0.3;
    this.cameras.main.zoomTo(this.zoomLevel, 380, 'Cubic.easeInOut', true);
    this.events.emit('cinematic', false);
  }

  private centerCamera() {
    const cam = this.cameras.main;
    // HUDに隠れない領域の中心に合わせる（演出中は画面中央）
    const offset = this.cinematic ? 0 : (HUD_BOTTOM - HUD_TOP) / 2 / cam.zoom;
    cam.centerOn(this.camPoint.x, this.camPoint.y + offset);
  }

  private updateCamera(dt: number) {
    const b = this.battle;
    let tx: number;
    let ty: number;
    const now = this.time.now;
    if (this.cinematic && now > this.cinematic.until) this.endCinematic();
    if (b.realtime && this.manualPan && now - this.panAt > 2500) this.manualPan = null;
    if (this.cinematic) {
      tx = this.cinematic.x;
      ty = this.cinematic.y;
    } else if (b.realtime && !AUTO_PLAYER && !this.manualPan) {
      // リアルタイム：操作中のキャラクターを中心に、いちばん近い敵の方を少し多めに映す
      const a = b.active?.alive ? b.active : (b.tanks.find((t) => t.alive && t.team === PLAYER_TEAM) ?? b.tanks[0]);
      const foes = b.tanks.filter((t) => t.alive && t.team !== a.team);
      const near = foes.length ? foes.reduce((p, c) => (Math.abs(p.x - a.x) < Math.abs(c.x - a.x) ? p : c)) : null;
      tx = a.x + (near ? Phaser.Math.Clamp((near.x - a.x) * 0.35, -170, 170) : a.facing * 60);
      ty = a.y - 40;
    } else if (b.projectiles.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const p of b.projectiles) {
        sx += p.x + p.vx * 0.25;
        sy += p.y + p.vy * 0.15;
      }
      tx = sx / b.projectiles.length;
      // 高い弾道でも地面が視界に残るよう、地表から一定以上は上に追わない（高度はHUDの↑表示）
      const ground = b.terrain.firstSolidBelow(Phaser.Math.Clamp(tx, 0, b.terrain.width - 1), 0);
      const ref = ground >= 0 ? Math.min(ground, (b.active?.y ?? ground)) : (b.active?.y ?? 200);
      ty = Math.max(ref - 95 + Math.max(0, (2 - this.zoomLevel) * 80), sy / b.projectiles.length);
      this.manualPan = null;
    } else if (this.impactHold && now < this.impactHold.until) {
      // 着弾の間（DECISIONS 477）：弾が消えてもすぐ次へ動かず、当たった所を少し見せる
      tx = this.impactHold.x;
      ty = this.impactHold.y;
    } else if (this.focus && now < this.focus.until) {
      tx = this.focus.x;
      ty = this.focus.y;
    } else if (this.manualPan) {
      tx = this.manualPan.x;
      ty = this.manualPan.y;
    } else {
      const a = b.active ?? b.tanks[0];
      tx = a.x;
      ty = a.y - 30;
    }
    const k = 1 - Math.exp(-dt * (this.cinematic ? 14 : b.realtime && !AUTO_PLAYER ? 5 : b.projectiles.length > 0 ? 7 : now < this.turnPanUntil ? 6 : 4));
    this.camPoint.x += (tx - this.camPoint.x) * k;
    this.camPoint.y += (ty - this.camPoint.y) * k;
    this.centerCamera();
    const cam = this.cameras.main;
    const W = b.terrain.width;
    const H = b.terrain.height;
    services.bg?.setView((cam.midPoint.x) / W, Math.min(1, Math.max(0, cam.midPoint.y / H)), cam.zoom);
  }

  /** 空爆の爆撃機（演出のみ）：着弾点の上空を横切る。わざの名前で流れ星・冥竜・飛竜を出し分ける（DECISIONS 482） */
  private flyBomber(x: number) {
    const y = Math.max(-150, this.cameras.main.worldView.y + 20);
    const def = TANKS[this.lastShooterDef];
    flyRaid(this, x, y, raidLook(def?.weaponNames?.airstrike));
  }

  private shake(amount: number, ms = 220) {
    if (!settings.shake || !this.evMine) return;
    this.cameras.main.shake(ms, Math.min(0.03, amount * 0.0018));
  }

  /** 砲台のHPの帯（砲台の上） */
  private drawTurretBar(id: number, x: number, y: number, hp: number) {
    const v = this.turretViews.get(id);
    if (!v) return;
    const k = Math.max(0, Math.min(1, hp / v.maxHp));
    v.bar.clear();
    v.bar.fillStyle(0x1a0e08, 0.9).fillRect(x - 13, y - v.top, 26, 4);
    v.bar.fillStyle(k > 0.5 ? 0xffc070 : k > 0.25 ? 0xff9040 : 0xff4040, 1).fillRect(x - 12, y - v.top + 1, Math.max(1, Math.round(24 * k)), 2);
  }

  /** 使い魔の動きを1回流してから待機に戻る（絵が無ければ何もしない） */
  private familiarPlay(v: { sprite?: Phaser.GameObjects.Sprite; kind: string }, a: FamiliarAnim, then: FamiliarAnim | null = 'idle') {
    const sp = v.sprite;
    if (!sp?.active) return;
    sp.play(familiarAnimKey(v.kind, a));
    sp.off('animationcomplete');
    if (then) sp.once('animationcomplete', () => sp.active && sp.play(familiarAnimKey(v.kind, then)));
  }
  /** 使い魔を向かせる（左なら -1） */
  private familiarFace(v: { body: Phaser.GameObjects.Container; base: number }, dir: number) {
    v.body.setScale((dir < 0 ? -1 : 1) * v.base, v.base);
  }

  private popup(p: Popup) {
    this.popups.push(p);
  }
  /** ダメージの種類 → 数字の見た目（DECISIONS 489）。毒と炎上、場の火・吹雪・瘴気、命を燃やす（自分へのダメージ）を見分ける */
  private damageLook(e: Extract<BattleEvent, { type: 'damage' }>, t: TankState): Popup['look'] {
    switch (e.hitType) {
      case 'poison':
        return t.poison?.burn ? 'fire' : 'poison';
      case 'chain':
        return 'chain';
      case 'counter':
        return 'counter';
      case 'zone': {
        const z = this.battle.zones.find((q) => Math.abs(t.x - q.x) <= q.radius && Math.abs(t.y - q.y) <= q.radius && q.kind !== 'heal' && q.kind !== 'magnet');
        if (z) return z.kind === 'fire' ? 'fire' : z.kind === 'miasma' ? 'miasma' : 'ice';
        // 場の外で自分が受けた＝命を燃やす（イグニスなど）
        return 'fire';
      }
      default:
        return undefined;
    }
  }
  /** 状態の札（DECISIONS 477）：大きな見せ場の文字はそのまま、細かい状態は小さな札で横に並べる */
  private tag(p: Popup) {
    this.popups.push(p.big ? p : { ...p, kind: 'tag' });
  }
  /** 着弾の「間」（DECISIONS 477）：当たった所でカメラを少し止める */
  private impactHold: { x: number; y: number; until: number } | null = null;
  /** 続けて討伐した数（大きな敵。雑魚は killBurst） */
  private killChain = { n: 0, at: -1e9 };
  /** 着弾点を映す間は、揺れや急なズームを加えず命中の重さだけを停止時間に反映する。 */
  private impactBeat(x: number, y: number, weight: number) {
    if (!this.evMine) return;
    const now = this.time.now;
    const ms = 500 + Math.min(1, weight) * 450;
    if (!this.impactHold || this.impactHold.until < now + ms) this.impactHold = { x, y: y - 10, until: now + ms };
    // 軽い当たりは止めない。
    if (weight >= 0.06) this.stopFor(Math.min(110, 30 + weight * 160));
  }

  /** 群れ（DECISIONS 338）：続けて倒した雑魚の数（少し間が空くと区切る）と、この戦闘で倒した数 */
  private killBurst = { n: 0, at: 0, x: 0, y: 0 };
  swarmKills = 0;
  private mobKilled(t: TankState, cause: 'hp' | 'fall'): void {
    this.swarmKills++;
    const kb = this.killBurst;
    kb.n++;
    kb.at = this.time.now;
    kb.x = kb.n === 1 ? t.x : kb.x + (t.x - kb.x) / kb.n;
    kb.y = kb.n === 1 ? t.y : kb.y + (t.y - kb.y) / kb.n;
    if (cause === 'hp') this.effects.mobPop(t.x, t.y - 10, -t.facing, kb.n >= 3);
    if (kb.n <= 6 || kb.n % 3 === 0) audio.destroyed();
    if (this.evMine) haptic(kb.n >= 3 ? 'heavy' : 'light');
    this.events.emit('mobKill', this.swarmKills, kb.n);
  }
  /** まとめて倒した：少し間が空いたら「◯体撃破！」。多いほど派手に（毎フレーム） */
  private flushKillBurst(): void {
    const kb = this.killBurst;
    if (kb.n === 0 || this.time.now - kb.at < 260) return;
    const n = kb.n;
    kb.n = 0;
    if (n < 2) return;
    const y = Math.min(kb.y, this.battle.terrain.height) - 60;
    this.popup({ x: kb.x, y, text: n >= 8 ? `${n}体撃破！！ 殲滅！` : n >= 5 ? `${n}体撃破！！` : `${n}体撃破！`, color: n >= 5 ? 0xffe060 : 0xffb050, big: true });
    this.events.emit('multiKill', n);
    if (n >= 4) {
      this.bgFlash(Math.min(2, 0.6 + n * 0.15));
      this.stopFor(Math.min(200, 40 + n * 15));
      this.startCinematic(kb.x, kb.y - 12, Math.min(3, 2.2 + n * 0.08), 700 + Math.min(600, n * 60), 0.3);
    }
  }

  // ---------- イベント → 演出 ----------
  private handleEvents(events: BattleEvent[]) {
    for (const e of events) this.handleEvent(e);
  }

  /** 戦闘の出来事を受け取る。使い魔の射撃があれば、そこから先は見せ場として1発ずつ順に出す（ターン制のみ） */
  private feedEvents(events: BattleEvent[]) {
    // skillUsed は成功した操作の末尾。演出だけを先に開始し、発射や効果が出るコマまで次の物理ステップを止める。
    // 遠距離は実際の着弾を待つ。開花・煙幕・花火はそれぞれの戦闘イベントに同期する。
    const cast = events.find(e => e.type === 'skillUsed');
    if (!this.battle.realtime && cast?.type === 'skillUsed' && !this.castEvents) {
      const d = this.battle.defOf(this.tank(cast.unitId));
      const a = d.rarity === 'SSR' && signatureAccent(d, cast.weaponId);
      if (a && this.time.now - this.lastSpecial >= 850) {
        this.handleEvent(cast);
        this.castEvents = events.filter(e => e !== cast);
        this.acc = 0;
        this.holdFor(a.duration * castBeat(a.motif));
        return;
      }
    }
    // 本当に飛んでいく使い魔の弾（aimed）は、見せ場の作り物の弾を出さない（DECISIONS 441）
    const isShot = (e: BattleEvent) => (e.type === 'turret' && e.state === 'shot' && !e.aimed && e.tx !== undefined && e.ty !== undefined) || this.isStormPulse(e) || e.type === 'turnEffect';
    const k = this.battle.realtime ? -1 : events.findIndex(isShot);
    if (k < 0) return this.handleEvents(events);
    this.handleEvents(events.slice(0, k));
    const segs: BattleEvent[][] = [];
    for (const e of events.slice(k)) {
      // 「〜の番」の知らせは、ターン始めの効果を全部見せ終えてから
      if (isShot(e) || e.type === 'turnStart' || !segs.length) segs.push([e]);
      else segs[segs.length - 1].push(e);
    }
    this.turretShow = segs;
    this.playTurretShot();
  }

  /** 見せ場の1発：寄る → 構える → 飛ぶ → 当たる → 少し待って次へ（速さ 2・3倍では短く） */
  private playTurretShot(): void {
    const seg = this.turretShow?.shift();
    if (!seg) {
      this.turretShow = null;
      if (this.focus) this.focus.until = this.time.now + 350;
      return;
    }
    const shot = seg[0];
    if (this.isStormPulse(shot)) return this.playStormShow(seg);
    if (shot.type === 'turnEffect') return this.playTurnEffect(shot, seg.slice(1));
    if (shot.type !== 'turret' || shot.tx === undefined || shot.ty === undefined) {
      this.handleEvents(seg);
      return this.playTurretShot();
    }
    // 使い魔・雷は誰の手番でも働く（DECISIONS 284）。回数が増えたので見せ場は短め（0.7倍）
    const k = 0.7 / Math.max(1, this.battle.atb ? this.atbSpeed * 0.75 : 1);
    const { x, y, tx, ty } = { x: shot.x, y: shot.y - 20, tx: shot.tx, ty: shot.ty };
    const v = this.turretViews.get(shot.id);
    // 1) 使い魔へカメラを寄せる
    this.focus = { x: (x + tx) / 2 * 0.25 + x * 0.75, y: y - 10, until: this.time.now + 60_000 };
    this.popup({ x, y: shot.y - 40, text: shot.kind === 'shadow' ? '影の兵の攻撃！' : '使い魔の攻撃！', color: shot.kind === 'shadow' ? 0xc080ff : 0xffc070 });
    this.time.delayedCall(480 * k, () => {
      // 2) 構える（震えて、筒先が光る）
      if (v?.body.active) {
        this.familiarFace(v, tx < shot.x ? -1 : 1);
        if (v.sprite) this.familiarPlay(v, 'aim', null);
        else this.tweens.add({ targets: v.body, scaleY: { from: 1.4, to: 1.15 }, duration: 160 * k, yoyo: true, ease: 'Sine.easeInOut' });
      }
      this.time.delayedCall(260 * k, () => {
        audio.split();
        const dir = Math.sign(tx - x) || 1;
        if (v?.body.active) {
          this.familiarPlay(v, 'shoot');
          this.tweens.add({ targets: v.body, x: shot.x - dir * 4, duration: 70, yoyo: true });
        }
        this.effects.splitBurst(x + dir * 12, y + 4, 0xfff0a0);
        // 3) 弾が山なりに飛ぶ（カメラが追う）
        const ball = this.add.container(x, y).setDepth(40);
        const glow = this.add.circle(0, 0, 9, 0xffc070, 0.35);
        ball.add(glow);
        // 弾の絵（回る真鍮の玉。DECISIONS 265）があれば、それを飛ばす。無ければ光る玉
        const shotImg = this.textures.exists('fam_shot') && this.anims.exists('fam_shot_spin') ? this.add.sprite(0, 0, 'fam_shot').setScale(0.5).play('fam_shot_spin') : null;
        if (shotImg) ball.add(shotImg);
        else ball.add(this.add.circle(0, 0, 4.5, 0xfff0c0, 1).setStrokeStyle(1.5, 0x8a4a18));
        const dist = Math.hypot(tx - x, ty - y);
        const apex = Math.min(y, ty) - Math.max(60, dist * 0.35);
        const dur = Math.max(520, Math.min(900, dist * 1.6)) * k;
        let lastTrail = 0;
        this.tweens.addCounter({
          from: 0, to: 1, duration: dur, ease: 'Linear',
          onUpdate: (tw) => {
            const t = tw.getValue() ?? 0;
            const u = 1 - t;
            // 2次ベジェ（始点・頂点・終点）
            const cx = (x + tx) / 2;
            const px = u * u * x + 2 * u * t * cx + t * t * tx;
            const py = u * u * y + 2 * u * t * apex + t * t * ty;
            ball.setPosition(px, py);
            glow.setScale(1 + Math.sin(t * 20) * 0.15);
            // 弾の絵は進む向きへ（尾が後ろに来る）
            if (shotImg) {
              const ddx = 2 * u * (cx - x) + 2 * t * (tx - cx);
              const ddy = 2 * u * (apex - y) + 2 * t * (ty - apex);
              shotImg.setRotation(Math.atan2(ddy, ddx));
            }
            if (this.focus) {
              this.focus.x = px;
              this.focus.y = py;
            }
            if (t - lastTrail > 0.05) {
              lastTrail = t;
              const dot = this.add.circle(px, py, 3, 0xffe0b0, 0.8).setDepth(39);
              this.tweens.add({ targets: dot, alpha: 0, scale: 0.3, duration: 260, onComplete: () => dot.destroy() });
            }
          },
          onComplete: () => {
            ball.destroy();
            // 4) 当たり：その1発ぶんの出来事（ダメージ・倒れた・壊れた など）をここで出す
            this.effects.splitBurst(tx, ty, 0xffc070);
            if (this.focus) {
              this.focus.x = tx;
              this.focus.y = ty - 10;
            }
            this.handleEvents(seg.slice(1));
            // 5) 少し待って次の1発（最後なら戦闘に戻る）
            this.time.delayedCall(520 * k, () => this.playTurretShot());
          },
        });
      });
    });
  }

  /**
   * ターンの始めに働く効果の見せ場（ターン制のみ。DECISIONS 282）。どの効果も同じ決まりで見せる：
   * 1) 効果が起きる場所へカメラが寄る 2) 効果の名前を出す 3) 効果の色の光 4) 数字（ダメージ・回復）や状態 → 少し待って次へ。
   * 使い魔の射撃・雷雲の雷も、同じ順番（寄る → 名前 → 演出 → 数字）の特別版。
   */
  private playTurnEffect(e: Extract<BattleEvent, { type: 'turnEffect' }>, rest: BattleEvent[]) {
    const k = 1 / Math.max(1, this.battle.atb ? this.atbSpeed * 0.75 : 1);
    const { text, color } = this.turnEffectLabel(e);
    this.focus = { x: e.x, y: e.y, until: this.time.now + 60_000 };
    // カメラが着いてから名前を出す（大きめの文字）
    this.time.delayedCall(220 * k, () => this.popup({ x: e.x, y: e.y - 30, text, color, big: true }));
    this.time.delayedCall(600 * k, () => {
      // 効果の色の光：足もとから広がる輪と、立ちのぼる光
      const ring = this.add.circle(e.x, e.y + 14, 14, color, 0).setStrokeStyle(3, color, 0.9).setDepth(60).setBlendMode(blend.glow);
      this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 520, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
      const glow = this.add.rectangle(e.x, e.y, 30, 50, color, 0.4).setDepth(60).setBlendMode(blend.glow);
      this.tweens.add({ targets: glow, y: e.y - 24, scaleX: 0.3, alpha: 0, duration: 560, ease: 'Quad.easeIn', onComplete: () => glow.destroy() });
      const hurt = e.kind === 'poison' || e.kind === 'fireZone' || e.kind === 'frostZone';
      if (hurt) this.shake(2, 90);
      if (e.kind === 'rally') audio.buff();
      else if (!hurt && e.kind !== 'keg') audio.heal();
      // 4) その効果の出来事（数字・状態・爆発など）
      this.handleEvents(rest);
      this.time.delayedCall((e.kind === 'keg' ? 700 : 520) * k, () => this.playTurretShot());
    });
  }

  /** ターンの始めの効果の名前と色 */
  private turnEffectLabel(e: Extract<BattleEvent, { type: 'turnEffect' }>): { text: string; color: number } {
    const src = this.battle.tanks[e.sourceId];
    const def = src ? this.battle.defOf(src) : undefined;
    switch (e.kind) {
      case 'keg':
        return { text: `${def ? weaponLabel(def, 'powder_keg', WEAPONS.powder_keg.name) : WEAPONS.powder_keg.name}が爆発！`, color: 0xff9050 };
      case 'sanctuary':
        return { text: `${def ? weaponLabel(def, 'sanctuary', WEAPONS.sanctuary.name) : WEAPONS.sanctuary.name}の癒し`, color: 0xfff0b0 };
      case 'healZone':
        return { text: '癒しの場', color: 0xffb0d8 };
      case 'fireZone':
        return { text: '火の海', color: 0xff7040 };
      case 'frostZone':
        return { text: '吹雪', color: 0xa8e0ff };
      case 'poison':
        return { text: '毒', color: 0xb070ff };
      case 'bloom':
        return { text: '花の再生', color: 0xff9fd0 };
      case 'regen': {
        // 生まれ持った特性なら特性の名前（祈り・契約の加護 など）、祝福で付いたものなら祝福の名前
        const base = src ? TANKS[src.defId] : undefined;
        return { text: base?.regen ? base.trait.name : '癒しの祝福', color: 0x9af0a0 };
      }
      case 'rally':
        return { text: `${src ? (TANKS[src.defId]?.trait.name ?? '号令') : '号令'}！`, color: 0xffd060 };
    }
  }

  /** 雷雲の雷（毎ターンの始めに敵2体へ落ちる）の出来事か */
  private isStormPulse(e: BattleEvent): boolean {
    return e.type === 'field' && e.kind === 'storm' && e.state === 'pulse' && !!e.points?.length;
  }

  /** 雷1本：雷雲から太い雷が落ち、光の柱が少し残る（DECISIONS 280） */
  private stormStrike(x: number, y: number) {
    const top = Math.min(this.stormCloudY, y - 60);
    this.effects.lightning(x + 14, top, x, y, 0x9ad8ff);
    this.effects.lightning(x - 10, top + 10, x, y, 0xd8f0ff);
    this.time.delayedCall(120, () => this.effects.lightning(x + 4, top + 4, x, y, 0x9ad8ff));
    const pillar = this.add.rectangle(x, (top + y) / 2, 16, y - top, 0xbfe6ff, 0.55).setDepth(70).setBlendMode(blend.glow);
    this.tweens.add({ targets: pillar, scaleX: 0.15, alpha: 0, duration: 650, ease: 'Quad.easeIn', onComplete: () => pillar.destroy() });
    this.effects.splitBurst(x, y, 0x9ad8ff);
    const flash = this.add.circle(x, y, 34, 0xe8f6ff, 0.9).setDepth(71).setBlendMode(blend.glow);
    this.tweens.add({ targets: flash, scale: 2.2, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
    this.bgFlash(0.5);
    audio.split();
  }

  /**
   * 雷雲の見せ場（ターン制）：使い魔の射撃と同じく戦闘を止め、雷雲と雷の落ちる敵が入るようにカメラを寄せ、
   * 「〜の雷！」の文字 → 1体ずつ雷 → その雷のダメージ、の順に見せる。呼んだ直後は固有スキルの帯が消えるのを待つ（DECISIONS 280）
   */
  private playStormShow(seg: BattleEvent[]) {
    const e = seg[0];
    if (e.type !== 'field' || !e.points?.length) {
      this.handleEvents(seg);
      return this.playTurretShot();
    }
    const k = 0.7 / Math.max(1, this.battle.atb ? this.atbSpeed * 0.75 : 1);
    const pts = e.points;
    const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const wait = Math.max(0, this.stormPlacedAt + 1300 - this.time.now);
    this.time.delayedCall(wait, () => {
      this.focus = { x: mx, y: (my + Math.min(this.stormCloudY, my - 60)) / 2, until: this.time.now + 60_000 };
      const def = this.battle.defOf(this.tank(e.ownerId));
      this.popup({ x: mx, y: Math.min(...pts.map((p) => p.y)) - 46, text: `${weaponLabel(def, 'storm_cloud', WEAPONS.storm_cloud.name)}の雷！`, color: 0x9ad8ff });
      pts.forEach((p, i) =>
        this.time.delayedCall((520 + i * 320) * k, () => {
          this.stormStrike(p.x, p.y);
          if (i === pts.length - 1) {
            // 雷のダメージ（倒れた なども）は落ちたあとに出す
            this.handleEvents(seg.slice(1));
            this.time.delayedCall(700 * k, () => this.playTurretShot());
          }
        }),
      );
    });
  }

  private tank(id: number): TankState {
    return this.battle.tanks[id];
  }

  /**
   * いま処理している出来事が、操作中のキャラに関わるか。リアルタイムでは、関わらない出来事の
   * 画面の揺れ・ズームアップとスロー・一瞬の停止・画面の光を抑える（敵と仲間の撃ち合いで画面が暴れないように）。
   */
  private evMine = true;
  /** 弾の持ち主（分裂・跳弾の出来事には持ち主が無いので、生まれたときに覚える） */
  private projOwner = new Map<number, number>();
  /** 最後に当てたキャラ（倒したのが誰か） */
  private lastHitBy = new Map<number, number>();
  private isMine(e: BattleEvent): boolean {
    const b = this.battle;
    if (e.type === 'projectileSpawn') {
      const owner = b.projectiles.find((p) => p.id === e.projId)?.ownerId ?? (e.parentId !== undefined ? this.projOwner.get(e.parentId) : undefined);
      if (owner !== undefined) this.projOwner.set(e.projId, owner);
    }
    if (e.type === 'damage' && e.sourceId >= 0) this.lastHitBy.set(e.unitId, e.sourceId);
    if (!b.realtime || AUTO_PLAYER || e.type === 'battleEnd') return true;
    const me = b.activeId;
    // 倒れた：最後に当てたのが操作中のキャラなら、そのキャラの手柄として演出する
    if (e.type === 'destroyed' && this.lastHitBy.get(e.unitId) === me) return true;
    const ev = e as Partial<Record<'unitId' | 'sourceId' | 'ownerId' | 'targetId' | 'guardId' | 'directTankId' | 'projId', number>>;
    const ids = [ev.unitId, ev.sourceId, ev.ownerId, ev.targetId, ev.guardId, ev.directTankId, ev.projId !== undefined ? this.projOwner.get(ev.projId) : undefined];
    return ids.includes(me);
  }
  /** 一瞬止める（ヒットストップ）。操作中のキャラに関わる出来事だけ */
  /** 戦闘の時間を止める（開始の演出のあいだ。DECISIONS 477） */
  holdFor(ms: number) {
    this.hitStop = Math.max(this.hitStop, ms);
  }
  private stopFor(ms: number) {
    if (this.evMine) this.hitStop = Math.max(this.hitStop, ms);
  }
  /** 背景を光らせる。操作中のキャラに関わる出来事だけ */
  private bgFlash(k: number) {
    if (this.evMine) services.bg?.flash(k);
  }

  private handleEvent(e: BattleEvent) {
    this.evMine = this.isMine(e);
    // 近距離では発射の反動が着弾まで残ることがある（DECISIONS 667）。
    if (this.evMine && (e.type === 'explosion' || e.type === 'bounce' || e.type === 'damage' ||
        e.type === 'wall' || e.type === 'island' || (e.type === 'keg' && e.state === 'blown'))) {
      this.cameras.main.shakeEffect.reset();
    }
    // 左下の戦闘ログへ（演出と同じ順・同じ時に。DECISIONS 647）
    this.events.emit('battleLog', e);
    try {
      this.handleEventInner(e);
    } finally {
      this.evMine = true;
    }
  }

  /** 紅月一閃。戦闘の進行に合わせて一筋が走り、細い残光を残してからダメージが入る。 */
  private smokeFlash(id: number, at: { x: number; y: number }, hit: boolean) {
    const terrain = this.battle.terrain;
    const veil = this.add.rectangle(terrain.width / 2, terrain.height / 2, terrain.width + 2200, terrain.height + 1800, 0x060214, 0.9).setDepth(SPECIAL_BACKDROP_DEPTH).setName('shino-veil');
    this.startCinematic(at.x, at.y, Math.min(3.4, this.zoomLevel * 1.3 + 0.15), 1440, 0.3);
    const moon = filmSprite(this, 'moon')?.setPosition(at.x, at.y).setDepth(SPECIAL_BACKDROP_DEPTH + .05);
    audio.heroChord([196, 147, 98]);
    // 近距離で投げると発射時の光が残ったままスローになる。暗幕の奥で消す。
    for (const fx of this.fxSprites) if (fx.start === ASTRAL.gate) fx.img.setDepth(SPECIAL_BACKDROP_DEPTH - 0.1);
    this.acc = 0; // 倍速で残ったシミュレーション時間を暗転直後にまとめて使わない。
    let cut: Phaser.GameObjects.Graphics | undefined;
    const drawCut = () => {
      this.views[id]?.fire(false);
      audio.iaiDraw(hit);
      const cut = this.add.graphics().setPosition(at.x, at.y).setDepth(SPECIAL_BACKDROP_DEPTH + 0.2).setRotation(-0.24).setName('shino-cut');
      const span = 600 / this.cameras.main.zoom;
      for (const [width, color, alpha] of [[32, 0x8e28ff, 0.18], [13, 0xff387a, 0.5], [5, 0xffbe66, 1], [1.8, 0xffffff, 1]]) {
        cut.fillStyle(color, alpha).fillTriangle(-span, 0, 0, -width, span, 0).fillTriangle(-span, 0, 0, width, span, 0);
      }
      cut.fillStyle(0xfff2c2).fillTriangle(-4, 0, 0, -54, 4, 0).fillTriangle(-4, 0, 0, 54, 4, 0);
      if (hit) this.playFx('slash', at.x, at.y, 100, SPECIAL_BACKDROP_DEPTH + 0.1);
      return cut;
    };
    this.flashCues.push(progress => {
      const width = 1240 / this.cameras.main.zoom;
      moon?.setFrame(filmFrame(progress)).setDisplaySize(width, width * 9 / 16).setAlpha(Math.min(1, progress * 7));
      if (progress < 0.3) return;
      const line = cut ??= drawCut();
      const sweep = Math.min(1, (progress - 0.3) / 0.15);
      const fade = Math.max(0, (progress - 0.53) / 0.47);
      line.setScale(1 - (1 - sweep) ** 3, 1 - 0.93 * fade).setAlpha(1 - 0.65 * fade);
      if (progress < 1) return;
      line.destroy();
      if (hit) audio.impactBass(82);
      this.tweens.add({ targets: moon ? [veil, moon] : veil, alpha: 0, duration: 280, onComplete: () => { veil.destroy(); moon?.destroy(); } });
      if (!hit) this.popup({ x: at.x, y: at.y - 30, text: '範囲外', color: 0xcdb4ff });
    });
  }

  get specialHudAlpha(): number {
    return this.portraitStrike ? 0 : this.special?.hudAlpha ?? 1;
  }

  private showSpecial(kind: ConstructorParameters<typeof HeroSpecial>[1], caster?: TankState) {
    this.special?.destroy();
    const shot = typeof kind === 'object' && kind.motif === 'drake'
      ? this.battle.projectiles.find(p => p.ownerId === caster?.id && p.breath) : undefined;
    const hailRadius = caster && typeof kind === 'object' && kind.motif === 'wolf'
      ? this.battle.weaponFor(caster, 'blizzard').warhead.zone?.radius : undefined;
    this.special = new HeroSpecial(this, kind, caster, shot, hailRadius);
    if (caster) this.special.inFlight = () => this.battle.projectiles.some(p => p.ownerId === caster.id);
    this.lastSpecial = this.time.now;
  }

  private handleEventInner(e: BattleEvent) {
    switch (e.type) {
      case 'skillUsed': {
        const t = this.tank(e.unitId);
        const def = this.battle.defOf(t);
        const accent = signatureAccent(def, e.weaponId);
        // 開花・花火・一閃の本演出は発射後の別イベント。カットインは発射時に一度だけ。
        const separate = e.weaponId === 'bloom' || e.weaponId === 'night_fireworks' || e.weaponId === 'smoke_flash';
        if (this.evMine && def.rarity === 'SSR' && Object.hasOwn(SSR_FILMS, def.id) &&
            (separate || (accent && this.time.now - this.lastSpecial >= 850)) && this.textures.exists(portraitKey(def.id))) {
          const ms = accent ? Math.min(690, accent.duration * castBeat(accent.motif)) : 610;
          this.portraitStrike?.destroy();
          this.portraitStrike = new PortraitStrike(this, def, weaponLabel(def, e.weaponId, WEAPONS[e.weaponId].name),
            accent?.color ?? 0xb43866, accent?.light ?? 0xffdf9e, ms);
        }
        if (e.weaponId === 'bloom') {
          this.views[t.id]?.fire(true);
          this.showSpecial('flower');
          const frame = this.specialFrame();
          this.startCinematic(frame.x, frame.y, frame.zoom, 1450, 1);
          this.manualPan = null;
          if (this.cinematic) this.setZoom(this.userZoom, false, true);
          break;
        }
        if (!accent || !this.evMine) break;
        if (this.battle.defOf(t).rarity !== 'SSR') {
          // R・SRの発動は操作・カメラ・物理を止めない。連続した場合は次の技に譲る。
          if (!this.special || this.special.shared) {
            this.special?.destroy();
            this.special = new HeroSpecial(this, accent, t);
            this.special.inFlight = () => this.battle.projectiles.some(p => p.ownerId === t.id);
          }
          break;
        }
        if (this.time.now - this.lastSpecial < 850) break;
        this.showSpecial(accent, t);
        let zoom = Math.min(3.4, this.zoomLevel * accent.zoom + 0.15);
        if (accent.motif === 'wolf') {
          const radius = this.battle.weaponFor(t, e.weaponId).warhead.zone!.radius;
          this.views[t.id]?.fire(true);
          this.startCinematic(t.x, t.y - 30, Math.min(2.45, 492 / radius), accent.duration * .88, 1);
          break;
        }
        const cone = this.special?.breathShot?.breath;
        if (cone) {
          // 横撃ちも真上撃ちも、口と扇の先が同じ画面に収まる距離にする。
          const reach = cone.reach, dx = Math.cos(cone.angle), dy = Math.sin(cone.angle);
          const span = reach * Math.sin(cone.half);
          zoom = Math.min(zoom, 905 / (reach * Math.abs(dx) + 2 * span * Math.abs(dy)),
            542 / (reach * Math.abs(dy) + 2 * span * Math.abs(dx)));
          this.startCinematic(cone.x + dx * reach * .39, cone.y + dy * reach * .42,
            Math.max(BattleScene.ZOOM_MIN, zoom), accent.duration * .85, 1);
          break;
        }
        let y = t.y - 30;
        // 深淵の軍勢は段差の下に出た影の騎士まで見えるよう、上下の余白を取る。
        if (accent.motif === 'abyss') {
          const ys = [y, ...this.battle.turrets.filter(q => q.kind === 'shadow' && q.ownerId === t.id).map(q => q.y - 22)];
          const top = Math.min(...ys), bottom = Math.max(...ys);
          y = (top + bottom) / 2;
          zoom = Math.max(BattleScene.ZOOM_MIN, Math.min(zoom, 460 / (bottom - top + 72)));
        }
        this.startCinematic(t.x, y, zoom, Math.round(accent.duration * 0.66), accent.slow);
        break;
      }
      case 'bossStrike': {
        const boss = this.tank(e.unitId);
        const art = BOSS_ARTS[e.stage];
        const cone = art.film === 'amethyst';
        const x = cone ? (boss.x + e.x) / 2 : e.x;
        const y = cone ? (boss.y + e.y) / 2 : e.y;
        this.focus = { x, y, until: this.time.now + 2200 };
        this.setZoom(Math.min(1.65, 1100 / (Math.abs(e.x - x) * 2 + 280)), false, true);
        this.popup({ x, y: y - 100, text: art.name, color: 0xffda89, big: true });
        audio.impactBass(70);
        break;
      }
      case 'turnStart': {
        const t = this.tank(e.unitId);
        // 手番の途中で手動にしたキャラは、この手番から手動（DECISIONS 335）
        if (this.pendingManual.delete(t.id)) t.controller = 'human';
        // 次に行動するキャラへ視点を移す（ターゲットに合わせて変えた拡大率は元へ）
        this.manualPan = null;
        this.focus = { x: t.x, y: t.y - 30, until: this.time.now + 900 };
        this.turnPanUntil = this.time.now + 900;
        if (Math.abs(this.zoomLevel - this.userZoom) > 0.001) this.setZoom(this.userZoom, false, true);
        this.hookMode = false;
        this.jumpMode = false;
        audio.turn(t.controller === 'human');
        if (t.controller !== 'human' && !this.battle.bossStrike) this.ai.begin(t.id);
        this.events.emit('turnStart', e);
        break;
      }
      case 'fire': {
        const w = WEAPONS[e.weaponId];
        const ang = Math.atan2(-Math.sin((e.angle * Math.PI) / 180), Math.cos((e.angle * Math.PI) / 180) * e.facing);
        const sd = this.battle.defOf(this.tank(e.unitId));
        const sound = shotSfx(sd.projectile, sd.chassis);
        const hero = heroShot(this.tank(e.unitId).defId);
        const style = launchKind(sound, hero);
        const force = style === 'cannon' ? 1.9 : style === 'gun' ? 1.35 : style === 'bow' ? 0.65 : 0.85;
        launchFx(this.effects, style, e.x, e.y, ang, e.power, hero?.colors[0] ?? w.fx.color);
        const gate = e.weaponId !== sd.weapons[0] ? 90 : 65;
        this.astral('gate', e.x + 12 * Math.cos(ang), e.y + 12 * Math.sin(ang), gate, hero?.colors[0] ?? w.fx.color, ang);
        this.views[e.unitId].fire(e.weaponId !== sd.weapons[0], force);
        this.stageEffects?.launch(e.x, e.y, ang, force, hero?.colors[0] ?? w.fx.color);
        this.lastShooterDef = this.tank(e.unitId).defId;
        if (this.tank(e.unitId).controller === 'human') {
          haptic('light');
          this.events.emit('playerShot');
        }
        this.lastShooterId = e.unitId;
        if (!this.battle.weaponFor(this.tank(e.unitId), e.weaponId).breath) this.recordShot(e.unitId, e.weaponId);
        this.shake((2 + e.power * 0.02) * force, 120);
        this.bgFlash(0.25);
        audio.moveHum(false);
        audio.shot(w.id === 'terrain' ? 1 : 0, launchSfx(sd.id, sd.projectile, sd.chassis), style);
        break;
      }
      case 'projectileLost':
        // 画面の外へ飛んでいった：消えた所までを前回の軌道として残す
        this.endShot(e.projId, e.x, e.y);
        // 届く距離まで飛んで消えた真っ直ぐな弾：その場で小さく弾けて消える（DECISIONS 503）
        if (e.spent) {
          for (let i = 0; i < 6; i++) {
            const an = Math.random() * Math.PI * 2;
            const v = 30 + Math.random() * 50;
            this.effects.emit({ tex: 'fx_spark', x: e.x, y: e.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: 0.18 + Math.random() * 0.12, drag: 2, scale: [0.35, 0.05], alpha: [1, 0], color: [0xffffff, 0xffc060], additive: true, depth: 30 });
          }
          this.effects.emit({ tex: 'fx_smoke', x: e.x, y: e.y, vx: 0, vy: -10, life: 0.6, drag: 1, scale: [0.08, 0.28], alpha: [0.45, 0], color: [0xb0a8a0, 0x5a5250] });
        }
        break;
      case 'split': {
        if (e.weaponId === 'night_fireworks') {
          if (this.special?.kind !== 'night') {
            this.showSpecial('night');
            const frame = this.specialFrame(e);
            this.startCinematic(frame.x, frame.y, frame.zoom, 1630, 1);
            this.stopFor(NIGHT_MS * castBeat('night'));
          }
        } else if (e.weaponId === 'airstrike') {
          // 信号弾：発煙と、上空を横切る爆撃機
          this.effects.flare(e.x, e.y);
          this.flyBomber(e.x);
          audio.airstrike();
        } else {
          this.effects.splitBurst(e.x, e.y, WEAPONS[e.weaponId].fx.color);
          audio.split();
        }
        break;
      }
      case 'explosion': {
        this.special?.impact(e.ownerId, e.weaponId, e.x, e.y);
        const owner = this.battle.tanks[e.ownerId];
        const skill = e.generation === 0 && owner ? this.battle.weaponFor(owner, e.weaponId) : undefined;
        if (skill?.cast === 'hail') {
          this.astral('wave', e.x, e.y, 68, 0x8bfaff);
          this.playFx('ice', e.x, e.y, 56);
          break;
        }
        if (skill?.breath) {
          // 炎は貫通する。接触した場所だけに火花を出し、敵ごとの大爆発やカメラ移動を避ける。
          this.astral('wave', e.x, e.y, 70, 0xff9429);
          audio.impact('hit_flame', .5);
          break;
        }
        this.endShot(e.projId, e.x, e.y);
        const w = WEAPONS[e.weaponId];
        const colors: number[] = [];
        e.removedByMaterial.forEach((n, m) => {
          if (n > 0 && DEBRIS[m]) colors.push(...DEBRIS[m]);
        });
        const r = Math.max(e.blastRadius, e.craterRadius) * w.fx.explosionScale;
        const fxName = this.fxFor(e.weaponId, this.lastShooterId);
        const sprite = !!effectSheet(fxName);
        this.effects.explosion(e.x, e.y, r, w.fx.color, colors, e.removed, sprite);
        {
          // 英雄ごとの着弾の弾け方（DECISIONS 480）
          const oid = e.ownerId;
          const odef = this.battle.tanks[oid]?.defId;
          const ohs = odef ? heroShot(odef) : undefined;
          if (ohs) shotImpact(this.effects, ohs, e.x, e.y, r, e.generation > 0);
          const child = e.generation > 0;
          const element = fxName === 'fire' && r >= 32 ? 'blast' : impactArt(fxName, ohs?.fx);
          const size = waveWidth(r, child);
          const tint = element === 'blast' ? 0xffcf76 : ohs?.colors[0] ?? w.fx.color;
          if (!child || this.effects.intensity === 1) this.astral('wave', e.x, e.y, size, tint);
          if (!child && element) this.astral(element, e.x, e.y - size * 0.07, size * 0.84, element === 'star' ? tint : 0xffffff);
        }
        // 闇の渦・黄金の盾は描いた絵を一瞬出す（DECISIONS 303）
        if (w.warhead.pull && w.warhead.pull.radius <= 160) this.flashArt('fx_vortex', e.x, e.y, w.warhead.pull.radius * 1.5, 'vortex');
        else if (w.warhead.shield) this.flashArt('fx_gold_shield', e.x, e.y + 10, w.warhead.shield.radius * 2.2, 'shield');
        const power = (e.generation ? 0.3 : 1) * w.fx.explosionScale;
        if (power >= 0.5 && !sprite) this.effects.bigImpact(e.x, e.y, r, w.fx.color, colors, power);
        // 画像素材の着弾エフェクト（爆発の半径に合わせた大きさ。支援わざは効果範囲に合わせる）
        {
          const wh = w.warhead;
          const support = wh.heal?.radius ?? wh.buff?.radius ?? 0;
          const size = Math.max(e.blastRadius, e.craterRadius, support * 0.8) * 2.4 * Math.max(0.8, w.fx.explosionScale);
          this.playFx(fxName, e.x, e.y + 2, size);
        }
        this.painter.addScorch(e.x, e.y, e.craterRadius);
        if (e.removed > 0) this.stageEffects?.blast(e.x, e.y, e.craterRadius);
        this.battle.terrain.markDirty({ x: Math.floor(e.x - e.craterRadius - 6), y: Math.floor(e.y - e.craterRadius - 6), w: Math.ceil(e.craterRadius * 2 + 12), h: Math.ceil(e.craterRadius * 3 + 12) });
        this.bgFlash(e.generation ? 0.35 : 0.9);
        // 千輪は開いた時に1回だけ鳴らす。落ちる7〜9発の音は重ねない。
        if (w.id !== 'night_fireworks') {
          audio.explosion(Math.min(1, r / 45));
          // 英雄の投げた物に合った音を重ねる（分かれた子弾には重ねない）
          const ihs = e.generation ? undefined : heroShot(this.battle.tanks[e.ownerId]?.defId ?? '');
          if (ihs) audio.impact(IMPACT_SFX[ihs.fx], r / 45);
        }
        if (e.generation === 0 && r > 30) this.stopFor(45);
        this.focus = { x: e.x, y: e.y - 20, until: this.time.now + 700 };
        break;
      }
      case 'heal': {
        const t = this.tank(e.unitId);
        this.effects.heal(t.x, t.y - 8);
        this.popup({ x: t.x, y: t.y - 30, text: `+${e.amount}`, color: 0x6dff8a, big: true, kind: 'heal', unitId: t.id, amount: e.amount, weight: Math.min(1, e.amount / Math.max(1, this.battle.defOf(t).maxHp)) });
        audio.heal();
        break;
      }
      case 'buff': {
        const t = this.tank(e.unitId);
        this.effects.buff(t.x, t.y - 8);
        this.tag({ x: t.x, y: t.y - 42, text: `攻撃 ×${Number(e.attack.toFixed(2))}`, color: 0xffb030 });
        audio.buff();
        break;
      }
      case 'island': {
        if (e.cells > 0) {
          this.playFx('magic', e.x, e.y, e.w * 1.6);
          this.effects.splitBurst(e.x, e.y, 0x8aff5a);
          audio.wall();
        }
        break;
      }
      case 'hide': {
        const t = this.tank(e.unitId);
        this.popup({ x: t.x, y: t.y - 56, text: e.reveal ? '姿を現した' : '身を隠した', color: 0x9a70d0 });
        if (!e.reveal) this.effects.jumpBurst(e.x, e.y);
        break;
      }
      case 'intercept': {
        this.views[e.guardId]?.cover(this.tank(e.unitId), e.fromX);
        break;
      }
      case 'prop':
        this.propViews?.handle(e);
        if (e.state === 'blown' && e.kind === 'barrel') {
          const cx = e.x + e.w / 2;
          this.astral('blast', cx, e.y, 124);
          this.astral('wave', cx, e.y + e.h * 0.5, 165, 0xffbc65);
        }
        break;
      case 'keg': {
        if (e.state === 'placed') {
          // 爆薬樽（DECISIONS 481）：描き直した絵。置いた瞬間に弾み、そのあとは小さく脈打つ。導火線の火花は kegSparks
          const base = KEG_W / this.textures.get(KEG_ART_KEY).getSourceImage().width;
          const g = this.add.image(e.x, e.y, KEG_ART_KEY).setOrigin(0.5, 1).setDepth(29).setScale(base);
          this.kegViews.set(e.id, g);
          this.tweens.add({ targets: g, scaleY: { from: base * 0.6, to: base }, duration: 160, ease: 'Back.out' });
          this.tweens.add({ targets: g, scaleX: base * 1.05, scaleY: base * 1.05, delay: 200, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
          this.effects.landDust(e.x, e.y, 0.6);
          this.popup({ x: e.x, y: e.y - 26, text: '爆薬樽', color: 0xff9040 });
        } else {
          const kv = this.kegViews.get(e.id);
          if (kv) this.tweens.killTweensOf(kv);
          kv?.destroy();
          this.kegViews.delete(e.id);
          this.popup({ x: e.x, y: e.y - 40, text: '大爆発！', color: 0xff6020, big: true });
          // 爆薬樽の大爆発は特別に派手に（DECISIONS 446）：火柱・二重の衝撃波・二段目の炸裂、画面が一瞬オレンジに光る
          this.astral('blast', e.x, e.y - 8, 162);
          this.astral('wave', e.x, e.y, 236, 0xffac4d);
          this.effects.kegBlast(e.x, e.y, WEAPONS.powder_keg.warhead.keg?.blastRadius ?? 66);
          if (this.evMine) {
            this.cameras.main.flash(160, 255, 150, 60, true);
            services.bg?.flash(0.7);
          }
        }
        break;
      }
      case 'turret': {
        if (e.state === 'placed') {
          audio.fx('turret');
          // 使い魔の絵（コード描画。DECISIONS 263・264）：砲台・ぜんまい兵・からくり騎士。置いた人の向きで砲身を向ける
          const owner = this.tank(e.ownerId);
          const kind = e.kind ?? 'cannon';
          const sh = familiarSheet(kind);
          const view = { body: this.add.container(e.x, e.y).setDepth(29), bar: this.add.graphics().setDepth(29), maxHp: e.maxHp ?? 1, kind, base: 1.4, top: 32 } as { body: Phaser.GameObjects.Container; bar: Phaser.GameObjects.Graphics; maxHp: number; sprite?: Phaser.GameObjects.Sprite; kind: typeof kind; base: number; top: number };
          const sv = kind === 'shadow' && e.srcUnit !== undefined ? this.views[e.srcUnit] : undefined;
          if (sv) {
            // 影の兵（ヴァルゼス。DECISIONS 377）：倒れた敵の絵を黒く染めて立たせる
            const src = sv.body;
            const frame = src.texture.getFrameNames()[0];
            const aura = this.add.ellipse(0, -2, 46, 12, 0x6020a0, 0.45);
            const img = this.add.image(0, 0, src.texture.key, frame).setOrigin(src.originX, src.originY).setScale(Math.abs(src.scaleX), Math.abs(src.scaleY)).setTint(0x2a0a40).setAlpha(0.92);
            view.body.add([aura, img]);
            view.base = 1;
            view.top = Math.round(img.displayHeight * (src.originY || 1)) + 4;
            this.tweens.add({ targets: img, alpha: { from: 0.7, to: 0.95 }, duration: 600, yoyo: true, repeat: -1 });
            this.tweens.add({ targets: view.body, y: { from: e.y + 20, to: e.y }, duration: 320, ease: 'Back.out' });
            this.effects.splitBurst(e.x, e.y - 14, 0x9040d0);
            this.effects.splitBurst(e.x, e.y - 28, 0x401060);
          } else if (sh) {
            // 絵のシート（DECISIONS 265）：足元を原点に。出る動き → 待機
            const sp = this.add.sprite(0, 0, sh.key, 0).setOrigin(0.5, 1).setScale(sh.def.scale);
            view.body.add(sp);
            view.sprite = sp;
            view.base = 1;
            view.top = Math.round(sh.def.frameHeight * sh.def.scale) + 3;
            this.familiarPlay(view, 'appear');
          } else if (kind === 'shadow' && shadowStandIn()) {
            // 冥府の兵（ザカールの冥府の門など、元になる倒れた敵がいないとき）：骸骨戦士の絵を影の色に染めて立たせる（DECISIONS 482）
            const ss = shadowStandIn()!;
            const aura = this.add.ellipse(0, -2, 46, 12, 0x6020a0, 0.45);
            const img = this.add.image(0, 0, ss.key, animStart(ss, 'idle')).setOrigin(0.5, ss.def.anchorY ?? 1).setScale(ss.def.scale ?? 0.5).setTint(0x2a0a40).setAlpha(0.92);
            const eyes = this.add.image(img.displayWidth * 0.03, -img.displayHeight * 0.68, FX_ATLAS, 'fx_glow').setTint(0xc080ff).setBlendMode(blend.glow).setScale(0.22);
            view.body.add([aura, img, eyes]);
            view.base = 1;
            view.top = Math.round(img.displayHeight * 0.85) + 4;
            this.tweens.add({ targets: img, alpha: { from: 0.7, to: 0.95 }, duration: 600, yoyo: true, repeat: -1 });
            this.tweens.add({ targets: eyes, alpha: { from: 0.5, to: 1 }, duration: 600, yoyo: true, repeat: -1 });
            this.tweens.add({ targets: view.body, y: { from: e.y + 20, to: e.y }, duration: 320, ease: 'Back.out' });
            this.effects.splitBurst(e.x, e.y - 14, 0x9040d0);
            this.effects.splitBurst(e.x, e.y - 28, 0x401060);
          } else {
            const g = this.add.graphics();
            drawFamiliar(g, kind);
            view.body.add(g);
            this.tweens.add({ targets: view.body, scaleY: { from: 0.4, to: 1.4 }, duration: 200, ease: 'Back.out' });
          }
          this.familiarFace(view, owner && owner.facing < 0 ? -1 : 1);
          this.turretViews.set(e.id, view);
          this.drawTurretBar(e.id, e.x, e.y, e.hp ?? 1);
          this.effects.dust(e.x, e.y, 1);
          this.popup({ x: e.x, y: e.y - 34, text: FAMILIAR_NAME[e.kind ?? 'cannon'], color: kind === 'shadow' ? 0xc080ff : 0xffc070, big: kind === 'shadow' });
        } else if (e.state === 'shot') {
          const v = this.turretViews.get(e.id);
          if (v && e.tx !== undefined) {
            this.familiarFace(v, e.tx < e.x ? -1 : 1);
            this.familiarPlay(v, 'shoot');
            this.tweens.add({ targets: v.body, x: e.x - Math.sign(e.tx - e.x) * 3, duration: 60, yoyo: true });
          }
          if (e.aimed) {
            // 本物の弾が飛んでいく（DECISIONS 441）。筒先が光るだけ
            if (e.tx !== undefined) this.effects.splitBurst(e.x + Math.sign(e.tx - e.x) * 12, e.y - 16, 0xfff0a0);
          } else if (e.tx !== undefined && e.ty !== undefined) {
            const c = e.kind === 'shadow' ? 0xa050e0 : 0xffc070;
            this.effects.streak(e.x, e.y - 20, e.tx, e.ty, c, 3, 0.25);
            this.effects.splitBurst(e.tx, e.ty, c);
          }
          audio.split();
        } else if (e.state === 'tuned') {
          // からくり整備：ねじを巻き直して全回復（DECISIONS 264）
          this.drawTurretBar(e.id, e.x, e.y, e.hp ?? 0);
          const v = this.turretViews.get(e.id);
          if (v) {
            this.familiarPlay(v, 'appear');
            this.tweens.add({ targets: v.body, angle: { from: -12, to: 12 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => v.body.setAngle(0) });
          }
          this.effects.splitBurst(e.x, e.y - 14, 0xd8b050);
          this.popup({ x: e.x, y: e.y - 40, text: '整備！', color: 0xd8b050 });
        } else if (e.state === 'hit') {
          this.drawTurretBar(e.id, e.x, e.y, e.hp ?? 0);
          const v = this.turretViews.get(e.id);
          if (v) {
            this.familiarPlay(v, 'hit');
            this.tweens.add({ targets: v.body, angle: { from: -8, to: 0 }, duration: 180 });
          }
        } else {
          const v = this.turretViews.get(e.id);
          v?.bar.destroy();
          this.turretViews.delete(e.id);
          // 壊れる動きを見せてから消す（絵が無ければすぐ消す）
          if (v?.sprite?.active) {
            const body = v.body;
            this.familiarPlay(v, 'break', null);
            v.sprite.once('animationcomplete', () => body.destroy());
            this.time.delayedCall(1500, () => body.active && body.destroy());
          } else v?.body.destroy();
          this.effects.splitBurst(e.x, e.y - 10, 0xa8743c);
          this.effects.dust(e.x, e.y, 1);
        }
        break;
      }
      case 'revive': {
        const t = this.tank(e.unitId);
        if (t.mob) {
          // 骸骨兵が起き上がった：小さく
          this.popup({ x: t.x, y: t.y - 34, text: '骸骨兵が起き上がった！', color: 0xd8d0e8, big: true });
          this.effects.splitBurst(t.x, t.y - 12, 0xd8d0e8);
          break;
        }
        this.playFx('revive', t.x, t.y, 56);
        this.popup({ x: t.x, y: t.y - 50, text: `復活！（HP ${e.hp}）`, color: 0xfff0a0, big: true });
        audio.fx('revive');
        this.effects.splitBurst(t.x, t.y - 12, 0xfff0a0);
        this.effects.splitBurst(t.x, t.y - 24, 0xffffff);
        this.bgFlash(0.8);
        break;
      }
      case 'wall': {
        if (e.cells > 0) {
          this.effects.wallUp(e.x, e.y, e.h);
          this.playFx('ice', e.x, e.y + 2, e.w * 2.6); // 壁が立ち上がるときの結晶
          audio.wall();
        }
        break;
      }
      case 'jump': {
        this.effects.jumpBurst(e.x, e.y);
        audio.jump();
        break;
      }
      case 'iai': {
        const t = this.tank(e.unitId);
        const h = this.battle.defOf(t).hitbox.h / 2;
        if (t.controller === 'human') {
          this.events.emit('playerShot');
          haptic('light');
        }
        this.recordShot(t.id, e.weaponId);
        this.views[t.id].fire(false);
        this.effects.jumpBurst(e.fromX, e.fromY);
        const ice = this.battle.defOf(t).fieldForm?.normal.move === 'iai';
        this.effects.streak(e.fromX, e.fromY - h, e.x, e.y - h, ice ? 0x7deaff : this.battle.weaponFor(t, e.weaponId).fx.color, 9, 0.6);
        this.effects.streak(e.fromX, e.fromY - h, e.x, e.y - h, 0xfff4ee, 2.5, 1);
        audio.slash(!!e.targets.length);
        for (const pt of e.targets) this.playFx('slash', pt.x, pt.y, 55);
        if (e.targets.length) {
          this.shake(4, 110);
          this.stopFor(65);
        }
        break;
      }
      case 'smoke': {
        const accent = e.boost ? 0x61ffcf : 0xbf76ff;
        for (const [x, y] of [[e.fromX, e.fromY], [e.x, e.y]]) {
          for (let i = 0; i < 12; i++) {
            const angle = i * Math.PI / 6;
            this.effects.emit({ tex: 'fx_smoke', x, y: y - 10, vx: Math.cos(angle) * 82, vy: Math.sin(angle) * 55 - 30, life: 0.55, drag: 2, scale: [0.6, 1.3], alpha: [0.82, 0], color: [accent, 0x352743], rotV: i % 2 ? 1 : -1, depth: e.boost ? 52 : SPECIAL_BACKDROP_DEPTH + 0.1 });
          }
        }
        if (e.boost) {
          this.effects.buff(e.x, e.y);
          this.popup({ x: e.x, y: e.y - 52, text: `次の斬撃 ×${Number(e.boost.toFixed(2))}`, color: accent, big: true });
        } else {
          this.smokeFlash(e.unitId, e.target ?? { x: e.x, y: e.y - 16 }, !!e.target);
        }
        break;
      }
      case 'leap': {
        if (this.tank(e.unitId).controller === 'human') this.events.emit('playerShot');
        this.effects.jumpBurst(e.x, e.y);
        this.views[e.unitId].fire(true);
        audio.jump();
        break;
      }
      case 'guard': {
        const t = this.tank(e.unitId);
        this.popup({ x: t.x, y: t.y - 56, text: '盾を構えた', color: 0x8ab8ff });
        this.effects.splitBurst(t.x + t.facing * 10, t.y - 18, 0x8ab8ff);
        audio.wall();
        break;
      }
      case 'slash': {
        const t = this.tank(e.unitId);
        if (this.battle.weaponFor(t, e.weaponId).iaiBodies) {
          // 影斬りの剣閃・音は軌道全体で1回、背後攻撃の印は当たった敵ごと。
          if (e.backstabs) this.popup({ x: e.x, y: e.y - 52, text: '背後から！', color: 0xffa3c3, big: true });
          break;
        }
        if (t.controller === 'human') this.events.emit('playerShot');
        this.views[e.unitId].fire(false);
        this.effects.slash(t.x, t.y, e.facing, this.battle.weaponFor(t, e.weaponId).melee?.reach ?? 40, e.hits > 0);
        if (e.hits > 0) this.playFx('slash', t.x + e.facing * 18, t.y - 14, 48);
        if (e.backstabs > 0) this.popup({ x: t.x + e.facing * 24, y: t.y - 60, text: '背後から!', color: 0xff6070, big: true });
        audio.slash(e.hits > 0);
        if (e.hits > 0) {
          this.shake(4, 110);
          this.stopFor(70);
        }
        break;
      }
      case 'land': {
        if (e.impact > 120) {
          this.effects.landDust(e.x, e.y, Math.min(2, e.impact / 200));
          audio.land(Math.min(1, e.impact / 300));
          if (e.impact > 220) this.shake(2 + e.impact * 0.01, 120);
        }
        break;
      }
      case 'link': {
        // 連鎖：通り抜けた味方が光り、効果の名前が出る。弾も光る
        const t = this.tank(e.unitId);
        const color = 0x7affc8;
        const tier = this.battle.defOf(t).rarity;
        // カットイン（全員。レアリティが高いほど豪華。HUD が描く。DECISIONS 242）。着弾の大技（SSR）がある連鎖も、ほかと同じくここで1回（DECISIONS 390）
        this.events.emit('linkCutin', { unitId: e.unitId, name: e.name, count: e.count, tier });
        this.popup({ x: t.x, y: t.y - 60, text: e.count > 1 ? `コンボ×${e.count}！` : 'コンボ！', color: LINK_TIER_COLOR[tier], big: e.count > 1 });
        const h = this.battle.defOf(t).hitbox.h;
        if (effectSheet('link')) this.playFx('link', t.x, t.y - h / 2, e.count > 1 ? 74 : 58);
        else this.effects.splitBurst(t.x, t.y - 14, color);
        const pv = this.projViews.get(e.projId);
        if (pv) {
          pv.glow.setTint(color);
          pv.glow.setScale(pv.glow.scaleX * 1.35);
          // 大きくなる連鎖：弾の絵も大きく
          if (e.kind === 'size') {
            pv.core.setScale(pv.core.scaleX * 1.8, pv.core.scaleY * 1.8);
            pv.glow.setScale(pv.glow.scaleX * 1.5);
          }
        }
        audio.fx('link');
        // 発動の瞬間：一瞬止めて、通り抜けた味方へズームしてスロー（2人目はもっと強く・長く）。リアルタイム戦闘では止めない。
        // 連鎖が続けて起きたとき（前の連鎖から LINK_CHAIN_MS 以内）は、テンポを崩さないよう止めず、残っているスローも解く（DECISIONS 317）
        const chained = this.time.now - this.lastLinkAt < LINK_CHAIN_MS;
        this.lastLinkAt = this.time.now;
        if (chained) this.slowMo = 0;
        else if (!this.battle.realtime) {
          const two = e.count > 1;
          const big = tier === 'SSR' ? 1.5 : tier === 'SR' ? 1.2 : 1;
          this.stopFor((two ? 140 : 90) * big);
          this.startCinematic(t.x, t.y - h / 2, two ? 3.6 : 3, (two ? 1100 : 850) * big, two ? 0.12 : 0.18);
          this.bgFlash(two ? 1.2 : 0.8);
        }
        break;
      }
      case 'field': {
        const owner = this.tank(e.ownerId);
        const T = this.battle.terrain;
        if (e.state === 'placed') {
          const wid = ({ night: 'moon_night', storm: 'storm_cloud', sanctuary: 'sanctuary' } as const)[e.kind];
          const def = this.battle.defOf(owner);
          this.events.emit('linkCutin', { unitId: owner.id, name: weaponLabel(def, wid, WEAPONS[wid].name), count: 1, tier: 'SSR', label: '固有スキル', desc: ({ night: '2ターン、仲間のコンボの威力 +30%', storm: '雷雲を呼ぶ。2ターン、敵2体へ雷が落ち続ける', sanctuary: '2ターン、中の仲間のダメージ -25%・毎ターン回復' } as const)[e.kind] });
          const objs: Phaser.GameObjects.GameObject[] = [];
          if (e.kind === 'night') {
            services.bg?.setTheme('starryNight');
            const veil = this.add.rectangle(T.width / 2, T.height / 2, T.width + 800, T.height + 800, 0x0a1040, 0).setDepth(4);
            this.tweens.add({ targets: veil, fillAlpha: 0.28, duration: 600 });
            // 月の絵（無ければ光る丸）。DECISIONS 303
            const moon = this.textures.exists('fx_moon')
              ? this.add.image(T.width * 0.7, 60, 'fx_moon').setDepth(4).setScale(0.42).setAlpha(0)
              : this.add.circle(T.width * 0.7, 40, 26, 0xfff8e0, 0.95).setDepth(4).setBlendMode(blend.glow);
            if (moon instanceof Phaser.GameObjects.Image) {
              this.tweens.add({ targets: moon, alpha: 1, y: 50, duration: 900, ease: 'Sine.out' });
              this.tweens.add({ targets: moon, scale: 0.44, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 900 });
            }
            objs.push(veil, moon);
          } else if (e.kind === 'storm' && this.textures.exists('field_storm_cloud')) {
            // 雷雲の絵を上空に横へ並べる（端は透けてつながる）
            const imgs: Phaser.GameObjects.Image[] = [];
            // いちばん高い地面の少し上（画面に入る高さ）に浮かべる
            let top = T.height;
            for (let x = 0; x < T.width; x += 16) {
              const g = T.firstSolidBelow(x, 0);
              if (g >= 0) top = Math.min(top, g);
            }
            const cy = Math.max(30, top - 150);
            this.stormCloudY = cy + 20;
            this.stormPlacedAt = this.time.now;
            for (let x = 0; x < T.width + 300; x += 520) {
              const im = this.add.image(x, cy, 'field_storm_cloud').setDepth(5).setScale(0.55).setAlpha(0);
              imgs.push(im);
              this.tweens.add({ targets: im, alpha: 0.95, duration: 500 });
              this.tweens.add({ targets: im, x: x + 40, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
            }
            const flick = this.time.addEvent({ delay: 900, loop: true, callback: () => imgs[0]?.active && this.tweens.add({ targets: imgs, alpha: 0.7, duration: 60, yoyo: true }) });
            objs.push(...imgs, flick as unknown as Phaser.GameObjects.GameObject);
          } else if (e.kind === 'sanctuary' && this.textures.exists('field_sanctuary')) {
            // 聖域のドームの絵（底を足もとに）
            const dome = this.add.image(e.x, e.y + 14, 'field_sanctuary').setOrigin(0.5, 0.92).setDepth(6).setAlpha(0);
            dome.setScale((e.radius * 2.1) / dome.width);
            this.tweens.add({ targets: dome, alpha: 0.45, duration: 500 });
            this.tweens.add({ targets: dome, alpha: 0.3, duration: 1100, yoyo: true, repeat: -1, delay: 500 });
            objs.push(dome);
          } else if (e.kind === 'storm') {
            const g = this.add.graphics().setDepth(5);
            for (let x = -40; x < T.width + 40; x += 46) {
              const yy = 20 + Math.sin(x / 37) * 8;
              g.fillStyle(0x2a2e44, 0.85);
              g.fillEllipse(x, yy, 90, 34);
              g.fillStyle(0x464c6a, 0.8);
              g.fillEllipse(x + 10, yy - 6, 60, 22);
            }
            g.setAlpha(0);
            this.tweens.add({ targets: g, alpha: 1, duration: 500 });
            const flick = this.time.addEvent({ delay: 900, loop: true, callback: () => g.active && this.tweens.add({ targets: g, alpha: 0.75, duration: 60, yoyo: true }) });
            objs.push(g, flick as unknown as Phaser.GameObjects.GameObject);
          } else {
            const g = this.add.graphics().setDepth(6).setBlendMode(blend.glow);
            g.fillStyle(0xfff0b0, 0.12);
            g.fillCircle(e.x, e.y, e.radius);
            g.lineStyle(3, 0xffe080, 0.8);
            g.strokeCircle(e.x, e.y, e.radius);
            this.tweens.add({ targets: g, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 });
            objs.push(g);
          }
          this.fieldViews.set(e.id, objs);
          this.effects.perfect(owner.x, owner.y - 20);
          audio.perfect();
          this.shake(5, 200);
          if (!this.battle.realtime) this.startCinematic(owner.x, owner.y - 20, 2.4, 1100, 0.2);
        } else if (e.state === 'pulse') {
          if (e.kind === 'storm') for (const pt of e.points ?? []) this.stormStrike(pt.x, pt.y);
          if (e.kind === 'sanctuary') {
            this.effects.heal(e.x, e.y);
            for (const pt of e.points ?? []) this.effects.splitBurst(pt.x, pt.y, 0xfff0b0);
          }
        } else {
          for (const o of this.fieldViews.get(e.id) ?? []) {
            if (o instanceof Phaser.Time.TimerEvent) (o as Phaser.Time.TimerEvent).remove();
            else (o as Phaser.GameObjects.GameObject).destroy();
          }
          this.fieldViews.delete(e.id);
          if (e.kind === 'night' && !this.battle.fields.some((f) => f.kind === 'night')) services.bg?.setTheme(this.stageTheme);
        }
        break;
      }
      case 'awaken': {
        // 着弾の大技（SSR の連鎖。もとの覚醒）：戦場の色が一瞬変わる。降ってくる・走る効果は、起きた場所への光の筋。
        // 説明のカットインは連鎖したときに出し済み（ほかの効果と同じ扱い。DECISIONS 390）
        const t = this.tank(e.unitId);
        const cam = this.cameras.main;
        cam.flash(420, (e.color >> 16) & 255, (e.color >> 8) & 255, e.color & 255);
        this.bgFlash(2);
        const veil = this.add.rectangle(0, 0, 4, 4, e.color, 0).setOrigin(0).setScrollFactor(0).setDepth(70).setBlendMode(blend.glow);
        veil.setSize(cam.width / cam.zoom + 40, cam.height / cam.zoom + 40);
        this.tweens.add({ targets: veil, fillAlpha: 0.22, duration: 160, yoyo: true, hold: 700, onComplete: () => veil.destroy() });
        const sky = ['starfall', 'moonArrows', 'stormBolts', 'barrage'].includes(e.kind);
        for (const pt of e.points) {
          if (sky) this.effects.streak(pt.x + 90, pt.y - 320, pt.x, pt.y, e.color, 5, 0.6);
          else if (e.kind === 'moonBolts') this.effects.lightning(e.x, e.y, pt.x, pt.y, e.color);
          else this.effects.splitBurst(pt.x, pt.y, e.color);
        }
        if (e.kind === 'crimsonSlash') this.effects.streak(e.x - 280, e.y - 8, e.x + 280, e.y - 8, e.color, 8, 0.5);
        if (e.kind === 'timeStop' || e.kind === 'curseAll' || e.kind === 'saintMiracle' || e.kind === 'encoreSong') this.playFx(e.kind === 'timeStop' ? 'time' : e.kind === 'curseAll' ? 'frost' : 'holy', e.x, e.y, 260);
        this.effects.perfect(e.x, e.y - 20);
        audio.perfect();
        if (!this.battle.realtime) {
          this.stopFor(160);
          this.startCinematic(e.x, e.y - 20, 2.4, 1500, 0.15);
        }
        this.shake(8, 300);
        void t;
        break;
      }
      case 'bounce': {
        this.effects.bounce(e.x, e.y, WEAPONS[e.weaponId].fx.color);
        this.playFx('spark', e.x, e.y + 4, 30);
        audio.fx('bounce');
        break;
      }
      case 'status': {
        const t = this.tank(e.unitId);
        if (e.kind === 'flee') {
          // レア敵が逃げた（DECISIONS 478）
          this.effects.jumpBurst(t.x, t.y);
          this.popup({ x: t.x, y: t.y - 50, text: `${this.battle.defOf(t).name}は逃げた…`, color: 0xc0c8e0, big: true });
          break;
        }
        {
          // 状態の専用エフェクト（地面型は足元、中心型は体の真ん中）
          const fx: Partial<Record<string, [string, number, number]>> = {
            burn: ['burn', 0, 34], regen: ['regen', 0, 40], ward: ['ward', -14, 44], decoy: ['decoy', 0, 46], sleep: ['sleep', -16, 44],
            haste: ['time', -14, 40], root: ['shadow_bind', 0, 44], vuln: ['frost', 0, 40], cleanse: ['sakura', 0, 44], dice: ['dice', 0, 36],
            shield: ['gold', -14, 46], counter: ['slash', -14, 46], swap: ['decoy', 0, 46], blink: ['shadow_bind', 0, 46], drain: ['regen', 0, 40], chill: ['frost', 0, 40],
          };
          const f = fx[e.kind];
          if (f) this.playFx(f[0], t.x, t.y + f[1], f[2]);
          const snd = ({ poison: 'poison', burn: 'fire', chill: 'ice', vuln: 'ice' } as const)[e.kind as 'poison' | 'burn' | 'chill' | 'vuln'];
          if (snd) audio.fx(snd, 0.7);
        }
        // リアルタイムでは手番の数を秒で見せる（DECISIONS 211）
        const turns = (n: number) => (this.battle.realtime ? `${n * REALTIME.TURN_SECONDS}秒` : `${n}ターン`);
        if (e.kind === 'poison') {
          this.tag({ x: t.x, y: t.y - 54, text: `毒（${turns(e.value)}）`, color: 0x8aff5a });
          this.effects.splitBurst(t.x, t.y - 10, 0x8aff5a);
        } else if (e.kind === 'mark') {
          this.tag({ x: t.x, y: t.y - 54, text: `弱点の印（仲間の一撃 +${e.value}%）`, color: 0xff60c0 });
          this.effects.splitBurst(t.x, t.y - 14, 0xff60c0);
        } else if (e.kind === 'dice') {
          const msg = ['', '1…ハズレ', '2', '3', '4', '5！', '6！大当たり！'][e.value] ?? '';
          this.tag({ x: t.x, y: t.y - 58, text: `サイコロ ${msg}`, color: e.value >= 5 ? 0xffe060 : e.value <= 1 ? 0x9a9a9a : 0x9aff9a, big: e.value === 6 });
          this.effects.splitBurst(t.x, t.y - 20, 0x9aff9a);
        } else if (e.kind === 'charge') {
          this.tag({ x: t.x, y: t.y - 54, text: `魔力を溜めた（${e.value}段）`, color: 0xc0a0ff });
          this.effects.splitBurst(t.x, t.y - 14, 0xc0a0ff);
        } else if (e.kind === 'thrown') {
          this.tag({ x: t.x, y: t.y - 50, text: '投げ込んだ！', color: 0xffd8a0 });
          this.effects.dust(t.x, t.y, 1);
        } else if (e.kind === 'selfDestruct') {
          this.tag({ x: t.x, y: t.y - 60, text: t.mob ? 'ドカン！' : '捨て身の大爆発！', color: 0xff6030, big: !t.mob });
        } else if (e.kind === 'burn') {
          this.tag({ x: t.x, y: t.y - 54, text: `炎上（${turns(e.value)}）`, color: 0xff7040 });
          this.effects.splitBurst(t.x, t.y - 10, 0xff7040);
        } else if (e.kind === 'root') {
          this.tag({ x: t.x, y: t.y - 54, text: this.battle.realtime ? `影縫い（${REALTIME.DISABLE_SECONDS}秒 動けない）` : '影縫い（次の手番は動けない）', color: 0xa080e0 });
          this.effects.splitBurst(t.x, t.y - 2, 0xa080e0);
        } else if (e.kind === 'vuln') {
          this.tag({ x: t.x, y: t.y - 54, text: `凍結（次の一撃 +${e.value}%）`, color: 0x9ae0ff });
          this.effects.splitBurst(t.x, t.y - 10, 0x9ae0ff);
        } else if (e.kind === 'sleep') {
          this.tag({ x: t.x, y: t.y - 54, text: e.value ? (this.battle.realtime ? `眠った（${REALTIME.DISABLE_SECONDS}秒）` : '眠った') : '眠っている…（手番を飛ばす）', color: 0xf0b0ff });
          this.effects.splitBurst(t.x, t.y - 14, 0xf0b0ff);
        } else if (e.kind === 'guardEnd') {
          this.tag({ x: t.x, y: t.y - 54, text: '構えを解いた', color: 0x8ab8ff });
        } else if (e.kind === 'wake') {
          this.tag({ x: t.x, y: t.y - 54, text: '目を覚ました', color: 0xffffff });
        } else if (e.kind === 'ward') {
          this.tag({ x: t.x, y: t.y - 54, text: `守りの羽（次の被ダメ -${e.value}%）`, color: 0xfff0b0 });
          this.effects.splitBurst(t.x, t.y - 10, 0xfff0b0);
        } else if (e.kind === 'decoy') {
          this.tag({ x: t.x, y: t.y - 54, text: e.value ? '影分身' : '分身が身代わりに！', color: 0xc090ff, big: !e.value });
          this.effects.splitBurst(t.x, t.y - 10, 0xa060e0);
        } else if (e.kind === 'regen') {
          this.tag({ x: t.x, y: t.y - 62, text: `花の再生（${turns(e.value)}）`, color: 0x8aff9a });
        } else if (e.kind === 'cleanse') {
          this.tag({ x: t.x, y: t.y - 62, text: '浄化', color: 0xffc0e0 });
          this.effects.splitBurst(t.x, t.y - 10, 0xffc0e0);
        } else if (e.kind === 'shield') {
          this.tag({ x: t.x, y: t.y - 58, text: e.value > 0 ? `黄金の盾 ${e.value}` : `盾が防いだ ${-e.value}`, color: 0xffd860 });
        } else if (e.kind === 'counter') {
          // 一度の攻撃で何度も反撃しても、構えた側の「反撃！」は1回だけ（相手側には「反撃!」とダメージが出る）
          if ((this.counterShownAt.get(t.id) ?? -1e9) < this.time.now - 600) {
            this.counterShownAt.set(t.id, this.time.now);
            this.tag({ x: t.x, y: t.y - 62, text: '反撃の構え', color: 0xff6040 });
          }
          this.effects.splitBurst(t.x, t.y - 14, 0xff6040);
        } else if (e.kind === 'swap') {
          this.tag({ x: t.x, y: t.y - 54, text: '入れ替わり！', color: 0xffe0a0 });
          this.effects.splitBurst(t.x, t.y - 10, 0xffe0a0);
        } else if (e.kind === 'blink') {
          // 元いた場所に影を残し、移った先へ
          this.effects.splitBurst(e.x, e.y - 10, 0x7050b0);
          this.tag({ x: t.x, y: t.y - 54, text: '影渡り', color: 0xb090ff });
        } else if (e.kind === 'drain') {
          this.tag({ x: t.x, y: t.y - 66, text: `吸命 +${e.value}`, color: 0xd080ff });
        } else if (e.kind === 'chill') {
          this.tag({ x: t.x, y: t.y - 54, text: '凍えて足が鈍る', color: 0xc0f0ff });
        } else if (e.kind === 'freeze') {
          this.tag({ x: t.x, y: t.y - 66, text: '凍結（動けない）', color: 0x9ae0ff });
          this.effects.splitBurst(t.x, t.y - 10, 0x9ae0ff);
        } else if (e.kind === 'react') {
          const c = REACT_COLOR[e.value] ?? 0xffffff;
          this.tag({ x: t.x, y: t.y - 78, text: REACT_TEXT[e.value] ?? '', color: c, big: true });
          this.effects.splitBurst(t.x, t.y - 14, c);
        } else if (e.kind === 'purge') {
          this.tag({ x: t.x, y: t.y - 62, text: '祓い', color: 0xffc0e0 });
          this.playFx('sakura', t.x, t.y, 44);
        } else if (e.kind === 'purgeHit') {
          this.tag({ x: t.x, y: t.y - 70, text: '祓い返し！', color: 0xff80b0, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xff80b0);
        } else if (e.kind === 'wrathBurst') {
          this.tag({ x: t.x, y: t.y - 74, text: `逆鱗解放！ ${e.value}`, color: 0xff5a3a, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xff5a3a);
          this.shake(6, 220);
        } else if (e.kind === 'rescue') {
          // 天翼の救援：元の位置に羽、降りた先に光（e.x/e.y は元の位置）
          this.effects.splitBurst(e.x, e.y - 14, 0xfff0b0);
          this.effects.splitBurst(t.x, t.y - 20, 0xffffff);
          this.playFx('revive', t.x, t.y, 48);
          this.tag({ x: t.x, y: t.y - 70, text: '天翼の救援！', color: 0xfff0b0, big: true });
        } else if (e.kind === 'soulMark') {
          this.tag({ x: t.x, y: t.y - 70, text: '魂の刻印', color: 0xc080ff });
          this.playFx('shadow_bind', t.x, t.y, 40);
        } else if (e.kind === 'prey') {
          this.tag({ x: t.x, y: t.y - 70, text: '獲物の印', color: 0xb070ff });
          this.playFx('shadow_bind', t.x, t.y, 40);
        } else if (e.kind === 'ammoMod') {
          this.tag({ x: t.x, y: t.y - 70, text: '弾の改造', color: 0xc080ff });
          this.effects.splitBurst(t.x, t.y - 14, 0xc080ff);
        } else if (e.kind === 'ammoUsed') {
          this.tag({ x: t.x, y: t.y - 70, text: '改造弾！', color: 0xc080ff });
        } else if (e.kind === 'duel') {
          this.tag({ x: t.x, y: t.y - 74, text: '決闘！', color: 0xff6070, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xff6070);
        } else if (e.kind === 'duelEnd') {
          this.tag({ x: t.x, y: t.y - 70, text: '決闘の終わり', color: 0xc0c0c0 });
        } else if (e.kind === 'flight') {
          this.tag({ x: t.x, y: t.y - 74, text: '舞い戻り', color: 0xfff0b0, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xfff0b0);
        } else if (e.kind === 'endure') {
          this.tag({ x: t.x, y: t.y - 74, text: '背水', color: 0xff7a3a, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xff7a3a);
        } else if (e.kind === 'wrath') {
          this.tag({ x: t.x, y: t.y - 74, text: `逆鱗 +${e.value}`, color: 0xff5a3a, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xff5a3a);
        } else if (e.kind === 'catDrop') {
          this.tag({ x: t.x, y: t.y - 66, text: `猫の着地 ×${(e.value / 100).toFixed(1)}`, color: 0xffd080, big: e.value >= 150 });
        } else if (e.kind === 'twin') {
          // 命の灯火（DECISIONS 480）：2回行動の「×2」と、2回目の「2」
          this.tag({ x: t.x, y: t.y - 74, text: e.value === 2 ? '2回目！' : '×2', color: 0xff7a3a, big: true });
          this.effects.splitBurst(t.x, t.y - 14, 0xff5a2a);
        } else if (e.kind === 'lifeFlame') {
          this.tag({ x: t.x, y: t.y - 78, text: `命が燃える ×${(e.value / 100).toFixed(1)}`, color: 0xff4020, big: true });
          this.playFx('fire', t.x, t.y, 50);
          this.effects.splitBurst(t.x, t.y - 20, 0xff4020);
        } else if (e.kind === 'flag') {
          // 隊長の旗（DECISIONS 480）：隊長から仲間へ光の線を引き、「もう1回！」
          const src = this.battle.tanks[e.sourceId];
          if (src) this.effects.streak(src.x, src.y - 30, t.x, t.y - 20, 0xffd040, 3, 0.5);
          this.tag({ x: t.x, y: t.y - 74, text: 'もう1回！', color: 0xffd040, big: true });
          this.effects.splitBurst(t.x, t.y - 20, 0xffd040);
        } else if (e.kind === 'banner') {
          this.tag({ x: t.x, y: t.y - 74, text: `軍旗 ×${e.value}人`, color: 0xffd040, big: true });
          this.effects.buff(t.x, t.y - 20);
        } else if (e.kind === 'crowd') {
          // 大輪の花火（DECISIONS 480）：巻き込んだ数で大きくなった倍率を、爆発の上に大きく
          this.tag({ x: e.x, y: e.y - 60, text: `大輪 ×${(e.value / 100).toFixed(2).replace(/0$/, '')}`, color: 0xffb040, big: true });
          this.effects.splitBurst(e.x, e.y - 20, 0xff60c0);
        } else if (e.kind === 'magnetCrush') {
          // 磁力崩し（DECISIONS 497）：印の数で上がった倍率を、爆発の上に大きく
          this.tag({ x: e.x, y: e.y - 60, text: `磁力崩し ×${(e.value / 100).toFixed(2).replace(/0$/, '')}`, color: 0x8060ff, big: true });
          this.effects.splitBurst(e.x, e.y - 20, 0xff5070);
        } else if (e.kind === 'rekindle') {
          // 再燃（DECISIONS 506）：減ったHPで上がった倍率を、爆発の上に大きく
          this.tag({ x: e.x, y: e.y - 60, text: `再燃 ×${(e.value / 100).toFixed(2).replace(/0$/, '')}`, color: 0xff5a2a, big: true });
          this.playFx('fire', e.x, e.y, 60);
          this.effects.splitBurst(e.x, e.y - 20, 0xffb040);
        } else if (e.kind === 'magnet') {
          this.tag({ x: t.x, y: t.y - 66, text: '磁力', color: 0xff5070 });
          this.effects.splitBurst(t.x, t.y - 14, 0x5080ff);
        } else if (e.kind === 'encore') {
          this.tag({ x: t.x, y: t.y - 66, text: 'アンコール！もう一度', color: 0xffc0f0, big: true });
          this.playFx('holy', t.x, t.y, 50);
          this.effects.splitBurst(t.x, t.y - 20, 0xffc0f0);
        } else if (e.kind === 'shieldBlock') {
          // 盾ゴブリンが正面の弾を盾で受けた（DECISIONS 349）
          this.tag({ x: t.x, y: t.y - 46, text: '盾で防いだ！', color: 0xc8c8d8 });
          this.effects.bounce(t.x + t.facing * 8, t.y - 8, 0xe0e0f0);
        } else if (e.kind === 'split') {
          // キングスライムが分かれた（DECISIONS 349）
          if (e.value > 0 && t.id % e.value === 0) this.tag({ x: t.x, y: t.y - 40, text: '分裂！', color: 0x9aff6a });
          this.effects.splitBurst(t.x, t.y - 6, 0x9aff6a);
        } else if (e.kind === 'cdCut') {
          // 伝説の装備：撃破・ヘッドショットでわざの待ちが縮む（DECISIONS 316）
          this.tag({ x: t.x, y: t.y - 62, text: `わざの待ち −${e.value}`, color: 0xffd84d });
          this.effects.splitBurst(t.x, t.y - 8, 0xffd84d);
        } else if (e.kind === 'streak') {
          this.tag({ x: t.x, y: t.y - 62, text: `鷹の目 +${e.value}%`, color: 0xffb020 });
        } else if (e.kind === 'haste') {
          this.tag({ x: t.x, y: t.y - 62, text: this.battle.realtime ? `待ち時間 -${(e.value / REALTIME.HASTE_DIVISOR).toFixed(1)}秒` : `手番が早まる -${e.value}`, color: 0x80e0ff });
          this.effects.splitBurst(t.x, t.y - 8, 0x80e0ff);
        } else {
          this.tag({ x: t.x, y: t.y - 54, text: `スロウ ${e.value}%`, color: 0xc080ff });
          this.effects.splitBurst(t.x, t.y - 4, 0xc080ff);
        }
        audio.split();
        break;
      }
      case 'gate': {
        if (e.state === 'opened' || e.state === 'linked') {
          this.drawGate(e.id, e.ax, e.ay, e.bx, e.by);
          this.gateFlash(e.state === 'linked' ? e.bx! : e.ax, e.state === 'linked' ? e.by! : e.ay);
          audio.fx('buff', 0.7);
          if (e.state === 'linked') this.popup({ x: e.bx!, y: e.by! - GATE.radius - 10, text: '星門がつながった', color: 0xd8c8ff });
        } else if (e.state === 'gone') this.removeGateView(e.id);
        else if (e.state === 'pass' && e.unitId !== undefined) {
          const t = this.tank(e.unitId);
          this.gateFlash(t.x, t.y - 20);
          this.popup({ x: t.x, y: t.y - 50, text: '星門を通った', color: 0xd8c8ff });
        }
        break;
      }
      case 'zone': {
        if (e.state === 'placed') {
          this.addZoneView(e.id, e.kind, e.x, e.y, e.radius);
          audio.fx(e.kind === 'fire' ? 'fire' : e.kind === 'frost' || e.kind === 'ice' ? 'ice' : e.kind === 'miasma' ? 'poison' : 'heal', 0.8);
        }
        else if (e.state === 'move') this.moveZoneView(e.id, e.x);
        else this.removeZoneView(e.id);
        break;
      }
      case 'chain': {
        this.effects.lightning(e.x, e.y, e.tx, e.ty, 0xb0a0ff);
        this.playFx(WEAPONS[this.tank(e.sourceId)?.weaponId ?? 'thunder']?.id === 'moon_thunder' ? 'moon' : 'chain', e.tx, e.ty + 8, 46);
        this.bgFlash(0.6);
        audio.fx('thunder');
        break;
      }
      case 'damage': {
        const t = this.tank(e.unitId);
        if (this.pass?.owner === e.sourceId && t.team !== PLAYER_TEAM) this.pass = null;
        this.views[e.unitId].hit();
        if (t.mob) {
          // 雑魚への命中は数字だけ（大群で画面が文字で埋まらないように）。合計の数え上げはしない
          this.popup({ x: t.x, y: t.y - 22, text: `${e.amount}`, color: e.hitType === 'weak' ? 0xffe060 : 0xffb070, kind: 'damage', unitId: t.id, amount: e.amount, weight: 0, mini: true });
          break;
        }
        // 数字が主役（DECISIONS 477）：細かい名前（余波・命中・遠射×1.4 など）は出さず、数字の大きさと色で重さを見せる。
        // 毒・雷撃・場などは数字の色で分ける。反撃と遠くからの一撃（×1.3 以上）だけ小さな札を添える
        const weight = Math.min(1, e.amount / Math.max(1, this.battle.defOf(t).maxHp));
        // ダメージの種類ごとに数字のデザインを変える（DECISIONS 489）
        const look = this.damageLook(e, t);
        this.popup({ x: t.x, y: t.y - 26, text: `${e.amount}`, color: 0, kind: e.hitType === 'weak' ? 'crit' : 'damage', unitId: t.id, amount: e.amount, weight, look });
        if (e.hitType === 'counter') this.tag({ x: t.x, y: t.y - 40, text: '反撃!', color: 0xff6040 });
        else if (e.range && e.range >= 1.3 && e.hitType !== 'weak') this.tag({ x: t.x, y: t.y - 40, text: `遠射 ×${e.range.toFixed(1)}`, color: 0xffe060 });
        // 着弾の間：直撃・クリティカル・重い一撃だけ（毒や場の小さな削りでは止めない）
        if (e.hitType === 'direct' || e.hitType === 'weak' || e.hitType === 'counter' || weight >= 0.12) this.impactBeat(t.x, t.y - 10, e.hitType === 'weak' ? Math.max(0.35, weight) : weight);
        if (e.hitType === 'direct' || e.hitType === 'weak') strikeFx(this.effects, e.x, e.y, e.hitType === 'weak');
        if (e.hitType === 'weak') {
          this.views[e.unitId].hit(2.6);
          this.astral('wings', e.x, e.y - 9, 144);
        }
        if (e.hpAfter === 0 && e.hitType === 'weak' && (WEAPONS[this.tank(e.sourceId)?.weaponId ?? 'normal']?.warhead.executeOnWeak || this.battle.defOf(this.tank(e.sourceId)).headshotKill)) this.popup({ x: t.x, y: t.y - 56, text: '一撃必殺!', color: 0xff5040, big: true });
        audio.hit();
        // 振動：頭への命中は強く、味方（操作側）が受けた時は中くらい
        if (!this.evMine) {
          // 操作中のキャラに関わらない命中は震わせない（リアルタイム）
        } else if (e.hitType === 'weak') haptic('heavy');
        else if (t.team === PLAYER_TEAM && (e.hitType === 'direct' || e.amount >= 150)) haptic('medium');
        else if (e.hitType === 'direct') haptic('light');
        if (e.hitType === 'weak') {
          // 精密命中：短いヒットストップ・専用SE・強調エフェクト・PERFECT HIT表示。
          // スローとズームはくどいのでやめた（DECISIONS 240。前は 0.26 秒止めて、4倍に寄って 1.3 秒スロー）
          this.stopFor(120);
          this.effects.perfect(e.x, e.y);
          audio.perfect(true);
          this.events.emit('perfect', e);
        }
        break;
      }
      case 'destroyed': {
        if (this.battle.realtime && e.unitId === this.battle.activeId && this.battle.phase === 'live') this.time.delayedCall(400, () => this.cmdFocus());
        const t = this.tank(e.unitId);
        if (t.mob && MOBS[t.mob.kind].rare) {
          // レア敵を倒した（DECISIONS 478）：金色の大爆発と、経験の書どっさりの知らせ
          this.effects.kegBlast(t.x, t.y, 70);
          for (let i = 0; i < 30; i++) this.effects.emit({ tex: 'fx_glow', x: t.x, y: t.y - 16, vx: (Math.random() - 0.5) * 360, vy: -Math.random() * 360, life: 1.1, gravity: 260, scale: [0.5, 0.1], alpha: [1, 0], color: [0xfff4a0, 0xffb020], additive: true, depth: 74 });
          this.cameras.main.flash(260, 255, 230, 120, true);
          this.popup({ x: t.x, y: t.y - 70, text: `${this.battle.defOf(t).name}を倒した！`, color: 0xffe060, big: true });
          this.time.delayedCall(600, () => this.popup({ x: t.x, y: t.y - 44, text: '経験の書がどっさり！', color: 0xffd040, big: true }));
          audio.destroyed();
          this.events.emit('destroyed', e);
          if (t.team !== PLAYER_TEAM) this.tryDrop(t);
          break;
        }
        if (t.mob) {
          // 群れの雑魚：軽い演出を重ね、まとめて倒した数を数える（DECISIONS 338）
          this.mobKilled(t, e.cause);
          this.events.emit('destroyed', e);
          break;
        }
        if (e.cause === 'hp') {
          defeatFx(this.effects, t.x, t.y);
          this.bgFlash(0.65);
          this.stopFor(80);
          // 通常撃破ではズームしない。復活や次の波があるときは決着の演出を出さない。
          if (t.team !== PLAYER_TEAM) this.finishAt = this.time.now;
        } else {
          audio.fall();
        }
        audio.destroyed();
        if (this.evMine) haptic('heavy');
        {
          // 撃破のハンコ（DECISIONS 477）：続けて倒すと「2連続討伐！」
          const kc = this.killChain;
          const now = this.time.now;
          const foe = t.team !== PLAYER_TEAM;
          if (foe) {
            kc.n = now - kc.at < 4000 ? kc.n + 1 : 1;
            kc.at = now;
          }
          const text = t.reviveTurn !== undefined && this.battle.phase !== 'over' ? `復活まで${t.reviveTurn - this.battle.turn}手番` : e.cause === 'fall' ? '転落!' : foe && kc.n >= 2 ? `${kc.n}連続討伐!` : foe ? '討伐!' : '倒れた…';
          this.popup({ x: t.x, y: Math.min(t.y, this.battle.terrain.height) - 50, text, color: foe ? (kc.n >= 2 ? 0xffc040 : 0xff4d6a) : 0x9aa0b8, big: true, kind: foe ? 'stamp' : undefined });
        }
        if (this.evMine) this.focus = { x: t.x, y: Math.min(t.y, this.battle.terrain.height - 40) - 30, until: this.time.now + 1200 };
        this.events.emit('destroyed', e);
        if (t.team !== PLAYER_TEAM) this.tryDrop(t);
        break;
      }
      case 'turnEnd': {
        const t = this.tank(e.unitId);
        // （「待ち時間」は無くなったので、手番の終わりに数字は出さない）
        void t;
        break;
      }
      case 'hook': {
        this.ropes.push({ unitId: e.unitId, ax: e.ax, ay: e.ay, hit: e.hit, until: this.time.now + (e.hit ? 4000 : 250) });
        audio.jump();
        if (e.hit) this.effects.bounce(e.ax, e.ay, 0xd8c8a0);
        break;
      }
      case 'wave': {
        audio.turn(false);
        audio.airstrike();
        this.shake(10, 400);
        this.events.emit('wave', e.wave, e.waves);
        break;
      }
      case 'mobShot': {
        // 弓兵の矢（DECISIONS 349）：射た所から相手へ飛ぶ短い線
        this.views[e.unitId].fire(false);
        const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
        const arrow = this.add.rectangle(e.x, e.y, 12, 2, 0xe8d8a8).setRotation(ang).setDepth(30);
        this.tweens.add({ targets: arrow, x: e.tx, y: e.ty, duration: (SWARM.ARROW_SECONDS * 1000) / SIM_SPEED, onComplete: () => {
          arrow.destroy();
          this.effects.bounce(e.tx, e.ty, 0xe8d8a8);
        } });
        break;
      }
      case 'mobHit': {
        const m = this.tank(e.unitId);
        const t = this.tank(e.targetId);
        this.views[e.unitId].fire(false);
        this.effects.slash((m.x + t.x) / 2, t.y - 10, m.facing, 10, true);
        break;
      }
      case 'battleEnd': {
        this.endedAt = this.time.now;
        this.slowMo = 1.2;
        audio.jingle(e.result === 'victory');
        haptic(e.result === 'victory' ? 'success' : 'failure');
        const win = e.result === 'victory';
        if (win) {
          // 勝利が決まってから、紙吹雪の間に今回の仲間だけを読み込む。
          for (const t of this.battle.tanks) if (t.team === PLAYER_TEAM) loadPortrait(this, t.defId, () => {});
          // 勝利の見せ場（DECISIONS 477）：生き残った味方へカメラが寄り、みんなで跳ねる。HUD は勝利の紋章と紙吹雪
          const alive = this.battle.tanks.filter((t) => t.team === PLAYER_TEAM && t.alive);
          alive.forEach((t, i) => this.views[t.id]?.cheer(0.5 + i * 0.12));
          if (alive.length) {
            const cx = alive.reduce((a, t) => a + t.x, 0) / alive.length;
            const cy = Math.min(...alive.map((t) => t.y)) - 30;
            this.evMine = true;
            const finish = this.time.now - this.finishAt < 900;
            const cheer = () => this.startCinematic(cx, cy, Math.min(2.4, Math.max(1.4, this.zoomLevel * 1.35)), 2800, 0.6);
            if (finish) this.time.delayedCall(360 / SIM_SPEED, cheer);
            else cheer();
          }
        }
        // 味方が全滅：画面がゆっくり白黒になる（DECISIONS 505）。絵を足さず、ブラウザの色の効果だけ（軽い）。結果の画面へ移るときに戻す
        if (!win) setDefeatGray(true);
        this.events.emit('battleShow', win);
        this.time.delayedCall((win ? 3400 : 2800) / SIM_SPEED, () => {
          this.scene.stop('Hud');
          this.scene.start('Result', { config: this.config, battle: this.battle, durationMs: this.endedAt - this.startedAt, drops: this.drops });
        });
        break;
      }
      default:
        break;
    }
  }
}

/** 使い魔の名前（置いたときの吹き出し） */
const FAMILIAR_NAME: Record<'cannon' | 'soldier' | 'knight' | 'shadow', string> = { cannon: 'からくりの使い魔', soldier: 'ぜんまい兵', knight: 'からくり騎士', shadow: '影の兵が立ち上がった！' };

/** 隕石の絵の一辺（表示の大きさは前の 32 ドットの絵と同じに合わせる） */
const METEOR_TEX = 128;

/** 元の絵が無い影の兵に使う絵（骸骨戦士）。読み込めていなければ null（コード描画の人型） */
function shadowStandIn() {
  return unitSheet('skeleton_warrior');
}

/** 使い魔のコード描画（足元が原点・右向き）。絵が届いたら差し替える（docs/ART_PROMPTS_FAMILIAR.md） */
function drawFamiliar(g: Phaser.GameObjects.Graphics, kind: 'cannon' | 'soldier' | 'knight' | 'shadow') {
  const r = (c: number, x: number, y: number, w: number, h: number) => g.fillStyle(c, 1).fillRect(x, y, w, h);
  if (kind === 'shadow') {
    // 影の兵（元の絵が無い時）：紫の影の人型
    r(0x2a0a40, -6, -26, 12, 24);
    r(0x2a0a40, -4, -34, 8, 8);
    r(0xc080ff, -2, -31, 1, 1);
    r(0xc080ff, 1, -31, 1, 1);
    return;
  }
  if (kind === 'soldier') {
    // ぜんまい兵：ブリキの小さな兵隊（青い胴・帽子・背中の鍵・小銃）
    r(0x1a0e08, -5, -2, 10, 2);
    r(0x1a0e08, -5, -17, 10, 15);
    r(0x5a7ab0, -4, -11, 8, 9);
    r(0xe8d0b0, -3, -15, 6, 4);
    r(0x1a0e08, -2, -14, 1, 1);
    r(0x1a0e08, 1, -14, 1, 1);
    r(0xc03030, -4, -19, 8, 4);
    r(0xd8b050, -1, -21, 2, 2);
    r(0xd8b050, -8, -10, 3, 2);
    r(0xd8b050, -9, -12, 1, 6);
    r(0x1a0e08, 3, -10, 10, 3);
    r(0xb0b8c8, 4, -9, 8, 1);
    return;
  }
  if (kind === 'knight') {
    // からくり騎士：大きな銀の人形（紫の羽飾り・盾・槍の砲身）
    r(0x1a0e08, -9, -3, 18, 3);
    r(0x6a6a80, -7, -6, 5, 3);
    r(0x6a6a80, 2, -6, 5, 3);
    r(0x1a0e08, -8, -24, 16, 18);
    r(0xb8bccc, -7, -23, 14, 16);
    r(0x8a8ea0, -7, -16, 14, 2);
    r(0xe8b8ff, -2, -20, 4, 3);
    r(0x1a0e08, -6, -31, 12, 8);
    r(0xd0d4e0, -5, -30, 10, 6);
    r(0x1a0e08, -3, -28, 6, 1);
    r(0xb060ff, -1, -35, 3, 5);
    r(0x1a0e08, -12, -20, 5, 10);
    r(0x8040c0, -11, -19, 3, 8);
    r(0x1a0e08, 4, -22, 15, 5);
    r(0xd8b050, 5, -21, 13, 3);
    r(0xfff0a0, 17, -21, 1, 3);
    return;
  }
  // からくり砲台（アネモネ）：三脚の台・木の胴・真鍮の砲身・ぜんまい
  r(0x1a0e08, -9, -4, 18, 4);
  r(0x6a4424, -8, -3, 4, 3);
  r(0x6a4424, 4, -3, 4, 3);
  r(0x1a0e08, -7, -15, 14, 12);
  r(0xa8743c, -6, -14, 12, 10);
  r(0x7a5028, -6, -10, 12, 2);
  r(0x1a0e08, 2, -16, 12, 6);
  r(0xd8b050, 3, -15, 10, 4);
  r(0xfff0a0, 12, -15, 1, 4);
  r(0xd8b050, -10, -12, 3, 3);
  r(0xff9ac8, -2, -13, 3, 3);
}
