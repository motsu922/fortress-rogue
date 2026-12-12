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
import type { Rarity, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { DEFAULT_DELAYS } from '../data/delays';
import { atkValue, skillStats } from './skillInfo';
import { RED_STAR_SKILL, applyLevel, redStarSkillMult } from '../core/battle';
import { EVO_MARK, evoName, signatureOf, evolutionPlan, evolutionText, evolvedTiers, evolveWeapon, evolvedWeapons } from '../data/evolutions';
import { STAR_MAX, TEAM_SIZE, equipGear, equippedBy, gearById, slotEquip, materialCount, inTeam, isAutoUnit, sellGear, setAutoUnit, slotGearMods, starLabel, unitById, unitOfSlot } from '../meta/collection';
import { baseBonus, baseText, uniqueInactive, effectAmount, effectLabel, gearBonuses, gearLv, gearPower, gearSlot, enhanceCost, enhanceRefund, gearPlus, gearRarity, gearScore, mainShort, mainText, mainValue, optValue, plusLabel, sellPrice } from '../meta/gear';
import type { GearItem } from '../meta/gear';
import { GEAR_MAIN } from '../data/gear';
import type { GearKey } from '../data/gear';
import { GEAR_ENHANCE, BOOKS, MATERIALS } from '../data/materials';
import { booksToCap, canEnhanceGear, canUseBook, enhanceGear, useBooks, xpToCap } from '../meta/enhance';
import { materialIcon, orbIcon } from './materialIcon';
import { awakenWithStone, canAwakenWithStone, rerollCost, rerollGear } from '../meta/orb';
import type { HeroUnit } from '../meta/collection';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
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
    services.bg?.setTheme('skyRuins');
    menuBg(this, 'guild');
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
      this.page = (this.page + d + this.pages.length) % this.pages.length;
      audio.select();
      this.drawGrid();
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
      new NeonButton(this, 1130, 676, { w: 260, h: 66, label: '出陣', sub: 'いざ冒険へ', size: 28, accent: COLORS.red, icon: menuIconKey('gate'), onPress: () => this.start() }).setName('sortie');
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
      if (tank.rarity === 'SSR' && active) sparkles(this, c, x, y, w, h);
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
      c.add(unitImage(this, x + 70, y + h - 10, s.tank, 0, 3.2 * PORTRAIT_SCALE));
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
      c.add(unitImage(this, x + 62, y + CARD.h - 10, id, 0, 2.9 * PORTRAIT_SCALE));
      c.add(textPX(this, x + 10, y + 8, def.rarity, 11, col));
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
    this.modal?.root.destroy(true);
    this.modal = null;
  }

  /** キャラの詳細：性能・スキル（＋で上げる）・特性。「この枠に編成」で決める */
  private openHero(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const id = u.tank;
    const tank = TANKS[id];
    const col = RARITY_COLOR[tank.rarity];
    const { c, x, y } = this.openModal(tank.epithet ? `${tank.epithet} ${tank.name}` : tank.name);
    const s = save.team[this.slot];
    const eff = applyLevel(effectiveTankDef(id, s.pilot ?? undefined, awakening(u), 0, slotGearMods(save, s)), unitLevel(u));
    // 左：絵・名前・説明
    const lx = x + 40;
    const pg = this.add.graphics();
    const art = hasPortrait(id);
    drawCard(pg, lx - 10, y + 64, 350, 260, tank.rarity, art ? {} : { pedestal: { x: lx + 150, y: y + 300, w: 180 } });
    c.add(pg);
    // 一枚絵があるキャラ：札いっぱいに一枚絵（押すと全画面）。右下に小さくドット絵
    if (art) {
      portraitInBox(this, c, id, lx - 7, y + 67, 344, 254, { focusY: 0.04, onTap: () => showPortraitFull(this, id) }).setName('hero-portrait');
      c.add(unitImage(this, lx + 296, y + 312, id, 0, 2.6 * PORTRAIT_SCALE));
      c.add(textJP(this, lx + 4, y + 318, '押すと拡大', 13, COLORS.text).setOrigin(0, 1).setStroke('#1a0e06', 4));
    }
    if (tank.rarity === 'SSR') sparkles(this, c, lx - 10, y + 64, 350, 260);
    c.add(textPX(this, lx + 4, y + 76, tank.rarity, 14, col).setStroke('#1a0e06', 4));
    c.add(textJP(this, lx + 326, y + 74, tank.role, 18, COLORS.text).setOrigin(1, 0).setStroke('#1a0e06', 4));
    c.add(starRow(this, lx + 4, y + 104, u.stars, 24));
    // 赤星ボーナス（赤★2/4/6 でわざの性能が大きく上がる）
    const sm = redStarSkillMult(u.stars);
    const nextRed = RED_STAR_SKILL.find((r) => u.stars - 6 < r.red);
    const smText = [sm > 1 ? `わざ性能 ×${sm.toFixed(2)}` : '', nextRed ? `赤★${nextRed.red}で ×${nextRed.mult.toFixed(2)}` : ''].filter(Boolean).join('／');
    if (smText) c.add(textJP(this, lx + 4, y + 136, smText, 15, sm > 1 ? 0xff8a7a : COLORS.text).setStroke('#1a0e06', 4).setName('hero-redstar'));
    if (!art) c.add(unitImage(this, lx + 150, y + 300, id, 0, 5.6 * PORTRAIT_SCALE));
    const descT = textJP(this, lx, y + 336, tank.description, 17, COLORS.text, { wordWrap: { width: 330, useAdvancedWrap: true }, lineSpacing: 4 });
    c.add(descT);
    // 赤星の進化：赤★2・4・6 でわざそのものが変わる（届いた段は赤く）
    const tiers = evolvedTiers(tank, u.stars);
    let ey = Math.max(y + 450, descT.y + descT.height + 14);
    c.add(sectionTitle(this, lx, ey, '赤星でわざが進化', 330, 0xff8a7a));
    ey += 34;
    for (const p of evolutionPlan(tank)) {
      const got = u.stars - 6 >= p.red;
      const t = textJP(this, lx, ey, `赤★${p.red} ${evoName(weaponLabel(tank, p.weapon, WEAPONS[p.weapon].name), p.tier)}\n　${evolutionText(p.weapon, p.tier, evolutionPlan(tank).some((q) => q.weapon === p.weapon && q.red < p.red))}`, 15, got ? 0xff9a8a : COLORS.dim, { wordWrap: { width: 330, useAdvancedWrap: true }, lineSpacing: 1 }).setName(`evo-${p.red}`);
      c.add(t);
      ey += t.height + 6;
    }
    // 説明と赤星の進化はタップで大きく読める（DECISIONS 356）
    zoomArea(this, c, lx - 6, y + 330, 342, ey - (y + 330), () => ({
      title: `${tank.name}`,
      body: [tank.description, '', '赤星でわざが進化', ...evolutionPlan(tank).map((p) => `赤★${p.red} ${evoName(weaponLabel(tank, p.weapon, WEAPONS[p.weapon].name), p.tier)}：${evolutionText(p.weapon, p.tier, evolutionPlan(tank).some((q) => q.weapon === p.weapon && q.red < p.red))}`)].join('\n'),
    }), 'zoom-hero-desc');

    // 中：性能・成長・スキル
    const mx = x + 410;
    c.add(sectionTitle(this, mx, y + 64, '性能・レベルと装備の補正込み', 420));
    const fmt = (v: number) => `×${v.toFixed(2)}`;
    const stats: [string, string, boolean][] = [
      ['HP', `${eff.maxHp}`, eff.maxHp > tank.maxHp],
      ['攻撃力', `${atkValue(eff.firepower)}`, eff.firepower > tank.firepower + 1e-9],
      ['防御力', `${eff.defense ?? 0}`, (eff.defense ?? 0) > (tank.defense ?? 0)],
      ['移動力', `${eff.moveRange}`, eff.moveRange > tank.moveRange],
      ['素早さ', `${speedOf(eff)}`, speedOf(eff) > speedOf(tank)],
      ['破壊力', fmt(eff.craterMult), eff.craterMult > tank.craterMult + 1e-9],
    ];
    stats.forEach(([label, val, up], k) => {
      const sx = mx + (k % 2) * 210;
      const sy = y + 106 + Math.floor(k / 2) * 34;
      c.add(textJP(this, sx, sy, label, 20, COLORS.text));
      c.add(textJP(this, sx + 190, sy, val, 20, up ? COLORS.green : COLORS.text).setOrigin(1, 0));
    });
    const lv = unitLevel(u);
    const left = skillPointsLeft(u);
    const gy = y + 222;
    c.add(sectionTitle(this, mx, gy - 8, `Lv ${lv}/${maxLevel(u)}　${starLabel(u.stars)}　SP ${left}`, 420, left > 0 ? COLORS.yellow : COLORS.text));
    const sig = sigOf(id);
    tank.weapons.forEach((wid, k) => {
      const w = WEAPONS[wid];
      const sy = gy + 40 + k * 66;
      const sl = skillLevelOf(u, wid);
      const bg = this.add.graphics();
      drawCard(bg, mx, sy, 420, 58, wid === sig ? 'SSR' : 'plain');
      c.add(bg);
      c.add(textJP(this, mx + 12, sy + 6, `${wid === sig ? '★' : '・'}${evoName(weaponLabel(tank, wid, w.name), tiers[wid])}`, 21, wid === sig ? COLORS.yellow : COLORS.text));
      c.add(textJP(this, mx + 12, sy + 34, w.short, 13, COLORS.dim));
      c.add(textJP(this, mx + 300, sy + 16, `Lv ${sl}/${PROGRESSION.skillMax}`, 21, sl > 1 ? COLORS.green : COLORS.dim).setOrigin(1, 0));
      // 行をタップ：スキルの詳細（＋ボタンは別）
      const rz = this.add.zone(mx + 158, sy + 29, 316, 58).setInteractive({ useHandCursor: true }).setName(`skill-info-${k}`);
      rz.on('pointerdown', () => this.openSkillDetail(u, wid, eff.firepower));
      c.add(rz);
      const btn = new NeonButton(this, mx + 366, sy + 29, {
        w: 96,
        h: 50,
        label: '＋',
        size: 26,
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
    // 強化：経験の書を使ってレベルを上げる
    const bookN = BOOKS.reduce((a, b) => a + materialCount(save, b), 0);
    const tr = new NeonButton(this, mx + 130, y + 600, {
      w: 250,
      h: 56,
      label: '強化（経験の書）',
      icon: menuIconKey('forge'),
      sub: xpToCap(u) > 0 ? `書 ${bookN}冊` : '最大レベル',
      size: 19,
      accent: COLORS.green,
      onPress: () => this.openTrain(uid),
    }).setName('hero-train');
    c.add(tr);
    if (skillPointsSpent(u) > 0) {
      c.add(
        new NeonButton(this, mx + 350, y + 600, {
          w: 140,
          h: 48,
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

    // 右：特性・編成ボタン
    const rx = x + 870;
    c.add(sectionTitle(this, rx, y + 64, `特性【${tank.trait.name}】`, 300));
    c.add(textJP(this, rx, y + 104, tank.trait.text, 17, COLORS.text, { wordWrap: { width: 300, useAdvancedWrap: true }, lineSpacing: 4 }));
    const sw = WEAPONS[sig];
    c.add(sectionTitle(this, rx, y + 242, `固有スキル【${evoName(weaponLabel(tank, sig, sw.name), tiers[sig])}】`, 300));
    c.add(textJP(this, rx, y + 280, sw.description, 16, COLORS.text, { wordWrap: { width: 300, useAdvancedWrap: true }, lineSpacing: 3 }));
    // 連鎖：味方の弾がこのキャラを通り抜けると乗る効果
    const lk = linkFor(tank.id, tank.base);
    if (lk) {
      // 効果ごとのアイコンと数値（複合効果もすべて。DECISIONS 389）
      const row = linkIconRow(this, rx, y + 372, lk, 42);
      c.add(row);
      c.add(textJP(this, rx + row.width + 8, y + 383, `連鎖【${lk.name}】`, 17, 0x7affc8));
      c.add(textJP(this, rx, y + 420, linkNoteText(lk), 14, COLORS.dim, { wordWrap: { width: 300, useAdvancedWrap: true }, lineSpacing: 2 }));
    }
    zoomArea(this, c, rx - 6, y + 96, 312, 370, () => ({
      title: `${tank.name}の特性とわざ`,
      body: [`特性【${tank.trait.name}】`, tank.trait.text, '', `固有スキル【${evoName(weaponLabel(tank, sig, sw.name), tiers[sig])}】`, sw.description, ...(lk ? ['', `連鎖【${lk.name}】`, linkText(lk)] : [])].join('\n'),
    }), 'zoom-hero-trait');
    // 覚醒（星が増える）
    const fz = new NeonButton(this, rx + 150, y + 506, {
      w: 300,
      h: 70,
      label: u.stars >= STAR_MAX ? '覚醒は最大（赤★6）' : '覚醒',
      sub: u.stars >= STAR_MAX ? ' ' : `${matLabel(u)} ${fusionCost(u)}体で ${starLabel(u.stars + 1)}`,
      size: 22,
      accent: COLORS.yellow,
      onPress: () => this.openFusion(uid),
    }).setName('hero-fuse');
    fz.setEnabled(u.stars < STAR_MAX);
    c.add(fz);
    const here = s.unit === uid;
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const pick = new NeonButton(this, rx + 150, y + 590, {
      w: 300,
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
    c.add(textJP(this, x + 220, y + 520, lv >= cap ? '最大レベル（覚醒で上限が上がる）' : `次のレベルまで ${next - u.xp}　上限まで ${xpToCap(u)}`, 15, COLORS.dim).setOrigin(0.5, 0));
    // 書の一覧
    const bx = x + 440;
    c.add(sectionTitle(this, bx, y + 70, '経験の書（戦闘で手に入る）', 700));
    BOOKS.forEach((bid, k) => {
      const m = MATERIALS[bid];
      const have = materialCount(save, bid);
      const by = y + 112 + k * 132;
      const bg = this.add.graphics();
      drawCard(bg, bx, by, 700, 118, bid === 'book_l' ? 'SSR' : bid === 'book_m' ? 'SR' : 'plain');
      c.add(bg);
      c.add(materialIcon(this, bx + 56, by + 59, bid, 72));
      c.add(textJP(this, bx + 110, by + 18, m.name, 24, m.color));
      c.add(textJP(this, bx + 110, by + 56, `経験値 +${m.xp}`, 18, COLORS.text));
      c.add(textJP(this, bx + 110, by + 84, `所持 ${have}冊`, 17, have > 0 ? COLORS.text : COLORS.dim).setName(`book-have-${bid}`));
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
      const all = new NeonButton(this, bx + 610, by + 59, { w: 150, h: 60, label: 'まとめて', sub: ok ? `${many}冊` : ' ', size: 20, accent: COLORS.yellow, onPress: () => use(many) }).setName(`book-all-${bid}`);
      all.setEnabled(ok && many > 1);
      c.add(all);
    });
    c.add(textJP(this, bx, y + 520, '強化石・輝石は装備品の強化に使う（装備の画面）', 15, COLORS.dim));
    c.add(textJP(this, bx, y + 546, `強化石 ${materialCount(save, 'stone')}　輝石 ${materialCount(save, 'gem')}`, 17, COLORS.text));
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
    const desc = textJP(this, x + 34, 52, tier ? `${w.description}\n【${EVO_MARK[tier]}】${evolutionText(wid, tier)}` : w.description, 24, COLORS.text, { wordWrap: { width: W - 68, useAdvancedWrap: true }, lineSpacing: 6 });
    const starMult = redStarSkillMult(u.stars);
    const now = skillStats(w, { firepower, lv, turnCd, starMult });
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
      line(skillStats(w, { firepower, lv: lv + 1, turnCd, starMult }).join('　'), COLORS.green);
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
      c.add(starRow(this, mx + 8, my + 10, m.stars, 14));
      c.add(textJP(this, mx + 92, my + 34, TANKS[m.tank].name, 15, COLORS.text, { wordWrap: { width: 80, useAdvancedWrap: true } }));
      c.add(textJP(this, mx + 92, my + 76, `Lv${unitLevel(m)}`, 17, COLORS.dim));
      if (skillPointsSpent(m) > 0) c.add(textJP(this, mx + 92, my + 100, 'スキル振り済み', 12, COLORS.red));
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
    const PER = 12;
    const pages = Math.max(1, Math.ceil(list.length / PER));
    this.gearPage = Math.min(this.gearPage, pages - 1);
    // 比べる相手：今この枠のこの部位に付けている装備
    const worn = gearById(save, slotEquip(slot, part));
    const fg = gearById(save, this.gearFocus);
    if (!fg || gearSlot(fg) !== part) this.gearFocus = slotEquip(slot, part) ?? list[0]?.uid ?? null;
    // 部位のタブ（武器・防具・装飾品。それぞれの所持数）
    GEAR_SLOTS.forEach((p, k) => {
      const n = save.gear.filter((g) => gearSlot(g) === p).length;
      const tab = new NeonButton(this, x + 82 + k * 116, y + 92, {
        w: 110,
        h: 46,
        label: `${GEAR_SLOT_LABEL[p]} ${n}`,
        size: 17,
        accent: p === part ? COLORS.yellow : COLORS.dim,
        onPress: () => p !== part && this.openEquip(p),
      }).setName(`gear-tab-${p}`);
      if (p !== part) tab.label.setColor('#a090b0');
      c.add(tab);
    });
    // 並び順・ページ
    const fl = new NeonButton(this, x + 430, y + 92, {
      w: 92,
      h: 46,
      label: this.gearFilter ? '絞込中' : '絞込',
      size: 17,
      accent: this.gearFilter ? COLORS.yellow : COLORS.dim,
      onPress: () => {
        // すべて → 持っている効果を順に → すべて
        const i = this.gearFilter ? keys.indexOf(this.gearFilter) : -1;
        this.gearFilter = i + 1 < keys.length ? keys[i + 1] : null;
        this.gearPage = 0;
        this.openEquip();
      },
    }).setName('gear-filter');
    c.add(fl);
    if (this.gearFilter) c.add(textJP(this, x + 30, y + 620, `絞り込み：${effectLabel(this.gearFilter)}（ボタンで次の効果・最後で解除）`, 15, COLORS.yellow).setName('gear-filter-label'));
    const sortBtn = new NeonButton(this, x + 520, y + 92, {
      w: 92,
      h: 46,
      label: this.gearSort === 'grade' ? '強い順' : '種類順',
      size: 17,
      accent: COLORS.dim,
      onPress: () => {
        this.gearSort = this.gearSort === 'grade' ? 'kind' : 'grade';
        this.gearPage = 0;
        this.openEquip();
      },
    }).setName('gear-sort');
    c.add(sortBtn);
    const turn = (d: number) => {
      this.gearPage = (this.gearPage + d + pages) % pages;
      this.openEquip();
    };
    c.add(new NeonButton(this, x + 590, y + 92, { w: 56, h: 46, label: '◀', size: 20, accent: COLORS.dim, onPress: () => turn(-1) }).setName('gear-prev'));
    c.add(textJP(this, x + 652, y + 92, `${this.gearPage + 1}/${pages}`, 18, COLORS.text).setOrigin(0.5));
    c.add(new NeonButton(this, x + 714, y + 92, { w: 56, h: 46, label: '▶', size: 20, accent: COLORS.dim, onPress: () => turn(1) }).setName('gear-next'));
    // 一覧（4列×3段）
    const cw = 172;
    const ch = 140;
    list.slice(this.gearPage * PER, this.gearPage * PER + PER).forEach((gi, i) => {
      const pl = PILOTS[gi.id];
      const cx = x + 30 + (i % 4) * (cw + 10);
      const cy = y + 128 + Math.floor(i / 4) * (ch + 10);
      // レアリティはこの個体の強さで決まる
      const rar = gearRarity(gi);
      const usedBy = equippedBy(save, gi.uid);
      const g = this.add.graphics();
      drawCard(g, cx, cy, cw, ch, rar, { selected: gi.uid === this.gearFocus });
      c.add(g);
      if (rar === 'SSR') sparkles(this, c, cx, cy, cw, ch, 0xffe8a8, 2);
      c.add(gearIcon(this, cx + 50, cy + 58, gi.id, 86, rar));
      c.add(textPX(this, cx + cw - 10, cy + 6, rar, 16, RARITY_COLOR[rar]).setOrigin(1, 0).setStroke('#1a0e06', 4));
      c.add(textJP(this, cx + 8, cy + ch - 50, pl.name, 15, COLORS.text));
      c.add(textPX(this, cx + 10, cy + 8, `Lv${gearLv(gi)}`, 14, COLORS.cyan).setStroke('#1a0e06', 4));
      if (gearPlus(gi) > 0) c.add(textPX(this, cx + 58, cy + 8, `+${gearPlus(gi)}`, 14, COLORS.yellow).setStroke('#1a0e06', 4));
      // 主効果を名前つきで（例：移動エネルギー +22%）（DECISIONS 327）
      const mkey = GEAR_MAIN[gi.id].key;
      const mainLine = textJP(this, cx + 8, cy + ch - 30, `${effectLabel(mkey)} ${mainShort(gi)}`, 15, PILOTS[gi.id].legend ? COLORS.yellow : COLORS.green);
      if (mainLine.width > cw - 16) mainLine.setScale((cw - 16) / mainLine.width);
      c.add(mainLine);
      // オプションのアイコン：名前の行の右に、右から並べる
      gi.opts.forEach((o, k) => {
        const ox = cx + cw - 16 - k * 22;
        const oi = optIcon(this, ox, cy + ch - 41, o.k, 20);
        c.add(oi ?? textJP(this, ox, cy + ch - 41, '◆', 14, COLORS.cyan).setOrigin(0.5));
      });
      // 今付けている物と比べた強さ（▲上・▼下）
      if (worn && worn.uid !== gi.uid) {
        const d = Math.round(gearScore(gi) - gearScore(worn));
        if (d !== 0) {
          // 記号の絵（▲▼）があれば数の左に置く。無ければ文字の ▲▼（DECISIONS 310）
          const ic = uiGearIcon(this, 0, cy + ch - 18, d > 0 ? 'up' : 'down', 16);
          const t = textJP(this, cx + cw - 8, cy + ch - 28, ic ? `${Math.abs(d)}` : d > 0 ? `▲${d}` : `▼${-d}`, 15, d > 0 ? COLORS.green : COLORS.red).setOrigin(1, 0);
          if (ic) c.add(ic.setX(cx + cw - 8 - t.width - 10));
          c.add(t);
        }
      }
      if (usedBy >= 0) c.add(textJP(this, cx + cw - 10, cy + 48, usedBy === 0 ? 'リーダー' : `仲間${usedBy}`, 13, COLORS.cyan).setOrigin(1, 0));
      if (gi.lock) {
        const li = uiGearIcon(this, cx + cw - 20, cy + 80, 'lock', 22);
        c.add(li ? li.setName('gear-card-lock') : textJP(this, cx + cw - 10, cy + 68, 'ロック', 12, COLORS.yellow).setOrigin(1, 0));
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
    // 右：選んでいる装備の詳しい中身
    const rx = x + 770;
    const pg = this.add.graphics();
    drawCard(pg, rx, y + 70, 400, 560, 'plain');
    c.add(pg);
    const f = gearById(save, this.gearFocus);
    if (!f) {
      c.add(textJP(this, rx + 200, y + 300, `${GEAR_SLOT_LABEL[part]}を持っていない\n（敵を倒すと落とすことがある）`, 20, COLORS.dim, { align: 'center' }).setOrigin(0.5));
      return;
    }
    const pl = PILOTS[f.id];
    const rar = gearRarity(f);
    c.add(gearIcon(this, rx + 70, y + 134, f.id, 100, rar));
    c.add(textPX(this, rx + 380, y + 88, rar, 30, RARITY_COLOR[rar]).setOrigin(1, 0).setStroke('#1a0e06', 6));
    c.add(textJP(this, rx + 380, y + 128, `強さ ${Math.round(gearPower(f))}`, 14, COLORS.dim).setOrigin(1, 0).setName('gear-power'));
    c.add(textJP(this, rx + 130, y + 90, `${pl.name}${plusLabel(f)}`, 22, RARITY_COLOR[rar]).setName('gear-name'));
    c.add(textJP(this, rx + 130, y + 122, `Lv${gearLv(f)}・${GEAR_SLOT_LABEL[part]}・${pl.title}`, 16, COLORS.cyan).setName('gear-lv'));
    // 今付けている物と比べて（▲上・▼下）
    if (worn && worn.uid !== f.uid) {
      const d = Math.round(gearScore(f) - gearScore(worn));
      c.add(textJP(this, rx + 130, y + 148, `装備中と比べて ${d >= 0 ? `▲${d}` : `▼${-d}`}`, 15, d >= 0 ? COLORS.green : COLORS.red).setName('gear-compare'));
    } else if (worn?.uid === f.uid) c.add(textJP(this, rx + 130, y + 148, '装備中', 15, COLORS.cyan));
    // 効果ごとに、今の装備と比べた差（同じ効果の合計で）
    const wb = worn && worn.uid !== f.uid ? gearBonuses(worn) : null;
    const diff = (k: GearKey, v: number) => {
      if (!wb) return '';
      const dv = v - (wb[k] ?? 0);
      return Math.abs(dv) < 1e-6 ? '' : dv > 0 ? ' ▲' : ' ▼';
    };
    // 基礎性能（部位と装備レベルで決まる。装飾品はなし）
    c.add(sectionTitle(this, rx + 16, y + 180, '基礎性能', 368));
    const bb = baseBonus(f);
    // 効果のアイコン（左に 24 ドット。絵が無いキーは文字だけ。DECISIONS 309）
    const icon = (k: GearKey, ty: number, dim = false) => {
      const im = optIcon(this, rx + 38, ty, k, 24, dim);
      if (im) c.add(im);
      return im ? 28 : 0;
    };
    // 効果の1行（DECISIONS 327）：左にアイコンと名前、右にそろえた大きな数値。数値の下の細いゲージは幅の中の位置。
    // まだ強化できるなら、数値の右に次の強化値での量（緑の小さな字）
    const VX = rx + 296;
    const row = (k: GearKey, v: number, ty: number, color: number, o: { q?: number; next?: number; dim?: boolean; note?: string; name?: string } = {}) => {
      const cy0 = ty + 11;
      const ox = icon(k, cy0, o.dim);
      const lx = rx + 26 + ox;
      const val = textJP(this, VX, cy0, effectAmount(k, v), 21, o.dim ? COLORS.dim : color).setOrigin(1, 0.5).setStroke('#0e0814', 4);
      if (o.name) val.setName(o.name);
      c.add(val);
      const lab = textJP(this, lx, cy0, effectLabel(k) + (o.note ?? ''), 16, o.dim ? COLORS.dim : GEAR_KEY[k].cls ? COLORS.yellow : COLORS.text).setOrigin(0, 0.5);
      const room = VX - val.width - 8 - lx;
      if (lab.width > room) lab.setScale(Math.max(0.55, room / lab.width));
      c.add(lab);
      if (o.q !== undefined) {
        const qb = this.add.graphics();
        drawBar(qb, lx, ty + 24, VX - lx, 4, o.q, o.dim ? 0x6a6078 : color);
        c.add(qb);
      }
      // 付けている物との差（同じ効果の合計）：▲緑・▼赤
      const d = diff(k, v).trim();
      if (d) c.add(textJP(this, VX + 4, cy0, d, 13, d === '▲' ? COLORS.green : COLORS.red).setOrigin(0, 0.5));
      if (o.next !== undefined) c.add(textJP(this, VX + 20, cy0, `→${effectAmount(k, o.next)}`, 13, COLORS.green).setOrigin(0, 0.5));
    };
    const canUp = gearPlus(f) < GEAR_ENHANCE.max;
    const plusNow = gearPlus(f);
    if (bb) row(bb.k, bb.v, y + 210, COLORS.cyan, { next: canUp ? baseBonus(f, plusNow + 1)!.v : undefined, name: 'gear-base' });
    else c.add(textJP(this, rx + 26, y + 212, 'なし・装飾品は主効果が役目', 16, COLORS.dim).setName('gear-base'));
    const mk = GEAR_MAIN[f.id].key;
    if (pl.legend) {
      // 伝説の装備：固有効果（数値は固定・1人1つまで。DECISIONS 316）
      const others = [slot.weapon, slot.armor, slot.gear].map((u) => gearById(save, u)).filter((g): g is GearItem => !!g && gearSlot(g) !== part);
      const off = uniqueInactive(f, [...others, f]);
      c.add(sectionTitle(this, rx + 16, y + 246, '固有効果（伝説）', 368, COLORS.yellow));
      const mx0 = icon(mk, y + 290, off);
      const mt = textJP(this, rx + 26 + mx0, y + 278, mainText(f) + (off ? ' 無効・1人1つまで' : ''), 18, off ? COLORS.dim : COLORS.yellow).setName('gear-unique');
      if (mt.width > 350 - mx0) mt.setScale((350 - mx0) / mt.width);
      c.add(mt);
    } else {
      c.add(sectionTitle(this, rx + 16, y + 246, '主効果', 368));
      row(mk, mainValue(f), y + 276, COLORS.green, { q: f.q, next: canUp ? mainValue(f, plusNow + 1) : undefined, name: 'gear-main' });
    }
    c.add(sectionTitle(this, rx + 16, y + 314, `オプション ${f.opts.length}`, 250));
    // 錬成石で引き直す（DECISIONS 419）
    c.add(
      new NeonButton(this, rx + 330, y + 318, { w: 120, h: 34, label: '錬成', size: 17, accent: 0x7fe0a0, onPress: () => this.openReforge(f.uid) }).setName('gear-reforge'),
    );
    if (!f.opts.length) c.add(textJP(this, rx + 26, y + 346, 'なし', 16, COLORS.dim));
    f.opts.forEach((o, k) => {
      // 職業のシナジーは、その職業（仕組みを持つキャラ）にだけ効く。効かないキャラでは暗く「（無効）」
      const on = gearKeyActive(o.k, slot.tank);
      const v = optValue(o, gearLv(f), plusNow);
      // オプションも強化で伸びる（DECISIONS 325）
      row(o.k, v, y + 344 + k * 32, COLORS.text, { q: o.q, next: canUp ? optValue(o, gearLv(f), plusNow + 1) : undefined, dim: !on, note: on ? '' : ' 無効', name: `gear-opt-${o.k}` });
    });
    // 装備の中身はタップで大きく読める（DECISIONS 356）
    zoomArea(this, c, rx + 6, y + 172, 388, 270, () => {
      const ln = (k: GearKey, v: number, extra = '') => `${effectLabel(k)} ${effectAmount(k, v)}${extra}${GEAR_KEY[k].note ? `\n　${GEAR_KEY[k].note}` : ''}`;
      const body = [
        `Lv${gearLv(f)}・${GEAR_SLOT_LABEL[part]}・${pl.title}・強さ ${Math.round(gearPower(f))}`,
        '',
        '基礎性能',
        bb ? `　${ln(bb.k, bb.v)}` : '　なし・装飾品は主効果が役目',
        pl.legend ? '固有効果・伝説' : '主効果',
        pl.legend ? `　${mainText(f)}` : `　${ln(mk, mainValue(f))}`,
        `オプション ${f.opts.length}`,
        ...(f.opts.length ? f.opts.map((o) => `　${ln(o.k, optValue(o, gearLv(f), plusNow), gearKeyActive(o.k, slot.tank) ? '' : '　このキャラには無効')}`) : ['　なし']),
        ...(canUp ? ['', `次の強化 +${plusNow + 1}`, `　${pl.legend ? (baseText(f, plusNow + 1) ?? 'オプションが伸びる') : mainText(f, plusNow + 1)}`] : ['', '最大まで強化した']),
      ];
      return { title: `${pl.name}${plusLabel(f)}`, body: body.join('\n') };
    }, 'zoom-gear');
    // 強化：強化石・輝石・金貨で +1（最大 +10）。主効果・追加効果が伸びる
    const plus = gearPlus(f);
    const cost = enhanceCost(f);
    c.add(sectionTitle(this, rx + 16, y + 448, `強化 +${plus}/${GEAR_ENHANCE.max}`, 220, plus > 0 ? COLORS.yellow : COLORS.text));
    if (cost) {
      c.add(textJP(this, rx + 26, y + 482, `次：${pl.legend ? (baseText(f, plus + 1) ?? 'オプションが伸びる') : mainText(f, plus + 1)}`, 14, COLORS.green));
      const need: [string, number, number][] = [
        ['stone', cost.stone, materialCount(save, 'stone')],
        ...(cost.gem > 0 ? [['gem', cost.gem, materialCount(save, 'gem')] as [string, number, number]] : []),
      ];
      need.forEach(([mid, n, have], k) => {
        const ix = rx + 36 + k * 92;
        c.add(materialIcon(this, ix, y + 504, mid as 'stone' | 'gem', 24));
        c.add(textJP(this, ix + 16, y + 504, `${have}/${n}`, 15, have >= n ? COLORS.text : COLORS.red).setOrigin(0, 0.5));
      });
      c.add(textJP(this, rx + 36 + need.length * 92 - 10, y + 504, `金${cost.coins}`, 15, save.coins >= cost.coins ? COLORS.yellow : COLORS.red).setOrigin(0, 0.5));
    } else c.add(textJP(this, rx + 26, y + 486, '最大まで強化した', 16, COLORS.yellow));
    const enh = new NeonButton(this, rx + 318, y + 490, {
      w: 150,
      h: 44,
      label: cost ? '強化' : '最大',
      icon: menuIconKey('forge'),
      size: 22,
      accent: COLORS.green,
      onPress: () => {
        const np = enhanceGear(save, f.uid);
        if (np === null) return;
        persist();
        audio.select();
        this.refresh();
        this.openEquip();
        const pop = textPX(this, rx + 200, y + 220, `+${np}`, 44, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 8).setDepth(400);
        this.tweens.add({ targets: pop, y: y + 170, alpha: 0, duration: 900, ease: 'Cubic.out', onComplete: () => pop.destroy() });
      },
    }).setName('gear-enhance');
    enh.setEnabled(canEnhanceGear(save, f.uid));
    c.add(enh);
    const usedBy = equippedBy(save, f.uid);
    const here = slotEquip(slot, part) === f.uid;
    const eqBtn = new NeonButton(this, rx + 200, y + 546, {
      w: 360,
      h: 44,
      label: here ? 'はずす' : usedBy >= 0 ? `${slotName}に付け替える` : `${slotName}に装備`,
      size: 22,
      accent: here ? COLORS.dim : COLORS.cyan,
      onPress: () => {
        equipGear(save, this.slot, part, here ? null : f.uid);
        persist();
        this.refresh();
        this.openEquip();
      },
    }).setName('gear-equip');
    c.add(eqBtn);
    const sell = new NeonButton(this, rx + 110, y + 596, {
      w: 180,
      h: 42,
      label: `売る +${sellPrice(f)}金`,
      icon: UI_GEAR_SHEET_KEY,
      iconFrame: UI_GEAR.sell,
      sub: enhanceRefund(f).stone > 0 ? `強化石${enhanceRefund(f).stone}個も戻る` : undefined,
      size: 18,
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
      new NeonButton(this, rx + 296, y + 596, {
        w: 168,
        h: 42,
        label: f.lock ? 'ロック解除' : 'ロック',
        icon: UI_GEAR_SHEET_KEY,
        iconFrame: f.lock ? UI_GEAR.unlock : UI_GEAR.lock,
        size: 18,
        accent: COLORS.yellow,
        onPress: () => {
          f.lock = !f.lock;
          persist();
          this.openEquip();
        },
      }).setName('gear-lock'),
    );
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
    this.scene.start('Battle', { config });
  }
}
