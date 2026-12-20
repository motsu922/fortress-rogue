import { styledWeapons } from '../data/basicStyles';
import { GEAR_KEY } from '../data/gear';
import { awakening, canFuse, canRaise, fuse, fusionCost, fusionMaterialStars, fusionPlan, PROGRESSION, maxLevel, maxLevelFor, raiseSkill, resetSkills, skillLevelOf, skillPointsLeft, skillPointsSpent, unitLevel, xpForLevel } from '../meta/progression';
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
import { TANKS, TANK_LIST, weaponLabel } from '../data/tanks';
import type { Rarity, TankDef, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { DEFAULT_DELAYS } from '../data/delays';
import { atkValue, skillStats, statSkillText } from './skillInfo';
import { RED_STAR_SKILL, applyLevel, redStarSkillMult } from '../core/battle';
import { EVO_MARK, evoName, signatureOf, evolutionPlan, evolutionText, evolvedTiers, evolveWeapon, evolvedWeapons } from '../data/evolutions';
import { STAR_MAX, TEAM_SIZE, equipBest, equipGear, equippedBy, gearById, slotEquip, materialCount, inTeam, isAutoUnit, sellGear, setAutoUnit, slotGearMods, starLabel, unitById, unitOfSlot } from '../meta/collection';
import { baseBonus, uniqueInactive, effectAmount, effectLabel, gearLv, gearPower, gearSlot, enhanceCost, enhanceRefund, gearPlus, gearRarity, gearScore, mainText, mainValue, optValue, plusLabel, sellPrice } from '../meta/gear';
import type { GearItem } from '../meta/gear';
import { GEAR_MAIN, GEAR_MAX_LV } from '../data/gear';
import type { GearKey } from '../data/gear';
import { GEAR_ENHANCE, BOOKS, MATERIALS } from '../data/materials';
import { booksToCap, canEnhanceGear, canUseBook, enhanceGear, useBooks, xpToCap } from '../meta/enhance';
import { materialIcon, orbIcon } from './materialIcon';
import { awakenWithStone, canAwakenWithStone, rerollCost, rerollGear } from '../meta/orb';
import type { HeroUnit, TeamSlot } from '../meta/collection';
import { betterFreeGear, bestWouldChange, compareRows, previewSlot, rowTrend, strengthFrac, trendArrows } from '../meta/gearCompare';
import { persist, save } from '../meta/store';
import { playerName } from '../meta/pvp';
import { showVsCurtain } from './vsCurtain';
import { PORTRAIT_SCALE, menuHero, unitImage } from '../rendering/sprites';
import { releaseSheets } from '../rendering/sheetLoader';
import { menuBg } from './menuBg';
import { services } from './services';
import type { AllyControl, BattleConfig, EnemyFormation } from './services';
import { gearIcon, optIcon, uiGearIcon, UI_GEAR, UI_GEAR_SHEET_KEY } from './gearIcon';
import { teamSynergy } from '../meta/synergy';
import { hasPortrait } from '../data/portraits';
import { portraitInBox, showPortraitFull } from './portrait';
import { COLORS, NeonButton, drawBar, drawCard, drawFrame, drawRibbon, headerBar, linkIconRow, openModal, sectionTitle, sparkles, starRow, textJP, textPX, fadeIn, zoomArea } from './widgets';
import { walletBar } from './currency';
import { Guide, guideCard } from './guide';
import { TUT_MAGE, tutBegin, tutDue, tutFinish, tutGiftText } from '../meta/tutorial';
import { Rng } from '../core/rng';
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
/** 編成の枠 */
const SLOT = { x: 24, y: 58, w: 400, h: 150, gap: 16 };
/** キャラ一覧のカード */
const CARD = { x: 24, y: 286, w: 236, h: 146, gapX: 12, gapY: 12 };

/** 覚醒の素材の説明：同じキャラ（同名）で、★5までは今の星以上、★5からは★5以上（DECISIONS 248） */
const matLabel = (u: HeroUnit) => `${starLabel(fusionMaterialStars(u))}以上の${TANKS[u.tank].name}`;

const sigOf = (id: TankId) => signatureOf(TANKS[id]);

/** 編成画面を「出陣先が決まっている」形で開く（ストーリー・対戦） */
export interface SelectLaunch {
  title: string;
  sub: string;
  back: { scene: string; data?: object };
  config: Partial<BattleConfig>;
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
  private pageText!: Phaser.GameObjects.Text;
  private settingsBtn?: NeonButton;

  constructor() {
    super('Select');
  }

  /** ストーリー・対戦から来たとき：戦う相手は決まっていて、ここでは編成だけ。出陣でこの設定を重ねる */
  private launch: SelectLaunch | null = null;
  /** メインメニューの「編成」から来たとき：戦いには出ず、英雄の強化・装備・編成だけをする（DECISIONS 305） */
  private editOnly = false;

  init(data: { mode?: BattleMode; config?: BattleConfig; launch?: SelectLaunch; edit?: boolean }) {
    this.launch = data.launch ?? null;
    this.vsShowing = false;
    this.editOnly = !!data.edit && !this.launch;
    this.settingsBtn = undefined;
    this.mode = data.mode ?? data.config?.mode ?? 'vsAi';
    if (data.config) {
      this.difficulty = data.config.difficulty;
      this.formation = data.config.formation ?? '3';
      this.allyControl = data.config.allyControl ?? 'all';
      this.stageId = data.config.stageId;
    }
    this.slot = 0;
    this.modal = null;
  }

  create() {
    fadeIn(this);
    if (!menuBg(this, 'guild')) services.bg?.setTheme('skyRuins');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    headerBar(
      this,
      this.mode === 'vsAi' ? '編成' : '編成（練習）',
      this.editOnly ? '枠を選んでキャラをタップ・強化や装備もここで' : this.mode === 'vsAi' ? '枠を選んでキャラをタップ' : '1枠目のキャラで練習',
    );
    menuDock(this);
    this.drawWallet();

    this.buildPages();
    this.page = Math.max(0, this.pages.findIndex((list) => list.some((u) => u.uid === save.team[this.slot]?.unit)));

    this.slots = this.add.container(0, 0);
    this.grid = this.add.container(0, 0);

    // ページ送り
    const turn = (d: number) => {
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
    this.pageText = textJP(this, 640, 250, '', 22, COLORS.text).setOrigin(0.5);
    // 連鎖の相性（編成の3人で、誰の弾が誰を通ると何が起きるか）
    this.synergyBtn = new NeonButton(this, 1000, 250, { w: 300, h: 50, label: '連鎖の相性', size: 19, accent: COLORS.green, onPress: () => this.openSynergy() }).setName('synergy');

    // 下段：戻る・戦闘の設定・ガチャ・出陣
    const back = () => (this.launch ? this.scene.start(this.launch.back.scene, this.launch.back.data) : this.scene.start('Title'));
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: back });
    if (this.launch) {
      // 相手は決まっている：設定ボタンの代わりに、どこへ出陣するかを出す
      const lg = this.add.graphics();
      drawCard(lg, 230, 646, 380, 62, 'SR');
      textJP(this, 420, 662, this.launch.title, 20, COLORS.yellow).setOrigin(0.5, 0.5).setName('launch-title');
      textJP(this, 420, 690, this.launch.sub, 14, COLORS.text).setOrigin(0.5, 0.5);
    } else if (this.mode === 'vsAi' && !this.editOnly) {
      this.settingsBtn = new NeonButton(this, 420, 676, { w: 380, h: 62, label: '戦闘の設定', sub: ' ', size: 22, accent: COLORS.cyan, onPress: () => this.openSettings() }).setName('battle-settings');
    }
    new NeonButton(this, 795, 676, {
      w: 220,
      h: 62,
      label: '召喚',
      sub: '新しい仲間',
      size: 22,
      accent: COLORS.yellow,
      onPress: () => this.scene.start('Gacha', { back: { scene: 'Select', data: { mode: this.mode, launch: this.launch ?? undefined, edit: this.editOnly || undefined } } }),
    });
    if (this.editOnly) {
      // 戦いには出ない：出陣の代わりに「決定」でメインメニューへ戻る（編成はその場で保存済み）
      new NeonButton(this, 1130, 676, { w: 260, h: 66, label: '決定', sub: 'メインメニューへ', size: 28, accent: COLORS.green, onPress: back }).setName('edit-done');
    } else {
      new NeonButton(this, 1130, 676, { w: 260, h: 66, label: '出陣', sub: 'いざ冒険へ', primary: true, size: 28, accent: COLORS.red, icon: menuIconKey('gate'), onPress: () => this.start() }).setName('sortie');
    }

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => !this.modal && (this.editOnly ? back() : this.start()));
    kb?.on('keydown-ESC', () => (this.modal ? this.closeModal() : back()));
    this.refresh();
    this.startTutorial();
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
            { text: '「強化（経験の書）」を押そう', target: 'hero-train' },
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
          onDone: finish('team', `${mage}が編成に入りました！\n戦闘に出るのは編成の3人。敵に合わせて入れ替えよう。\n（下の「連鎖の相性」で、並びの相性も見られます）`),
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
            { text: '「今 → 強化後」を見て、「強化する」を押そう', target: 'gear-enhance-go' },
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

  /** 所持キャラ（個体）を並べる：レアの高い順（SSR → SR → R）、同じキャラは星・レベルの高い順。召喚した強い仲間が1ページ目に来る */
  private buildPages() {
    const tier = (r: string) => (r === 'SSR' ? 0 : r === 'SR' ? 1 : 2);
    const order = [...TANK_LIST].sort((a, b) => tier(a.rarity) - tier(b.rarity)).map((d) => d.id);
    const rank = new Map(order.map((id, i) => [id, i]));
    const list = save.units.filter((u) => rank.has(u.tank)).sort((a, b) => rank.get(a.tank)! - rank.get(b.tank)! || b.stars - a.stars || b.xp - a.xp);
    this.pages = [];
    for (let k = 0; k < list.length; k += PER_PAGE) this.pages.push(list.slice(k, k + PER_PAGE));
    if (this.pages.length === 0) this.pages.push([]);
    this.page = Math.min(this.page, this.pages.length - 1);
  }

  private synergyBtn!: NeonButton;
  private updateSynergy() {
    if (!this.synergyBtn) return;
    const vs = this.mode !== 'practice';
    this.synergyBtn.setVisible(vs);
    if (!vs) return;
    const { stars } = teamSynergy(save.team.map((t) => t.tank));
    this.synergyBtn.label.setText(`連鎖の相性 ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`);
  }

  /** 連鎖の相性の札：撃つ人 → 通す味方 → 乗る効果（よい順） */
  private openSynergy() {
    audio.select();
    const team = save.team.map((t) => t.tank);
    const { stars, pairs } = teamSynergy(team);
    const m = this.openModal(`連鎖の相性 ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`);
    const { c, x, y } = m;
    c.add(textJP(this, x + 40, y + 64, '撃つ人の弾が味方の体を通ると、その味方の連鎖が乗ります（1発に2人まで・2人目で威力+25%）。まっすぐ飛ぶ銃は通しやすく、山なりの弓や魔法は少し難しく、剣はほとんど撃ちません。', 17, COLORS.dim, { wordWrap: { width: 1080, useAdvancedWrap: true }, lineSpacing: 3 }));
    const name = (id: TankId) => TANKS[id].name;
    pairs.slice(0, 6).forEach((p, i) => {
      const yy = y + 130 + i * 62;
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
    if (!pairs.length) c.add(textJP(this, x + 40, y + 140, 'この編成では連鎖がほとんど起きません（撃つわざを持つ仲間を入れましょう）', 20, COLORS.dim));
    else c.add(textJP(this, x + 40, y + 520, 'コツ：撃つ人を後ろに、SR・SSR の仲間をその前に並べると、弾の見た目や動きが変わったり、着弾で大技が起きたりします。', 17, COLORS.green, { wordWrap: { width: 1080, useAdvancedWrap: true } }));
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
  }

  private updateSettingsLabel() {
    if (!this.settingsBtn) return;
    const d = DIFFICULTIES.find((x) => x.id === this.difficulty)!.label;
    const f = FORMATIONS.find((x) => x.id === this.formation)!.label;
    const st = this.stageId === 'random' ? 'ランダム' : STAGES.find((s) => s.id === this.stageId)?.name ?? '';
    this.settingsBtn.sub?.setText(`${d}・敵${f}・${st}`);
  }

  // ---------- 編成の枠 ----------

  /** 3つの編成枠。タップで編集する枠を選び、選んでいる枠をもう一度タップすると詳細 */
  private drawSlots() {
    const c = this.slots;
    c.removeAll(true);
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
      zone.on('pointerdown', () => {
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
      c.add(textJP(this, x + 12, y + 8, i === 0 ? 'リーダー' : `仲間${i}`, 16, sel ? COLORS.cyan : COLORS.dim));
      const hero = sel ? menuHero(this, x + 70, y + h - 12, s.tank, 4.25) :
        unitImage(this, x + 70, y + h - 10, s.tank, 0, 3.65 * PORTRAIT_SCALE);
      c.add(hero);
      if (tank.epithet) c.add(textJP(this, x + 140, y + 6, tank.epithet, 13, COLORS.dim));
      c.add(textJP(this, x + 140, y + (tank.epithet ? 22 : 16), tank.name, 24, RARITY_COLOR[tank.rarity], { wordWrap: { width: w - 150, useAdvancedWrap: true } }));
      c.add(textJP(this, x + 140, y + 52, `Lv${unitLevel(unit)}`, 18, COLORS.text));
      c.add(starRow(this, x + 196, y + 52, unit.stars, 22));
      if (!active) c.add(textJP(this, x + w - 12, y + 10, '練習では出ない', 15, COLORS.dim).setOrigin(1, 0));
      // 手動／オート（キャラごと。周回はオート、ボスは手動など。戦闘中も下の一覧を押すと切り替えられる。DECISIONS 335）
      else {
        const auto = isAutoUnit(save, unit.uid);
        c.add(
          new NeonButton(this, x + w - 52, y + 24, {
            w: 92,
            h: 34,
            label: auto ? 'オート' : '手動',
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
        drawCard(bg, bx, by, bw, bh, rar ?? 'plain', { dim: !gi });
        c.add(bg);
        if (gi) {
          c.add(gearIcon(this, bx + 28, by + bh / 2, gi.id, 44));
          c.add(textPX(this, bx + bw - 5, by + 4, rar!, 12, RARITY_COLOR[rar!]).setOrigin(1, 0).setStroke('#1a0e06', 3));
          if (gearPlus(gi) > 0) c.add(textPX(this, bx + bw - 5, by + bh - 4, `+${gearPlus(gi)}`, 12, COLORS.yellow).setOrigin(1, 1).setStroke('#1a0e06', 3));
        } else {
          c.add(textJP(this, bx + bw / 2, by + bh / 2 - 8, GEAR_SLOT_LABEL[part], 15, COLORS.dim).setOrigin(0.5));
          c.add(textJP(this, bx + bw / 2, by + bh / 2 + 12, 'なし', 12, COLORS.dim).setOrigin(0.5));
        }
        // もっと強い装備が余っている時だけ、緑の上向き矢印が脈打つ（DECISIONS 478）
        if (betterFreeGear(save, i, part)) {
          const up = uiGearIcon(this, bx + 12, by + 12, 'up', 24) ?? textJP(this, bx + 12, by + 12, '▲', 18, COLORS.green).setOrigin(0.5).setStroke('#0e0814', 4);
          up.setName(`equip-up-${i}-${part}`);
          c.add(up);
          this.tweens.add({ targets: up, y: by + 7, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        }
        const z = this.add.zone(bx + bw / 2, by + bh / 2, bw, bh).setInteractive({ useHandCursor: true });
        z.on('pointerdown', () => {
          audio.resume();
          audio.select();
          this.slot = i;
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
      const g = this.add.graphics();
      drawCard(g, x, y, CARD.w, CARD.h, def.rarity, { selected: sel, pedestal: { x: x + 62, y: y + CARD.h - 10, w: 100 } });
      c.add(g);
      if (def.rarity === 'SSR' || u.stars >= 6) sparkles(this, c, x, y, CARD.w, CARD.h, 0xffe8a8, 2);
      const hero = unitImage(this, x + 62, y + CARD.h - 12, id, 0, (sel ? 3.85 : 3.4) * PORTRAIT_SCALE);
      c.add(hero);
      if (sel) this.tweens.add({ targets: hero, y: hero.y - 6, duration: 200, ease: 'Quad.out' });
      c.add(textPX(this, x + 17, y + 10, def.rarity, 13, col));
      if (def.limited) c.add(textJP(this, x + CARD.w - 10, y + 6, '限定', 15, COLORS.yellow).setOrigin(1, 0));
      if (def.epithet) c.add(textJP(this, x + 122, y + 16, def.epithet, 12, COLORS.dim));
      c.add(textJP(this, x + 122, y + 34, def.name, 20, COLORS.text, { wordWrap: { width: CARD.w - 128, useAdvancedWrap: true } }));
      c.add(starRow(this, x + 116, y + CARD.h - 60, u.stars, 18));
      c.add(textJP(this, x + 122, y + CARD.h - 32, `Lv${unitLevel(u)}`, 17, COLORS.dim));
      if (slotNo >= 0) c.add(textJP(this, x + CARD.w - 10, y + CARD.h - 32, slotNo === 0 ? 'リーダー' : `仲間${slotNo}`, 15, COLORS.cyan).setOrigin(1, 0));
      const zone = this.add.zone(x + CARD.w / 2, y + CARD.h / 2, CARD.w, CARD.h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        audio.resume();
        audio.select();
        this.openHero(u.uid);
      });
      zone.setName(`unit-${u.uid}`);
      // 職業の最初の個体には、職業名でも辿れる名前を付ける（テスト・互換）
      if (!list.slice(0, i).some((v) => v.tank === id) && !this.pages.slice(0, this.page).some((p) => p.some((v) => v.tank === id))) zone.setName(`tank-${id}`);
      c.add(zone);
    });
    const total = save.units.length;
    this.pageText.setText(`所持キャラ ${total}体（${this.page + 1}/${this.pages.length}）`);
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

  /** キャラの詳細の今のタブ（育てる・くわしく）。開き直しても同じタブ（DECISIONS 429） */
  private heroTab: 'grow' | 'info' = 'grow';

  /**
   * キャラの詳細（DECISIONS 429）：スマホで読めるよう、2つのタブに分ける。
   * 「育てる」＝レベル・スキル・覚醒の3つの札（今の値と押すボタンだけ）。「くわしく」＝説明・特性・わざ・赤星の進化。
   * どちらのタブでも左に絵と主な性能、下に「この枠に編成」。
   */
  private openHero(uid: string, tab: 'grow' | 'info' = this.heroTab) {
    const u = unitById(save, uid);
    if (!u) return;
    this.heroTab = tab;
    const id = u.tank;
    const tank = TANKS[id];
    const col = RARITY_COLOR[tank.rarity];
    const { c, x, y } = this.openModal(tank.epithet ? `${tank.epithet} ${tank.name}` : tank.name);
    const s = save.team[this.slot];
    const eff = applyLevel(effectiveTankDef(id, s.pilot ?? undefined, awakening(u), 0, slotGearMods(save, s)), unitLevel(u));
    // タブ（左上）
    (['grow', 'info'] as const).forEach((t, k) => {
      const b = new NeonButton(this, x + 110 + k * 170, y + 44, {
        w: 160,
        h: 52,
        label: t === 'grow' ? '育てる' : 'くわしく',
        size: 22,
        accent: t === tab ? COLORS.yellow : COLORS.dim,
        onPress: () => t !== tab && this.openHero(uid, t),
      }).setName(`hero-tab-${t}`);
      b.setSelected(t === tab);
      if (t !== tab) b.label.setColor('#a090b0');
      c.add(b);
    });
    // 左：絵・星・主な性能
    const lx = x + 40;
    const pg = this.add.graphics();
    const art = hasPortrait(id);
    drawCard(pg, lx - 10, y + 84, 340, 250, tank.rarity, art ? {} : { pedestal: { x: lx + 160, y: y + 316, w: 180 } });
    c.add(pg);
    if (art) {
      portraitInBox(this, c, id, lx - 7, y + 87, 334, 244, { focusY: 0.04, zoom: 1.12, onTap: () => showPortraitFull(this, id) }).setName('hero-portrait');
      c.add(menuHero(this, lx + 275, y + 326, id, 3.45, true));
    } else c.add(menuHero(this, lx + 160, y + 316, id, 6, true));
    if (tank.rarity === 'SSR') sparkles(this, c, lx - 10, y + 84, 340, 250);
    c.add(textPX(this, lx + 4, y + 94, tank.rarity, 18, col).setStroke('#1a0e06', 4));
    c.add(textJP(this, lx + 322, y + 92, tank.role, 20, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 4));
    c.add(starRow(this, lx + 4, y + 295, u.stars, 24));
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
      const sy = y + 348 + Math.floor(k / 2) * 40;
      const bi = optIcon(this, sx + 12, sy + 13, BIG_ICON[k], 24);
      if (bi) c.add(bi);
      c.add(textJP(this, sx + (bi ? 28 : 0), sy + 2, label, bi ? 18 : 21, COLORS.dim));
      c.add(textJP(this, sx + 158, sy - 2, val, 24, up ? COLORS.green : COLORS.text).setOrigin(1, 0));
    });
    if (tab === 'grow') c.add(textJP(this, lx, y + 432, 'レベル・覚醒・装備を足した値', 17, COLORS.dim));
    // 編成（左下）
    const here = s.unit === uid;
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const pick = new NeonButton(this, lx + 160, y + 596, {
      w: 330,
      h: 72,
      label: here ? `${slotName}に編成中` : `${slotName}に編成`,
      size: 24,
      accent: COLORS.cyan,
      onPress: () => {
        if (here) return;
        // ほかの枠に入っている個体なら、その枠と入れ替える
        const other = inTeam(save, uid);
        const prev = save.team[this.slot];
        if (other >= 0) save.team[other] = { ...save.team[other], unit: prev.unit, tank: prev.tank };
        save.team[this.slot] = { ...prev, unit: uid, tank: id };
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
      size: 24,
      accent: COLORS.green,
      onPress: () => this.openTrain(uid),
    }).setName('hero-train');
    c.add(tr);
    // ② スキル（＋でポイントを使う。名前を押すと説明）
    const left = skillPointsLeft(u);
    const sy0 = y + 208;
    const rows = tank.weapons.length;
    card(sy0, 66 + rows * 72);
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
    tank.weapons.forEach((wid, k) => {
      const w = WEAPONS[wid];
      const ry = sy0 + 58 + k * 72;
      const sl = skillLevelOf(u, wid);
      const bg = this.add.graphics();
      drawCard(bg, rx + 12, ry, W - 24, 64, wid === sig ? 'SSR' : 'plain');
      c.add(bg);
      const name = textJP(this, rx + 28, ry + 32, `${wid === sig ? '★' : ''}${evoName(weaponLabel(tank, wid, w.name), tiers[wid])}`, 24, wid === sig ? COLORS.yellow : COLORS.text).setOrigin(0, 0.5);
      if (name.width > 400) name.setScale(400 / name.width);
      c.add(name);
      // スキルLv：■を並べて一目で（数字も添える）
      const pipX = rx + 450;
      const pg = this.add.graphics();
      for (let i = 0; i < PROGRESSION.skillMax; i++) {
        pg.fillStyle(i < sl ? COLORS.green : 0x3a3048, 1);
        pg.fillRoundedRect(pipX + i * 22, ry + 22, 18, 20, 3);
      }
      c.add(pg);
      c.add(textJP(this, pipX + PROGRESSION.skillMax * 22 + 6, ry + 32, `Lv${sl}`, 22, sl > 1 ? COLORS.green : COLORS.dim).setOrigin(0, 0.5));
      const rz = this.add.zone(rx + 12 + (W - 140) / 2, ry + 32, W - 140, 64).setInteractive({ useHandCursor: true }).setName(`skill-info-${k}`);
      rz.on('pointerdown', () => this.openSkillDetail(u, wid, firepower));
      c.add(rz);
      const btn = new NeonButton(this, rx + W - 70, ry + 32, {
        w: 96,
        h: 56,
        label: '＋',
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
    // ③ 覚醒（星が増える）
    const ay = sy0 + 66 + rows * 72 + 12;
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
      const plan = fusionPlan(save, u);
      const need = fusionCost(u);
      const stone = !plan && canAwakenWithStone(save, u);
      const ready = !!plan || stone;
      if (ah >= 100) c.add(textJP(this, rx + 20, ay + 74, ready ? (stone ? '覚醒石で覚醒できる' : '素材がそろっている') : `素材：${matLabel(u)} ${need}体`, 18, ready ? COLORS.yellow : COLORS.red));
    }
    const fz = new NeonButton(this, rx + W - 140, ay + ah / 2, {
      w: 250,
      h: Math.min(72, ah - 16),
      label: maxed ? '覚醒は最大' : '覚醒',
      size: 24,
      accent: COLORS.yellow,
      onPress: () => this.openFusion(uid),
    }).setName('hero-fuse');
    fz.setEnabled(!maxed);
    c.add(fz);
  }

  /** 「くわしく」タブ：全部の性能・説明・特性・固有スキル・連鎖・赤星の進化（押すと大きく読める） */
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
    // 右：特性・固有スキル・連鎖
    const rx = x + 790;
    const RW = 370;
    c.add(sectionTitle(this, rx, y + 84, `特性【${tank.trait.name}】`, RW));
    const tt = textJP(this, rx, y + 124, tank.trait.text, 19, COLORS.text, { wordWrap: { width: RW, useAdvancedWrap: true }, lineSpacing: 5 });
    c.add(tt);
    const sw = WEAPONS[sig];
    let ry = Math.max(y + 250, tt.y + tt.height + 14);
    c.add(sectionTitle(this, rx, ry, `固有スキル【${evoName(weaponLabel(tank, sig, sw.name), tiers[sig])}】`, RW));
    const st = textJP(this, rx, ry + 40, sw.description, 19, COLORS.text, { wordWrap: { width: RW, useAdvancedWrap: true }, lineSpacing: 5 });
    c.add(st);
    ry = st.y + st.height + 14;
    const lk = linkFor(tank.id, tank.base);
    if (lk) {
      const row = linkIconRow(this, rx, ry, lk, 42);
      c.add(row);
      c.add(textJP(this, rx + row.width + 8, ry + 10, `連鎖【${lk.name}】`, 19, 0x7affc8));
      const lt = textJP(this, rx, ry + 50, linkNoteText(lk), 17, COLORS.dim, { wordWrap: { width: RW, useAdvancedWrap: true }, lineSpacing: 3 });
      c.add(lt);
      ry = lt.y + lt.height;
    }
    c.add(textJP(this, rx + RW, y + 640, '押すと大きく読める', 16, COLORS.dim).setOrigin(1, 1));
    zoomArea(this, c, rx - 6, y + 116, RW + 12, Math.min(y + 620, ry) - (y + 116), () => ({
      title: `${tank.name}の特性とわざ`,
      body: [`特性【${tank.trait.name}】`, tank.trait.text, '', `固有スキル【${evoName(weaponLabel(tank, sig, sw.name), tiers[sig])}】`, sw.description, ...(lk ? ['', `連鎖【${lk.name}】`, linkText(lk)] : [])].join('\n'),
    }), 'zoom-hero-trait');
  }

  /** 英雄の強化：経験の書（小・中・大）を使って経験値を入れる。最大レベルで止まり、余る分は使わない */
  private openTrain(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const tank = TANKS[u.tank];
    const { c, x, y } = this.openModal(`${tank.name}の強化`);
    const g = this.add.graphics();
    drawCard(g, x + 40, y + 70, 360, 520, tank.rarity, { pedestal: { x: x + 220, y: y + 400, w: 200 } });
    c.add(g);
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
    c.add(sectionTitle(this, bx, y + 70, '経験の書を使う（書は戦闘で手に入る）', 700));
    BOOKS.forEach((bid, k) => {
      const m = MATERIALS[bid];
      const have = materialCount(save, bid);
      const by = y + 112 + k * 132;
      const bg = this.add.graphics();
      drawCard(bg, bx, by, 700, 118, bid === 'book_l' ? 'SSR' : bid === 'book_m' ? 'SR' : 'plain');
      c.add(bg);
      c.add(materialIcon(this, bx + 56, by + 59, bid, 72));
      c.add(textJP(this, bx + 110, by + 18, m.name, 24, m.color));
      c.add(textJP(this, bx + 110, by + 56, `経験値 +${m.xp}`, 21, COLORS.text));
      c.add(textJP(this, bx + 250, by + 56, `所持 ${have}冊`, 21, have > 0 ? COLORS.yellow : COLORS.dim).setName(`book-have-${bid}`));
      const use = (n: number) => {
        const r = useBooks(save, u, bid, n);
        if (r.used <= 0) return;
        persist();
        audio.select();
        this.openTrain(uid);
        const msg = r.to > r.from ? `Lv UP!  ${r.from} → ${r.to}` : `経験値 +${r.xp}`;
        const pop = textJP(this, x + 220, y + 300, msg, 30, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 8).setDepth(400);
        this.tweens.add({ targets: pop, y: y + 240, alpha: 0, delay: 500, duration: 900, onComplete: () => pop.destroy() });
      };
      const ok = canUseBook(save, u, bid);
      const one = new NeonButton(this, bx + 460, by + 59, { w: 130, h: 60, label: '1冊', size: 22, accent: COLORS.green, onPress: () => use(1) }).setName(`book-use-${bid}`);
      one.setEnabled(ok);
      c.add(one);
      const many = Math.min(have, booksToCap(u, bid));
      const all = new NeonButton(this, bx + 610, by + 59, { w: 150, h: 64, label: 'まとめて', sub: ok ? `${many}冊` : ' ', subSize: 17, size: 21, accent: COLORS.yellow, onPress: () => use(many) }).setName(`book-all-${bid}`);
      all.setEnabled(ok && many > 1);
      c.add(all);
    });
    // おまかせ：安い書から順に、上限のレベルまで入れる（余る分は使わない。DECISIONS 429）
    const auto = new NeonButton(this, bx + 350, y + 548, {
      w: 420,
      h: 64,
      label: 'おまかせで上げる',
      sub: xpToCap(u) > 0 ? '安い書から順に、上限のレベルまで' : '最大レベル',
      subSize: 17,
      size: 24,
      accent: COLORS.green,
      fill: 0x1e4a2a,
      onPress: () => {
        const from = unitLevel(u);
        let used = 0;
        for (const bid of BOOKS) {
          const n = Math.min(materialCount(save, bid), booksToCap(u, bid));
          if (n > 0 && canUseBook(save, u, bid)) used += useBooks(save, u, bid, n).used;
        }
        if (used <= 0) return;
        persist();
        audio.select();
        this.openTrain(uid);
        const to = unitLevel(u);
        const pop = textJP(this, x + 220, y + 300, to > from ? `Lv UP!  ${from} → ${to}` : `書を ${used}冊 使った`, 30, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 8).setDepth(400);
        this.tweens.add({ targets: pop, y: y + 240, alpha: 0, delay: 500, duration: 900, onComplete: () => pop.destroy() });
      },
    }).setName('train-auto');
    auto.setEnabled(BOOKS.some((bid) => canUseBook(save, u, bid)));
    c.add(auto);
    c.add(new NeonButton(this, 640, y + 630, { w: 260, h: 56, label: 'もどる', size: 22, accent: COLORS.cyan, onPress: () => this.openHero(uid) }).setName('train-back'));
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
    const turnCd = cooldownTurns(w, DEFAULT_DELAYS);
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
    const desc = textJP(this, x + 34, 52, (statSkillText(tank.statSkill, wid) ? `${statSkillText(tank.statSkill, wid)}\n` : '') + (tier ? `${w.description}\n【${EVO_MARK[tier]}】${evolutionText(wid, tier)}` : w.description), 24, COLORS.text, { wordWrap: { width: W - 68, useAdvancedWrap: true }, lineSpacing: 6 });
    const starMult = redStarSkillMult(u.stars);
    const now = skillStats(w, { firepower, lv, turnCd, starMult, defense: tank.defense });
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
      line(skillStats(w, { firepower, lv: lv + 1, turnCd, starMult, defense: tank.defense }).join('　'), COLORS.green);
    }
    head('', COLORS.dim);
    const H = yy + 10;
    const y0 = 360 - H / 2;
    for (const p of parts) (p as Phaser.GameObjects.Text).y += y0 + 24;
    const g = this.add.graphics();
    drawFrame(g, x, y0, W, H + 20, 0.98, 0x241c34);
    const hint = textJP(this, 640, y0 + H + 4, 'タップで閉じる', 15, COLORS.dim).setOrigin(0.5, 1);
    layer.add([dim, block, g, ...parts, hint]);
    m.c.add(layer);
  }

  /** 覚醒：同じキャラを1体素材にして星を1つ増やす（DECISIONS 248） */
  private openFusion(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const tank = TANKS[u.tank];
    const { c, x, y } = this.openModal(`${tank.name}の覚醒`);
    const need = fusionCost(u);
    // 素材：同名がいなければ、下の星の同名から自動で作る（DECISIONS 253）
    const plan = fusionPlan(save, u);
    const use = plan ? plan.consumed : [];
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
    c.add(sectionTitle(this, rx, y + 70, `素材：${matLabel(u)} ${need}体（編成中は使わない）`, 760));
    use.forEach((m, i) => {
      const mx = rx + (i % 4) * 190;
      const my = y + 120 + Math.floor(i / 4) * 150;
      const mg = this.add.graphics();
      drawCard(mg, mx, my, 176, 136, TANKS[m.tank].rarity, { pedestal: { x: mx + 50, y: my + 128, w: 80 } });
      c.add(mg);
      c.add(unitImage(this, mx + 50, my + 128, m.tank, 0, 2.2 * PORTRAIT_SCALE));
      c.add(starRow(this, mx + 8, my + 10, m.stars, 18));
      c.add(textJP(this, mx + 92, my + 30, TANKS[m.tank].name, 18, COLORS.text, { wordWrap: { width: 80, useAdvancedWrap: true } }));
      c.add(textJP(this, mx + 92, my + 76, `Lv${unitLevel(m)}`, 19, COLORS.dim));
      if (skillPointsSpent(m) > 0) c.add(textJP(this, mx + 8, my + 104, 'スキル振り済み', 16, COLORS.red).setStroke('#0e0814', 4));
    });
    // 足りない分は空の枠
    for (let i = use.length; i < (plan ? 0 : need); i++) {
      const mx = rx + (i % 4) * 190;
      const my = y + 120 + Math.floor(i / 4) * 150;
      const mg = this.add.graphics();
      drawCard(mg, mx, my, 176, 136, 'plain', { dim: true });
      c.add(mg);
      c.add(textJP(this, mx + 88, my + 68, '？', 44, COLORS.dim).setOrigin(0.5));
    }
    // 同名が足りないとき、SSR は覚醒石を同名1体の代わりに使える（DECISIONS 419）
    const byStone = !plan && canAwakenWithStone(save, u);
    if (byStone) {
      c.add(orbIcon(this, rx + 40, y + 446, 'awaken_stone', 48));
      c.add(textJP(this, rx + 76, y + 430, `覚醒石を1つ使って覚醒できます（持っている数 ${save.orb?.awaken ?? 0}）`, 21, COLORS.yellow));
    } else if (!plan) c.add(textJP(this, rx + 10, y + 440, `${matLabel(u)}があと ${need} 体足りない（ガチャで増やす）`, 21, COLORS.red));
    else {
      if (plan.crafted.length) {
        const made = plan.crafted.map((k) => `★${k.to}`);
        c.add(textJP(this, rx + 10, y + 400, `${made.join('・')}の素材を自動で作って使います（${use.length}体を使う）`, 19, COLORS.yellow));
      }
      c.add(textJP(this, rx + 10, y + 440, '素材にしたキャラはいなくなります（レベル・スキルは引き継がない）', 19, COLORS.dim));
    }
    const go = new NeonButton(this, rx + 380, y + 560, {
      w: 340,
      h: 76,
      label: byStone ? '覚醒石で覚醒する' : '覚醒する',
      size: 26,
      accent: COLORS.yellow,
      fill: 0x5a4018,
      onPress: () => {
        if (!(byStone ? awakenWithStone(save, uid) : fuse(save, uid))) return;
        persist();
        audio.select();
        this.buildPages();
        this.refresh();
        this.openHero(uid);
        const ok = this.add.container(640, 300).setDepth(300);
        const rg = this.add.graphics();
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
  /** 「最強」を押したあとに1度だけ出す一言 */
  private gearBestNote: string | null = null;

  private openEquip(part: GearSlot = this.gearPart) {
    if (part !== this.gearPart) {
      this.gearPart = part;
      this.gearPage = 0;
      this.gearFocus = null;
      this.gearFilter = null;
    }
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const { c, x, y } = this.openModal(`${slotName}の装備`);
    const slot = save.team[this.slot];
    const order = new Map(PILOT_LIST.map((p, i) => [p.id, i]));
    const has = (g: GearItem, k: GearKey) => GEAR_MAIN[g.id].key === k || g.opts.some((o) => o.k === k) || baseBonus(g)?.k === k;
    const partAll = save.gear.filter((g) => gearSlot(g) === part);
    // 絞り込みの候補：この部位の持ち物に付いている効果（主効果・オプション）
    const keys = (Object.keys(GEAR_KEY) as GearKey[]).filter((k) => partAll.some((g) => has(g, k)));
    if (this.gearFilter && !keys.includes(this.gearFilter)) this.gearFilter = null;
    const list = partAll.filter((g) => !this.gearFilter || has(g, this.gearFilter)).sort((a, b) =>
      this.gearSort === 'grade' ? gearScore(b) - gearScore(a) || order.get(a.id)! - order.get(b.id)! : order.get(a.id)! - order.get(b.id)! || gearScore(b) - gearScore(a),
    );
    // 一覧は 3列×3段（右の「比べる」欄を広くするため。DECISIONS 478）
    const PER = 9;
    const pages = Math.max(1, Math.ceil(list.length / PER));
    this.gearPage = Math.min(this.gearPage, pages - 1);
    // 比べる相手：今この枠のこの部位に付けている装備
    const worn = gearById(save, slotEquip(slot, part));
    const fg = gearById(save, this.gearFocus);
    if (!fg || gearSlot(fg) !== part) this.gearFocus = slotEquip(slot, part) ?? list[0]?.uid ?? null;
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
      drawBar(sg, bx, by, w, h, strengthFrac(g, save.gear), RARITY_COLOR[gearRarity(g)]);
      if (mark && mark.uid !== g.uid) {
        // 今付けている物の強さの位置に白い印
        const mx = bx + 2 + strengthFrac(mark, save.gear) * (w - 4);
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
      this.gearPage = (this.gearPage + d + pages) % pages;
      this.openEquip();
    };
    c.add(new NeonButton(this, x + 444, y + 92, { w: 48, h: 46, label: '◀', size: 18, accent: COLORS.dim, onPress: () => turn(-1) }).setName('gear-prev'));
    c.add(textJP(this, x + 500, y + 92, `${this.gearPage + 1}/${pages}`, 19, COLORS.text).setOrigin(0.5));
    c.add(new NeonButton(this, x + 554, y + 92, { w: 48, h: 46, label: '▶', size: 18, accent: COLORS.dim, onPress: () => turn(1) }).setName('gear-next'));
    // 「最強」（DECISIONS 430）：だれも付けていない装備から、部位ごとに一番強い物を付ける。
    // 替わる物がある時だけ金色で光らせる。そろっている時は暗く（DECISIONS 478）
    const canBest = bestWouldChange(save, this.slot);
    const best = new NeonButton(this, x + 122, y + 606, {
      w: 184,
      h: 56,
      label: '最強',
      sub: canBest ? '強いのに替える' : 'そろっている',
      subSize: 14,
      icon: UI_GEAR_SHEET_KEY,
      iconFrame: UI_GEAR.up,
      size: 22,
      accent: canBest ? COLORS.yellow : COLORS.dim,
      fill: canBest ? 0x4a3a10 : undefined,
      onPress: () => {
        const n = equipBest(save, this.slot);
        this.gearBestNote = n > 0 ? `最強の装備にした（${n}か所）` : 'もう一番強い装備を付けている';
        if (n > 0) {
          persist();
          this.refresh();
        }
        this.gearFocus = slotEquip(save.team[this.slot], part) ?? this.gearFocus;
        this.openEquip();
      },
    }).setName('gear-best');
    c.add(best);
    if (canBest) this.tweens.add({ targets: best, scaleX: 1.05, scaleY: 1.05, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    if (this.gearBestNote) {
      c.add(textJP(this, x + 230, y + 598, this.gearBestNote, 18, COLORS.green).setOrigin(0, 0.5).setStroke('#0e0814', 4).setName('gear-best-note'));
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
    list.slice(this.gearPage * PER, this.gearPage * PER + PER).forEach((gi, i) => {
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
      const t = trendArrows(gi, worn);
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
      const zone = this.add.zone(cx + cw / 2, cy + ch / 2, cw, ch).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        audio.select();
        this.gearFocus = gi.uid;
        this.openEquip();
      });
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
    // 上の2つの箱：左＝今付けている物、右＝選んだ物
    const box = (bx: number, g: GearItem | undefined, tag: string, tagColor: number, sel: boolean) => {
      const bg = this.add.graphics();
      drawCard(bg, bx, y + 80, 236, 122, g ? gearRarity(g) : 'plain', { dim: !g, selected: sel });
      c.add(bg);
      c.add(textJP(this, bx + 10, y + 86, tag, 15, tagColor).setStroke('#0e0814', 4));
      if (!g) {
        c.add(textJP(this, bx + 118, y + 146, 'なし', 22, COLORS.dim).setOrigin(0.5));
        return;
      }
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
    if (same) {
      box(rx + 14, f, '装備中', COLORS.cyan, true);
      c.add(textJP(this, rx + 270, y + 120, '装備中', 26, COLORS.cyan).setName('gear-compare'));
      c.add(textJP(this, rx + 270, y + 160, 'ほかの札を押すと\n比べられる', 17, COLORS.dim));
    } else {
      box(rx + 14, worn, '装備中', COLORS.cyan, false);
      box(rx + 330, f, 'えらんだ物', COLORS.yellow, true);
      // 真ん中の大きな矢印：強くなるなら緑の上向き、弱くなるなら赤の下向き
      const t = worn ? trendArrows(f, worn) : 1;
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
    const rh = Math.max(20, Math.min(34, Math.floor(AREA / Math.max(1, shown.length))));
    const BX = rx + 186;
    const BW = 236;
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
      const lab = textJP(this, rx + 50, cy0, effectLabel(r.k), 15, off ? COLORS.dim : GEAR_KEY[r.k].cls ? COLORS.yellow : COLORS.text).setOrigin(0, 0.5);
      if (lab.width > BX - rx - 58) lab.setScale((BX - rx - 58) / lab.width);
      c.add(lab);
      const valColor = off ? COLORS.dim : tr > 0 ? COLORS.green : tr < 0 ? COLORS.red : COLORS.text;
      if (r.unique) {
        c.add(textJP(this, rx + RW - 14, cy0, r.next > 0 ? (off ? '固有・無効' : '固有') : '−', 17, r.next > 0 ? (off ? COLORS.dim : COLORS.yellow) : COLORS.red).setOrigin(1, 0.5).setName(`gear-row-${r.k}`));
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
      if (tr !== 0) c.add(arrow(BX + BW + 16, cy0, tr > 0, Math.min(22, rh - 4)));
      c.add(textJP(this, rx + RW - 14, cy0, r.next ? effectAmount(r.k, r.next) : '−', 18, r.next ? valColor : COLORS.red).setOrigin(1, 0.5).setStroke('#0e0814', 4).setName(`gear-row-${r.k}`));
    });
    if (rows.length > shown.length) c.add(textJP(this, rx + RW - 14, top0 + AREA - 4, `ほか${rows.length - shown.length}つ（押すと読める）`, 14, COLORS.dim).setOrigin(1, 1));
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
      label: cost ? '強化' : '最大',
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
    c.add(new NeonButton(this, rx + 236, y + 548, { w: 100, h: 64, label: '錬成', size: 19, accent: 0x7fe0a0, onPress: () => this.openReforge(f.uid) }).setName('gear-reforge'));
    const usedBy = equippedBy(save, f.uid);
    const here = slotEquip(slot, part) === f.uid;
    const eqBtn = new NeonButton(this, rx + 430, y + 548, {
      w: 270,
      h: 64,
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
      label: `売る +${sellPrice(f)}金`,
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
        label: f.lock ? 'ロック中' : 'ロック',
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
   * 装備の画面の「キャラの能力メーター」（DECISIONS 478）：この枠のキャラの HP・攻撃力・防御力・素早さを横のバーで。
   * nextUid があれば、その装備を付けたときの値と比べ、伸びた分は緑、減った分は赤で重ねる。
   */
  private drawGearHeroMeters(c: Phaser.GameObjects.Container, rx: number, top: number, slot: TeamSlot, part: GearSlot, nextUid: string | null) {
    const u = unitOfSlot(save, slot);
    if (!u) return;
    const id = u.tank;
    const stat = (s: TeamSlot) => {
      const eff = applyLevel(effectiveTankDef(id, s.pilot ?? undefined, awakening(u), 0, slotGearMods(save, s)), unitLevel(u));
      return [eff.maxHp, atkValue(eff.firepower), eff.defense ?? 0, speedOf(eff)];
    };
    const now = stat(slot);
    const next = nextUid ? stat(previewSlot(save, slot, part, nextUid)) : now;
    const g0 = this.add.graphics();
    g0.fillStyle(0x0e0814, 0.45).fillRoundedRect(rx + 10, top, 560, 92, 8);
    c.add(g0);
    const face = unitImage(this, rx + 48, top + 84, id, 0, 2 * PORTRAIT_SCALE);
    if (face.displayHeight > 78) face.setScale(face.scaleX * (78 / face.displayHeight));
    c.add(face);
    const KEYS: GearKey[] = ['hp', 'atk', 'def', 'spd'];
    const NAMES = ['HP', '攻撃', '防御', '素早さ'];
    KEYS.forEach((k, i) => {
      const cx = rx + 96 + (i % 2) * 238;
      const cy = top + 24 + Math.floor(i / 2) * 44;
      const ic = optIcon(this, cx + 12, cy, k, 24);
      if (ic) c.add(ic);
      else c.add(textJP(this, cx, cy, NAMES[i], 14, COLORS.dim).setOrigin(0, 0.5));
      const a = now[i];
      const b = next[i];
      const scale = Math.max(1, a, b) * 1.15;
      const bx = cx + 30;
      const bw = 104;
      const bg = this.add.graphics();
      drawBar(bg, bx, cy - 7, bw, 14, 0, COLORS.text);
      const iw = bw - 4;
      bg.fillStyle(0xd8c8a0, 0.95).fillRect(bx + 2, cy - 5, (iw * Math.min(a, b)) / scale, 10);
      if (b > a) bg.fillStyle(COLORS.green, 1).fillRect(bx + 2 + (iw * a) / scale, cy - 5, (iw * (b - a)) / scale, 10);
      else if (a > b) bg.fillStyle(COLORS.red, 0.6).fillRect(bx + 2 + (iw * b) / scale, cy - 5, (iw * (a - b)) / scale, 10);
      c.add(bg);
      const d = b - a;
      const vt = textJP(this, bx + bw + 6, cy, `${b}`, 17, d > 0 ? COLORS.green : d < 0 ? COLORS.red : COLORS.text).setOrigin(0, 0.5).setStroke('#0e0814', 4).setName(`gear-hero-${k}`);
      c.add(vt);
      if (d !== 0) c.add(textJP(this, bx + bw + 12 + vt.width, cy, `${d > 0 ? '+' : ''}${Math.round(d * 10) / 10}`, 14, d > 0 ? COLORS.green : COLORS.red).setOrigin(0, 0.5).setStroke('#0e0814', 3));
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

  private openGearEnhance(gearUid: string) {
    const f = save.gear.find((g) => g.uid === gearUid);
    if (!f) return;
    (this.children.getByName('gear-enhance-panel') as Phaser.GameObjects.Container | null)?.destroy(true);
    const root = this.add.container(0, 0).setDepth(500).setName('gear-enhance-panel');
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.72).fillRect(-640, -360, 2560, 1440);
    root.add([dim, this.add.zone(640, 360, 2560, 1440).setInteractive()]);
    const PW = 700;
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
    root.add(gearIcon(this, px + 70, py + 70, f.id, 84, gearRarity(f)));
    const title = textJP(this, px + 130, py + 30, `${pl.name}を強化`, 26, COLORS.yellow);
    if (title.width > PW - 160) title.setScale((PW - 160) / title.width);
    root.add(title);
    root.add(textPX(this, px + 130, py + 70, cost ? `+${plus}  →  +${plus + 1}` : `+${plus}（最大）`, 34, cost ? COLORS.green : COLORS.yellow).setName('enh-plus'));
    // 効果ごとの 今 → 強化後
    type Line = { k: GearKey; now: number; next: number | null };
    const lines: Line[] = [];
    const bNow = baseBonus(f, plus);
    if (bNow) lines.push({ k: bNow.k, now: bNow.v, next: cost ? baseBonus(f, plus + 1)!.v : null });
    if (!pl.legend) lines.push({ k: GEAR_MAIN[f.id].key, now: mainValue(f, plus), next: cost ? mainValue(f, plus + 1) : null });
    for (const o of f.opts) lines.push({ k: o.k, now: optValue(o, gearLv(f), plus), next: cost ? optValue(o, gearLv(f), plus + 1) : null });
    let ly = py + 132;
    root.add(textJP(this, px + 40, ly, '効果', 18, COLORS.dim));
    root.add(textJP(this, px + 470, ly, '今', 18, COLORS.dim).setOrigin(1, 0));
    if (cost) root.add(textJP(this, px + 650, ly, '強化後', 18, COLORS.dim).setOrigin(1, 0));
    ly += 30;
    for (const l of lines) {
      const lg = this.add.graphics();
      lg.lineStyle(1, 0x5a4a70, 0.6).lineBetween(px + 30, ly + 38, px + PW - 30, ly + 38);
      root.add(lg);
      const im = optIcon(this, px + 52, ly + 19, l.k, 28);
      if (im) root.add(im);
      const lab = textJP(this, px + 76, ly + 19, effectLabel(l.k), 21, COLORS.text).setOrigin(0, 0.5);
      if (lab.width > 290) lab.setScale(290 / lab.width);
      root.add(lab);
      root.add(textJP(this, px + 470, ly + 19, effectAmount(l.k, l.now), 23, COLORS.text).setOrigin(1, 0.5));
      if (l.next !== null) {
        root.add(textJP(this, px + 500, ly + 19, '→', 21, COLORS.dim).setOrigin(0, 0.5));
        root.add(textJP(this, px + 650, ly + 19, effectAmount(l.k, l.next), 23, COLORS.green).setOrigin(1, 0.5));
      }
      ly += 42;
    }
    if (pl.legend) {
      root.add(textJP(this, px + 40, ly + 4, '固有効果は強化しても変わらない', 18, COLORS.dim));
      ly += 32;
    }
    // 要るもの：持っている数 / 要る数（足りなければ赤）
    const my = py + PH - 170;
    if (cost) {
      root.add(textJP(this, px + 40, my, '使うもの（持っている数 / 要る数）', 18, COLORS.dim));
      const need: [string, number, number][] = [
        ['stone', cost.stone, materialCount(save, 'stone')],
        ...(cost.gem > 0 ? [['gem', cost.gem, materialCount(save, 'gem')] as [string, number, number]] : []),
      ];
      let ix = px + 60;
      need.forEach(([mid, n, have]) => {
        root.add(materialIcon(this, ix, my + 50, mid as 'stone' | 'gem', 40));
        const t = textJP(this, ix + 28, my + 50, `${MATERIALS[mid as 'stone'].name} ${have}/${n}`, 22, have >= n ? COLORS.text : COLORS.red).setOrigin(0, 0.5);
        root.add(t);
        ix += t.width + 80;
      });
      root.add(textJP(this, ix, my + 50, `金貨 ${save.coins}/${cost.coins}`, 22, save.coins >= cost.coins ? COLORS.yellow : COLORS.red).setOrigin(0, 0.5));
    } else root.add(textJP(this, 640, my + 40, `+${GEAR_ENHANCE.max} まで強化した`, 24, COLORS.yellow).setOrigin(0.5));
    const go = new NeonButton(this, px + PW - 200, py + PH - 52, {
      w: 300,
      h: 68,
      label: '強化する',
      icon: menuIconKey('forge'),
      size: 26,
      accent: COLORS.green,
      fill: 0x1e4a2a,
      onPress: () => {
        const np = enhanceGear(save, f.uid);
        if (np === null) return;
        persist();
        audio.select();
        this.refresh();
        this.openEquip();
        this.openGearEnhance(f.uid);
        const pop = textPX(this, 640, py + 90, `+${np}`, 52, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 8).setDepth(600);
        this.tweens.add({ targets: pop, y: py + 40, alpha: 0, duration: 900, ease: 'Cubic.out', onComplete: () => pop.destroy() });
      },
    }).setName('gear-enhance-go');
    go.setEnabled(canEnhanceGear(save, f.uid));
    root.add(go);
    root.add(new NeonButton(this, px + 150, py + PH - 52, { w: 220, h: 60, label: '閉じる', size: 22, accent: COLORS.magenta, onPress: close }).setName('gear-enhance-close'));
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
      this.openEquip();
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
      const b = new NeonButton(this, 490 + i * 300, py + 236, { w: 280, h: 60, label, sub: `錬成石 ${cost}つ`, size: 20, accent: 0x7fe0a0, onPress: () => doIt(mode) }).setName(`reforge-${mode}`);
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

  private start() {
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
    this.scene.start('Battle', { config });
  }
  private vsShowing = false;
}
