import { passiveOf } from '../data/passives';
import { modeOpen } from '../meta/modeUnlock';
import { gearPreview, STAT_NAMES } from './gearPreview';
import { soulIcon } from './soulIcon';
import { upgradeSeal, upgradeFlash } from './upgradeArt';
import { bindCard, TEAM_SLOT as SLOT, teamDrop } from './cardInput';
import { haptic } from '../platform/haptics';
import { styledWeapons } from '../data/basicStyles';
import { GEAR_KEY } from '../data/gear';
import { awakening, canFuse, canRaise, fuse, fusionCost, PROGRESSION, levelFromXp, maxLevel, maxLevelFor, raiseSkill, resetSkills, skillLevelOf, skillPointsLeft, skillPointsSpent, unitLevel, xpForLevel } from '../meta/progression';
import Phaser from 'phaser';
import { menuDock, menuIconKey } from './menuDock';
import { audio } from '../audio/audio';
import { AWAKEN_ATK, AWAKEN_HP, effectiveTankDef, gearKeyActive } from '../combat/loadout';
import type { BattleMode, Difficulty } from '../core/types';
import { GEAR_SLOTS, GEAR_SLOT_LABEL, PILOTS, PILOT_LIST } from '../data/pilots';
import type { GearSlot } from '../data/pilots';
import { EASY_STAGES, NORMAL_STAGES, STAGES } from '../data/stages';
import { linkFor, linkNoteText, linkText } from '../data/links';
import { cooldownTurns, speedOf } from '../data/turns';
import { TANKS, TANK_LIST, weaponDescription, weaponLabel } from '../data/tanks';
import { HERO_SKILLS } from '../data/heroSkills';
import { HERO_TYPES, HERO_TYPE_LABEL, heroTypeOf, type HeroType } from '../data/heroTypes';
import { DAMAGE_STYLE_NAME, damageHint, damageStyleOf } from '../data/control';
import { HERO_TYPE_SHEET } from './heroTypeSymbols';
import { TYPE_COLOR, heroTypeIcon } from './heroType';
import type { Rarity, TankDef, TankId } from '../data/tanks';
import { masterSkill, masteryDescription } from '../data/skillMastery';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { DEFAULT_DELAYS } from '../data/delays';
import { atkValue, skillStats, statSkillText } from './skillInfo';
import { swellDef, swellOf } from '../data/growth';
import { RED_STAR_SKILL, applyLevel, redStarSkillMult } from '../core/battle';
import { EVO_MARK, evoName, signatureOf, evolutionPlan, evolutionText, evolvedTiers, evolveWeapon, evolvedWeapons } from '../data/evolutions';
import { STAR_MAX, TEAM_SIZE, assignHero, soulCount, equipBest, equipGear, equippedBy, gearById, slotEquip, materialCount, inTeam, isAutoUnit, sellGear, sellSelectedGear, setAutoUnit, slotGearMods, starLabel, unitById, unitOfSlot } from '../meta/collection';
import { baseBonus, uniqueInactive, effectAmount, effectLabel, gearLv, gearPower, gearSlot, enhanceCost, enhanceRefund, gearPlus, gearRarity, gearScore, mainText, mainValue, optValue, plusLabel, sellPrice } from '../meta/gear';
import type { GearItem } from '../meta/gear';
import { GEAR_MAIN, GEAR_MAX_LV } from '../data/gear';
import type { GearKey } from '../data/gear';
import { GEAR_ENHANCE, BOOKS, MATERIALS } from '../data/materials';
import { booksToCap, canEnhanceGear, canUseBook, enhanceGear, planBooks, useBooks, xpToCap } from '../meta/enhance';
import { materialIcon, orbIcon } from './materialIcon';
import { awakenWithStone, canAwakenWithStone, rerollCost, rerollGear } from '../meta/orb';
import type { HeroUnit, TeamSlot } from '../meta/collection';
import { betterFreeGear, bestWouldChange, compareRows, rowTrend, strengthFrac, trendArrows } from '../meta/gearCompare';
import { insightEye } from '../rendering/insightEye';
import { partyTabs } from './partyTabs';
import { liveOps } from '../net/ops';
import { syncTraining } from '../platform/trainingClock';
import { insightText, gearSetMods } from '../meta/gear';
import { traineeOf, trainingNotice, trainingSlots } from '../meta/training';
import { persist, save } from '../meta/store';
import { playerName } from '../meta/pvp';
import { loadArenaArt } from './arenaLook';
import { showVsCurtain } from './vsCurtain';
import { PORTRAIT_SCALE, fitHeroInBox, menuHero, unitImage } from '../rendering/sprites';
import { releaseSheets } from '../rendering/sheetLoader';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import type { AllyControl, BattleConfig, EnemyFormation } from './services';
import { gearIcon, optIcon, uiGearIcon, UI_GEAR, UI_GEAR_SHEET_KEY } from './gearIcon';
import { pairHint, partnersOf, partyHints, teamSynergy } from '../meta/synergy';
import { TEAM_EXAMPLES } from '../data/synergies';
import { hasPortrait } from '../data/portraits';
import { growthBurst } from './growthFx';
import { portraitInBox, showPortraitFull } from './portrait';
import { COLORS, NeonButton, drawBar, drawCard, drawFrame, drawRibbon, headerBar, linkIconRow, openModal, sectionTitle, sparkles, starRow, textJP, textPX, fadeIn, openZoomText, zoomArea } from './widgets';
import { currencyIcon, walletBar } from './currency';
import { Guide, guideCard } from './guide';
import { TUT_MAGE, tutBegin, tutDue, tutFinish, tutGiftText } from '../meta/tutorial';
import { Rng } from '../core/rng';
import { launchValley, valleyMode } from './valleyLaunch';
import { valleyGoal } from '../meta/valleyStory';
import { storyStage } from '../data/story';
import { STORY_KEYS } from '../data/storyDesign';
import type { StageDesign, StoryKey } from '../data/storyDesign';
import { heroStoryKeys, storyKeyCheck } from '../meta/storyKeys';
import { drawCheckMark, drawSoftGlow, storyKeyIcon } from './storyKeyArt';
import type { Modal } from './widgets';

export const RARITY_COLOR: Record<Rarity, number> = { R: 0x6ab0ff, SR: 0xd77bff, SSR: 0xffd84d };

const FORMATIONS: { id: EnemyFormation; label: string; count: number }[] = [
  { id: '3', label: '3体', count: 3 },
  { id: '4', label: '4体', count: 4 },
  { id: '3x2', label: '混戦', count: 6 },
  { id: 'boss', label: 'ボス', count: 3 },
];
const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'やさしい' },
  { id: 'normal', label: 'ふつう' },
  { id: 'hard', label: 'むずかしい' },
];
const ALLY: { id: AllyControl; label: string }[] = [
  { id: 'all', label: '3人とも操作' },
  { id: 'leader', label: 'リーダーのみ' },
];

/** 1ページのキャラ数（5列×2段） */
const PER_PAGE = 10;
/** キャラ一覧のカード */
const CARD = { x: 24, y: 286, w: 236, h: 146, gapX: 12, gapY: 12 };

const sigOf = (id: TankId) => signatureOf(TANKS[id]);

/**
 * ストーリーの攻略のかぎ（DECISIONS 426）を編成画面に出す（DECISIONS 680）。
 * 出陣先の札の右にかぎの絵と ○×、出陣ボタンの右上に必須のかぎの印、かぎに合う仲間のカードに光る印。
 */
const KEY_UI = {
  /** 必須のかぎに合う仲間の光（橙） */
  glow: 0xffa040,
  /** 出陣先の札（230〜610）の中で、かぎの絵を並べる真ん中・間隔・大きさ */
  meterX: 528, meterY: 677, step: 50, icon: 44,
  /** 出陣先の札の名前は、かぎがあるとき左へ寄せる（真ん中・幅） */
  titleX: 340, titleRoom: 204,
  /** 出陣ボタン（1000〜1260, 643〜709）の右上の印 */
  sortieX: 1244, sortieY: 650,
  /** 一覧のカード・編成の枠の印（カードの左上からの位置・大きさ） */
  card: { dx: 24, dy: 68, size: 34 }, slot: { dx: 25, dy: 72, size: 36 },
} as const;

/** 編成画面を「出陣先が決まっている」形で開く（ストーリー・対戦） */
export interface SelectLaunch {
  title: string;
  sub: string;
  back: { scene: string; data?: object };
  config: Partial<BattleConfig>;
}

export interface SelectEntry {
  mode?: BattleMode;
  config?: Pick<BattleConfig, 'mode' | 'difficulty' | 'formation' | 'allyControl' | 'stageId'>;
  launch?: SelectLaunch;
  edit?: boolean;
  slot?: number;
  page?: number;
  typeFilter?: HeroType;
  unfilteredPage?: number;
  hero?: { uid: string; action: 'grow' | 'team' | 'fusion' };
}

/**
 * 出陣準備：3人パーティを編成する。
 * スマホで読めるよう、画面には大きな枠とキャラのカードだけを置き、
 * 性能・スキル・装備・戦闘の設定はタップで開く画面（モーダル）に大きな文字で出す。
 */
export class SelectScene extends Phaser.Scene {
  private mode: BattleMode = 'vsAi';
  private difficulty: Difficulty = 'normal';
  private formation: EnemyFormation = '3';
  private allyControl: AllyControl = 'all';
  private stageId = 'random';
  private slot = 0;
  private slots!: Phaser.GameObjects.Container;
  private grid!: Phaser.GameObjects.Container;
  private modal: Modal | null = null;
  private page = 0;
  private pages: HeroUnit[][] = [];
  private typeFilter?: HeroType;
  private unfilteredPage = 0;
  private filters = new Map<HeroType | undefined, NeonButton>();
  private pageText!: Phaser.GameObjects.Text;
  private turnRoster!: (delta: number) => void;
  private gearOwner?: string;
  private settingsBtn?: NeonButton;
  /** ストーリーから来たときのステージの作り（攻略のかぎ。DECISIONS 680） */
  private storyDesign?: StageDesign;
  private keyMeter?: Phaser.GameObjects.Container;
  /** かぎの印の光（ひとつの揺れで全部を明滅させる。描き直しのたびに入れ替える） */
  private keyGlows: { grid: Phaser.GameObjects.Graphics[]; slots: Phaser.GameObjects.Graphics[]; meter: Phaser.GameObjects.Graphics[] } = { grid: [], slots: [], meter: [] };

  constructor() {
    super('Select');
  }

  /** ストーリー・対戦から来たとき：戦う相手は決まっていて、ここでは編成だけ。出陣でこの設定を重ねる */
  private launch: SelectLaunch | null = null;
  /** メインメニューの「編成」から来たとき：戦いには出ず、英雄の強化・装備・編成だけをする（DECISIONS 305） */
  private editOnly = false;

  private entry: SelectEntry = {};

  private returnData(): SelectEntry {
    const { mode, difficulty, formation, allyControl, stageId, slot, page } = this;
    return { mode, slot, page, typeFilter: this.typeFilter, unfilteredPage: this.unfilteredPage, edit: this.editOnly, launch: this.launch ?? undefined,
      config: { mode, difficulty, formation, allyControl, stageId } };
  }

  init(data: SelectEntry) {
    this.entry = data;
    this.typeFilter = data.hero ? undefined : data.typeFilter;
    this.unfilteredPage = data.unfilteredPage ?? 0;
    this.filters.clear();
    this.launch = data.launch ?? null;
    this.vsShowing = false;
    this.editOnly = !!data.edit && !this.launch;
    this.settingsBtn = undefined;
    this.gearOwner = undefined;
    this.mode = data.mode ?? data.config?.mode ?? 'vsAi';
    if (data.config) {
      this.difficulty = data.config.difficulty;
      this.formation = data.config.formation === '1' ? '3' : data.config.formation;
      this.allyControl = data.config.allyControl ?? 'all';
      this.stageId = data.config.stageId;
    }
    this.slot = Phaser.Math.Clamp(data.slot ?? 0, 0, this.mode === 'practice' ? 0 : save.team.length - 1);
    this.modal = null;
    const storyId = this.launch?.config.story?.stageId;
    this.storyDesign = storyId ? storyStage(storyId)?.design : undefined;
    this.keyMeter = undefined;
    this.keyGlows = { grid: [], slots: [], meter: [] };
  }

  preload() {
    loadMenuBg(this, 'guild');
    if (this.launch?.config.arena) loadArenaArt(this, ['arena_vs']);
  }

