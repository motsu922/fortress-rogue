import { awakening, canFuse, canRaise, fuse, fusionCost, fusionMaterialStars, fusionMaterials, fusionNeedsSameName, PROGRESSION, maxLevel, maxLevelFor, raiseSkill, resetSkills, skillLevelOf, skillPointsLeft, skillPointsSpent, unitLevel } from '../meta/progression';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { LIMIT_BREAK_MAX, effectiveTankDef } from '../combat/loadout';
import type { BattleMode, Difficulty } from '../core/types';
import { PILOTS, PILOT_LIST } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { STAGES } from '../data/stages';
import { TANKS, TANK_LIST, weaponLabel } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { DEFAULT_DELAYS } from '../data/delays';
import { skillStats } from './skillInfo';
import { STAR_MAX, TEAM_SIZE, inTeam, limitBreakOf, starLabel, unitById, unitOfSlot } from '../meta/collection';
import type { HeroUnit } from '../meta/collection';
import { persist, save } from '../meta/store';
import { pilotTextureKey, PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { services } from './services';
import type { AllyControl, BattleConfig, EnemyFormation } from './services';
import { COLORS, NeonButton, drawCard, drawFrame, drawRibbon, headerBar, openModal, sectionTitle, sparkles, starRow, textJP, textPX } from './widgets';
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

/** 融合の素材の説明：★5までは同じ星のキャラなら何でも、★5からは同じキャラの★5以上 */
const matLabel = (u: HeroUnit) => (fusionNeedsSameName(u) ? `★5以上の${TANKS[u.tank].name}` : `${starLabel(fusionMaterialStars(u))}のキャラ`);

const sigOf = (id: TankId) => {
  const t = TANKS[id];
  return t.signature ?? t.weapons[t.weapons.length - 1];
};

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
  private settingsBtn!: NeonButton;

  constructor() {
    super('Select');
  }

  init(data: { mode?: BattleMode; config?: BattleConfig }) {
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
    services.bg?.setTheme('skyRuins');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.62);
    veil.fillRect(0, 0, 1280, 720);
    headerBar(this, this.mode === 'vsAi' ? '編成' : '編成（練習）', this.mode === 'vsAi' ? '枠を選んでキャラをタップ' : '1枠目のキャラで練習');
    textPX(this, 1256, 6, `${save.coins}`, 16, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1256, 32, '所持金貨', 14, COLORS.dim).setOrigin(1, 0);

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

    // 下段：戻る・戦闘の設定・ガチャ・出陣
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    if (this.mode === 'vsAi') {
      this.settingsBtn = new NeonButton(this, 420, 676, { w: 380, h: 62, label: '戦闘の設定', sub: ' ', size: 22, accent: COLORS.cyan, onPress: () => this.openSettings() }).setName('battle-settings');
    }
    new NeonButton(this, 795, 676, {
      w: 220,
      h: 62,
      label: 'ガチャ',
      sub: '召喚・宝箱',
      size: 22,
      accent: COLORS.yellow,
      onPress: () => this.scene.start('Gacha', { back: { scene: 'Select', data: { mode: this.mode } } }),
    });
    new NeonButton(this, 1130, 676, { w: 260, h: 66, label: '出陣', sub: 'いざ冒険へ', size: 28, accent: COLORS.red, onPress: () => this.start() }).setName('sortie');

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => !this.modal && this.start());
    kb?.on('keydown-ESC', () => (this.modal ? this.closeModal() : this.scene.start('Title')));
    this.refresh();
  }

  /** 所持キャラ（個体）を並べる：基本の職業 → ガチャ限定（SSR → SR）、同じキャラは星・レベルの高い順 */
  private buildPages() {
    const order = [...TANK_LIST.filter((d) => !d.limited), ...TANK_LIST.filter((d) => d.limited && d.rarity === 'SSR'), ...TANK_LIST.filter((d) => d.limited && d.rarity !== 'SSR')].map((d) => d.id);
    const rank = new Map(order.map((id, i) => [id, i]));
    const list = save.units.filter((u) => rank.has(u.tank)).sort((a, b) => rank.get(a.tank)! - rank.get(b.tank)! || b.stars - a.stars || b.xp - a.xp);
    this.pages = [];
    for (let k = 0; k < list.length; k += PER_PAGE) this.pages.push(list.slice(k, k + PER_PAGE));
    if (this.pages.length === 0) this.pages.push([]);
    this.page = Math.min(this.page, this.pages.length - 1);
  }

  private refresh() {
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
      drawCard(g, x, y, w, h, tank.rarity, { selected: sel, dim: !active });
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
      c.add(textJP(this, x + 140, y + 16, tank.name, 24, RARITY_COLOR[tank.rarity], { wordWrap: { width: w - 150, useAdvancedWrap: true } }));
      c.add(textJP(this, x + 140, y + 52, `Lv${unitLevel(unit)}`, 18, COLORS.text));
      c.add(starRow(this, x + 196, y + 52, unit.stars, 22));
      if (!active) c.add(textJP(this, x + w - 12, y + 10, '練習では出ない', 15, COLORS.dim).setOrigin(1, 0));
      // 装備ボタン（装備の名前を表示）
      const eq = new NeonButton(this, x + 140 + (w - 152) / 2, y + h - 34, {
        w: w - 152,
        h: 48,
        label: s.pilot ? PILOTS[s.pilot].name : '装備なし',
        size: 17,
        accent: s.pilot ? COLORS.green : COLORS.dim,
        onPress: () => {
          this.slot = i;
          this.refresh();
          this.openEquip();
        },
      }).setName(`equip-${i}`);
      eq.label.setColor(s.pilot ? '#a8f0a0' : '#a090b0');
      c.add(eq);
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
      drawCard(g, x, y, CARD.w, CARD.h, def.rarity, { selected: sel });
      c.add(g);
      if (def.rarity === 'SSR' || u.stars >= 6) sparkles(this, c, x, y, CARD.w, CARD.h, 0xffe8a8, 2);
      c.add(unitImage(this, x + 62, y + CARD.h - 10, id, 0, 2.9 * PORTRAIT_SCALE));
      c.add(textPX(this, x + 10, y + 8, def.rarity, 11, col));
      if (def.limited) c.add(textJP(this, x + CARD.w - 10, y + 6, '限定', 15, COLORS.yellow).setOrigin(1, 0));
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
    const { c, x, y } = this.openModal(tank.name);
    const s = save.team[this.slot];
    const pilot = s.pilot ? PILOTS[s.pilot] : null;
    const eff = effectiveTankDef(id, pilot?.id, awakening(u), pilot ? limitBreakOf(save.pilots[pilot.id]) : 0);
    // 左：絵・名前・説明
    const lx = x + 40;
    const pg = this.add.graphics();
    drawCard(pg, lx - 10, y + 64, 350, 260, tank.rarity);
    c.add(pg);
    if (tank.rarity === 'SSR') sparkles(this, c, lx - 10, y + 64, 350, 260);
    c.add(textPX(this, lx + 4, y + 76, tank.rarity, 14, col));
    c.add(textJP(this, lx + 326, y + 74, tank.role, 18, COLORS.text).setOrigin(1, 0));
    c.add(starRow(this, lx + 4, y + 104, u.stars, 24));
    c.add(unitImage(this, lx + 150, y + 300, id, 0, 5.6 * PORTRAIT_SCALE));
    c.add(textJP(this, lx, y + 336, tank.description, 17, COLORS.text, { wordWrap: { width: 330, useAdvancedWrap: true }, lineSpacing: 4 }));

    // 中：性能・成長・スキル
    const mx = x + 410;
    c.add(sectionTitle(this, mx, y + 64, '性能（装備の補正込み）', 420));
    const fmt = (v: number) => `×${v.toFixed(2)}`;
    const stats: [string, string, boolean][] = [
      ['HP', `${eff.maxHp}`, eff.maxHp > tank.maxHp],
      ['攻撃力', fmt(eff.firepower), eff.firepower > tank.firepower + 1e-9],
      ['移動力', `${eff.moveRange}`, eff.moveRange > tank.moveRange],
      ['待ち時間', fmt(eff.delayMult), eff.delayMult < tank.delayMult - 1e-9],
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
      c.add(textJP(this, mx + 12, sy + 6, `${wid === sig ? '★' : '・'}${weaponLabel(tank, wid, w.name)}`, 21, wid === sig ? COLORS.yellow : COLORS.text));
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
    c.add(sectionTitle(this, rx, y + 242, `固有スキル【${weaponLabel(tank, sig, sw.name)}】`, 300));
    c.add(textJP(this, rx, y + 280, sw.description, 16, COLORS.text, { wordWrap: { width: 300, useAdvancedWrap: true }, lineSpacing: 3 }));
    // 覚醒（融合）
    const fz = new NeonButton(this, rx + 150, y + 506, {
      w: 300,
      h: 70,
      label: u.stars >= STAR_MAX ? '覚醒は最大（赤★6）' : '覚醒（融合）',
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

  /** スキルの詳細（編成画面）：説明と、今のLv・次のLvの数値。どこかをタップで閉じる */
  private openSkillDetail(u: HeroUnit, wid: WeaponId, firepower: number) {
    const m = this.modal;
    if (!m) return;
    audio.select();
    const tank = TANKS[u.tank];
    const w = WEAPONS[wid];
    const lv = skillLevelOf(u, wid);
    const sig = sigOf(u.tank) === wid;
    const delay = Math.round(DEFAULT_DELAYS[w.delayKey] * (tank.weaponDelayMult ?? 1) * tank.delayMult);
    const layer = this.add.container(0, 0);
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.7);
    dim.fillRect(0, 0, 1280, 720);
    const block = this.add.zone(640, 360, 1280, 720).setInteractive().setName('skill-detail-close');
    block.on('pointerdown', () => layer.destroy(true));
    const W = 820;
    const x = 640 - W / 2;
    const title = textJP(this, x + 34, 0, `${sig ? '★' : ''}${weaponLabel(tank, wid, w.name)}`, 30, sig ? COLORS.yellow : COLORS.text).setStroke('#1a0e06', 5);
    const lvT = textJP(this, x + W - 34, 6, `スキルLv ${lv}/${PROGRESSION.skillMax}`, 22, lv > 1 ? COLORS.green : COLORS.dim).setOrigin(1, 0);
    const desc = textJP(this, x + 34, 52, w.description, 21, COLORS.text, { wordWrap: { width: W - 68, useAdvancedWrap: true }, lineSpacing: 5 });
    const now = skillStats(w, { firepower, lv, delay });
    let yy = 66 + desc.height;
    const parts: Phaser.GameObjects.GameObject[] = [title, lvT, desc];
    const head = (s: string, col: number) => {
      parts.push(textJP(this, x + 34, yy, s, 19, col));
      yy += 30;
    };
    const line = (s: string, col: number) => {
      const t = textJP(this, x + 52, yy, s, 21, col, { wordWrap: { width: W - 90, useAdvancedWrap: true } });
      parts.push(t);
      yy += t.height + 10;
    };
    head(`今（Lv ${lv}/${PROGRESSION.skillMax}）`, COLORS.dim);
    line(now.join('　'), COLORS.yellow);
    if (lv < PROGRESSION.skillMax) {
      head(`次（Lv ${lv + 1}/${PROGRESSION.skillMax}）`, COLORS.dim);
      line(skillStats(w, { firepower, lv: lv + 1, delay }).join('　'), COLORS.green);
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

  /** 覚醒（融合）：今の星の数だけ同じキャラを素材にして星を1つ増やす */
  private openFusion(uid: string) {
    const u = unitById(save, uid);
    if (!u) return;
    const tank = TANKS[u.tank];
    const { c, x, y } = this.openModal(`${tank.name}の覚醒`);
    const need = fusionCost(u);
    const mats = fusionMaterials(save, u);
    const use = mats.slice(0, need);
    // 左：今 → 覚醒後
    const g = this.add.graphics();
    drawCard(g, x + 40, y + 70, 320, 300, tank.rarity);
    c.add(g);
    c.add(unitImage(this, x + 200, y + 330, u.tank, 0, 5 * PORTRAIT_SCALE));
    c.add(starRow(this, x + 56, y + 86, u.stars, 22));
    c.add(textJP(this, x + 200, y + 390, `${starLabel(u.stars)} → ${starLabel(u.stars + 1)}`, 30, COLORS.yellow).setOrigin(0.5, 0).setStroke('#1a0e06', 5));
    c.add(textJP(this, x + 200, y + 440, ['スキルポイント +1', ...(awakening(u) < LIMIT_BREAK_MAX ? ['能力が少し上がる'] : []), ...(maxLevelFor(u.stars + 1) > maxLevel(u) ? [`最大レベル ${maxLevel(u)} → ${maxLevelFor(u.stars + 1)}`] : [])].join('\n'), 20, COLORS.green, { align: 'center' }).setOrigin(0.5, 0));
    // 右：素材
    const rx = x + 400;
    c.add(sectionTitle(this, rx, y + 70, `素材：${matLabel(u)} ${need}体（編成中は使わない）`, 760));
    use.forEach((m, i) => {
      const mx = rx + (i % 4) * 190;
      const my = y + 120 + Math.floor(i / 4) * 150;
      const mg = this.add.graphics();
      drawCard(mg, mx, my, 176, 136, TANKS[m.tank].rarity);
      c.add(mg);
      c.add(unitImage(this, mx + 50, my + 128, m.tank, 0, 2.2 * PORTRAIT_SCALE));
      c.add(starRow(this, mx + 8, my + 10, m.stars, 14));
      c.add(textJP(this, mx + 92, my + 34, TANKS[m.tank].name, 15, COLORS.text, { wordWrap: { width: 80, useAdvancedWrap: true } }));
      c.add(textJP(this, mx + 92, my + 76, `Lv${unitLevel(m)}`, 17, COLORS.dim));
      if (skillPointsSpent(m) > 0) c.add(textJP(this, mx + 92, my + 100, 'スキル振り済み', 12, COLORS.red));
    });
    // 足りない分は空の枠
    for (let i = use.length; i < need; i++) {
      const mx = rx + (i % 4) * 190;
      const my = y + 120 + Math.floor(i / 4) * 150;
      const mg = this.add.graphics();
      drawCard(mg, mx, my, 176, 136, 'plain', { dim: true });
      c.add(mg);
      c.add(textJP(this, mx + 88, my + 68, '？', 44, COLORS.dim).setOrigin(0.5));
    }
    const lack = need - use.length;
    if (lack > 0) c.add(textJP(this, rx + 10, y + 440, `${matLabel(u)}があと ${lack} 体足りない（ガチャ・融合で増やす）`, 21, COLORS.red));
    else c.add(textJP(this, rx + 10, y + 440, '素材にしたキャラはいなくなります（レベル・スキルは引き継がない）', 19, COLORS.dim));
    const go = new NeonButton(this, rx + 380, y + 560, {
      w: 340,
      h: 76,
      label: '融合して覚醒',
      size: 26,
      accent: COLORS.yellow,
      fill: 0x5a4018,
      onPress: () => {
        if (!fuse(save, uid)) return;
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
    go.setEnabled(canFuse(save, u));
    c.add(go);
  }

  /** 装備の選択：タップで今の枠に装備（同じ物は1人まで） */
  private openEquip() {
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const { c, x, y } = this.openModal(`${slotName}の装備`);
    const cur = save.team[this.slot].pilot;
    const ids: (PilotId | null)[] = [...PILOT_LIST.map((p) => p.id), null];
    const cw = 176;
    const ch = 132;
    ids.forEach((pid, i) => {
      const cx = x + 30 + (i % 6) * (cw + 14);
      const cy = y + 84 + Math.floor(i / 6) * (ch + 14);
      const owned = pid === null || !!save.pilots[pid];
      const sel = pid === cur;
      const usedBy = pid === null ? -1 : save.team.findIndex((s, k) => k !== this.slot && s.pilot === pid);
      const col = pid ? RARITY_COLOR[PILOTS[pid].rarity] : COLORS.dim;
      const g = this.add.graphics();
      drawCard(g, cx, cy, cw, ch, pid && owned ? PILOTS[pid].rarity : 'plain', { selected: sel, dim: !owned });
      c.add(g);
      if (pid) {
        const pl = PILOTS[pid];
        const img = this.add.image(cx + cw / 2, cy + 50, pilotTextureKey(pid)).setScale(2.2);
        if (!owned) img.setTint(0x000000).setAlpha(0.55);
        c.add(img);
        c.add(textPX(this, cx + 8, cy + 6, pl.rarity, 11, col));
        c.add(textJP(this, cx + cw / 2, cy + ch - 30, owned ? pl.name : '？？？', 16, owned ? COLORS.text : COLORS.dim).setOrigin(0.5, 0));
        if (usedBy >= 0) c.add(textJP(this, cx + cw - 8, cy + 6, usedBy === 0 ? 'リーダー' : `仲間${usedBy}`, 14, COLORS.yellow).setOrigin(1, 0));
      } else {
        c.add(textJP(this, cx + cw / 2, cy + ch / 2, 'はずす', 22, COLORS.dim).setOrigin(0.5));
      }
      const zone = this.add.zone(cx + cw / 2, cy + ch / 2, cw, ch).setInteractive({ useHandCursor: owned });
      zone.on('pointerdown', () => {
        if (!owned) return;
        audio.select();
        if (pid) save.team.forEach((s, k) => k !== this.slot && s.pilot === pid && (s.pilot = null));
        save.team[this.slot].pilot = pid;
        persist();
        this.refresh();
        this.openEquip();
      });
      zone.setName(pid ? `pilot-${pid}` : 'pilot-none');
      c.add(zone);
    });
    // 下：選んでいる装備の説明
    const pl = cur ? PILOTS[cur] : null;
    const dy = y + 84 + 2 * (ch + 14) + 6;
    if (pl) {
      c.add(textJP(this, x + 30, dy, `${pl.name}（${pl.title}）${limitBreakOf(save.pilots[pl.id]) ? ` +${limitBreakOf(save.pilots[pl.id])}` : ''}`, 24, RARITY_COLOR[pl.rarity]));
      c.add(textJP(this, x + 30, dy + 38, `【${pl.skillName}】${pl.skillText}`, 21, COLORS.green, { wordWrap: { width: 1130, useAdvancedWrap: true } }));
      c.add(textJP(this, x + 30, dy + 76, `「${pl.quote}」`, 17, COLORS.dim, { wordWrap: { width: 1130, useAdvancedWrap: true } }));
    } else {
      c.add(textJP(this, x + 30, dy, '装備なし（タップで装備する。同じ物は1人まで）', 21, COLORS.dim));
    }
  }

  /** 戦闘の設定：難易度・敵・味方の操作・ステージ */
  private openSettings() {
    const { c, x, y } = this.openModal('戦闘の設定');
    const row = <T extends string>(ry: number, label: string, items: { id: T; label: string }[], get: () => T, set: (v: T) => void, bw: number, prefix: string) => {
      c.add(textJP(this, x + 40, ry - 14, label, 22, COLORS.dim));
      const btns: NeonButton[] = [];
      items.forEach((it, k) => {
        const b = new NeonButton(this, x + 230 + bw / 2 + k * (bw + 12), ry, {
          w: bw,
          h: 64,
          label: it.label,
          size: 21,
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
    const stages = [{ id: 'random', label: 'ランダム' }, ...STAGES.map((s) => ({ id: s.id, label: s.name }))];
    row(y + 430, 'ステージ', stages.slice(0, 3), () => this.stageId, (v) => (this.stageId = v), 220, 'stage');
    row(y + 510, '', stages.slice(3), () => this.stageId, (v) => (this.stageId = v), 220, 'stage');
    // ステージは2段に分けたので、選択表示を両方の段で揃える
    const all = c.list.filter((o) => (o as Phaser.GameObjects.GameObject).name?.startsWith('stage-')) as NeonButton[];
    for (const b of all) {
      b.on('pointerdown', () => all.forEach((o) => o.setSelected(o.name === `stage-${this.stageId}`)));
    }
    c.add(new NeonButton(this, 640, y + 610, { w: 260, h: 60, label: '決定', size: 24, accent: COLORS.cyan, onPress: () => this.closeModal() }).setName('settings-ok'));
  }

  private start() {
    audio.resume();
    audio.select();
    const f = FORMATIONS.find((x) => x.id === this.formation)!;
    const config: BattleConfig = {
      mode: this.mode,
      team: save.team.map((s) => ({ tankId: s.tank, pilotId: s.pilot, unitUid: s.unit })),
      allyControl: this.allyControl,
      difficulty: this.difficulty,
      formation: this.mode === 'practice' ? '1' : this.formation,
      enemyCount: this.mode === 'practice' ? 1 : f.count,
      stageId: this.stageId,
    };
    this.scene.start('Battle', { config });
  }
}
