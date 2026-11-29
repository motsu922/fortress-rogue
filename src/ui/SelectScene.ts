import { awakening, canRaise, heroLevel, raiseSkill, resetSkills, skillLevelOf, skillPointsLeft, skillPointsSpent } from '../meta/progression';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { effectiveTankDef } from '../combat/loadout';
import type { BattleMode, Difficulty } from '../core/types';
import { PILOTS, PILOT_LIST } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { STAGES } from '../data/stages';
import { TANKS, TANK_LIST, weaponLabel } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { TEAM_SIZE, limitBreakOf } from '../meta/collection';
import { persist, save } from '../meta/store';
import { pilotTextureKey, PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { services } from './services';
import type { AllyControl, BattleConfig, EnemyFormation } from './services';
import { COLORS, NeonButton, drawFrame, textJP, textPX } from './widgets';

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
  private modal: Phaser.GameObjects.Container | null = null;
  private page = 0;
  private pages: TankId[][] = [];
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
    textJP(this, 24, 10, this.mode === 'vsAi' ? '編成' : '編成（練習）', 30, COLORS.yellow).setStroke('#1a0e06', 6);
    textJP(this, 150, 18, this.mode === 'vsAi' ? '枠を選んでキャラをタップ' : '1枠目のキャラで練習', 18, COLORS.text);
    textPX(this, 1256, 8, `${save.coins}`, 16, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1256, 32, '所持金貨', 14, COLORS.dim).setOrigin(1, 0);

    // ページ分け：基本の職業 → ガチャ限定（SSR → SR の順）
    const basic = TANK_LIST.filter((d) => !d.limited).map((d) => d.id);
    const limitedList = [...TANK_LIST.filter((d) => d.limited && d.rarity === 'SSR'), ...TANK_LIST.filter((d) => d.limited && d.rarity !== 'SSR')].map((d) => d.id);
    this.pages = [basic];
    for (let k = 0; k < limitedList.length; k += PER_PAGE) this.pages.push(limitedList.slice(k, k + PER_PAGE));
    this.page = Math.max(0, this.pages.findIndex((list) => list.includes(save.team[this.slot]?.tank)));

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
      const x = SLOT.x + i * (SLOT.w + SLOT.gap);
      const y = SLOT.y;
      const { w, h } = SLOT;
      const sel = i === this.slot;
      const active = i < count;
      const tank = TANKS[s.tank];
      const g = this.add.graphics();
      g.fillStyle(sel ? 0x4a3220 : 0x22160c, active ? 0.95 : 0.5);
      g.fillRoundedRect(x, y, w, h, 10);
      if (sel) {
        g.lineStyle(8, COLORS.cyan, 0.25);
        g.strokeRoundedRect(x - 3, y - 3, w + 6, h + 6, 12);
      }
      g.lineStyle(3, sel ? COLORS.cyan : COLORS.line, 1);
      g.strokeRoundedRect(x, y, w, h, 10);
      c.add(g);
      const zone = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        audio.resume();
        audio.select();
        if (this.slot === i) this.openHero(s.tank);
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
      c.add(textJP(this, x + 140, y + 52, `Lv${heroLevel(save, tank.id)}`, 18, COLORS.text));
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
    const cur = save.team[this.slot].tank;
    const list = this.pages[this.page];
    list.forEach((id, i) => {
      const def = TANKS[id];
      const x = CARD.x + (i % 5) * (CARD.w + CARD.gapX);
      const y = CARD.y + Math.floor(i / 5) * (CARD.h + CARD.gapY);
      const owned = !!save.tanks[id];
      const sel = id === cur;
      const inTeam = save.team.findIndex((s) => s.tank === id);
      const col = RARITY_COLOR[def.rarity];
      const g = this.add.graphics();
      g.fillStyle(sel ? 0x4a3220 : 0x24180e, owned ? 0.92 : 0.6);
      g.fillRoundedRect(x, y, CARD.w, CARD.h, 8);
      g.lineStyle(sel ? 4 : 2, sel ? col : owned ? COLORS.line : 0x3a2616, 1);
      g.strokeRoundedRect(x, y, CARD.w, CARD.h, 8);
      c.add(g);
      const img = unitImage(this, x + 62, y + CARD.h - 10, id, 0, 2.9 * PORTRAIT_SCALE);
      if (!owned) img.setTint(0x000000).setAlpha(0.6);
      c.add(img);
      c.add(textPX(this, x + 10, y + 8, def.rarity, 11, col));
      if (def.limited) c.add(textJP(this, x + CARD.w - 10, y + 6, '限定', 15, COLORS.yellow).setOrigin(1, 0));
      c.add(textJP(this, x + 122, y + 40, owned ? def.name : '？？？', 20, owned ? COLORS.text : COLORS.dim, { wordWrap: { width: CARD.w - 128, useAdvancedWrap: true } }));
      if (owned) c.add(textJP(this, x + 122, y + CARD.h - 34, `Lv${heroLevel(save, id)}`, 17, COLORS.dim));
      if (inTeam >= 0) c.add(textJP(this, x + CARD.w - 10, y + CARD.h - 34, inTeam === 0 ? 'リーダー' : `仲間${inTeam}`, 15, COLORS.cyan).setOrigin(1, 0));
      const zone = this.add.zone(x + CARD.w / 2, y + CARD.h / 2, CARD.w, CARD.h).setInteractive({ useHandCursor: owned });
      zone.on('pointerdown', () => {
        if (!owned) return;
        audio.resume();
        audio.select();
        this.openHero(id);
      });
      zone.setName(`tank-${id}`);
      c.add(zone);
    });
    const name = this.page === 0 ? '基本の職業' : `ガチャ限定 ${this.page}/${this.pages.length - 1}`;
    this.pageText.setText(`${name}（${this.page + 1}/${this.pages.length}）`);
  }

  // ---------- モーダル ----------

  /** 画面を暗くして大きなパネルを出す（後ろはタップできない） */
  private openModal(title: string, w = 1200, h = 660): { c: Phaser.GameObjects.Container; x: number; y: number; w: number; h: number } {
    this.closeModal();
    const c = this.add.container(0, 0).setDepth(100);
    const block = this.add.zone(640, 360, 1280, 720).setInteractive();
    const dim = this.add.graphics();
    dim.fillStyle(0x07040c, 0.78);
    dim.fillRect(0, 0, 1280, 720);
    const x = (1280 - w) / 2;
    const y = (720 - h) / 2;
    const g = this.add.graphics();
    drawFrame(g, x, y, w, h, 0.98);
    c.add([dim, block, g]);
    c.add(textJP(this, x + 28, y + 16, title, 28, COLORS.yellow).setStroke('#1a0e06', 6));
    c.add(new NeonButton(this, x + w - 80, y + 40, { w: 120, h: 54, label: '閉じる', size: 20, accent: COLORS.magenta, onPress: () => this.closeModal() }).setName('modal-close'));
    this.modal = c;
    return { c, x, y, w, h };
  }

  private closeModal() {
    this.modal?.destroy(true);
    this.modal = null;
  }

  /** キャラの詳細：性能・スキル（＋で上げる）・特性。「この枠に編成」で決める */
  private openHero(id: TankId) {
    const tank = TANKS[id];
    const col = RARITY_COLOR[tank.rarity];
    const { c, x, y } = this.openModal(tank.name);
    const s = save.team[this.slot];
    const pilot = s.pilot ? PILOTS[s.pilot] : null;
    const eff = effectiveTankDef(id, pilot?.id, limitBreakOf(save.tanks[id]), pilot ? limitBreakOf(save.pilots[pilot.id]) : 0);
    // 左：絵・名前・説明
    const lx = x + 40;
    c.add(textPX(this, lx, y + 74, tank.rarity, 14, col));
    c.add(textJP(this, lx + 60, y + 72, tank.role, 18, COLORS.dim));
    c.add(unitImage(this, lx + 150, y + 300, id, 0, 5.6 * PORTRAIT_SCALE));
    c.add(textJP(this, lx, y + 320, tank.description, 17, COLORS.text, { wordWrap: { width: 330, useAdvancedWrap: true }, lineSpacing: 4 }));

    // 中：性能・成長・スキル
    const mx = x + 410;
    c.add(textJP(this, mx, y + 72, '性能（装備の補正込み）', 18, COLORS.dim));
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
      const sy = y + 102 + Math.floor(k / 2) * 34;
      c.add(textJP(this, sx, sy, label, 20, COLORS.text));
      c.add(textJP(this, sx + 190, sy, val, 20, up ? COLORS.green : COLORS.text).setOrigin(1, 0));
    });
    const lv = heroLevel(save, id);
    const left = skillPointsLeft(save, id);
    const gy = y + 222;
    c.add(textJP(this, mx, gy, `Lv${lv}　覚醒${awakening(save, id)}　スキルポイント ${left}`, 20, left > 0 ? COLORS.yellow : COLORS.text));
    const sig = sigOf(id);
    tank.weapons.forEach((wid, k) => {
      const w = WEAPONS[wid];
      const sy = gy + 40 + k * 66;
      const sl = skillLevelOf(save, id, wid);
      const bg = this.add.graphics();
      bg.fillStyle(0x2a2036, 0.9);
      bg.fillRoundedRect(mx, sy, 420, 58, 8);
      c.add(bg);
      c.add(textJP(this, mx + 12, sy + 6, `${wid === sig ? '★' : '・'}${weaponLabel(tank, wid, w.name)}`, 21, wid === sig ? COLORS.yellow : COLORS.text));
      c.add(textJP(this, mx + 12, sy + 34, w.short, 13, COLORS.dim));
      c.add(textJP(this, mx + 300, sy + 16, `Lv${sl}`, 21, sl > 1 ? COLORS.green : COLORS.dim).setOrigin(1, 0));
      const btn = new NeonButton(this, mx + 366, sy + 29, {
        w: 96,
        h: 50,
        label: '＋',
        size: 26,
        accent: COLORS.green,
        onPress: () => {
          if (raiseSkill(save, id, wid)) {
            persist();
            this.openHero(id);
          }
        },
      }).setName(`skill-${k}`);
      btn.setEnabled(canRaise(save, id, wid));
      c.add(btn);
    });
    if (skillPointsSpent(save, id) > 0) {
      c.add(
        new NeonButton(this, mx + 350, y + 600, {
          w: 140,
          h: 48,
          label: '振り直し',
          size: 18,
          accent: COLORS.dim,
          onPress: () => {
            resetSkills(save, id);
            persist();
            this.openHero(id);
          },
        }).setName('skill-reset'),
      );
    }

    // 右：特性・編成ボタン
    const rx = x + 870;
    c.add(textJP(this, rx, y + 72, `特性【${tank.trait.name}】`, 20, COLORS.yellow));
    c.add(textJP(this, rx, y + 104, tank.trait.text, 17, COLORS.text, { wordWrap: { width: 300, useAdvancedWrap: true }, lineSpacing: 4 }));
    const sw = WEAPONS[sig];
    c.add(textJP(this, rx, y + 250, `★固有スキル【${weaponLabel(tank, sig, sw.name)}】`, 18, COLORS.yellow, { wordWrap: { width: 300, useAdvancedWrap: true } }));
    c.add(textJP(this, rx, y + 280, sw.description, 16, COLORS.text, { wordWrap: { width: 300, useAdvancedWrap: true }, lineSpacing: 3 }));
    const here = s.tank === id;
    const slotName = this.slot === 0 ? 'リーダー' : `仲間${this.slot}`;
    const pick = new NeonButton(this, rx + 150, y + 590, {
      w: 300,
      h: 72,
      label: here ? `${slotName}に編成中` : `${slotName}に編成`,
      size: 24,
      accent: COLORS.cyan,
      onPress: () => {
        if (here) return;
        save.team[this.slot].tank = id;
        persist();
        this.closeModal();
        this.refresh();
      },
    }).setName('hero-pick');
    pick.setSelected(here);
    c.add(pick);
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
      g.fillStyle(sel ? 0x4a3220 : 0x24180e, owned ? 0.95 : 0.6);
      g.fillRoundedRect(cx, cy, cw, ch, 8);
      g.lineStyle(sel ? 4 : 2, sel ? col : owned ? COLORS.line : 0x3a2616, 1);
      g.strokeRoundedRect(cx, cy, cw, ch, 8);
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
      team: save.team.map((s) => ({ tankId: s.tank, pilotId: s.pilot })),
      allyControl: this.allyControl,
      difficulty: this.difficulty,
      formation: this.mode === 'practice' ? '1' : this.formation,
      enemyCount: this.mode === 'practice' ? 1 : f.count,
      stageId: this.stageId,
    };
    this.scene.start('Battle', { config });
  }
}