  create() {
    syncTraining();
    fadeIn(this);
    if (!menuBg(this, 'guild')) services.bg?.setTheme('skyRuins');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    if (this.editOnly) partyTabs(this, 'Select', () => this.scene.start('Training', { back: this.returnData() }));
    else headerBar(
      this,
      this.mode === 'vsAi' ? '編成' : '編成（練習）',
      this.mode === 'vsAi' ? '上の枠へドラッグで交代・左右に払って並べ替え' : 'リーダーの枠へドラッグして練習',
    );
    menuDock(this, { returnData: () => this.returnData() });
    this.drawWallet();

    this.slots = this.add.container(0, 0);
    this.grid = this.add.container(0, 0);

    // タイプの凡例を兼ねた絞り込み。編成中の3枠は常に表示する。
    [undefined, ...HERO_TYPES].forEach((type, i) => {
      const btn = new NeonButton(this, type ? 224 + (i - 1) * 158 : 81, 617, {
        simple: true, w: type ? 150 : 114, h: 44, size: 19, label: type ? HERO_TYPE_LABEL[type] : 'すべて',
        accent: type ? TYPE_COLOR[type] : COLORS.yellow,
        icon: type ? HERO_TYPE_SHEET : undefined, iconFrame: i - 1,
        commitOnUp: true,
        onPress: () => {
          if (this.typeFilter === type || this.modal || this.vsShowing) return;
          if (!this.typeFilter) this.unfilteredPage = this.page;
          this.typeFilter = type;
          this.page = type ? 0 : this.unfilteredPage;
          this.buildPages();
          this.drawGrid();
          releaseSheets(this.textures, new Set([...save.team, ...this.pages[0]].map(u => u.tank)));
        },
      }).setName('filter-' + (type ?? 'all'));
      if (btn.iconImg) {
        btn.iconImg.x = -28;
        btn.label.x = 18;
      }
      this.filters.set(type, btn);
    });

    this.buildPages();
    const hero = this.entry.hero;
    const focus = hero?.uid ?? save.team[this.slot]?.unit;
    const home = this.pages.findIndex(list => list.some(u => u.uid === focus));
    this.page = Phaser.Math.Clamp(hero ? home : this.entry.page ?? home, 0, this.pages.length - 1);

    // ページ送り
    const turn = this.turnRoster = (d: number) => {
      if (this.pages.length <= 1 || this.modal || this.vsShowing) return;
      const previous = this.pages[this.page];
      this.page = (this.page + d + this.pages.length) % this.pages.length;
      audio.select();
      this.drawGrid();
      // 一覧を閉じてから、編成中と往復しやすい2ページ分だけを残す。詳細画面の絵には触れない。
      if (!this.modal && !this.vsShowing) {
        const keep = new Set<string>(save.team.map(s => s.tank));
        for (const hero of previous) keep.add(hero.tank);
        for (const hero of this.pages[this.page]) keep.add(hero.tank);
        releaseSheets(this.textures, keep);
      }
    };
    new NeonButton(this, 74, 250, { w: 100, h: 50, label: '◀', size: 24, accent: COLORS.dim, onPress: () => turn(-1) }).setName('page-prev');
    new NeonButton(this, 1206, 250, { w: 100, h: 50, label: '▶', size: 24, accent: COLORS.dim, onPress: () => turn(1) }).setName('page-next');
    const selectedUid = () => unitOfSlot(save, save.team[this.slot]).uid;
    new NeonButton(this, 226, 250, {
      w: 182, h: 56, hitHeight: 64, label: 'キャラ強化', size: 21, accent: COLORS.green, fill: 0x19392d, icon: menuIconKey('forge'),
      onPress: () => this.openHero(selectedUid(), 'grow'),
    }).setName('grow-selected');
    new NeonButton(this, 421, 250, {
      w: 182, h: 56, hitHeight: 64, label: '装備変更', size: 21, accent: COLORS.cyan, fill: 0x11344a, icon: menuIconKey('shield'),
      onPress: () => this.gearForHero(selectedUid()),
    }).setName('equip-selected');
    this.pageText = textJP(this, 676, 245, '', 20, COLORS.text).setOrigin(0.5).setStroke('#1b1022', 4);
    // 連鎖の相性（編成の3人で、誰の弾が誰を通ると何が起きるか）
    this.synergyBtn = new NeonButton(this, 1000, 250, { w: 300, h: 50, label: '仲間との相性', size: 20, accent: COLORS.green, onPress: () => this.openSynergy() }).setName('synergy');

    // 下段：戻る・戦闘の設定・ガチャ・出陣
    const back = () => (this.launch ? this.scene.start(this.launch.back.scene, this.launch.back.data) : this.scene.start('Title'));
    if (!this.editOnly) new NeonButton(this, 110, 676, { simple: true, w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: back });
    if (this.launch) {
      // 相手は決まっている：設定ボタンの代わりに、どこへ出陣するかを出す
      const lg = this.add.graphics();
      drawCard(lg, 230, 646, 380, 62, 'SR');
      // 攻略のかぎがあるステージは、名前を左へ寄せて右にかぎの絵を並べる（DECISIONS 680）
      const keyed = !!this.keyCheck();
      const tx = keyed ? KEY_UI.titleX : 420;
      const room = keyed ? KEY_UI.titleRoom : 360;
      const fit = (t: Phaser.GameObjects.Text) => (t.width > room ? t.setScale(room / t.width) : t);
      fit(textJP(this, tx, 662, this.launch.title, 20, COLORS.yellow).setOrigin(0.5, 0.5).setName('launch-title'));
      fit(textJP(this, tx, 690, this.launch.sub, 14, COLORS.text).setOrigin(0.5, 0.5));
    } else if (this.editOnly) {
      const n = trainingNotice(save);
      const active = save.training?.slots.filter(Boolean).length ?? 0;
      this.add.image(292, 676, 'training').setDisplaySize(60, 60);
      textJP(this, 338, 676, n ? '新しい閃き ×' + n + '　上の「訓練」で確認' :
        '訓練中 ' + active + ' / ' + trainingSlots(save), 20, n ? COLORS.yellow : COLORS.text).setOrigin(0, .5);
    } else if (this.mode === 'vsAi' && !this.editOnly) {
      this.settingsBtn = new NeonButton(this, 420, 676, { w: 380, h: 62, label: '戦闘の設定', sub: ' ', size: 22, accent: COLORS.cyan, onPress: () => this.openSettings() }).setName('battle-settings');
    }
    const story = this.launch?.config.story;
    const stage = story && storyStage(story.stageId);
    if (stage) new NeonButton(this, 880, 676, {
      w: 195, h: 62, label: 'ターン制', sub: '従来の戦闘', size: 22,
      commitOnUp: true, accent: COLORS.cyan, onPress: () => this.start(true),
    }).setName('classic-sortie');
    if (!this.editOnly && modeOpen(save, '召喚')) new NeonButton(this, stage ? 695 : 795, 676, {
      w: stage ? 140 : 220,
      h: 62,
      label: '召喚',
      sub: '新しい仲間',
      size: 22,
      accent: COLORS.yellow,
      onPress: () => this.scene.start('Gacha', { back: { scene: 'Select', data: this.returnData() } }),
    });
    if (this.editOnly) {
      // 戦いには出ない：出陣の代わりに「決定」でメインメニューへ戻る（編成はその場で保存済み）
      new NeonButton(this, 1130, 676, { w: 260, h: 66, label: '決定して戻る', size: 28, accent: COLORS.green, onPress: back }).setName('edit-done');
    } else {
      new NeonButton(this, 1130, 676, { w: 260, h: 66, label: stage ? '見下ろし' : '出陣', commitOnUp: true, sub: stage ? '出陣　★ '+valleyGoal(stage)+'秒以内' : this.launch?.config.dailyEvent ? '挑戦回数を1回使用' : 'いざ冒険へ', primary: true, size: 28, accent: COLORS.red, icon: menuIconKey('gate'), onPress: () => this.start() }).setName('sortie');
    }
    // 攻略のかぎの印（出陣ボタンより上に描く）と、光の明滅（DECISIONS 680）
    if (this.storyDesign?.keys.length && !this.editOnly) {
      this.keyMeter = this.add.container(0, 0).setName('key-meter');
      const phase = { v: 0 };
      this.tweens.add({
        targets: phase, v: 1, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut',
        onUpdate: () => {
          const a = 0.4 + 0.6 * phase.v;
          for (const list of [this.keyGlows.grid, this.keyGlows.slots, this.keyGlows.meter]) for (const o of list) o.setAlpha(a);
        },
      });
    }

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => !this.modal && (this.editOnly ? back() : this.start()));
    kb?.on('keydown-ESC', () => (this.modal ? this.closeModal() : back()));
    this.refresh();
    const unit = hero && unitById(save, hero.uid);
    if (hero && unit) {
      this.heroTab = 'grow';
      if (hero.action === 'fusion' && unit.stars < STAR_MAX) this.openFusion(unit.uid);
      else if (hero.action === 'team' && inTeam(save, unit.uid) < 0) this.chooseSlot(unit.uid, false);
      else this.openHero(unit.uid, 'grow');
    } else this.startTutorial();
  }

  // ---------- はじめての案内（ストーリー1章。DECISIONS 260） ----------

  /** ストーリー1章の出陣前：強化 → 編成 → 装備 → 装備強化 を1つずつ案内する */
  private startTutorial() {
    const stageId = this.launch?.config.story?.stageId;
    if (!stageId || this.mode !== 'vsAi') return;
    const rng = new Rng(Date.now());
    const title = (n: string) => `はじめての案内：${n}`;
    const finish = (step: 'levelup' | 'team' | 'equip' | 'enhance', outro?: string) => () => {
      tutFinish(save, step);
      persist();
      this.closeModal();
      this.refresh();
      if (outro) guideCard(this, { title: '案内おわり', text: outro, onOk: () => undefined });
    };
    const skip = (step: 'levelup' | 'team' | 'equip' | 'enhance') => () => {
      tutFinish(save, step);
      persist();
    };
    if (tutDue(save, 'levelup', stageId)) {
      const r = tutBegin(save, 'levelup', rng);
      persist();
      const books = materialCount(save, 'book_s');
      const run = () =>
        new Guide(this, {
          title: title('キャラ強化'),
          steps: [
            { text: 'リーダーの枠をタップして、詳しい画面を開こう（選んでいる枠をもう一度タップで開く）', target: 'slot-0' },
            { text: '「レベル上げ」を押そう', target: 'hero-train' },
            { text: '「1冊」を押して、見習いの書で経験値を入れよう', target: 'book-use-book_s' },
          ],
          done: () => materialCount(save, 'book_s') < books,
          onDone: finish('levelup', 'レベルが上がると、HP・攻撃力が伸びます。\n経験の書は戦闘で手に入ります。残りの書も使ってみよう。'),
          onSkip: skip('levelup'),
        });
      guideCard(this, {
        title: title('キャラ強化'),
        text: '仲間は「経験の書」でレベルを上げられます。\n戦う前に、リーダーを強くしてみよう。',
        gift: r.given ? tutGiftText('levelup') : undefined,
        ok: 'やってみる',
        skip: skip('levelup'),
        onOk: run,
      });
      return;
    }
    if (tutDue(save, 'team', stageId)) {
      tutBegin(save, 'team', rng);
      if (save.team.some((t) => t.tank === TUT_MAGE)) return void finish('team')();
      persist();
      const mage = TANKS[TUT_MAGE].name;
      const run = () =>
        new Guide(this, {
          title: title('キャラ編成'),
          steps: [
            { text: `出す枠を選ぼう。「仲間2」の枠をタップ`, target: 'slot-2', when: () => this.slot !== 2 },
            { text: `${mage}をタップしよう`, target: `tank-${TUT_MAGE}`, when: () => this.slot === 2 },
            { text: '「仲間2に編成」を押そう', target: 'hero-pick' },
          ],
          done: () => save.team.some((t) => t.tank === TUT_MAGE),
          onDone: finish('team', `${mage}が編成に入りました！\n戦闘に出るのは編成の3人。敵に合わせて入れ替えよう。\n（「仲間との相性」で連携や弾の通し方も見られます）`),
          onSkip: skip('team'),
        });
      guideCard(this, {
        title: title('キャラ編成'),
        text: `${mage}が仲間になった！\n戦闘に出る3人（編成）に入れてみよう。`,
        ok: 'やってみる',
        skip: skip('team'),
        onOk: run,
      });
      return;
    }
    if (tutDue(save, 'equip', stageId)) {
      const r = tutBegin(save, 'equip', rng);
      persist();
      const uid = r.gearUid ?? [...save.gear].reverse().find((g) => g.id === 'mina')?.uid ?? save.gear[save.gear.length - 1]?.uid;
      if (!uid) return void skip('equip')();
      const gname = PILOTS[gearById(save, uid)!.id].name;
      const run = () =>
        new Guide(this, {
          title: title('装備'),
          steps: [
            { text: '「仲間1」の下の装備ボタンを押そう', target: 'equip-1' },
            { text: `もらった「${gname}」を選ぼう`, target: [`gear-${uid}`, `pilot-${gearById(save, uid)!.id}`], when: () => this.gearFocus !== uid },
            { text: '「装備する」を押そう', target: 'gear-equip', when: () => this.gearFocus === uid },
          ],
          done: () => save.team.some((t) => t.gear === uid),
          onDone: finish('equip', '装備品をつけると、基礎ステータス（HP・攻撃力・防御力・素早さ）と効果が上がります。\n装備品は敵が落とします。光の柱が目印！'),
          onSkip: skip('equip'),
        });
      guideCard(this, {
        title: title('装備'),
        text: '装備品をつけると、仲間がもっと強くなります。\nもらった装備品を、騎士のアルト（仲間1）につけてみよう。',
        gift: r.given ? tutGiftText('equip') : undefined,
        ok: 'やってみる',
        skip: skip('equip'),
        onOk: run,
      });
      return;
    }
    if (tutDue(save, 'enhance', stageId)) {
      const r = tutBegin(save, 'enhance', rng);
      persist();
      // 案内で渡した装備品（守りの指輪）をつけている枠。無ければ装備のある最初の枠
      const withGear = (pred: (id: string) => boolean) => save.team.findIndex((t) => !!t.gear && !!gearById(save, t.gear) && pred(gearById(save, t.gear)!.id));
      const slot = Math.max(0, withGear((id) => id === 'mina') >= 0 ? withGear((id) => id === 'mina') : withGear(() => true));
      const plusSum = () => save.gear.reduce((a, g) => a + gearPlus(g), 0);
      const before = plusSum();
      const who = slot === 0 ? 'リーダー' : `仲間${slot}`;
      const run = () =>
        new Guide(this, {
          title: title('装備強化'),
          steps: [
            { text: `「${who}」の装備ボタンを押そう`, target: `equip-${slot}` },
            { text: '「強化」を押そう。強化石と金貨で、装備品の効果が上がる', target: 'gear-enhance' },
            { text: '「現在」と「強化後」を見て、「強化する」を押そう', target: 'gear-enhance-go' },
          ],
          done: () => plusSum() > before,
          onDone: finish('enhance', '強化すると、主効果も基礎ステータスもオプションも伸びます。\n+6 からは「輝石」も要ります。強化石は戦闘で手に入ります。'),
          onSkip: skip('enhance'),
        });
      guideCard(this, {
        title: title('装備強化'),
        text: '装備品は「強化石」と金貨で強くできます。\nさっきの装備品を強化してみよう。',
        gift: r.given ? tutGiftText('enhance') : undefined,
        ok: 'やってみる',
        skip: skip('enhance'),
        onOk: run,
      });
    }
  }

  /** 所持キャラをレアの高い順（SSR → SR → R）に1人ずつ並べる。召喚した強い仲間が1ページ目に来る */
  private buildPages() {
    const tier = (r: string) => (r === 'SSR' ? 0 : r === 'SR' ? 1 : 2);
    const order = [...TANK_LIST].sort((a, b) => tier(a.rarity) - tier(b.rarity)).map((d) => d.id);
    const rank = new Map(order.map((id, i) => [id, i]));
    const list = save.units.filter((u) => rank.has(u.tank)).sort((a, b) => rank.get(a.tank)! - rank.get(b.tank)!);
    const available = new Set(list.map(u => heroTypeOf(u.tank)));
    if (this.typeFilter && !available.has(this.typeFilter)) this.typeFilter = undefined;
    for (const [type, btn] of this.filters) {
      btn.setEnabled(!type || available.has(type)).setSelected(type === this.typeFilter);
    }
    const visible = this.typeFilter ? list.filter(u => heroTypeOf(u.tank) === this.typeFilter) : list;
    this.pages = [];
    for (let k = 0; k < visible.length; k += PER_PAGE) this.pages.push(visible.slice(k, k + PER_PAGE));
    if (this.pages.length === 0) this.pages.push([]);
    this.page = Math.min(this.page, this.pages.length - 1);
  }

  private synergyBtn!: NeonButton;
  private updateSynergy() {
    if (!this.synergyBtn) return;
    const vs = this.mode !== 'practice';
    this.synergyBtn.setVisible(vs);
    if (!vs) return;
    const count = partyHints(save.team.map(t => t.tank)).length;
    this.synergyBtn.label.setText(count ? '仲間との相性　' + count + '組' : '仲間との相性');
  }

  private openSynergy(links = false, page = 0) {
    audio.select();
    const team = save.team.map((t) => t.tank);
    const { stars, pairs } = teamSynergy(team);
    const { c, x, y } = this.openModal(links ? 'コンボ　' + '★'.repeat(stars) + '☆'.repeat(5 - stars) : '仲間との相性');
    c.add(new NeonButton(this, x + 156, y + 45, {
      w: 254, h: 52, label: links ? '◀ 仲間との相性' : 'コンボを見る ▶', size: 20,
      accent: COLORS.cyan, onPress: () => this.openSynergy(!links),
    }).setName('synergy-tab'));
    if (!links) {
      const current = partyHints(team);
      const focus = team[this.slot];
      const owned = new Set(save.units.map(u => u.tank));
      const partners = partnersOf(focus);
      const picks = partners.map(p => p.id).filter(id => owned.has(id) && !team.includes(id));
      const counts = TANKS[focus].name + 'と相性のよい仲間　全' + partners.length + '人';
      c.add(textJP(this, x + 531, y + 90, counts, 20, COLORS.yellow).setName('synergy-count'));
      const example = TEAM_EXAMPLES.find(ex => ex.members.includes(focus));
      const row = (a: TankId, b: TankId, yy: number, ready: boolean) => {
        const hint = pairHint(a, b)!;
        const g = this.add.graphics();
        drawCard(g, x + 40, yy, 1120, 62, ready ? 'SR' : 'R');
        c.add(g);
        const color = ready ? COLORS.green : COLORS.cyan;
        c.add(textJP(this, x + 106, yy + 31, hint.title, 22, color).setOrigin(0.5));
        const names = textJP(this, x + 185, yy + 31, TANKS[a].name + ' × ' + TANKS[b].name, 19, COLORS.yellow).setOrigin(0, 0.5);
        if (names.width > 265) names.setScale(265 / names.width, 1);
        c.add(names);
        const help = textJP(this, x + 472, yy + 31, hint.text, 18, COLORS.text).setOrigin(0, 0.5);
        if (help.width > 660) help.setScale(660 / help.width, 1);
        c.add(help.setName('pair-' + a + '-' + b));
        if (!ready) {
          const zone = this.add.zone(x + 600, yy + 31, 1120, 62).setInteractive({ useHandCursor: true });
          zone.on('pointerup', () => {
            // 相性から指名された仲間が別タイプなら、絞り込みを外してその札へ移る。
            if (this.typeFilter && this.typeFilter !== heroTypeOf(b)) {
              this.typeFilter = undefined;
              this.buildPages();
            }
            const target = this.pages.findIndex(list => list.some(u => u.tank === b));
            if (target < 0) return;
            this.closeModal();
            if (this.pages.length === 1) this.drawGrid();
            else this.turnRoster(target - this.page);
            const tile = this.grid.getByName('tank-' + b) as Phaser.GameObjects.Zone | null;
            if (!tile) return;
            const frame = this.add.graphics();
            frame.lineStyle(4, COLORS.green).strokeRoundedRect(tile.x - CARD.w / 2 + 3, tile.y - CARD.h / 2 + 3, CARD.w - 6, CARD.h - 6, 11);
            this.grid.add(frame);
            this.tweens.add({ targets: frame, alpha: 0, duration: 950, delay: 650, onComplete: () => frame.destroy() });
          });
          c.add(zone.setName('show-candidate-' + b));
        }
      };
      c.add(textJP(this, x + 48, y + 88, 'いまの編成での技の相性', 22, COLORS.green));
      current.forEach(({ a, b }, i) => row(a, b, y + 124 + 68 * i, true));
      if (!current.length) c.add(textJP(this, x + 52, y + 139, '札の付いた仲間を選ぶと、ここで連携の使い方を確認できます。', 20, COLORS.text));
      const top = y + 138 + 68 * Math.max(1, current.length);
      c.add(textJP(this, x + 48, top, TANKS[focus].name + 'と相性のよい控え', 22, COLORS.cyan));
      const capacity = 5 - Math.max(1, current.length);
      if (picks.length) c.add(textJP(this, x + 660, top + 4, 'タップで一覧へ', 18, COLORS.dim));
      if (picks.length > capacity) {
        const pages = Math.ceil(picks.length / capacity);
        c.add(new NeonButton(this, x + 1024, top + 12, {
          w: 232, h: 42, label: 'ほかの控え　' + (page + 1) + ' / ' + pages + ' ▶', size: 17, accent: COLORS.cyan,
          onPress: () => this.openSynergy(false, (page + 1) % pages),
        }).setName('next-candidates'));
      }
      picks.slice(page * capacity, (page + 1) * capacity).forEach((id, i) => row(focus, id, top + 36 + 68 * i, false));
      if (!picks.length) c.add(textJP(this, x + 52, top + 46, 'ほかの仲間を選ぶと、その仲間の相性を確認できます。', 19, COLORS.dim));
      if (example) {
        const line = textJP(this, x + 48, y + 568, '編成例　' + example.members.map(id => TANKS[id].name).join(' ＋ '), 21, COLORS.yellow);
        c.add(line.setName('synergy-example'));
        c.add(textJP(this, x + 48, y + 604, example.text, 19, COLORS.text));
      }
      return;
    }
    c.add(textJP(this, x + 40, y + 83, '見下ろし：技を放ってから2秒以内に別の仲間の技を使うと、前の仲間のコンボ効果が乗ります（直前の2人まで・2人目で威力+25%）。横から見る戦闘：撃つ人の弾が味方の体を通ると乗ります。', 17, COLORS.dim, { wordWrap: { width: 1080, useAdvancedWrap: true }, lineSpacing: 3 }));
    const name = (id: TankId) => TANKS[id].name;
    pairs.slice(0, 6).forEach((p, i) => {
      const yy = y + 152 + i * 62;
      const col = RARITY_COLOR[p.tier];
      const g = this.add.graphics();
      drawCard(g, x + 36, yy, 1090, 54, p.tier);
      c.add(g);
      c.add(unitImage(this, x + 76, yy + 50, p.shooter, 0, 1.4 * PORTRAIT_SCALE));
      c.add(textJP(this, x + 104, yy + 14, `${name(p.shooter)} の弾`, 19, COLORS.text));
      c.add(textJP(this, x + 270, yy + 12, '→', 22, COLORS.yellow));
      c.add(unitImage(this, x + 326, yy + 50, p.ally, 0, 1.4 * PORTRAIT_SCALE));
      c.add(textJP(this, x + 354, yy + 14, `${name(p.ally)} を通す`, 19, col));
      c.add(textJP(this, x + 540, yy + 15, p.text, 16, COLORS.text, { wordWrap: { width: 570, useAdvancedWrap: true } }));
    });
    if (!pairs.length) c.add(textJP(this, x + 40, y + 140, 'この編成ではコンボがほとんど起きません（撃つわざを持つ仲間を入れましょう）', 20, COLORS.dim));
    else c.add(textJP(this, x + 40, y + 550, '撃つ人を後ろに、SR・SSR の仲間をその前に並べると、弾の見た目や動きが変わったり、着弾で大技が起きたりします。', 17, COLORS.green, { wordWrap: { width: 1080, useAdvancedWrap: true } }));
  }

  private wallet?: Phaser.GameObjects.Container;
  /** 右上の所持数（ダイヤ・金貨）。強化で金貨が減るので refresh のたびに描き直す */
  private drawWallet() {
    this.wallet?.destroy(true);
    this.wallet = walletBar(this, 1256, 6, { size: 16 });
    // 開いている画面（モーダル）より下に
    if (this.modal) this.children.moveBelow(this.wallet as Phaser.GameObjects.GameObject, this.modal.root as Phaser.GameObjects.GameObject);
  }

  private refresh() {
    this.drawWallet();
    this.updateSynergy();
    this.drawSlots();
    this.drawGrid();
    this.updateSettingsLabel();
    this.drawKeyMeter();
  }

  // ---------- 攻略のかぎ（ストーリー。DECISIONS 680） ----------

  /** 今の3人でのかぎのそろい具合（ストーリー以外・かぎの無いステージは null） */
  private keyCheck() {
    if (this.editOnly || this.mode === 'practice') return null;
    return storyKeyCheck(this.storyDesign, save.team.map((t) => t.tank));
  }

  /** その英雄が使えるこのステージのかぎ（無ければ undefined） */
  private keyOf(tank: TankId): { key: StoryKey; must: boolean } | undefined {
    const d = this.storyDesign;
    if (!d || this.editOnly || this.mode === 'practice') return undefined;
    const keys = heroStoryKeys(tank, d.keys);
    return keys.length ? { key: keys[0], must: !!d.must } : undefined;
  }

  /** カード・枠の左側の印：かぎの絵。必須のかぎは後ろで橙に光る（文字は出さない） */
  private keyBadge(c: Phaser.GameObjects.Container, x: number, y: number, size: number, fit: { key: StoryKey; must: boolean }, glows: Phaser.GameObjects.Graphics[], name: string) {
    if (fit.must) {
      const glow = this.add.graphics();
      drawSoftGlow(glow, x, y, size * 0.7, KEY_UI.glow, 0.9);
      c.add(glow);
      glows.push(glow);
    }
    const icon = storyKeyIcon(this, x, y, fit.key, fit.must ? size : size - 4).setName(name);
    if (!fit.must) icon.setAlpha(0.9);
    c.add(icon);
  }

  /** 出陣先の札の右：ステージのかぎの絵と ○×（今の3人で使えるか）。出陣ボタンの右上にも必須のかぎの印 */
  private drawKeyMeter() {
    const c = this.keyMeter;
    if (!c) return;
    c.removeAll(true);
    this.keyGlows.meter = [];
    const chk = this.keyCheck();
    if (!chk || !this.launch) return;
    const n = chk.keys.length;
    const step = Math.min(KEY_UI.step, 150 / n);
    const { meterX: mx, meterY: my } = KEY_UI;
    const left = mx - (n * step) / 2 - 4;
    const w = n * step + 8;
    if (chk.must) {
      // 必須：そろえば緑、そろわなければ赤く明滅（出陣はできる。案内だけ）
      const bg = this.add.graphics();
      bg.fillStyle(chk.ok ? 0x5ad070 : 0xff5a4a, chk.ok ? 0.24 : 0.4).fillRoundedRect(left, my - 26, w, 52, 14);
      c.add(bg);
      if (!chk.ok) this.keyGlows.meter.push(bg);
    }
    chk.keys.forEach((k, i) => {
      const cx = mx + (i - (n - 1) / 2) * step;
      const has = chk.covered.includes(k);
      const icon = storyKeyIcon(this, cx, my, k, Math.min(KEY_UI.icon, step - 6)).setName(`key-${k}`);
      if (!has) {
        icon.setAlpha(0.42);
        if (icon instanceof Phaser.GameObjects.Image) icon.setTint(0x8a8a9a);
      }
      c.add(icon);
      // ○：使える仲間がいる。×：必須なのに誰もいない。必須でないかぎは、いなければ印なし（暗いだけ）
      if (has || !chk.ok) {
        const m = this.add.graphics().setName(`key-${k}-${has ? 'ok' : 'ng'}`);
        drawCheckMark(m, cx + 16, my + 16, 10, has);
        c.add(m);
      }
    });
    if (chk.must) {
      const key = chk.covered[0] ?? chk.keys[0];
      const g = this.add.graphics();
      if (!chk.ok) {
        drawSoftGlow(g, KEY_UI.sortieX, KEY_UI.sortieY, 26, 0xff5a4a, 0.9);
        this.keyGlows.meter.push(g);
      }
      c.add(g);
      c.add(storyKeyIcon(this, KEY_UI.sortieX, KEY_UI.sortieY, key, 32).setName('sortie-key'));
      const m = this.add.graphics().setName(chk.ok ? 'sortie-key-ok' : 'sortie-key-ng');
      drawCheckMark(m, KEY_UI.sortieX + 13, KEY_UI.sortieY + 12, 9, chk.ok);
      c.add(m);
    }
    // タップでかぎの説明を大きく読む（向いている仲間の名前つき）
    const z = this.add.zone(left + w / 2, my, w, 56).setInteractive({ useHandCursor: true }).setName('key-meter-zone');
    z.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 12 || this.modal || this.vsShowing) return;
      const now = this.keyCheck();
      if (!now) return;
      const owned = new Set(save.units.map((u) => u.tank));
      const lines = now.keys.map((k) => {
        const mark = now.covered.includes(k) ? '○' : !now.ok ? '×' : '・';
        const fits = STORY_KEYS[k].heroes.filter((id) => owned.has(id)).map((id) => TANKS[id].name);
        return `${mark} ${STORY_KEYS[k].name}：${STORY_KEYS[k].text}\n　　向いている仲間：${fits.length ? fits.join('・') : 'まだいない'}`;
      });
      const foot = now.must ? 'どれか1つを使える仲間を入れよう（光る印の仲間）' : 'いると楽になります（印のついた仲間）';
      openZoomText(this, now.must ? '攻略のかぎ（必須）' : '攻略のかぎ', [...lines, '', foot].join('\n'));
    });
    c.add(z);
  }

  private updateSettingsLabel() {
    if (!this.settingsBtn) return;
    const d = DIFFICULTIES.find((x) => x.id === this.difficulty)!.label;
    const f = FORMATIONS.find((x) => x.id === this.formation)!.label;
    const st = this.stageId === 'random' ? 'ランダム' : STAGES.find((s) => s.id === this.stageId)?.name ?? '';
    this.settingsBtn.sub?.setText(`${d}・敵${f}・${st}`);
  }

  // ---------- 編成の枠 ----------

  /** 一覧は横払いでページ送り。上の枠へ運ぶ操作だけを交代として扱う。 */
  private bindHero(zone: Phaser.GameObjects.Zone, plate: Phaser.GameObjects.Graphics, u: HeroUnit, from: number | null, tap: () => void) {
    let floating: Phaser.GameObjects.Container | undefined;
    let outline: Phaser.GameObjects.Graphics;
    let label: Phaser.GameObjects.Text;
    let over: number | null = null;
    const position = (p: Phaser.Input.Pointer) => {
      const { x, y } = this.cameras.main.getWorldPoint(p.x, p.y);
      const i = teamDrop(x, y, p.x - p.downX, p.y - p.downY, from, TEAM_SIZE);
      return { x, y, target: i !== null && save.team[i].unit !== u.uid ? i : null };
    };
    bindCard(zone, plate, tap, from === null ? this.turnRoster : undefined, {
      move: (p) => {
        if (this.modal || this.vsShowing) return;
        const { x, y, target } = position(p);
        if (!floating) {
          if (from === null && p.y > p.downY - 28) return;
          const def = TANKS[u.tank];
          floating = this.add.container(0, 0).setDepth(76).setName('team-drag');
          outline = this.add.graphics().setDepth(75).setName('team-target');
          const frame = this.add.graphics();
          drawCard(frame, -121, -46, 242, 92, def.rarity, { selected: true });
          const name = textJP(this, -26, -23, def.name, 22, COLORS.text).setOrigin(0, 0.5);
          if (name.width > 134) name.setScale(134 / name.width, 1);
          label = textJP(this, -26, 15, '枠へ移動', 18, COLORS.yellow).setOrigin(0, 0.5);
          floating.add([frame, unitImage(this, -76, 37, u.tank, 0, 2.6 * PORTRAIT_SCALE), name, label]);
          haptic('light');
        }
        floating.setPosition(Phaser.Math.Clamp(x, 130, 1150), Phaser.Math.Clamp(y + 110, 264, 656));
        if (over === target) return;
        over = target;
        outline.clear();
        label.setText(target === null ? '枠へ移動' : target === 0 ? 'リーダーへ' : `仲間 ${target} へ`);
        if (target === null) return;
        const left = SLOT.x + target * (SLOT.w + SLOT.gap);
        outline.fillStyle(COLORS.green, 0.17).fillRoundedRect(left, SLOT.y, SLOT.w, SLOT.h, 12);
        outline.lineStyle(5, COLORS.green).strokeRoundedRect(left, SLOT.y, SLOT.w, SLOT.h, 12);
        outline.lineStyle(2, 0xffffff).strokeRoundedRect(left + 4, SLOT.y + 4, SLOT.w - 8, SLOT.h - 8, 9);
        haptic('tap');
      },
      clear: () => {
        if (floating) {
          floating.destroy();
          outline.destroy();
          floating = undefined;
          over = null;
        }
      },
      drop: (p) => {
        if (this.modal || this.vsShowing) return true;
        const { y, target } = position(p);
        if (target === null) return from !== null || y < CARD.y || y > CARD.y + CARD.h * 2 + CARD.gapY;
        if (assignHero(save, u.uid, target)) {
          this.slot = target;
          persist();
          this.refresh();
          audio.select();
          haptic('light');
          const flash = this.add.graphics();
          flash.lineStyle(6, COLORS.green).strokeRoundedRect(SLOT.x + target * (SLOT.w + SLOT.gap), SLOT.y, SLOT.w, SLOT.h, 12);
          this.tweens.add({ targets: flash, alpha: 0, duration: 360, onComplete: () => flash.destroy() });
        }
        return true;
      },
    });
  }

  /** 3つの編成枠。タップで編集する枠を選び、選んでいる枠をもう一度タップすると詳細 */
  private drawSlots() {
    const c = this.slots;
    c.removeAll(true);
    this.keyGlows.slots = [];
    const count = this.mode === 'practice' ? 1 : TEAM_SIZE;
    for (let i = 0; i < TEAM_SIZE; i++) {
      const s = save.team[i];
      const unit = unitOfSlot(save, s);
      const x = SLOT.x + i * (SLOT.w + SLOT.gap);
      const y = SLOT.y;
      const { w, h } = SLOT;
      const sel = i === this.slot;
      const active = i < count;
      const tank = TANKS[s.tank];
      const g = this.add.graphics();
      drawCard(g, x, y, w, h, tank.rarity, { selected: sel, dim: !active, pedestal: { x: x + 70, y: y + h - 10, w: 110 } });
      c.add(g);
      if (tank.rarity === 'SSR' && active) {
        const cx = x + 70, cy = y + h - 13;
        g.lineStyle(2, COLORS.yellow, 0.85).strokeEllipse(cx, cy, 114, 24);
        g.lineStyle(1, 0xffebaf, 0.8).strokeEllipse(cx, cy, 98, 18);
        for (let j = 0; j < 6; j++) {
          const a = j * Math.PI / 3, b = a + 2 * Math.PI / 3;
          g.lineBetween(cx + Math.cos(a) * 50, cy + Math.sin(a) * 9, cx + Math.cos(b) * 50, cy + Math.sin(b) * 9);
        }
        sparkles(this, c, x, y, w, h);
      }
      const zone = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
      this.bindHero(zone, g, unit, i, () => {
        audio.resume();
        audio.select();
        if (this.slot === i) this.openHero(unit.uid);
        else {
          this.slot = i;
          this.refresh();
        }
      });
      zone.setName(`slot-${i}`);
      c.add(zone);
      g.fillStyle(sel ? 0xffd673 : 0x17132c, 0.96).fillRoundedRect(x + 46, y + 7, 84, 27, 8);
      c.add(textJP(this, x + 88, y + 20, i === 0 ? 'リーダー' : `仲間 ${i}`, 17, sel ? 0x32142b : COLORS.text).setOrigin(0.5));
      const hero = sel ? menuHero(this, x + 70, y + h - 12, s.tank, 4.25) :
        unitImage(this, x + 70, y + h - 10, s.tank, 0, 3.65 * PORTRAIT_SCALE);
      // マントや翼で横に広い絵がカードの左端や装備欄にはみ出さないように（612）
      fitHeroInBox(hero, x + 10, x + 136, y + 6);
      c.add(hero);
      insightEye(hero, unit.tank, traineeOf(save, unit.uid)?.insight?.q);
      const slotName = textJP(this, x + 140, y + 14, tank.name, 25, RARITY_COLOR[tank.rarity]);
      if (slotName.width > w - 250) slotName.setScale((w - 250) / slotName.width, 1);
      c.add(slotName);
      c.add(textJP(this, x + 140, y + 52, `Lv${unitLevel(unit)}`, 18, COLORS.text));
      c.add(starRow(this, x + 196, y + 52, unit.stars, 22));
      heroTypeIcon(this, s.tank, x + 25, y + 24, 38, c);
      const fit = active ? this.keyOf(s.tank) : undefined;
      if (fit) this.keyBadge(c, x + KEY_UI.slot.dx, y + KEY_UI.slot.dy, KEY_UI.slot.size, fit, this.keyGlows.slots, `keyfit-slot-${i}`);
      if (!active) c.add(textJP(this, x + w - 12, y + 10, '練習では出ない', 15, COLORS.dim).setOrigin(1, 0));
      // 手動／オート（キャラごと。周回はオート、ボスは手動など。戦闘中も下の一覧を押すと切り替えられる。DECISIONS 335）
      else {
        const auto = isAutoUnit(save, unit.uid);
        c.add(
          new NeonButton(this, x + w - 54, y + 29, {
            w: 96,
            h: 46, hitHeight: 58,
            commitOnUp: true,
            simple: true, label: auto ? 'オート' : '手動',
            size: 16,
            accent: auto ? COLORS.cyan : COLORS.dim,
            fill: auto ? 0x14404a : undefined,
            onPress: () => {
              setAutoUnit(save, unit.uid, !auto);
              persist();
              this.drawSlots();
            },
          }).setName(`auto-slot-${i}`),
        );
      }
      // 装備ボタン：武器・防具・装飾品の3つ（付けている物の絵とレアリティ。DECISIONS 306）
      GEAR_SLOTS.forEach((part, k) => {
        const bw = 80;
        const bh = 56;
        const bx = x + 140 + k * (bw + 4);
        const by = y + h - bh - 8;
        const gi = gearById(save, slotEquip(s, part));
        const rar = gi ? gearRarity(gi) : null;
        const bg = this.add.graphics();
        bg.fillStyle(0x0a1024, 0.55).fillRoundedRect(bx, by, bw, bh, 8);
        if (rar) bg.lineStyle(2, RARITY_COLOR[rar], 0.7).strokeRoundedRect(bx, by, bw, bh, 8);
        c.add(bg);
        if (gi) {
          c.add(gearIcon(this, bx + 28, by + bh / 2, gi.id, 44));
          c.add(textPX(this, bx + bw - 5, by + 4, rar!, 12, RARITY_COLOR[rar!]).setOrigin(1, 0).setStroke('#1a0e06', 3));
          if (gearPlus(gi) > 0) c.add(textPX(this, bx + bw - 5, by + bh - 4, `+${gearPlus(gi)}`, 12, COLORS.yellow).setOrigin(1, 1).setStroke('#1a0e06', 3));
        } else {
          c.add(gearIcon(this, bx + bw / 2, by + bh / 2, part === 'weapon' ? 'w_sword' : part === 'armor' ? 'a_plate' : 'mina', 38).setAlpha(0.68));
        }
        // もっと強い装備が余っている時だけ、緑の上向き矢印が脈打つ（DECISIONS 478）
        if (betterFreeGear(save, i, part)) {
          const up = uiGearIcon(this, bx + 12, by + 12, 'up', 24) ?? textJP(this, bx + 12, by + 12, '▲', 18, COLORS.green).setOrigin(0.5).setStroke('#0e0814', 4);
          up.setName(`equip-up-${i}-${part}`);
          c.add(up);
          this.tweens.add({ targets: up, y: by + 7, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        }
        const z = this.add.zone(bx + bw / 2, by + bh / 2, bw, bh).setInteractive({ useHandCursor: true });
        this.bindHero(z, bg, unit, i, () => {
          audio.resume();
          audio.select();
          this.slot = i;
          this.gearFocus = null;
          this.gearFilter = null;
          this.gearPage = 0;
          this.refresh();
          this.openEquip(part);
        });
        // 装飾品は前からの名前（equip-0 など）でも辿れる（案内・テスト）
        z.setName(part === 'accessory' ? `equip-${i}` : `equip-${i}-${part}`);
        c.add(z);
      });
    }
  }

  // ---------- キャラ一覧 ----------

  private drawGrid() {
    const c = this.grid;
    c.removeAll(true);
    this.keyGlows.grid = [];
    const cur = save.team[this.slot].unit;
    const list = this.pages[this.page];
    list.forEach((u, i) => {
      const id = u.tank;
      const def = TANKS[id];
      const x = CARD.x + (i % 5) * (CARD.w + CARD.gapX);
      const y = CARD.y + Math.floor(i / 5) * (CARD.h + CARD.gapY);
      const sel = u.uid === cur;
      const slotNo = inTeam(save, u.uid);
      const col = RARITY_COLOR[def.rarity];
      const fit = this.keyOf(id);
      if (fit?.must) {
        // 必須のかぎに合う仲間：カードの外側がふんわり橙に光る（線の枠ではなく塗り。DECISIONS 680）
        const halo = this.add.graphics();
        halo.fillStyle(KEY_UI.glow, 0.16).fillRoundedRect(x - 6, y - 6, CARD.w + 12, CARD.h + 12, 15);
        halo.fillStyle(KEY_UI.glow, 0.26).fillRoundedRect(x - 3, y - 3, CARD.w + 6, CARD.h + 6, 12);
        c.add(halo);
        this.keyGlows.grid.push(halo);
      }
      const g = this.add.graphics();
      drawCard(g, x, y, CARD.w, CARD.h, def.rarity, { selected: sel, pedestal: { x: x + 62, y: y + CARD.h - 10, w: 100 } });
      c.add(g);
      if (def.rarity === 'SSR' || u.stars >= 6) sparkles(this, c, x, y, CARD.w, CARD.h, 0xffe8a8, 2);
      const hero = unitImage(this, x + 62, y + CARD.h - 12, id, 0, (sel ? 3.85 : 3.4) * PORTRAIT_SCALE);
      c.add(hero);
      const souls = soulCount(save, u.tank);
      if (souls > 0) {
        const bg = this.add.graphics();
        const label = textJP(this, x + 34, y + 124, `魂 ${souls}`, 17, canFuse(save, u) ? COLORS.green : COLORS.cyan).setOrigin(0, 0.5);
        if (label.width > 70) label.setScale(70 / label.width, 1);
        bg.fillStyle(0x0b0920, 0.94).fillRoundedRect(x + 5, y + 110, 35 + label.displayWidth, 28, 10);
        c.add([bg, soulIcon(this, x + 19, y + 124, 25), label.setName(`souls-${id}`)]);
      }
      if (sel) this.tweens.add({ targets: hero, y: hero.y - 6, duration: 200, ease: 'Quad.out' });
      g.fillStyle(0x160f26, 0.95).fillRoundedRect(x + 45, y + 7, 45, 26, 8);
      g.lineStyle(1.5, col).strokeRoundedRect(x + 45, y + 7, 45, 26, 8);
      c.add(textJP(this, x + 67, y + 20, def.rarity, 16, col).setOrigin(0.5));
      if (def.limited) c.add(textJP(this, x + 94, y + 11, '限定', 13, COLORS.yellow));
      const name = textJP(this, x + 117, y + 43, def.name, 21, COLORS.text);
      if (name.width > 111) name.setScale(111 / name.width, 1);
      c.add(name);
      heroTypeIcon(this, id, x + 24, y + 23, 36, c);
      if (fit) this.keyBadge(c, x + KEY_UI.card.dx, y + KEY_UI.card.dy, KEY_UI.card.size, fit, this.keyGlows.grid, `keyfit-${id}`);
      c.add(starRow(this, x + 116, y + CARD.h - 60, u.stars, 18));
      c.add(textJP(this, x + 117, y + CARD.h - 32, `Lv${unitLevel(u)}`, 16, COLORS.dim));
      const hint = slotNo < 0 && this.mode !== 'practice' ? pairHint(save.team[this.slot].tank, id) : undefined;
      if (hint) {
        const width = Math.max(62, hint.title.length * 16 + 12);
        g.fillStyle(0x10392a, 0.98).fillRoundedRect(x + 228 - width, y + 110, width, 26, 9);
        g.lineStyle(1.5, COLORS.green).strokeRoundedRect(x + 228 - width, y + 110, width, 26, 9);
        c.add(textJP(this, x + 228 - width / 2, y + 123, hint.title, 16, COLORS.green).setOrigin(0.5).setName('match-' + id));
      }
      if (slotNo >= 0) c.add(textJP(this, x + CARD.w - 10, y + CARD.h - 32, slotNo === 0 ? 'リーダー' : `仲間${slotNo}`, 15, COLORS.cyan).setOrigin(1, 0));
      const zone = this.add.zone(x + CARD.w / 2, y + CARD.h / 2, CARD.w, CARD.h).setInteractive({ useHandCursor: true });
      this.bindHero(zone, g, u, null, () => {
        audio.resume();
        audio.select();
        this.openHero(u.uid);
      });
      if (u.isNew) c.add(textJP(this,x + CARD.w - 9,y + 8,'NEW',16,COLORS.yellow).setOrigin(1,0).setStroke('#25152b',4).setName('new-'+u.uid));
      zone.setName(`tank-${id}`);
      c.add(zone);
    });
    const total = this.pages.reduce((n, p) => n + p.length, 0);
    const title = this.typeFilter ? HERO_TYPE_LABEL[this.typeFilter] : '所持キャラ';
    const multiple = this.pages.length > 1;
    (this.children.getByName('page-prev') as NeonButton)?.setVisible(multiple);
    (this.children.getByName('page-next') as NeonButton)?.setVisible(multiple);
    this.pageText.setText(`${title} ${total}人` + (multiple ? `　${this.page + 1} / ${this.pages.length}` : ''));
    const dots = this.add.graphics();
    const gap = Math.min(25, 310 / this.pages.length);
    for (let i = 0; multiple && i < this.pages.length; i++) {
      const width = gap * (this.page === i ? 0.88 : 0.35);
      const x = this.pageText.x + (i + 0.5 - this.pages.length / 2) * gap;
      dots.fillStyle(this.page === i ? COLORS.yellow : 0xd2c2d8, 0.95).fillRoundedRect(x - width / 2, 266, width, 5, 2);
    }
    c.add(dots);
    if (this.mode !== 'practice') {
      const name = TANKS[save.team[this.slot].tank].name;
      c.add(textJP(this, 1020, 617, '緑の札は' + name + 'と相性のよい仲間', 18, COLORS.green)
        .setOrigin(0.5).setStroke('#17122b', 4).setName('synergy-focus'));
    }
  }

  // ---------- モーダル ----------

  /** タップで開く画面（共通のモーダル）。同じ画面を描き直すときは演出なし */
  private openModal(title: string) {
    const again = !!this.modal;
    this.closeModal();
    this.modal = openModal(this, title, { instant: again, onClose: () => (this.modal = null) });
    return this.modal;
  }

  private closeModal() {
    (this.children.getByName('gear-enhance-panel') as Phaser.GameObjects.Container | null)?.destroy(true);
    (this.children.getByName('gear-filter-panel') as Phaser.GameObjects.Container | null)?.destroy(true);
    this.modal?.root.destroy(true);
    this.modal = null;
  }

  /** 編成中は本人の装備を開く。控えの場合は、どの枠に入れるか明示してから確定。 */
  private gearForHero(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const owner = inTeam(save, uid);
    if (owner < 0) return this.chooseSlot(uid, true);
    this.slot = owner;
    this.refresh();
    const resume = this.gearOwner === uid;
    const part = resume ? this.gearPart : GEAR_SLOTS.find(p => slotEquip(save.team[owner], p)) ??
      GEAR_SLOTS.find(p => save.gear.some(g => gearSlot(g) === p)) ?? 'accessory';
    // 編成の部位ボタンから開いた時と同じく、初回は一覧の先頭から。往復時は選択を保持。
    this.openEquip(part);
  }

  private chooseSlot(uid: string, equip: boolean) {
    const u = unitById(save, uid);
    if (!u) return;
    const name = TANKS[u.tank].name;
    const { c, x, y } = this.openModal(equip ? `${name}の装備変更` : `${name}を編成`);
    c.add(textJP(this, 640, y + 104, '装備は枠に残ります。交代する相手を選んでください。', 23, COLORS.text).setOrigin(0.5));
    save.team.forEach((slot, i) => {
      const cx = x + 224 + i * 376;
      const plate = this.add.graphics();
      drawCard(plate, cx - 172, y + 163, 344, 334, TANKS[slot.tank].rarity, { selected: i === this.slot });
      c.add(plate);
      c.add(textJP(this, cx, y + 199, i === 0 ? 'リーダー' : `仲間 ${i}`, 23, COLORS.yellow).setOrigin(0.5));
      c.add(unitImage(this, cx, y + 341, slot.tank, 0, 4 * PORTRAIT_SCALE));
      c.add(textJP(this, cx, y + 368, TANKS[slot.tank].name, 23, COLORS.text).setOrigin(0.5));
      c.add(new NeonButton(this, cx, y + 443, {
        w: 302, h: 70, label: equip ? '交代して装備へ' : `${name}と交代`, size: 22, accent: COLORS.cyan, commitOnUp: true,
        onPress: () => {
          if (!assignHero(save, uid, i)) return;
          persist();
          this.slot = i;
          if (equip) this.gearForHero(uid);
          else {
            this.closeModal();
            this.refresh();
          }
        },
      }).setName(`equip-assign-${i}`));
    });
    c.add(new NeonButton(this, 640, y + 575, {
      w: 344, h: 62, label: '交代せずに戻る', size: 22, onPress: () => this.openHero(uid, 'grow'),
    }).setName('equip-assign-cancel'));
  }

  /** 強化・装備・詳細で位置と色をそろえ、開いている本人のまま切り替える。 */
  private heroNav(c: Phaser.GameObjects.Container, uid: string, active: 'grow' | 'gear' | 'info' | 'detail') {
    const grow = new NeonButton(this, 152, 66, {
      w: 177, h: 50, hitHeight: 64, label: 'キャラ強化', size: 20, icon: menuIconKey('forge'),
      accent: COLORS.green, fill: 0x19392d, onPress: () => active !== 'grow' && this.openHero(uid, 'grow'),
    }).setName('hero-tab-grow').setSelected(active === 'grow');
    const gear = new NeonButton(this, 340, 66, {
      w: 177, h: 50, hitHeight: 64, label: '装備変更', size: 20, icon: menuIconKey('shield'),
      accent: COLORS.cyan, fill: 0x11344a, onPress: () => active !== 'gear' && this.gearForHero(uid),
    }).setName('hero-tab-gear').setSelected(active === 'gear');
    const info = new NeonButton(this, 1004, 66, {
      w: 172, h: 50, hitHeight: 64, label: 'キャラ詳細', size: 20, accent: COLORS.dim,
      onPress: () => active !== 'info' && this.openHero(uid, 'info'),
    }).setName('hero-tab-info').setSelected(active === 'info');
    c.add([grow, gear, info]);
  }

  /** キャラの詳細の今のタブ（育てる・くわしく）。開き直しても同じタブ（DECISIONS 429） */
  private heroTab: 'grow' | 'info' = 'grow';

  /** キャラ強化・詳細。左に絵、性能、編成ボタンを共通で表示。 */
  private openHero(uid: string, tab: 'grow' | 'info' = this.heroTab) {
    const u = unitById(save, uid);
    if (!u) return;
    if (u.isNew) {
      delete u.isNew;
      persist();
      this.drawGrid();
    }
    this.heroTab = tab;
    const id = u.tank;
    const tank = TANKS[id];
    const col = RARITY_COLOR[tank.rarity];
    const { c, x, y } = this.openModal(`${tank.name}の${tab === 'grow' ? '強化' : '詳細'}`);
    // 一覧を開いた時に選んでいた交代先と、この英雄が今いる枠は別。
    const owner = inTeam(save, uid);
    const equipped = owner >= 0 ? save.team[owner] : undefined;
    const insight = traineeOf(save, uid)?.insight;
    const mods = equipped ? slotGearMods(save, equipped) : gearSetMods([], insight);
    const eff = swellDef(applyLevel(effectiveTankDef(id, equipped?.pilot ?? undefined, awakening(u), 0, mods, u.skills.passive), unitLevel(u)), unitLevel(u));
    this.heroNav(c, uid, tab);
    // 左：絵・星・主な性能
    const lx = x + 40;
    const pg = this.add.graphics();
    const art = hasPortrait(id);
    const extra = tab === 'grow' && art ? 66 : 0;
    drawCard(pg, lx - 10, y + 84, 340, 250 + extra, tank.rarity, art ? {} : { pedestal: { x: lx + 160, y: y + 316, w: 180 } });
    c.add(pg);
    if (art) {
      portraitInBox(this, c, id, lx - 7, y + 87, 334, 244 + extra, { focusY: 0.04, zoom: 1.12, onTap: () => showPortraitFull(this, id) }).setName('hero-portrait');
    }
    const model = menuHero(this, lx + (art ? 275 : 160), y + extra + (art ? 326 : 316), id, art ? 3.45 : 6, !insight);
    c.add(model);
    insightEye(model, id, insight?.q);
    if (tank.rarity === 'SSR') sparkles(this, c, lx - 10, y + 84, 340, 250);
    c.add(textPX(this, lx + 46, y + 97, tank.rarity, 18, col).setStroke('#1a0e06', 4));
    c.add(textJP(this, lx + 322, y + 92, tank.role, 17, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 4));
    heroTypeIcon(this, id, lx + 20, y + 112, 42, c);
    c.add(starRow(this, lx + 4, y + 295 + extra, u.stars, 24));
    // 主な性能（大きく4つ。残りは「くわしく」）
    const big: [string, string, boolean][] = [
      ['HP', `${eff.maxHp}`, eff.maxHp > tank.maxHp],
      ['攻撃力', `${atkValue(eff.firepower)}`, eff.firepower > tank.firepower + 1e-9],
      ['防御力', `${eff.defense ?? 0}`, (eff.defense ?? 0) > (tank.defense ?? 0)],
      ['素早さ', `${speedOf(eff)}`, speedOf(eff) > speedOf(tank)],
    ];
    // 能力のアイコン（HP・攻撃・防御・素早さ）を名前の前に（DECISIONS 478）
    const BIG_ICON: GearKey[] = ['hp', 'atk', 'def', 'spd'];
    if (tab === 'grow') big.forEach(([label, val, up], k) => {
      const sx = lx + (k % 2) * 172;
      const sy = y + 348 + extra + Math.floor(k / 2) * 36;
      const bi = optIcon(this, sx + 12, sy + 13, BIG_ICON[k], 24);
      if (bi) c.add(bi);
      c.add(textJP(this, sx + (bi ? 28 : 0), sy + 2, label, bi ? 18 : 21, COLORS.dim));
      c.add(textJP(this, sx + 158, sy - 2, val, 24, up ? COLORS.green : COLORS.text).setOrigin(1, 0));
    });
    const gearNote = equipped ? `${owner === 0 ? 'リーダー' : '仲間' + owner}の装備を含む能力値` : '控えのため装備なしの能力値';
    c.add(textJP(this, lx, y + (tab === 'grow' ? 422 + extra : 352), gearNote, 18, COLORS.dim).setName('hero-gear-note'));
    if (insight) {
      const effect = textJP(this, lx, y + (tab === 'grow' ? 454 + extra : 394), '閃き　' + insightText(insight), 20, COLORS.cyan);
      if (effect.width > 330) effect.setScale(330 / effect.width);
      c.add(effect);
    }
    if (tab === 'info') {
      const style = damageStyleOf(id);
      const color = style === 'control' ? COLORS.cyan : COLORS.yellow;
      c.add(textJP(this, lx, y + 437, '火力の型　' + DAMAGE_STYLE_NAME[style], 22, color).setName('hero-damage-style'));
      c.add(textJP(this, lx, y + 476, damageHint(id), 19, COLORS.text, {
        wordWrap: { width: 330, useAdvancedWrap: true }, lineSpacing: 4,
      }).setName('hero-damage-hint'));
    }
    // 編成（左下）
    const here = owner === this.slot;
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const pick = new NeonButton(this, lx + 160, y + 596, {
      w: 330,
      h: 72,
      label: here ? `${slotName}に編成中` : `${slotName}に編成`,
      size: 24,
      accent: COLORS.cyan,
      onPress: () => {
        if (here) return;
        if (!assignHero(save, uid, this.slot)) return;
        persist();
        this.closeModal();
        this.refresh();
      },
    }).setName('hero-pick');
    pick.setSelected(here);
    c.add(pick);
    if (tab === 'grow') this.drawHeroGrow(c, x, y, u, eff.firepower);
    else this.drawHeroInfo(c, x, y, u, eff);
  }

  /** 「育てる」タブ：レベル・スキル・覚醒の3つの札。どれも「今どうか」と「押すボタン」だけ */
  private drawHeroGrow(c: Phaser.GameObjects.Container, x: number, y: number, u: HeroUnit, firepower: number) {
    const uid = u.uid;
    const tank = TANKS[u.tank];
    const rx = x + 400;
    const W = 760;
    const card = (cy: number, h: number) => {
      const g = this.add.graphics();
      drawCard(g, rx, cy, W, h, 'plain');
      c.add(g);
    };
    // ① レベル
    const lv = unitLevel(u);
    const cap = maxLevel(u);
    card(y + 84, 112);
    c.add(textJP(this, rx + 20, y + 94, 'レベル', 20, COLORS.dim));
    c.add(textJP(this, rx + 20, y + 120, `Lv ${lv}`, 36, lv >= cap ? COLORS.yellow : COLORS.text).setName('hero-level'));
    c.add(textJP(this, rx + 140, y + 134, `/ ${cap}`, 24, COLORS.dim));
    const cur = xpForLevel(lv);
    const next = xpForLevel(Math.min(cap, lv + 1));
    const bar = this.add.graphics();
    drawBar(bar, rx + 230, y + 142, 230, 14, lv >= cap ? 1 : (u.xp - cur) / Math.max(1, next - cur), COLORS.green);
    c.add(bar);
    c.add(textJP(this, rx + 230, y + 110, lv >= cap ? '上限（覚醒で上がる）' : `あと ${next - u.xp} で Lv${lv + 1}`, 18, COLORS.dim));
    const bookN = BOOKS.reduce((a, b) => a + materialCount(save, b), 0);
    const tr = new NeonButton(this, rx + W - 140, y + 140, {
      w: 250,
      h: 72,
      label: 'レベル上げ',
      icon: menuIconKey('forge'),
      sub: xpToCap(u) > 0 ? `経験の書 ${bookN}冊` : '最大レベル',
      subSize: 17,
      size: 22,
      accent: COLORS.green,
      onPress: () => this.openTrain(uid),
    }).setName('hero-train');
    c.add(tr);
    // ② スキル（＋でポイントを使う。名前を押すと説明）
    const left = skillPointsLeft(u);
    const sy0 = y + 208;
    const rows = tank.weapons.length;
    const passive = passiveOf(tank, u.skills.passive);
    const step = passive ? 66 : 72;
    const height = 66 + rows * step + (passive ? 56 : 0);
    card(sy0, height);
    c.add(textJP(this, rx + 20, sy0 + 12, 'スキル', 20, COLORS.dim));
    c.add(textJP(this, rx + 96, sy0 + 8, `ポイント 残り ${left}`, 24, left > 0 ? COLORS.yellow : COLORS.text).setName('hero-sp'));
    c.add(textJP(this, rx + W - 20, sy0 + 14, '名前を押すと説明', 17, COLORS.dim).setOrigin(1, 0));
    if (skillPointsSpent(u) > 0) {
      c.add(
        new NeonButton(this, rx + 410, sy0 + 26, {
          w: 130,
          h: 42,
          label: '振り直し',
          size: 18,
          accent: COLORS.dim,
          onPress: () => {
            resetSkills(u);
            persist();
            this.openHero(uid);
          },
        }).setName('skill-reset'),
      );
    }
    const sig = sigOf(u.tank);
    const tiers = evolvedTiers(tank, u.stars);
    const styled = styledWeapons(tank, evolvedWeapons(tank, u.stars), WEAPONS);
    tank.weapons.forEach((wid, k) => {
      const w = WEAPONS[wid];
      const ry = sy0 + 58 + k * step;
      const sl = skillLevelOf(u, wid);
      const bg = this.add.graphics();
      drawCard(bg, rx + 12, ry, W - 24, 64, wid === sig ? 'SSR' : 'plain');
      c.add(bg);
      const name = textJP(this, rx + 28, ry + 19, `${wid === sig ? '★' : ''}${evoName(weaponLabel(tank, wid, w.name), tiers[wid])}`, 24, wid === sig ? COLORS.yellow : COLORS.text).setOrigin(0, 0.5);
      if (name.width > 400) name.setScale(400 / name.width);
      c.add(name);
      const maxed = sl >= PROGRESSION.skillMax;
      const perk = masterSkill(tank.id, styled[wid] ?? w).mastery;
      const emblem = this.add.star(rx + 43, ry + 44, 5, 7, 14, maxed ? COLORS.yellow : 0x49385a)
        .setStrokeStyle(2, maxed ? 0xfff1b2 : 0xb19973);
      c.add(emblem);
      const note = textJP(this, rx + 65, ry + 47, `${maxed ? '発動中' : 'Lv5で解放'}　${perk.label}`, 17, maxed ? COLORS.yellow : COLORS.dim).setOrigin(0, 0.5);
      if (note.width > 370) note.setScale(370 / note.width, 1);
      if (!maxed) {
        const at = (level: number) => {
          const skill = level === PROGRESSION.skillMax ? masterSkill(tank.id, styled[wid] ?? w) : styled[wid] ?? w;
          return skillStats(skill, {firepower, lv:level, turnCd:cooldownTurns(skill, DEFAULT_DELAYS), starMult:redStarSkillMult(u.stars), swell:swellOf(unitLevel(u)), defense:tank.defense && tank.defense*swellOf(unitLevel(u))});
        };
        const now = at(sl), future = at(sl + 1);
        const change = future.findIndex((v,i) => v !== now[i]);
        const left = now[change] ?? '追加';
        const right = future[change] ?? '';
        const prefix = left.match(/^[^0-9]+/)?.[0] ?? '';
        const desc = change < 0 ? '次 Lv' + (sl + 1) : left + ' → ' + (right.startsWith(prefix) ? right.slice(prefix.length) : right);
        const diff = textJP(this, rx + 450, ry + 49, desc, 16, COLORS.green).setOrigin(0,.5);
        if (diff.width > 172) diff.setScale(172/diff.width,1);
        c.add(diff);
      }
      c.add(note);
      // スキルLv：■を並べて一目で（数字も添える）
      const pipX = rx + 450;
      const pg = this.add.graphics();
      for (let i = 0; i < PROGRESSION.skillMax; i++) {
        pg.fillStyle(maxed ? COLORS.yellow : i < sl ? COLORS.green : 0x3a3048, 1);
        pg.fillRoundedRect(pipX + i * 22, ry + (maxed ? 22 : 12), 18, 18, 3);
      }
      c.add(pg);
      c.add(textJP(this, pipX + PROGRESSION.skillMax * 22 + 6, ry + (maxed ? 32 : 20), `Lv${sl}`, 22, sl > 1 ? COLORS.green : COLORS.dim).setOrigin(0, 0.5));
      const rz = this.add.zone(rx + 12 + (W - 140) / 2, ry + 32, W - 140, 64).setInteractive({ useHandCursor: true }).setName(`skill-info-${k}`);
      rz.on('pointerdown', () => this.openSkillDetail(u, wid, firepower));
      c.add(rz);
      const btn = new NeonButton(this, rx + W - 70, ry + 32, {
        w: 96,
        h: 56,
        label: '＋',
        commitOnUp: true,
        size: 30,
        accent: COLORS.green,
        onPress: () => {
          if (raiseSkill(u, wid)) {
            persist();
            this.openHero(uid);
          }
        },
      }).setName(`skill-${k}`);
      btn.setEnabled(canRaise(u, wid));
      c.add(btn);
    });
    if (passive) {
      const top = sy0 + 58 + rows * step;
      const cy = top + 29;
      const bg = this.add.graphics();
      drawCard(bg, rx + 12, top, W - 24, 58, 'passive');
      c.add(bg);
      const accent = 0x91fff0;
      const next = passive.lv < PROGRESSION.skillMax ? passiveOf(tank, passive.lv + 1) : null;
      const title = textJP(this, rx + 28, cy - 11, passive.title, 20, accent).setOrigin(0, .5);
      if (title.width > 410) title.setScale(410 / title.width);
      c.add(title);
      c.add(textJP(this, rx + 450, cy - 11, next ? '次 Lv' + next.lv : '最大', 18, next ? 0xc0e3e4 : COLORS.yellow).setOrigin(0, .5));
      const change = passive.label + '　' + passive.value + (next ? ' → ' + next.value : '');
      const preview = textJP(this, rx + 28, cy + 13, change, 17, next ? COLORS.green : COLORS.yellow)
        .setOrigin(0, .5).setName('passive-preview');
      if (preview.width > W - 160) preview.setScale((W - 160) / preview.width, 1);
      c.add(preview);
      const info = this.add.zone(rx + 12 + (W - 140) / 2, cy, W - 140, 52).setInteractive().setName('skill-info-passive');
      info.on('pointerdown', () => openZoomText(this, passive.title,
        [passive.text, ...(next ? ['', next.title, next.text] : []),
          ...(next && next.lv < PROGRESSION.skillMax ? ['', 'Lv5で最大', passiveOf(tank, PROGRESSION.skillMax)!.text] : [])].join('\n')));
      c.add(info);
      const plus = new NeonButton(this, rx + W - 70, cy, {
        w: 96, h: 50, label: '＋', size: 30, accent, fill: 0x16545d, commitOnUp: true,
        onPress: () => {
          if (!raiseSkill(u, 'passive')) return;
          persist();
          this.openHero(uid);
        },
      }).setName('skill-passive');
      plus.setEnabled(canRaise(u, 'passive'));
      c.add(plus);
    }
    // ③ 覚醒（星が増える）
    const ay = sy0 + height + 12;
    const ah = y + 640 - ay;
    card(ay, ah);
    c.add(textJP(this, rx + 20, ay + 12, '覚醒', 20, COLORS.dim));
    const maxed = u.stars >= STAR_MAX;
    c.add(textJP(this, rx + 84, ay + 6, maxed ? '最大（赤★6）' : `${starLabel(u.stars)} → ${starLabel(u.stars + 1)}`, 26, COLORS.yellow).setName('hero-awaken'));
    if (!maxed) {
      const evo = evolutionPlan(tank).some((p) => p.red === u.stars + 1 - 6);
      const gain = ['HP・攻撃力アップ', 'スキルポイント+1', ...(evo ? ['わざが進化'] : [])].join('・');
      const gt = textJP(this, rx + 20, ay + 46, gain, 20, COLORS.green);
      if (gt.width > W - 290) gt.setScale((W - 290) / gt.width);
      c.add(gt);
      if (ah >= 100) {
        const have = soulCount(save, u.tank), need = fusionCost(u);
        const note = have >= need ? '覚醒できます' : canAwakenWithStone(save, u) ? '覚醒石が使えます' : `あと ${need - have}個`;
        c.add(soulIcon(this, rx + 34, ay + 88, 30));
        c.add(textJP(this, rx + 58, ay + 74, `${tank.name}の魂 ${have} / ${need}　${note}`, 18, have >= need ? COLORS.yellow : COLORS.cyan));
      }
    }
    const fz = new NeonButton(this, rx + W - 140, ay + ah / 2, {
      w: 250,
      h: Math.min(72, ah - 16),
      label: maxed ? '覚醒は最大' : '覚醒',
      sub: maxed ? `魂 ${soulCount(save, u.tank)}個` : ah < 100 ? `魂 ${soulCount(save, u.tank)} / ${fusionCost(u)}` : undefined,
      subSize: 16,
      size: 24,
      accent: COLORS.yellow,
      onPress: () => this.openFusion(uid),
    }).setName('hero-fuse');
    fz.setEnabled(!maxed);
    c.add(fz);
  }

  /** 「くわしく」タブ：全部の性能・説明・パッシブ・固有スキル・連鎖・赤星の進化（押すと大きく読める） */
  private drawHeroInfo(c: Phaser.GameObjects.Container, x: number, y: number, u: HeroUnit, eff: TankDef) {
    const tank = TANKS[u.tank];
    const tiers = evolvedTiers(tank, u.stars);
    const sig = sigOf(u.tank);
    // 中：全部の性能・赤星のわざ性能・説明
    const mx = x + 400;
    c.add(sectionTitle(this, mx, y + 84, '性能', 350));
    const fmt = (v: number) => `×${v.toFixed(2)}`;
    const stats: [string, string, boolean][] = [
      ['HP', `${eff.maxHp}`, eff.maxHp > tank.maxHp],
      ['攻撃力', `${atkValue(eff.firepower)}`, eff.firepower > tank.firepower + 1e-9],
      ['防御力', `${eff.defense ?? 0}`, (eff.defense ?? 0) > (tank.defense ?? 0)],
      ['素早さ', `${speedOf(eff)}`, speedOf(eff) > speedOf(tank)],
      ['移動力', `${eff.moveRange}`, eff.moveRange > tank.moveRange],
      ['破壊力', fmt(eff.craterMult), eff.craterMult > tank.craterMult + 1e-9],
    ];
    stats.forEach(([label, val, up], k) => {
      const sx = mx + (k % 2) * 180;
      const sy = y + 124 + Math.floor(k / 2) * 34;
      c.add(textJP(this, sx, sy, label, 20, COLORS.dim));
      c.add(textJP(this, sx + 166, sy, val, 21, up ? COLORS.green : COLORS.text).setOrigin(1, 0));
    });
    const sm = redStarSkillMult(u.stars);
    const nextRed = RED_STAR_SKILL.find((r) => u.stars - 6 < r.red);
    const smText = [sm > 1 ? `わざ性能 ×${sm.toFixed(2)}` : '', nextRed ? `赤★${nextRed.red}で ×${nextRed.mult.toFixed(2)}` : ''].filter(Boolean).join('／');
    let my = y + 232;
    if (smText) {
      c.add(textJP(this, mx, my, smText, 18, sm > 1 ? 0xff8a7a : COLORS.dim).setName('hero-redstar'));
      my += 30;
    }
    const descT = textJP(this, mx, my + 4, tank.description, 19, COLORS.text, { wordWrap: { width: 350, useAdvancedWrap: true }, lineSpacing: 5 });
    c.add(descT);
    // 赤星の進化：名前だけ並べる（中身は押すと大きく読める）
    let ey = descT.y + descT.height + 14;
    c.add(sectionTitle(this, mx, ey, '赤星でわざが進化', 350, 0xff8a7a));
    ey += 38;
    const plan = evolutionPlan(tank);
    for (const p of plan) {
      const got = u.stars - 6 >= p.red;
      const t = textJP(this, mx, ey, `赤★${p.red}　${evoName(weaponLabel(tank, p.weapon, WEAPONS[p.weapon].name), p.tier)}`, 19, got ? 0xff9a8a : COLORS.dim).setName(`evo-${p.red}`);
      if (t.width > 350) t.setScale(350 / t.width);
      c.add(t);
      ey += 30;
    }
    zoomArea(this, c, mx - 6, my, 362, ey - my, () => ({
      title: `${tank.name}`,
      body: [tank.description, '', '赤星でわざが進化', ...plan.map((p) => `赤★${p.red} ${evoName(weaponLabel(tank, p.weapon, WEAPONS[p.weapon].name), p.tier)}：${evolutionText(p.weapon, p.tier, plan.some((q) => q.weapon === p.weapon && q.red < p.red))}`)].join('\n'),
    }), 'zoom-hero-desc');
    // 右：パッシブ・固有スキル・連鎖
    const rx = x + 790;
    const RW = 370;
    const passive = passiveOf(tank, u.skills.passive);
    let ry = y + 84;
    if (passive) {
      c.add(sectionTitle(this, rx, ry, passive.title, RW));
      const tt = textJP(this, rx, ry + 40, passive.text, 19, COLORS.text, { wordWrap: { width: RW, useAdvancedWrap: true }, lineSpacing: 5 });
      c.add(tt);
      ry = Math.max(y + 250, tt.y + tt.height + 14);
    }
    const sw = WEAPONS[sig];
    c.add(sectionTitle(this, rx, ry, `固有スキル【${evoName(weaponLabel(tank, sig, sw.name), tiers[sig])}】`, RW));
    const st = textJP(this, rx, ry + 40, weaponDescription(tank, sw), 19, COLORS.text, { wordWrap: { width: RW, useAdvancedWrap: true }, lineSpacing: 5 });
    c.add(st);
    ry = st.y + st.height + 14;
    const lk = linkFor(tank.id, tank.base);
    if (lk) {
      const row = linkIconRow(this, rx, ry, lk, 42);
      c.add(row);
      c.add(textJP(this, rx + row.width + 8, ry + 10, `コンボ【${lk.name}】`, 19, 0x7affc8));
      const lt = textJP(this, rx, ry + 50, linkNoteText(lk), 17, COLORS.dim, { wordWrap: { width: RW, useAdvancedWrap: true }, lineSpacing: 3 });
      c.add(lt);
      ry = lt.y + lt.height;
    }
    c.add(textJP(this, rx + RW, y + 640, '押すと大きく読める', 16, COLORS.dim).setOrigin(1, 1));
    zoomArea(this, c, rx - 6, y + 116, RW + 12, Math.min(y + 620, ry) - (y + 116), () => ({
      title: tank.name + (passive ? 'のパッシブとわざ' : 'のわざ'),
      body: [...(HERO_SKILLS[tank.id] ? ['戦い方　' + damageHint(tank.id), '対策　' + HERO_SKILLS[tank.id]?.counter, ''] : []),
        ...(passive ? [passive.title, passive.text, ''] : []), `固有スキル【${evoName(weaponLabel(tank, sig, sw.name), tiers[sig])}】`, weaponDescription(tank, sw), ...(lk ? ['', `コンボ【${lk.name}】`, linkText(lk)] : [])].join('\n'),
    }), 'zoom-hero-trait');
  }

  /** 英雄の強化：経験の書（小・中・大）を使って経験値を入れる。最大レベルで止まり、余る分は使わない */
  private openTrain(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const tank = TANKS[u.tank];
    const { c, x, y } = this.openModal(`${tank.name}の育成`);
    this.heroNav(c, uid, 'detail');
    const g = this.add.graphics();
    drawCard(g, x + 40, y + 70, 360, 520, tank.rarity, { pedestal: { x: x + 220, y: y + 400, w: 200 } });
    c.add(g);
    upgradeSeal(this, c, x + 220, y + 290, 124, RARITY_COLOR[tank.rarity]);
    c.add(unitImage(this, x + 220, y + 400, u.tank, 0, 6 * PORTRAIT_SCALE));
    c.add(starRow(this, x + 60, y + 88, u.stars, 24));
    const lv = unitLevel(u);
    const cap = maxLevel(u);
    c.add(textJP(this, x + 220, y + 440, `Lv ${lv} / ${cap}`, 34, lv >= cap ? COLORS.yellow : COLORS.text).setOrigin(0.5, 0).setName('train-level'));
    // 次のレベルまでの経験値
    const cur = xpForLevel(lv);
    const next = xpForLevel(Math.min(cap, lv + 1));
    const bar = this.add.graphics();
    drawBar(bar, x + 70, y + 496, 300, 14, lv >= cap ? 1 : (u.xp - cur) / Math.max(1, next - cur), COLORS.green);
    c.add(bar);
    c.add(textJP(this, x + 220, y + 524, lv >= cap ? '最大レベル（覚醒で上がる）' : `あと ${next - u.xp} で Lv${lv + 1}`, 20, COLORS.dim).setOrigin(0.5, 0));
    // 書の一覧
    const bx = x + 440;
    const preview = (xp: number) => {
      const to = levelFromXp(u.xp + xp, cap);
      return to > lv ? `Lv ${to} へ` : `経験値 +${xp}`;
    };
    const done = (msg: string) => {
      persist();
      this.refresh();
      this.openTrain(uid);
      if (!this.modal) return;
      upgradeFlash(this, this.modal.c, x + 220, y + 200, msg);
      if (unitLevel(u) > lv) {
        const slot = save.team.find(s => s.unit === uid);
        const mods = slot ? slotGearMods(save, slot) : gearSetMods([], traineeOf(save, uid)?.insight);
        const base = effectiveTankDef(u.tank, slot?.pilot ?? undefined, awakening(u), 0, mods, u.skills.passive);
        const from = swellDef(applyLevel(base, lv), lv), to = swellDef(applyLevel(base, unitLevel(u)), unitLevel(u));
        const gain = textJP(this, x+220, y+260, `HP +${to.maxHp-from.maxHp}　攻撃力 +${atkValue(to.firepower)-atkValue(from.firepower)}`, 23, COLORS.green)
          .setOrigin(.5).setStroke('#071828',6).setName('level-gain');
        this.modal.c.add(gain);
        this.tweens.add({targets:gain, y:gain.y-24, alpha:0, delay:1400, duration:500, onComplete:()=>gain.destroy()});
      }
    };
    c.add(sectionTitle(this, bx, y + 70, '経験の書を選ぶ', 700));
    c.add(textJP(this, bx + 695, y + 70, 'ボタンの外で離すと取り消し', 17, COLORS.dim).setOrigin(1, 0));
    BOOKS.forEach((bid, k) => {
      const m = MATERIALS[bid];
      const have = materialCount(save, bid);
      const by = y + 112 + k * 132;
      const bg = this.add.graphics();
      drawCard(bg, bx, by, 700, 118, bid === 'book_l' ? 'SSR' : bid === 'book_m' ? 'SR' : 'plain');
      c.add(bg);
      c.add(materialIcon(this, bx + 56, by + 59, bid, 72));
      c.add(textJP(this, bx + 110, by + 18, m.name, 24, m.color));
      c.add(textJP(this, bx + 110, by + 56, `経験値 +${m.xp}`, 19, COLORS.text));
      const countLabel = textJP(this, bx + 371, by + 57, `所持 ${have}冊`, 18, have > 0 ? COLORS.yellow : COLORS.dim).setOrigin(1, 0).setName(`book-have-${bid}`);
      if (countLabel.width > 108) countLabel.setScale(108 / countLabel.width, 1);
      c.add(countLabel);
      const use = (n: number) => {
        syncTraining();
        const r = useBooks(save, u, bid, n);
        if (r.used) done(r.to > r.from ? `Lv ${r.from} → ${r.to}` : `経験値 +${r.xp}`);
      };
      const ok = canUseBook(save, u, bid);
      const many = Math.min(have, booksToCap(u, bid));
      const one = new NeonButton(this, bx + 455, by + 59, {
        w: 142, h: 82, label: '1冊', size: 23, subSize: 17, commitOnUp: true,
        sub: ok ? preview(m.xp ?? 0) : have ? '上限' : '本がない', accent: COLORS.green, onPress: () => use(1),
      }).setName(`book-use-${bid}`);
      c.add(one.setEnabled(ok));
      const all = new NeonButton(this, bx + 611, by + 59, {
        w: 150, h: 82, label: many > 1 ? `${many}冊使う` : 'まとめて', size: 21, subSize: 17, commitOnUp: true,
        sub: many > 1 ? preview((m.xp ?? 0) * many) : '2冊から', accent: COLORS.yellow, onPress: () => use(many),
      }).setName(`book-all-${bid}`);
      c.add(all.setEnabled(ok && many > 1));
    });
    // おまかせ：安い書から順に、上限のレベルまで入れる（余る分は使わない。DECISIONS 429）
    const { xp, total, items } = planBooks(save, u);
    const auto = new NeonButton(this, bx + 350, y + 549, {
      w: 480, commitOnUp: true,
      h: 70,
      label: 'おまかせで上げる',
      sub: total ? `小さい書から ${total}冊　${preview(xp)}` : lv >= cap ? '最大レベル' : '戦闘で書を入手',
      subSize: 17,
      size: 24,
      accent: COLORS.green,
      fill: 0x1e4a2a,
      onPress: () => {
        syncTraining();
        const from = unitLevel(u);
        let used = 0;
        for (const { book, count } of items) used += useBooks(save, u, book, count).used;
        if (used <= 0) return;
        const to = unitLevel(u);
        done(to > from ? `Lv ${from} → ${to}` : `書を ${used}冊 使った`);
      },
    }).setName('train-auto');
    auto.setEnabled(total > 0);
    c.add(auto);
    c.add(new NeonButton(this, 640, y + 630, { w: 260, h: 56, label: 'キャラ強化へ戻る', size: 22, accent: COLORS.cyan, onPress: () => this.openHero(uid, 'grow') }).setName('train-back'));
  }

  /** スキルの詳細（編成画面）：説明と、今のLv・次のLvの数値。どこかをタップで閉じる */
  private openSkillDetail(u: HeroUnit, wid: WeaponId, firepower: number) {
    const m = this.modal;
    if (!m) return;
    audio.select();
    const tank = TANKS[u.tank];
    const tier = evolvedTiers(tank, u.stars)[wid];
    const evo = tier ? evolveWeapon(WEAPONS[wid], tier) : WEAPONS[wid];
    // 通常攻撃の型（連射・散弾など。DECISIONS 238）
    const w = styledWeapons(tank, evolvedWeapons(tank, u.stars), WEAPONS)[wid] ?? evo;
    const lv = skillLevelOf(u, wid);
    const sig = sigOf(u.tank) === wid;
    const max = masterSkill(tank.id, w);
    const statsAt = (level: number) => {
      const skill = level >= PROGRESSION.skillMax ? max : w;
      return skillStats(skill, { firepower, lv: level, turnCd: cooldownTurns(skill, DEFAULT_DELAYS), starMult, swell: swellOf(unitLevel(u)), defense: tank.defense && tank.defense * swellOf(unitLevel(u)) });
    };
    const detail = masteryDescription(weaponDescription(tank, w), lv >= PROGRESSION.skillMax ? max : w);
    const layer = this.add.container(0, 0);
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.7);
    dim.fillRect(-640, -360, 2560, 1440);
    const block = this.add.zone(640, 360, 2560, 1440).setInteractive().setName('skill-detail-close');
    block.on('pointerdown', () => layer.destroy(true));
    const W = 940;
    const x = 640 - W / 2;
    const title = textJP(this, x + 34, 0, `${sig ? '★' : ''}${evoName(weaponLabel(tank, wid, WEAPONS[wid].name), tier)}`, 30, sig ? COLORS.yellow : COLORS.text).setStroke('#1a0e06', 5);
    const lvT = textJP(this, x + W - 34, 6, `${redStarSkillMult(u.stars) > 1 ? `赤星×${redStarSkillMult(u.stars).toFixed(2)}　` : ''}スキルLv ${lv}/${PROGRESSION.skillMax}`, 22, lv > 1 ? COLORS.green : COLORS.dim).setOrigin(1, 0);
    const desc = textJP(this, x + 34, 52, (statSkillText(tank.statSkill, wid) ? `${statSkillText(tank.statSkill, wid)}\n` : '') + (tier ? `${detail}\n【${EVO_MARK[tier]}】${evolutionText(wid, tier)}` : detail), 24, COLORS.text, { wordWrap: { width: W - 68, useAdvancedWrap: true }, lineSpacing: 6 });
    const starMult = redStarSkillMult(u.stars);
    const now = statsAt(lv);
    let yy = 66 + desc.height;
    const parts: Phaser.GameObjects.GameObject[] = [title, lvT, desc];
    const head = (s: string, col: number) => {
      parts.push(textJP(this, x + 34, yy, s, 21, col));
      yy += 32;
    };
    const line = (s: string, col: number) => {
      const t = textJP(this, x + 52, yy, s, 24, col, { wordWrap: { width: W - 90, useAdvancedWrap: true } });
      parts.push(t);
      yy += t.height + 10;
    };
    head(`今 Lv ${lv}/${PROGRESSION.skillMax}`, COLORS.dim);
    line(now.join('　'), COLORS.yellow);
    if (lv < PROGRESSION.skillMax) {
      head(`次 Lv ${lv + 1}/${PROGRESSION.skillMax}`, COLORS.dim);
      line(statsAt(lv + 1).join('　'), COLORS.green);
    }
    head(`★ Lv5${lv >= PROGRESSION.skillMax ? ' 発動中' : 'で解放'}　${max.mastery.label}`, COLORS.yellow);
    if (wid === 'normal' && tank.fieldForm) head(`変身中　${masterSkill(tank.id, WEAPONS[tank.fieldForm.normal.move]).mastery.label}`, COLORS.yellow);
    const H = yy + 10;
    const y0 = 360 - H / 2;
    for (const p of parts) (p as Phaser.GameObjects.Text).y += y0 + 24;
    const g = this.add.graphics();
    drawFrame(g, x, y0, W, H + 20, 0.98, 0x241c34);
    const hint = textJP(this, x + W - 34, y0 + H + 4, 'タップで閉じる', 15, COLORS.dim).setOrigin(1, 1);
    layer.add([dim, block, g, ...parts, hint]);
    m.c.add(layer);
  }

  /** 覚醒：英雄の魂を消費し、星を1つ増やす（DECISIONS 534） */
  private openFusion(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const tank = TANKS[u.tank];
    const { c, x, y } = this.openModal(`${tank.name}の覚醒`);
    this.heroNav(c, uid, 'detail');
    const need = fusionCost(u);
    const have = soulCount(save, u.tank);
    const byStone = !canFuse(save, u) && canAwakenWithStone(save, u);
    // 左：今 → 覚醒後
    const g = this.add.graphics();
    drawCard(g, x + 40, y + 70, 320, 300, tank.rarity, { pedestal: { x: x + 200, y: y + 330, w: 170 } });
    c.add(g);
    c.add(unitImage(this, x + 200, y + 330, u.tank, 0, 5 * PORTRAIT_SCALE));
    c.add(starRow(this, x + 56, y + 86, u.stars, 22));
    c.add(textJP(this, x + 200, y + 390, `${starLabel(u.stars)} → ${starLabel(u.stars + 1)}`, 30, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 5));
    c.add(textJP(this, x + 200, y + 440, ['スキルポイント +1', ...evolutionPlan(tank).filter((p) => p.red === u.stars + 1 - 6).map((p) => `★${evoName(weaponLabel(tank, p.weapon, WEAPONS[p.weapon].name), p.tier)}に進化`), ...(redStarSkillMult(u.stars + 1) > redStarSkillMult(u.stars) ? [`★わざ性能が大幅アップ`, `×${redStarSkillMult(u.stars).toFixed(2)} → ×${redStarSkillMult(u.stars + 1).toFixed(2)}`] : []), `HP +${Math.round(AWAKEN_HP * 100)}%・攻撃力 +${Math.round(AWAKEN_ATK * 100)}%`, ...(maxLevelFor(u.stars + 1) > maxLevel(u) ? [`最大レベル ${maxLevel(u)} → ${maxLevelFor(u.stars + 1)}`] : [])].join('\n'), 20, COLORS.green, { align: 'center' }).setOrigin(0.5, 0));
    // 右：素材
    const rx = x + 400;
    c.add(sectionTitle(this, rx, y + 70, '覚醒に使うアイテム', 760));
    const panel = this.add.graphics();
    drawCard(panel, rx, y + 130, 760, 252, tank.rarity);
    c.add(panel);
    upgradeSeal(this, c, rx + 122, y + 256, 92, COLORS.cyan);
    c.add(soulIcon(this, rx + 122, y + 256, 130));
    c.add(textJP(this, rx + 250, y + 158, `${tank.name}の魂`, 28, COLORS.cyan));
    c.add(textJP(this, rx + 250, y + 223, `所持 ${have}個　必要 ${need}個`, 24, COLORS.text).setName('fusion-souls'));
    const meter = this.add.graphics();
    drawBar(meter, rx + 250, y + 275, 455, 18, Math.min(1, have / need), have >= need ? COLORS.green : COLORS.cyan);
    c.add(meter);
    const note = have >= need ? `覚醒後の所持数　${have - need}個` : `あと ${need - have}個で覚醒`;
    c.add(textJP(this, rx + 250, y + 315, note, 22, have >= need ? COLORS.green : COLORS.yellow));
    if (byStone) {
      c.add(orbIcon(this, rx + 40, y + 446, 'awaken_stone', 48));
      c.add(textJP(this, rx + 76, y + 430, `覚醒石1個で覚醒できます（所持 ${save.orb?.awaken ?? 0}個）`, 21, COLORS.yellow));
    } else {
      c.add(textJP(this, rx + 380, y + 435, '同じ英雄をもう一度手に入れると、その英雄の魂が1個増えます。', 19, COLORS.dim).setOrigin(0.5));
    }
    const go = new NeonButton(this, rx + 380, y + 560, {
      w: 340,
      h: 76,
      commitOnUp: true,
      label: byStone ? '覚醒石で覚醒する' : have >= need ? `魂を${need}個使って覚醒` : '魂が足りません',
      size: 26,
      accent: COLORS.yellow,
      fill: 0x5a4018,
      onPress: () => {
        syncTraining();
        if (!(byStone ? awakenWithStone(save, uid) : fuse(save, uid))) return;
        persist();
        audio.select();
        this.buildPages();
        this.refresh();
        this.openHero(uid);
        const ok = this.add.container(640, 300).setDepth(300);
        const rg = this.add.graphics();
        growthBurst(this, ok, 0, 0);
        drawRibbon(rg, 0, 0, 420, 80, COLORS.yellow);
        ok.add([rg, textJP(this, 0, 0, `覚醒！ ${starLabel(u.stars)}`, 40, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 8)]);
        sparkles(this, ok, -220, -60, 440, 120, 0xffe8a8, 8);
        ok.setScale(0.6).setAlpha(0);
        this.tweens.add({ targets: ok, scale: 1, alpha: 1, duration: 220, ease: 'Back.out' });
        this.tweens.add({ targets: ok, alpha: 0, delay: 1200, duration: 400, onComplete: () => ok.destroy() });
      },
    }).setName('fuse-go');
    go.setEnabled(byStone || canFuse(save, u));
    c.add(go);
  }

  /** 装備の一覧の状態（並び順・ページ・選んでいる個体） */
  private gearSort: 'grade' | 'kind' = 'grade';
  private gearPage = 0;
  private gearFocus: string | null = null;
  /** 装備の画面で見ている部位（武器・防具・装飾品） */
  private gearPart: GearSlot = 'accessory';
  /** 装備の一覧の絞り込み（このオプション・主効果を持つ物だけ。null＝すべて） */
  private gearFilter: GearKey | null = null;

  /** 装備の選択：部位（武器・防具・装飾品）ごとに持っている装備を並べ、選ぶと右に詳しく。装備・はずす・売る・ロック */
  /** 「おまかせ」を押したあとに1度だけ出す一言 */
  private gearBestNote: string | null = null;

  private openSale(items: GearItem[]) {
    const selected = new Set<string>();
    const display = (confirm: boolean) => {
      const {c} = this.openModal(confirm ? '売却の確認' : 'まとめて売る');
      const chosen = items.filter(g => selected.has(g.uid));
      const coins = chosen.reduce((n,g) => n + sellPrice(g), 0);
      const shown = confirm ? chosen : items;
      c.add(textJP(this,640,118,confirm ? '売却した装備は元に戻せません' : 'このページで売る装備を選択　装備中・ロック中は対象外',22,confirm ? COLORS.red : COLORS.dim).setOrigin(.5));
      shown.forEach((g,i)=>{
        const disabled = !!g.lock || equippedBy(save,g.uid)>=0;
        const chosen = selected.has(g.uid);
        const x=270+i%3*370, y=202+Math.floor(i/3)*112;
        const name = (items.indexOf(g) + 1) + '. ' + PILOTS[g.id].name + plusLabel(g);
        const b = new NeonButton(this,x,y,{simple:true,w:350,h:98,size:19,label:(chosen?'✓ ':'')+name,
          sub:disabled ? (g.lock?'ロック中':'装備中') : `${gearRarity(g)}　Lv${gearLv(g)}　${sellPrice(g)}金`,
          onPress:()=>{
            if(confirm || disabled) return;
            if(chosen) selected.delete(g.uid); else selected.add(g.uid);
            display(false);
          }}).setName('sale-'+g.uid).setSelected(chosen).setEnabled(!disabled);
        c.add(b);
      });
      c.add(textJP(this,640,522,`${chosen.length}点　合計 ${coins}金`,25,COLORS.yellow).setOrigin(.5).setName('sale-total'));
      c.add(new NeonButton(this,440,603,{w:260,h:68,label:confirm?'選び直す':'装備へ戻る',onPress:()=>confirm?display(false):this.openEquip()}).setName('sale-back'));
      c.add(new NeonButton(this,840,603,{w:300,h:68,commitOnUp:true,label:confirm?'売却を確定':'確認へ',primary:confirm,onPress:()=>{
        if (!confirm) return display(true);
        if (sellSelectedGear(save,Array.from(selected))) {
          this.gearBestNote = chosen.length + '点売却　+' + coins + '金';
          persist();
          this.gearFocus=null;
          this.refresh();
        }
        this.openEquip();
      }}).setName(confirm?'sale-confirm':'sale-review').setEnabled(chosen.length>0));
    };
    display(false);
  }

  private openEquip(part: GearSlot = this.gearPart, followUid?: string | null) {
    const uid = unitOfSlot(save, save.team[this.slot]).uid;
    if (part !== this.gearPart || uid !== this.gearOwner) {
      this.gearOwner = uid;
      this.gearPart = part;
      this.gearPage = 0;
      this.gearFocus = null;
      this.gearFilter = null;
    }
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const { c, x, y } = this.openModal(`${TANKS[save.team[this.slot].tank].name}の${GEAR_SLOT_LABEL[part]}`);
    this.heroNav(c, uid, 'gear');
    const slot = save.team[this.slot];
    const order = new Map(PILOT_LIST.map((p, i) => [p.id, i]));
    const has = (g: GearItem, k: GearKey) => GEAR_MAIN[g.id].key === k || g.opts.some((o) => o.k === k) || baseBonus(g)?.k === k;
    const partAll = save.gear.filter((g) => gearSlot(g) === part);
    // 絞り込みの候補：この部位の持ち物に付いている効果（主効果・オプション）
    const keys = (Object.keys(GEAR_KEY) as GearKey[]).filter((k) => partAll.some((g) => has(g, k)));
    if (this.gearFilter && !keys.includes(this.gearFilter)) this.gearFilter = null;
    const list = partAll.filter((g) => !this.gearFilter || has(g, this.gearFilter)).sort((a, b) =>
      this.gearSort === 'grade' ? gearScore(b, slot.tank) - gearScore(a, slot.tank) || order.get(a.id)! - order.get(b.id)! : order.get(a.id)! - order.get(b.id)! || gearScore(b, slot.tank) - gearScore(a, slot.tank),
    );
    // 一覧は 3列×3段（右の「比べる」欄を広くするため。DECISIONS 478）
    const PER = 9;
    // 強化・錬成で並び順が変わっても、今扱った品があるページに戻る。
    if (followUid) {
      const index = list.findIndex(g => g.uid === followUid);
      if (index >= 0) {
        this.gearPage = Math.floor(index / PER);
        this.gearFocus = followUid;
      }
    }
    const pages = Math.max(1, Math.ceil(list.length / PER));
    this.gearPage = Math.min(this.gearPage, pages - 1);
    // 比べる相手：今この枠のこの部位に付けている装備
    const worn = gearById(save, slotEquip(slot, part));
    const pageItems = list.slice(this.gearPage * PER, (this.gearPage + 1) * PER);
    // 絞り込みやページ送りで別のページの品を誤って装備・売却しないようにする。
    if (!pageItems.some(g => g.uid === this.gearFocus)) {
      this.gearFocus = (pageItems.find(g => g.uid === worn?.uid) ?? pageItems[0])?.uid ?? null;
    }
    // 矢印（上がる・下がる）。絵が無ければ ▲▼
    const arrow = (ax: number, ay: number, up: boolean, size: number) => {
      const im = uiGearIcon(this, ax, ay, up ? 'up' : 'down', size);
      return im ?? textJP(this, ax, ay, up ? '▲' : '▼', Math.round(size * 0.8), up ? COLORS.green : COLORS.red).setOrigin(0.5).setStroke('#0e0814', 4);
    };
    // 装備レベル（1〜5）は数字でなく◆の数
    const lvPips = (px: number, py: number, lv: number, s = 7) => {
      const pg = this.add.graphics();
      for (let i = 0; i < GEAR_MAX_LV; i++) {
        const cx0 = px + i * (s * 2 + 2) + s;
        pg.fillStyle(i < lv ? COLORS.cyan : 0x3a3048, i < lv ? 1 : 0.9);
        pg.fillTriangle(cx0, py - s, cx0 + s, py, cx0, py + s).fillTriangle(cx0, py - s, cx0 - s, py, cx0, py + s);
      }
      return pg;
    };
    // 強さのゲージ：この部位の持ち物で一番強い物を満タンにする同じものさし（DECISIONS 478）
    const strengthBar = (bx: number, by: number, w: number, h: number, g: GearItem, mark?: GearItem) => {
      const sg = this.add.graphics();
      drawBar(sg, bx, by, w, h, strengthFrac(g, save.gear, slot.tank), RARITY_COLOR[gearRarity(g)]);
      if (mark && mark.uid !== g.uid) {
        // 今付けている物の強さの位置に白い印
        const mx = bx + 2 + strengthFrac(mark, save.gear, slot.tank) * (w - 4);
        sg.fillStyle(0xffffff, 0.95).fillRect(mx - 1.5, by - 3, 3, h + 6);
      }
      return sg;
    };
    // 部位のタブ：剣・鎧・指輪の絵と持っている数
    const TAB_ICON: Record<GearSlot, string> = { weapon: 'w_sword', armor: 'a_plate', accessory: 'mina' };
    GEAR_SLOTS.forEach((p, k) => {
      const n = save.gear.filter((g) => gearSlot(g) === p).length;
      const tx = x + 66 + k * 80;
      const tab = new NeonButton(this, tx, y + 92, {
        w: 74,
        h: 50,
        label: `${n}`,
        size: 20,
        accent: p === part ? COLORS.yellow : COLORS.dim,
        onPress: () => p !== part && this.openEquip(p),
      }).setName(`gear-tab-${p}`);
      tab.setSelected(p === part);
      tab.label.setX(16);
      if (p !== part) tab.label.setColor('#a090b0');
      c.add(tab);
      const ic = gearIcon(this, tx - 14, y + 92, TAB_ICON[p], 36);
      if (p !== part) ic.setAlpha(0.55);
      c.add(ic);
    });
    // 絞り込み・並び順は記号のボタン
    const fl = new NeonButton(this, x + 306, y + 92, {
      w: 62,
      h: 56,
      label: this.gearFilter ? '絞込中' : '絞込',
      icon: UI_GEAR_SHEET_KEY,
      iconFrame: UI_GEAR.filter,
      size: 14,
      accent: this.gearFilter ? COLORS.yellow : COLORS.dim,
      // 押すと効果の一覧が出て、選んだ効果を持つ装備だけを表示する（DECISIONS 430）
      onPress: () => this.openGearFilter(keys, (k) => partAll.filter((g) => has(g, k)).length),
    }).setName('gear-filter');
    c.add(fl);
    c.add(
      new NeonButton(this, x + 374, y + 92, {
        w: 62,
        h: 56,
        label: this.gearSort === 'grade' ? '強い順' : '種類順',
        icon: UI_GEAR_SHEET_KEY,
        iconFrame: UI_GEAR.sort,
        size: 14,
        accent: COLORS.dim,
        onPress: () => {
          this.gearSort = this.gearSort === 'grade' ? 'kind' : 'grade';
          this.gearPage = 0;
          this.openEquip();
        },
      }).setName('gear-sort'),
    );
    const turn = (d: number) => {
      if (pages < 2) return;
      this.gearPage = (this.gearPage + d + pages) % pages;
      this.openEquip();
    };
    if (pages > 1) {
      c.add(new NeonButton(this, x + 444, y + 92, { simple: true, w: 48, h: 46, label: '◀', size: 18, accent: COLORS.dim, onPress: () => turn(-1) }).setName('gear-prev'));
      c.add(textJP(this, x + 500, y + 92, `${this.gearPage + 1}/${pages}`, 19, COLORS.text).setOrigin(0.5));
      c.add(new NeonButton(this, x + 554, y + 92, { simple: true, w: 48, h: 46, label: '▶', size: 18, accent: COLORS.dim, onPress: () => turn(1) }).setName('gear-next'));
    }
    // 「おまかせ」（DECISIONS 430）：だれも付けていない装備から、部位ごとに一番強い物を付ける。
    // 替わる物がある時だけ金色で光らせる。そろっている時は暗く（DECISIONS 478）
    const canBest = bestWouldChange(save, this.slot);
    const best = new NeonButton(this, x + 122, y + 606, {
      w: 184,
      h: 56,
      simple: true, label: 'おまかせ',
      commitOnUp: true,
      sub: canBest ? '全身を強い装備に' : '変更なし',
      subSize: 14,
      icon: UI_GEAR_SHEET_KEY,
      iconFrame: UI_GEAR.up,
      size: 22,
      accent: canBest ? COLORS.yellow : COLORS.dim,
      fill: canBest ? 0x4a3a10 : undefined,
      onPress: () => {
        const n = equipBest(save, this.slot);
        this.gearBestNote = n > 0 ? `装備を変更しました（${n}か所）` : '変更できる装備はありません';
        if (n > 0) {
          persist();
          this.refresh();
        }
        this.openEquip(part, slotEquip(save.team[this.slot], part));
      },
    }).setName('gear-best');
    c.add(best);
    c.add(new NeonButton(this,x+494,y+606,{simple:true,w:170,h:58,label:'まとめて売る',size:19,accent:COLORS.magenta,onPress:()=>this.openSale(pageItems)})
      .setName('gear-sell-many').setEnabled(pageItems.some(g=>!g.lock && equippedBy(save,g.uid)<0)));
    if (canBest) this.tweens.add({ targets: best, scaleX: 1.05, scaleY: 1.05, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    if (this.gearBestNote) {
      const message = textJP(this, x + 225, y + 598, this.gearBestNote, 17, COLORS.green).setOrigin(0, 0.5).setStroke('#0e0814', 4).setName('gear-best-note');
      if (message.width > 177) message.setScale(177/message.width);
      c.add(message);
      this.gearBestNote = null;
    }
    if (this.gearFilter) {
      const fk = this.gearFilter;
      const fi = optIcon(this, x + 244, y + 626, fk, 22);
      if (fi) c.add(fi);
      c.add(textJP(this, x + (fi ? 260 : 230), y + 626, effectLabel(fk), 17, COLORS.yellow).setOrigin(0, 0.5).setName('gear-filter-label'));
    }
    // 一覧（3列×3段）。札は「絵・◆レベル・強化値・強さのゲージ・名前・矢印・付けている人の顔」（DECISIONS 478）
    const cw = 172;
    const ch = 140;
    pageItems.forEach((gi, i) => {
      const pl = PILOTS[gi.id];
      const cx = x + 30 + (i % 3) * (cw + 10);
      const cy = y + 128 + Math.floor(i / 3) * (ch + 10);
      const rar = gearRarity(gi);
      const usedBy = equippedBy(save, gi.uid);
      const g = this.add.graphics();
      drawCard(g, cx, cy, cw, ch, rar, { selected: gi.uid === this.gearFocus });
      c.add(g);
      if (rar === 'SSR') sparkles(this, c, cx, cy, cw, ch, 0xffe8a8, 2);
      c.add(gearIcon(this, cx + 46, cy + 56, gi.id, 76, rar));
      c.add(lvPips(cx + 10, cy + 12, gearLv(gi), 5));
      if (gearPlus(gi) > 0) c.add(textPX(this, cx + cw - 10, cy + 10, `+${gearPlus(gi)}`, 24, COLORS.yellow).setOrigin(1, 0).setStroke('#1a0e06', 5));
      // 今付けている物より強いか（矢印。はっきり強い・弱い時は2本）
      c.add(textJP(this, cx + 99, cy + 81, rar, 16, RARITY_COLOR[rar]).setOrigin(0, 0.5));
      const t = trendArrows(gi, worn, slot.tank);
      for (let a = 0; a < Math.abs(t); a++) c.add(arrow(cx + cw - 22 - a * 22, cy + 48, t > 0, 24));
      // 付けている人は小さな顔
      if (usedBy >= 0) {
        const fx = cx + cw - 26;
        const bgc = this.add.graphics();
        bgc.fillStyle(0x0e2a34, 0.9).fillCircle(fx, cy + 82, 17).lineStyle(2, COLORS.cyan, 1).strokeCircle(fx, cy + 82, 17);
        c.add(bgc);
        const face = unitImage(this, fx, cy + 98, save.team[usedBy].tank, 0, 1.2 * PORTRAIT_SCALE);
        if (face.displayHeight > 34) face.setScale(face.scaleX * (34 / face.displayHeight));
        c.add(face.setName(`gear-card-user-${usedBy}`));
      }
      c.add(strengthBar(cx + 10, cy + ch - 40, cw - 20, 8, gi));
      const nm = textJP(this, cx + 8, cy + ch - 28, pl.name, 17, PILOTS[gi.id].legend ? COLORS.yellow : COLORS.text);
      if (nm.width > cw - 16) nm.setScale((cw - 16) / nm.width);
      c.add(nm);
      if (gi.lock) {
        const li = uiGearIcon(this, cx + 16, cy + 92, 'lock', 22);
        c.add(li ? li.setName('gear-card-lock') : textJP(this, cx + 8, cy + 84, 'ロック', 14, COLORS.yellow));
      }
      if (gi.isNew) c.add(textJP(this,cx+cw-7,cy+31,'NEW',15,COLORS.yellow).setOrigin(1,0).setStroke('#0e0814',4).setName('new-'+gi.uid));
      const zone = this.add.zone(cx + cw / 2, cy + ch / 2, cw, ch).setInteractive({ useHandCursor: true });
      bindCard(zone, g, () => {
        if (gi.isNew) { delete gi.isNew; persist(); }
        else if (this.gearFocus === gi.uid) return;
        audio.select();
        this.gearFocus = gi.uid;
        this.openEquip();
      }, turn);
      zone.setName(`gear-${gi.uid}`);
      // 種類の最初の1つには種類名でも辿れる名前（テスト・互換）
      if (!list.slice(0, this.gearPage * PER + i).some((o) => o.id === gi.id)) zone.setName(`pilot-${gi.id}`);
      c.add(zone);
    });
    // 右：「今の装備 → 選んだ装備」を並べて比べる（DECISIONS 478）
    const rx = x + 590;
    const RW = 580;
    const pg = this.add.graphics();
    drawCard(pg, rx, y + 70, RW, 560, 'plain');
    c.add(pg);
    const f = gearById(save, this.gearFocus);
    if (!f) {
      c.add(textJP(this, rx + RW / 2, y + 300, `${GEAR_SLOT_LABEL[part]}を持っていない\n（敵を倒すと落とすことがある）`, 21, COLORS.dim, { align: 'center' }).setOrigin(0.5));
      return;
    }
    const pl = PILOTS[f.id];
    const same = worn?.uid === f.uid;
    // 比較できるときだけ2つ並べる。未装備なら選んだ品の名前と絵を広く使う。
    const box = (bx: number, g: GearItem, tag: string, tagColor: number, sel: boolean) => {
      const bg = this.add.graphics();
      drawCard(bg, bx, y + 80, 236, 122, gearRarity(g), { selected: sel });
      c.add(bg);
      c.add(textJP(this, bx + 10, y + 86, tag, 15, tagColor).setStroke('#0e0814', 4));
      const r = gearRarity(g);
      c.add(gearIcon(this, bx + 48, y + 150, g.id, 72, r));
      const nm = textJP(this, bx + 92, y + 108, `${PILOTS[g.id].name}${plusLabel(g)}`, 18, RARITY_COLOR[r]).setStroke('#0e0814', 4);
      if (nm.width > 136) nm.setScale(136 / nm.width);
      if (sel) nm.setName('gear-name');
      c.add(nm);
      c.add(lvPips(bx + 92, y + 142, gearLv(g), 6));
      const sb = strengthBar(bx + 92, y + 168, 134, 14, g, sel ? worn : undefined);
      if (sel) sb.setName('gear-power');
      c.add(sb);
    };
    if (!worn) {
      const rarity = gearRarity(f);
      c.add(gearIcon(this, rx + 76, y + 141, f.id, 96, rarity));
      const name = textJP(this, rx + 144, y + 98, pl.name + plusLabel(f), 26, RARITY_COLOR[rarity]).setName('gear-name');
      if (name.width > 298) name.setScale(298 / name.width, 1);
      c.add(name);
      c.add(textJP(this, rx + 548, y + 105, '未装備', 18, COLORS.dim).setOrigin(1, 0).setName('gear-compare'));
      c.add(lvPips(rx + 144, y + 143, gearLv(f), 7));
      c.add(strengthBar(rx + 144, y + 166, 220, 12, f).setName('gear-power'));
    } else if (same) {
      box(rx + 14, f, '装備中', COLORS.cyan, true);
      c.add(textJP(this, rx + 270, y + 141, 'ほかの装備を選んで比較', 19, COLORS.dim).setOrigin(0, .5).setName('gear-compare'));
    } else {
      box(rx + 14, worn, '装備中', COLORS.cyan, false);
      box(rx + 330, f, '変更後', COLORS.yellow, true);
      // 真ん中の大きな矢印：強くなるなら緑の上向き、弱くなるなら赤の下向き
      const t = trendArrows(f, worn, slot.tank);
      const mid = this.add.container(rx + 290, y + 141).setName('gear-compare');
      mid.add(textJP(this, 0, -26, '▶', 30, COLORS.text).setOrigin(0.5));
      if (t !== 0) for (let a = 0; a < Math.abs(t); a++) mid.add(arrow((a - (Math.abs(t) - 1) / 2) * 26, 18, t > 0, 30));
      else mid.add(textJP(this, 0, 18, '＝', 24, COLORS.dim).setOrigin(0.5));
      c.add(mid);
    }
    // 効果を1行ずつ：アイコン・名前・バー（今→選んだ物で伸びた分は緑、減った分は赤）・値
    const rows = compareRows(worn, f, slot.tank);
    const others = [slot.weapon, slot.armor, slot.gear].map((u) => gearById(save, u)).filter((g): g is GearItem => !!g && gearSlot(g) !== part);
    const uniqOff = uniqueInactive(f, [...others, f]);
    const top0 = y + 214;
    const AREA = 194;
    const shown = rows.slice(0, 9);
    const rh = Math.max(19, Math.min(42, Math.floor((AREA - (rows.length > shown.length ? 21 : 0)) / Math.max(1, shown.length))));
    const BX = rx + 186;
    const BW = 146;
    shown.forEach((r, k) => {
      const cy0 = top0 + k * rh + rh / 2;
      const off = !r.active || (r.unique && r.next > 0 && uniqOff);
      const tr = same || !worn ? 0 : rowTrend(r);
      const ic = optIcon(this, rx + 32, cy0, r.k, 24, off);
      if (ic) c.add(ic);
      if (off) {
        // 効かない効果は赤いバツ
        const xg = this.add.graphics();
        xg.lineStyle(3, COLORS.red, 0.95).lineBetween(rx + 22, cy0 - 10, rx + 42, cy0 + 10).lineBetween(rx + 42, cy0 - 10, rx + 22, cy0 + 10);
        c.add(xg);
      }
      const lab = textJP(this, rx + 50, cy0, effectLabel(r.k), 18, off ? COLORS.dim : GEAR_KEY[r.k].cls ? COLORS.yellow : COLORS.text).setOrigin(0, 0.5);
      if (lab.width > BX - rx - 58) lab.setScale((BX - rx - 58) / lab.width);
      c.add(lab);
      const valColor = off ? COLORS.dim : tr > 0 ? COLORS.green : tr < 0 ? COLORS.red : COLORS.text;
      if (r.unique) {
        c.add(textJP(this, rx + RW - 40, cy0, r.next > 0 ? (off ? '固有・無効' : '固有') : '−', 17, r.next > 0 ? (off ? COLORS.dim : COLORS.yellow) : COLORS.red).setOrigin(1, 0.5).setName(`gear-row-${r.k}`));
        return;
      }
      // バー：大きい方を満タンにして、今と選んだ物の差を色で見せる
      const top = Math.max(Math.abs(r.now), Math.abs(r.next), 1e-9);
      const fn = Math.abs(same || !worn ? 0 : r.now) / top;
      const fx = Math.abs(r.next) / top;
      const bg = this.add.graphics();
      const bh = Math.min(12, rh - 8);
      drawBar(bg, BX, cy0 - bh / 2, BW, bh, 0, COLORS.text);
      const iw = BW - 4;
      const lo = Math.min(fn, fx);
      if (same || !worn) bg.fillStyle(off ? 0x6a6078 : COLORS.cyan, 0.95).fillRect(BX + 2, cy0 - bh / 2 + 2, iw * fx, bh - 4);
      else {
        bg.fillStyle(off ? 0x6a6078 : 0xd8c8a0, 0.95).fillRect(BX + 2, cy0 - bh / 2 + 2, iw * lo, bh - 4);
        if (fx > fn) bg.fillStyle(off ? 0x6a6078 : COLORS.green, 1).fillRect(BX + 2 + iw * fn, cy0 - bh / 2 + 2, iw * (fx - fn), bh - 4);
        else if (fn > fx) bg.fillStyle(COLORS.red, off ? 0.3 : 0.55).fillRect(BX + 2 + iw * fx, cy0 - bh / 2 + 2, iw * (fn - fx), bh - 4);
      }
      c.add(bg);
      if (worn && !same) {
        const current = textJP(this, rx + RW - 153, cy0, r.now ? effectAmount(r.k, r.now) : '−', 17, COLORS.dim).setOrigin(1, 0.5);
        if (current.width > 86) current.setScale(86 / current.width, 1);
        c.add(current.setName(`gear-before-${r.k}`));
        c.add(textJP(this, rx + RW - 131, cy0, '→', 20, valColor).setOrigin(0.5));
      }
      c.add(textJP(this, rx + RW - 40, cy0, r.next ? effectAmount(r.k, r.next) : '−', 18, r.next ? valColor : COLORS.red).setOrigin(1, 0.5).setStroke('#0e0814', 4).setName(`gear-row-${r.k}`));
    });
    if (rows.length > shown.length) c.add(textJP(this, rx + RW - 40, top0 + AREA - 4, `ほか${rows.length - shown.length}つ（押すと読める）`, 14, COLORS.dim).setOrigin(1, 1));
    // くわしい文字はタップで大きく（DECISIONS 356）
    zoomArea(this, c, rx + 6, top0 - 4, RW - 12, AREA + 6, () => {
      const ln = (k: GearKey, v: number, extra = '') => `${effectLabel(k)} ${effectAmount(k, v)}${extra}${GEAR_KEY[k].note ? `\n　${GEAR_KEY[k].note}` : ''}`;
      const bb = baseBonus(f);
      const mk = GEAR_MAIN[f.id].key;
      const plusNow = gearPlus(f);
      const body = [
        `Lv${gearLv(f)}・${GEAR_SLOT_LABEL[part]}・${pl.title}・強さ ${Math.round(gearPower(f))}`,
        '',
        '基礎性能',
        bb ? `　${ln(bb.k, bb.v)}` : '　なし・装飾品は主効果が役目',
        pl.legend ? '固有効果・伝説' : '主効果',
        pl.legend ? `　${mainText(f)}${uniqOff ? '（1人1つまで・今は無効）' : ''}` : `　${ln(mk, mainValue(f))}`,
        `オプション ${f.opts.length}`,
        ...(f.opts.length ? f.opts.map((o) => `　${ln(o.k, optValue(o, gearLv(f), plusNow), gearKeyActive(o.k, slot.tank) ? '' : '　このキャラには無効')}`) : ['　なし']),
        ...(worn && !same ? ['', `今の装備：${PILOTS[worn.id].name}${plusLabel(worn)}`] : []),
      ];
      return { title: `${pl.name}${plusLabel(f)}`, body: body.join('\n') };
    }, 'zoom-gear');
    // キャラの能力メーター：選んだ物を付けたら HP・攻撃・防御・素早さがどう変わるか（DECISIONS 478）
    this.drawGearHeroMeters(c, rx, y + 418, slot, part, same ? null : f.uid);
    // 下：強化・錬成・装備（大きく）／売る・ロック（小さく）
    const cost = enhanceCost(f);
    const plusNow = gearPlus(f);
    const enh = new NeonButton(this, rx + 95, y + 548, {
      w: 170,
      h: 64,
      simple: true, label: cost ? '強化' : '最大',
      sub: cost ? `+${plusNow} → +${plusNow + 1}` : `+${plusNow}`,
      subSize: 16,
      icon: menuIconKey('forge'),
      size: 22,
      accent: COLORS.green,
      onPress: () => this.openGearEnhance(f.uid),
    }).setName('gear-enhance');
    enh.setEnabled(!!cost);
    c.add(enh);
    // 錬成石で引き直す（DECISIONS 419）
    c.add(new NeonButton(this, rx + 236, y + 548, { simple: true, w: 100, h: 64, label: '錬成', size: 19, accent: 0x7fe0a0, onPress: () => this.openReforge(f.uid) }).setName('gear-reforge'));
    const usedBy = equippedBy(save, f.uid);
    const here = slotEquip(slot, part) === f.uid;
    const eqBtn = new NeonButton(this, rx + 430, y + 548, {
      w: 270,
      h: 64,
      commitOnUp: true,
      label: here ? 'はずす' : usedBy >= 0 ? '付け替える' : '装備する',
      sub: here ? slotName : usedBy >= 0 ? `${usedBy === 0 ? 'リーダー' : `仲間${usedBy}`}から` : slotName,
      subSize: 16,
      size: 24,
      accent: here ? COLORS.dim : COLORS.cyan,
      fill: here ? undefined : 0x14404a,
      onPress: () => {
        equipGear(save, this.slot, part, here ? null : f.uid);
        persist();
        this.refresh();
        this.openEquip();
      },
    }).setName('gear-equip');
    c.add(eqBtn);
    const refund = enhanceRefund(f).stone;
    const sell = new NeonButton(this, rx + 95, y + 606, {
      w: 170,
      h: 44,
      commitOnUp: true,
      simple: true, label: `売る +${sellPrice(f)}金`,
      sub: refund > 0 ? `強化石${refund}個も戻る` : undefined,
      subSize: 12,
      size: 16,
      accent: COLORS.magenta,
      onPress: () => {
        if (sellGear(save, f.uid) > 0) {
          persist();
          this.gearFocus = null;
          this.refresh();
          this.openEquip();
        }
      },
    }).setName('gear-sell');
    sell.setEnabled(!f.lock && usedBy < 0);
    c.add(sell);
    c.add(
      new NeonButton(this, rx + 250, y + 606, {
        w: 126,
        h: 44,
        simple: true, label: f.lock ? 'ロック中' : 'ロック',
        icon: UI_GEAR_SHEET_KEY,
        iconFrame: f.lock ? UI_GEAR.lock : UI_GEAR.unlock,
        size: 16,
        accent: COLORS.yellow,
        onPress: () => {
          f.lock = !f.lock;
          persist();
          this.openEquip();
        },
      }).setName('gear-lock'),
    );
  }

  /**
   * 能力の変更後の値と増減を並べる。変化がない項目は値だけ。
   */
  private drawGearHeroMeters(c: Phaser.GameObjects.Container, rx: number, top: number, slot: TeamSlot, part: GearSlot, nextUid: string | null) {
    const u = unitOfSlot(save, slot);
    if (!u) return;
    const id = u.tank;
    const { now, next } = gearPreview(save, slot, part, nextUid);
    const g0 = this.add.graphics();
    g0.fillStyle(0x0e0814, 0.45).fillRoundedRect(rx + 10, top, 560, 92, 8);
    c.add(g0);
    const face = unitImage(this, rx + 48, top + 84, id, 0, 2 * PORTRAIT_SCALE);
    if (face.displayHeight > 78) face.setScale(face.scaleX * (78 / face.displayHeight));
    c.add(face);
    const KEYS: GearKey[] = ['hp', 'atk', 'def', 'spd'];
    KEYS.forEach((k, i) => {
      const cx = rx + 96 + (i % 2) * 238;
      const cy = top + 24 + Math.floor(i / 2) * 44;
      const ic = optIcon(this, cx + 12, cy, k, 24);
      if (ic) c.add(ic);
      c.add(textJP(this, cx + 27, cy, STAT_NAMES[i], 16, COLORS.dim).setOrigin(0, 0.5));
      const a = now[i];
      const b = next[i];
      const d = b - a;
      const vt = textJP(this, cx + 93, cy, `${b}`, 19, d > 0 ? COLORS.green : d < 0 ? COLORS.red : COLORS.text).setOrigin(0, 0.5).setStroke('#0e0814', 4).setName(`gear-hero-${k}`);
      c.add(vt);
      if (d !== 0) {
        const change = textJP(this, vt.x + 8 + vt.width, cy, `(${d > 0 ? '+' : ''}${Math.round(d * 10) / 10})`, 15, d > 0 ? COLORS.green : COLORS.red).setOrigin(0, 0.5).setStroke('#0e0814', 3);
        const space = Math.max(24, cx + 230 - change.x);
        if (change.width > space) change.setScale(space / change.width, 1);
        c.add(change);
      }
    });
  }

  /**
   * 装備の強化（DECISIONS 429）：装備の画面の上に重ねる。「+4 → +5」と、効果ごとの「今 → 強化後」を大きく。
   * 素材は「持っている数 / 要る数」。押すたびに +1 して、この画面のまま続けて強化できる。
   */
  /** 装備の絞り込み（DECISIONS 430）：この部位の装備にある効果を並べ、押した効果を持つ装備だけを一覧に出す */
  private openGearFilter(keys: GearKey[], count: (k: GearKey) => number) {
    (this.children.getByName('gear-filter-panel') as Phaser.GameObjects.Container | null)?.destroy(true);
    const root = this.add.container(0, 0).setDepth(500).setName('gear-filter-panel');
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.72).fillRect(-640, -360, 2560, 1440);
    root.add([dim, this.add.zone(640, 360, 2560, 1440).setInteractive()]);
    const COLS = keys.length > 24 ? 5 : 4;
    const BW = COLS === 5 ? 230 : 270;
    const BH = 46;
    const rows = Math.max(1, Math.ceil(keys.length / COLS));
    const PW = COLS * (BW + 10) + 50;
    const PH = Math.min(680, 150 + rows * (BH + 8) + 70);
    const px = 640 - PW / 2;
    const py = 360 - PH / 2;
    const g = this.add.graphics();
    drawFrame(g, px, py, PW, PH, 0.98, 0x241c34);
    root.add(g);
    root.add(textJP(this, px + 30, py + 24, '効果で絞り込む', 26, COLORS.yellow));
    root.add(textJP(this, px + 30, py + 62, '押した効果（主効果・オプション）を持つ装備だけを表示する', 18, COLORS.dim));
    const close = () => root.destroy(true);
    const pick = (k: GearKey | null) => {
      audio.select();
      this.gearFilter = k;
      this.gearPage = 0;
      close();
      this.openEquip();
    };
    keys.forEach((k, i) => {
      const bx = px + 25 + BW / 2 + (i % COLS) * (BW + 10);
      const by = py + 120 + BH / 2 + Math.floor(i / COLS) * (BH + 8);
      const on = this.gearFilter === k;
      const b = new NeonButton(this, bx, by, { w: BW, h: BH, label: `${effectLabel(k)} ${count(k)}`, size: 18, accent: on ? COLORS.yellow : COLORS.cyan, onPress: () => pick(k) });
      if (b.label.width > BW - 16) b.label.setScale((BW - 16) / b.label.width);
      root.add(b.setName(`gear-filter-${k}`));
    });
    root.add(new NeonButton(this, 640 - 140, py + PH - 40, { w: 240, h: 52, label: 'すべて表示', size: 21, accent: this.gearFilter ? COLORS.green : COLORS.dim, onPress: () => pick(null) }).setName('gear-filter-all'));
    root.add(new NeonButton(this, 640 + 140, py + PH - 40, { w: 240, h: 52, label: '閉じる', size: 21, accent: COLORS.magenta, onPress: close }).setName('gear-filter-close'));
  }

  private openGearEnhance(gearUid: string, gained?: number) {
    const f = save.gear.find((g) => g.uid === gearUid);
    if (!f) return;
    (this.children.getByName('gear-enhance-panel') as Phaser.GameObjects.Container | null)?.destroy(true);
    const root = this.add.container(0, 0).setDepth(500).setName('gear-enhance-panel');
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.72).fillRect(-640, -360, 2560, 1440);
    root.add([dim, this.add.zone(640, 360, 2560, 1440).setInteractive()]);
    const PW = 984;
    const px = 640 - PW / 2;
    const py = 60;
    const PH = 600;
    const g = this.add.graphics();
    drawFrame(g, px, py, PW, PH, 0.98, 0x241c34);
    root.add(g);
    const pl = PILOTS[f.id];
    const plus = gearPlus(f);
    const cost = enhanceCost(f);
    const close = () => root.destroy(true);
    const rarity = gearRarity(f);
    const artX = px + 164;
    const side = this.add.graphics();
    drawCard(side, px + 24, py + 30, 280, 356, rarity);
    root.add(side);
    upgradeSeal(this, root, artX, py + 194, 104, RARITY_COLOR[rarity]);
    root.add(gearIcon(this, artX, py + 194, f.id, 132, rarity));
    root.add(textJP(this, artX, py + 60, `${rarity}　${GEAR_SLOT_LABEL[gearSlot(f)]}　Lv ${gearLv(f)}`, 21, RARITY_COLOR[rarity]).setOrigin(0.5));
    root.add(textJP(this, artX, py + 341, `強化 ${plus} / ${GEAR_ENHANCE.max}`, 21, COLORS.text).setOrigin(0.5));
    const tx = px + 330;
    const title = textJP(this, tx, py + 47, pl.name, 32, COLORS.yellow).setOrigin(0, 0.5).setStroke('#1b1022', 4);
    if (title.width > 358) title.setScale(358 / title.width);
    root.add(title);
    root.add(textJP(this, px + PW - 40, py + 47, cost ? `+${plus}  →  +${plus + 1}` : `+${plus}（最大）`, 32, cost ? COLORS.green : COLORS.yellow)
      .setOrigin(1, 0.5).setName('enh-plus'));
    for (let i = 0; i < GEAR_ENHANCE.max; i++) {
      const w = 606 / GEAR_ENHANCE.max;
      side.fillStyle(i < plus ? COLORS.yellow : i === plus ? COLORS.green : 0x5e5372).fillRoundedRect(tx + i * w, py + 80, w - 4, 9, 3);
    }
    // 効果ごとの 今 → 強化後
    type Line = { k: GearKey; now: number; next: number | null };
    const lines: Line[] = [];
    const bNow = baseBonus(f, plus);
    if (bNow) lines.push({ k: bNow.k, now: bNow.v, next: cost ? baseBonus(f, plus + 1)!.v : null });
    if (!pl.legend) lines.push({ k: GEAR_MAIN[f.id].key, now: mainValue(f, plus), next: cost ? mainValue(f, plus + 1) : null });
    for (const o of f.opts) lines.push({ k: o.k, now: optValue(o, gearLv(f), plus), next: cost ? optValue(o, gearLv(f), plus + 1) : null });
    let ly = py + 107;
    root.add(textJP(this, tx, ly, '装備効果', 20, COLORS.dim));
    root.add(textJP(this, tx + 405, ly, '現在', 20, COLORS.dim).setOrigin(1, 0));
    if (cost) root.add(textJP(this, tx + 592, ly, '強化後', 20, COLORS.green).setOrigin(1, 0));
    ly += 34;
    const rowH = Math.min(65, Math.floor((pl.legend ? 208 : 244) / Math.max(1, lines.length)));
    const amount = (x: number, y: number, value: string, tint: number) => {
      const t = textJP(this, x, y, value, 24, tint).setOrigin(1, 0.5);
      if (t.width > 132) t.setScale(132 / t.width, 1);
      root.add(t);
    };
    for (const l of lines) {
      const cy = ly + rowH / 2;
      side.fillStyle(0x100c20, 0.66).fillRoundedRect(tx, ly, 608, rowH - 4, 9);
      const im = optIcon(this, tx + 25, cy, l.k, 30);
      if (im) root.add(im);
      const lab = textJP(this, tx + 52, cy, effectLabel(l.k), 22, COLORS.text).setOrigin(0, 0.5);
      if (lab.width > 212) lab.setScale(212 / lab.width);
      root.add(lab);
      amount(tx + 405, cy, effectAmount(l.k, l.now), COLORS.text);
      if (l.next !== null) {
        root.add(textJP(this, tx + 429, cy, '→', 22, COLORS.dim).setOrigin(0.5));
        amount(tx + 592, cy, effectAmount(l.k, l.next), COLORS.green);
      }
      ly += rowH;
    }
    if (pl.legend) root.add(textJP(this, tx, ly + 6, '固有効果は変わりません', 18, COLORS.dim));
    // 所持数と必要数を分け、足りない素材は不足分を明記する。
    const my = py + 404;
    if (cost) {
      const need: { id: 'stone' | 'gem' | 'coin'; label: string; n: number; have: number }[] = [
        { id: 'stone', label: MATERIALS.stone.name, n: cost.stone, have: materialCount(save, 'stone') },
        ...(cost.gem > 0 ? [{ id: 'gem' as const, label: MATERIALS.gem.name, n: cost.gem, have: materialCount(save, 'gem') }] : []),
        { id: 'coin', label: '金貨', n: cost.coins, have: save.coins },
      ];
      const w = (PW - 48) / need.length;
      need.forEach(({ id, label, n, have }, i) => {
        const x = px + 24 + i * w;
        side.fillStyle(0x0e0b20, 0.86).fillRoundedRect(x + 4, my, w - 8, 86, 12);
        side.lineStyle(1.6, have >= n ? 0x876638 : COLORS.red).strokeRoundedRect(x + 4, my, w - 8, 86, 12);
        if (id !== 'coin') root.add(materialIcon(this, x + 49, my + 43, id, 53));
        else root.add(currencyIcon(this, x + 49, my + 43, 'coins', 50));
        root.add(textJP(this, x + 90, my + 13, `${label} ×${n}`, 23, COLORS.text));
        const info = have >= n ? `所持 ${have.toLocaleString('ja-JP')}` : `あと ${n - have} 必要`;
        root.add(textJP(this, x + 90, my + 47, info, 19, have >= n ? COLORS.dim : 0xff988c).setName('need-' + id));
      });
    } else root.add(textJP(this, 640, my + 40, `+${GEAR_ENHANCE.max} まで強化しました`, 24, COLORS.yellow).setOrigin(0.5));
    const can = canEnhanceGear(save, f.uid);
    const go = new NeonButton(this, px + PW - 254, py + PH - 55, {
      w: 438,
      h: 76,
      commitOnUp: true,
      label: can ? '強化する' : cost ? '素材・金貨を確認' : '強化完了',
      icon: menuIconKey('forge'),
      size: 26,
      accent: COLORS.green,
      fill: 0x1e4a2a,
      onPress: () => {
        const np = enhanceGear(save, f.uid);
        if (np === null) return;
        persist();
        this.refresh();
        this.openEquip(this.gearPart, f.uid);
        this.openGearEnhance(f.uid, np);
      },
    }).setName('gear-enhance-go');
    if (gained !== undefined) upgradeFlash(this, root, artX, py + 123, `強化成功  +${gained}`);
    go.setEnabled(can);
    root.add(go);
    root.add(new NeonButton(this, px + 246, py + PH - 55, { w: 416, h: 70, label: '装備へ戻る', size: 22, accent: COLORS.magenta, onPress: close }).setName('gear-enhance-close'));
  }

  /** 錬成：錬成石で装備の数値・オプションを引き直す（DECISIONS 419）。装備の詳細の上に小さく重ねる */
  private openReforge(gearUid: string) {
    const f = save.gear.find((g) => g.uid === gearUid);
    if (!f) return;
    const root = this.add.container(0, 0).setDepth(500).setName('reforge-panel');
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.7).fillRect(-640, -360, 2560, 1440);
    root.add([dim, this.add.zone(640, 360, 2560, 1440).setInteractive()]);
    const px = 340;
    const py = 170;
    const g = this.add.graphics();
    drawFrame(g, px, py, 600, 380, 0.98, 0x241c34);
    root.add(g);
    const have = save.orb?.reforge ?? 0;
    root.add(textJP(this, 640, py + 30, `${PILOTS[f.id].name}${plusLabel(f)}を錬成`, 26, COLORS.yellow).setOrigin(0.5, 0));
    root.add(orbIcon(this, 560, py + 98, 'reforge_stone', 44));
    root.add(textJP(this, 590, py + 98, `錬成石 ${have}`, 22, COLORS.text).setOrigin(0, 0.5));
    root.add(textJP(this, 640, py + 132, `いまのレアリティ ${gearRarity(f)}。引き直すとレアリティも変わることがある\n強化値・装備レベル・ロックはそのまま`, 15, COLORS.dim, { align: 'center', lineSpacing: 4 }).setOrigin(0.5, 0));
    const close = () => root.destroy(true);
    const doIt = (mode: 'values' | 'options') => {
      const before = gearRarity(f);
      if (!rerollGear(save, gearUid, mode, new Rng(Date.now() ^ (Math.random() * 1e9)))) return;
      persist();
      audio.select();
      close();
      this.refresh();
      this.openEquip(this.gearPart, f.uid);
      const after = gearRarity(f);
      const pop = textJP(this, 640, 300, before === after ? '錬成した！' : `錬成した！ ${before} → ${after}`, 34, after === 'SSR' ? COLORS.yellow : COLORS.green).setOrigin(0.5).setStroke('#1a0e06', 8).setDepth(500);
      this.tweens.add({ targets: pop, y: 250, alpha: 0, delay: 600, duration: 700, ease: 'Cubic.out', onComplete: () => pop.destroy() });
    };
    const modes: ['values' | 'options', string][] = [
      ['values', '数値だけ引き直す'],
      ['options', 'オプションごと引き直す'],
    ];
    modes.forEach(([mode, label], i) => {
      const cost = rerollCost(mode);
      const b = new NeonButton(this, 490 + i * 300, py + 236, { w: 280, h: 60, label, commitOnUp: true, sub: `錬成石 ${cost}つ`, size: 20, accent: 0x7fe0a0, onPress: () => doIt(mode) }).setName(`reforge-${mode}`);
      b.setEnabled(have >= cost);
      root.add(b);
    });
    if (have < rerollCost('values')) root.add(textJP(this, 640, py + 286, '錬成石はショップの「オーブ」で作れます', 15, COLORS.red).setOrigin(0.5, 0));
    root.add(new NeonButton(this, 640, py + 336, { w: 200, h: 46, label: '閉じる', size: 20, accent: COLORS.magenta, onPress: close }).setName('reforge-close'));
  }

  /** 戦闘の設定：難易度・敵・味方の操作・ステージ */
  private openSettings() {
    const { c, x, y } = this.openModal('戦闘の設定');
    const row = <T extends string>(ry: number, label: string, items: { id: T; label: string }[], get: () => T, set: (v: T) => void, bw: number, prefix: string, bh = 64) => {
      c.add(textJP(this, x + 40, ry - 14, label, 22, COLORS.dim));
      const btns: NeonButton[] = [];
      items.forEach((it, k) => {
        const b = new NeonButton(this, x + 230 + bw / 2 + k * (bw + 12), ry, {
          w: bw,
          h: bh,
          label: it.label,
          size: bh < 64 ? 19 : 21,
          onPress: () => {
            set(it.id);
            btns.forEach((bb, j) => bb.setSelected(items[j].id === it.id));
            this.updateSettingsLabel();
          },
        }).setName(`${prefix}-${it.id}`);
        b.setSelected(get() === it.id);
        btns.push(b);
        c.add(b);
      });
    };
    row(y + 130, '難易度', DIFFICULTIES, () => this.difficulty, (v) => (this.difficulty = v), 200, 'diff');
    row(y + 230, '敵', FORMATIONS.map((f) => ({ id: f.id, label: f.label })), () => this.formation, (v) => (this.formation = v), 160, 'enemy');
    row(y + 330, '味方', ALLY, () => this.allyControl, (v) => (this.allyControl = v), 240, 'ally');
    // ステージ：ランダム・はじめ向け（高低差が少ない）・通常の順に、1段4つずつ
    const stages = [{ id: 'random', label: 'ランダム' }, ...[...EASY_STAGES, ...NORMAL_STAGES].map((s) => ({ id: s.id, label: s.name }))];
    for (let k = 0; k * 4 < stages.length; k++) row(y + 416 + k * 62, k === 0 ? 'ステージ' : '', stages.slice(k * 4, k * 4 + 4), () => this.stageId, (v) => (this.stageId = v), 186, 'stage', 54);
    // ステージは何段かに分けたので、選択表示をすべての段で揃える
    const all = c.list.filter((o) => (o as Phaser.GameObjects.GameObject).name?.startsWith('stage-')) as NeonButton[];
    for (const b of all) {
      b.on('pointerdown', () => all.forEach((o) => o.setSelected(o.name === `stage-${this.stageId}`)));
    }
    c.add(new NeonButton(this, 640, y + 630, { w: 260, h: 56, label: '決定', size: 24, accent: COLORS.cyan, onPress: () => this.closeModal() }).setName('settings-ok'));
  }

  private start(classic = false) {
    audio.resume();
    audio.select();
    const f = FORMATIONS.find((x) => x.id === this.formation)!;
    const config: BattleConfig = {
      mode: this.mode,
      team: save.team.map((s) => ({ tankId: s.tank, pilotId: s.pilot, unitUid: s.unit, gearMods: slotGearMods(save, s) })),
      allyControl: this.allyControl,
      difficulty: this.difficulty,
      formation: this.mode === 'practice' ? '1' : this.formation,
      enemyCount: this.mode === 'practice' ? 1 : f.count,
      stageId: this.stageId,
      ...(this.launch?.config ?? {}),
    };
    if (config.event?.limited && liveOps().event?.id !== config.event.limited) {
      this.scene.start('EventHub');
      return;
    }
    // ストーリー・イベントは見下ろし戦闘（DECISIONS 716。ターン制はストーリーだけ「ターン制」ボタンで残す）
    if (valleyMode(config) && !(classic && config.story)) { void launchValley(this, config); return; }
    // 対戦：編成を済ませたら、戦闘の直前に VS の幕（DECISIONS 477）
    const arena = config.arena;
    if (arena) {
      if (this.vsShowing) return;
      this.vsShowing = true;
      const myIds = save.team
        .map((s) => unitById(save, s.unit))
        .filter((u): u is NonNullable<typeof u> => !!u)
        .slice(0, 3)
        .map((u) => u.tank);
      showVsCurtain(this, { myIds, myName: playerName(save), opIds: (config.enemies ?? []).map((e) => e.tankId), opName: arena.name, gate: arena.gate !== undefined }, () => this.scene.start('Battle', { config }));
      return;
    }
    if (config.event?.limited && liveOps().event?.id !== config.event.limited) {
      this.scene.start('EventHub');
      return;
    }
    this.scene.start('Battle', { config });
  }
  private vsShowing = false;
}
