import { awakening, canRaise, heroLevel, raiseSkill, resetSkills, skillLevelOf, skillPointsLeft, skillPointsSpent } from '../meta/progression';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { effectiveTankDef } from '../combat/loadout';
import type { BattleMode, Difficulty } from '../core/types';
import { PILOTS, PILOT_LIST } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { STAGES } from '../data/stages';
import { TANKS, TANK_LIST, UNIT_SIZE, weaponLabel } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { TEAM_SIZE, limitBreakOf } from '../meta/collection';
import { persist, save } from '../meta/store';
import { barrelTextureKey, pilotTextureKey, PORTRAIT_SCALE, unitImage, weaponOrigin } from '../rendering/sprites';
import { sheetFor } from '../rendering/spriteSheets';
import { services } from './services';
import type { AllyControl, BattleConfig, EnemyFormation } from './services';
import { COLORS, NeonButton, panel, textJP, textPX } from './widgets';

export const RARITY_COLOR: Record<Rarity, number> = { R: 0x6ab0ff, SR: 0xd77bff, SSR: 0xffd84d };

const FORMATIONS: { id: EnemyFormation; label: string; count: number }[] = [
  { id: '3', label: '3体', count: 3 },
  { id: '4', label: '4体', count: 4 },
  { id: '3x2', label: '混戦', count: 6 },
  { id: 'boss', label: 'ボス', count: 3 },
];

/** 出陣準備：3人パーティを編成する（枠を選んでキャラクターと装備を割り当てる） */
export class SelectScene extends Phaser.Scene {
  private mode: BattleMode = 'vsAi';
  private difficulty: Difficulty = 'normal';
  private formation: EnemyFormation = '3';
  private allyControl: AllyControl = 'all';
  private stageId = 'random';
  private slot = 0;
  private detail!: Phaser.GameObjects.Container;
  private slots!: Phaser.GameObjects.Container;
  private tankCards: { g: Phaser.GameObjects.Graphics; id: TankId; x: number; y: number; page: number; parts: Phaser.GameObjects.GameObject[]; zone: Phaser.GameObjects.Zone }[] = [];
  /** 職業の一覧のページ（1ページ10人。1ページ目は基本の職業、2ページ目からはガチャ限定） */
  private page = 0;
  private pageText!: Phaser.GameObjects.Text;
  private pilotCards: { g: Phaser.GameObjects.Graphics; id: PilotId | null; x: number; y: number }[] = [];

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
    this.tankCards = [];
    this.pilotCards = [];
  }

  create() {
    services.bg?.setTheme('skyRuins');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.62);
    veil.fillRect(0, 0, 1280, 720);
    textPX(this, 24, 14, 'GUILD', 22, COLORS.cyan);
    textJP(this, 190, 16, this.mode === 'vsAi' ? '出陣準備 ─ 3人パーティを編成' : '出陣準備 ─ 練習モード（1枠目のキャラクターで出陣）', 17, COLORS.text);
    textPX(this, 1256, 14, `${save.coins}`, 16, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1256, 36, '所持金貨', 14, COLORS.dim).setOrigin(1, 0);

    this.slots = this.add.container(0, 0);

    // 機体（3x3）
    // ページ分け：基本の職業（1ページ目）→ ガチャ限定（SSR → SR の順、10人ずつ）
    const basic = TANK_LIST.filter((d) => !d.limited);
    const limitedList = [...TANK_LIST.filter((d) => d.limited && d.rarity === 'SSR'), ...TANK_LIST.filter((d) => d.limited && d.rarity !== 'SSR')];
    const pages: (typeof TANK_LIST)[] = [basic];
    for (let k = 0; k < limitedList.length; k += 10) pages.push(limitedList.slice(k, k + 10));
    const placed = pages.flatMap((list, page) => list.map((def, i) => ({ def, page, i })));
    // 選んでいる職業のページから始める
    this.page = Math.max(0, pages.findIndex((list) => list.some((d) => d.id === save.team[this.slot]?.tank)));
    placed.forEach(({ def, page, i }) => {
      const x = 24 + (i % 5) * 124;
      const y = 172 + Math.floor(i / 5) * 90;
      const g = this.add.graphics();
      const owned = !!save.tanks[def.id];
      const parts: Phaser.GameObjects.GameObject[] = [g];
      const img = unitImage(this, x + 59, y + 56, def.id, 0, 2 * PORTRAIT_SCALE);
      if (!owned) img.setTint(0x000000).setAlpha(0.6);
      parts.push(img);
      parts.push(textJP(this, x + 59, y + 61, owned ? def.name : '？？？', 15, owned ? COLORS.text : COLORS.dim).setOrigin(0.5, 0));
      parts.push(textPX(this, x + 5, y + 5, def.rarity, 9, RARITY_COLOR[def.rarity]));
      if (def.limited) parts.push(textJP(this, x + 113, y + 3, '限定', 13, COLORS.yellow).setOrigin(1, 0));
      const lb = limitBreakOf(save.tanks[def.id]);
      if (lb > 0) parts.push(textPX(this, x + 113, y + 20, `+${lb}`, 9, COLORS.yellow).setOrigin(1, 0));
      const zone = this.add.zone(x + 59, y + 42, 118, 84).setInteractive({ useHandCursor: owned });
      this.tankCards.push({ g, id: def.id, x, y, page, parts, zone });
      zone.on('pointerdown', () => {
        if (!owned) return;
        audio.resume();
        audio.select();
        save.team[this.slot].tank = def.id;
        persist();
        this.refresh();
      });
      zone.setName(`tank-${def.id}`);
    });
    // ページ送り
    const turn = (d: number) => {
      this.page = (this.page + d + pages.length) % pages.length;
      audio.select();
      this.showPage();
    };
    new NeonButton(this, 58, 378, { w: 80, h: 50, label: '◀', size: 22, accent: COLORS.dim, onPress: () => turn(-1) }).setName('page-prev');
    new NeonButton(this, 610, 378, { w: 80, h: 50, label: '▶', size: 22, accent: COLORS.dim, onPress: () => turn(1) }).setName('page-next');
    this.pageText = textJP(this, 334, 378, '', 18, COLORS.text).setOrigin(0.5);
    this.pageNames = pages.map((_, k) => (k === 0 ? '基本の職業' : `ガチャ限定 ${k}/${pages.length - 1}`));
    this.pageCount = pages.length;
    this.showPage();

    // パイロット（横一列＋「なし」）
    textJP(this, 24, 444, '装備品（1人1つ・同じ物は1人まで）', 15, COLORS.dim);
    [...PILOT_LIST.map((p) => p.id), null].forEach((pid, i) => {
      const x = 24 + i * 70;
      const y = 464;
      const g = this.add.graphics();
      this.pilotCards.push({ g, id: pid, x, y });
      if (pid === null) {
        textJP(this, x + 32, y + 32, 'なし', 16, COLORS.dim).setOrigin(0.5);
      } else {
        const pl = PILOTS[pid];
        const owned = !!save.pilots[pid];
        const img = this.add.image(x + 32, y + 32, pilotTextureKey(pid)).setScale(1.75);
        if (!owned) img.setTint(0x000000).setAlpha(0.55);
        textPX(this, x + 4, y + 4, pl.rarity, 7, RARITY_COLOR[pl.rarity]);
      }
      const owned = pid === null || !!save.pilots[pid];
      const zone = this.add.zone(x + 32, y + 32, 64, 64).setInteractive({ useHandCursor: owned });
      zone.on('pointerdown', () => {
        if (!owned) return;
        audio.resume();
        audio.select();
        // 同じパイロットは1枠のみ：他の枠から外して割り当てる
        if (pid) save.team.forEach((s, k) => k !== this.slot && s.pilot === pid && (s.pilot = null));
        save.team[this.slot].pilot = pid;
        persist();
        this.refresh();
      });
      zone.setName(pid ? `pilot-${pid}` : 'pilot-none');
    });

    this.detail = this.add.container(0, 0);
    this.buildOptions();

    new NeonButton(this, 100, 682, { w: 160, h: 54, label: '戻る', size: 22, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    new NeonButton(this, 885, 682, {
      w: 170,
      h: 54,
      label: 'ガチャ',
      sub: '召喚・宝箱',
      size: 20,
      accent: COLORS.yellow,
      onPress: () => this.scene.start('Gacha', { back: { scene: 'Select', data: { mode: this.mode } } }),
    });
    new NeonButton(this, 1130, 682, { w: 240, h: 58, label: '出陣', sub: 'いざ冒険へ', size: 26, accent: COLORS.red, onPress: () => this.start() }).setName('sortie');

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => this.start());
    kb?.on('keydown-ESC', () => this.scene.start('Title'));
    this.refresh();
  }

  private buildOptions() {
    const oy = 566;
    panel(this, 16, oy - 26, 1248, 58, COLORS.line, 0.85);
    const group = <T extends string>(x: number, label: string, items: { id: T; label: string }[], get: () => T, set: (v: T) => void, w: number, font: 'jp' | 'px' = 'jp') => {
      textJP(this, x, oy - 10, label, 16, COLORS.dim);
      const lw = label.length * 16 + 8;
      const btns: NeonButton[] = [];
      items.forEach((it, k) => {
        const b = new NeonButton(this, x + lw + w / 2 + k * (w + 6), oy + 3, {
          w,
          h: 42,
          label: it.label,
          font,
          size: font === 'px' ? 11 : 16,
          onPress: () => {
            set(it.id);
            btns.forEach((bb, j) => bb.setSelected(items[j].id === it.id));
          },
        });
        b.setSelected(get() === it.id);
        btns.push(b);
      });
    };
    if (this.mode === 'vsAi') {
      group<Difficulty>(36, '難易度', [{ id: 'easy', label: 'やさしい' }, { id: 'normal', label: 'ふつう' }, { id: 'hard', label: 'むずかしい' }], () => this.difficulty, (v) => (this.difficulty = v), 88);
      group<EnemyFormation>(398, '敵', FORMATIONS.map((f) => ({ id: f.id, label: f.label })), () => this.formation, (v) => (this.formation = v), 62);
      group<AllyControl>(722, '味方', [{ id: 'all', label: '3人とも操作' }, { id: 'leader', label: 'リーダーのみ' }], () => this.allyControl, (v) => (this.allyControl = v), 116);
    }
    // ステージ（下段）
    const stageIds = ['random', ...STAGES.map((s) => s.id)];
    const stageNames = ['ランダム', ...STAGES.map((s) => s.name)];
    const sb: NeonButton[] = [];
    stageIds.forEach((id, k) => {
      const b = new NeonButton(this, 248 + k * 104, 682, {
        w: 98,
        h: 46,
        label: stageNames[k],
        size: 14,
        accent: COLORS.cyan,
        onPress: () => {
          this.stageId = id;
          sb.forEach((x, j) => x.setSelected(stageIds[j] === id));
        },
      });
      b.setSelected(this.stageId === id);
      sb.push(b);
    });
  }

  /** 選択状態の表示を更新 */
  private pageNames: string[] = [];
  private pageCount = 1;
  private showPage() {
    for (const c of this.tankCards) {
      const on = c.page === this.page;
      for (const o of c.parts) (o as unknown as { setVisible(v: boolean): void }).setVisible(on);
      if (on) c.zone.setInteractive();
      else c.zone.disableInteractive();
    }
    this.pageText.setText(`${this.pageNames[this.page]}（${this.page + 1}/${this.pageCount}）`);
  }

  private refresh() {
    const cur = save.team[this.slot];
    for (const c of this.tankCards) {
      const sel = c.id === cur.tank;
      const owned = !!save.tanks[c.id];
      const col = RARITY_COLOR[TANKS[c.id].rarity];
      c.g.clear();
      c.g.fillStyle(sel ? 0x4a3220 : 0x24180e, owned ? 0.92 : 0.6);
      c.g.fillRoundedRect(c.x, c.y, 118, 84, 6);
      c.g.lineStyle(2, sel ? col : owned ? COLORS.line : 0x3a2616, 1);
      c.g.strokeRoundedRect(c.x, c.y, 118, 84, 6);
      c.g.setDepth(-1);
    }
    for (const c of this.pilotCards) {
      const sel = c.id === cur.pilot;
      const owned = c.id === null || !!save.pilots[c.id];
      const usedElsewhere = c.id !== null && save.team.some((s, k) => k !== this.slot && s.pilot === c.id);
      const col = c.id ? RARITY_COLOR[PILOTS[c.id].rarity] : COLORS.dim;
      c.g.clear();
      c.g.fillStyle(sel ? 0x4a3220 : 0x24180e, owned ? 0.92 : 0.6);
      c.g.fillRoundedRect(c.x, c.y, 64, 64, 6);
      c.g.lineStyle(sel ? 3 : 2, sel ? col : usedElsewhere ? COLORS.yellow : owned ? COLORS.line : 0x3a2616, usedElsewhere ? 0.6 : 1);
      c.g.strokeRoundedRect(c.x, c.y, 64, 64, 6);
      c.g.setDepth(-1);
    }
    this.drawSlots();
    this.drawDetail();
  }

  /** 3つの編成枠（タップで編集する枠を切り替え） */
  private drawSlots() {
    const c = this.slots;
    c.removeAll(true);
    const count = this.mode === 'practice' ? 1 : TEAM_SIZE;
    for (let i = 0; i < TEAM_SIZE; i++) {
      const s = save.team[i];
      const x = 24 + i * 412;
      const y = 56;
      const w = 400;
      const h = 104;
      const sel = i === this.slot;
      const active = i < count;
      const g = this.add.graphics();
      g.fillStyle(sel ? 0x4a3220 : 0x22160c, active ? 0.95 : 0.5);
      g.fillRoundedRect(x, y, w, h, 8);
      if (sel) {
        g.lineStyle(8, COLORS.cyan, 0.2);
        g.strokeRoundedRect(x - 3, y - 3, w + 6, h + 6, 10);
      }
      g.lineStyle(2, sel ? COLORS.cyan : COLORS.line, 1);
      g.strokeRoundedRect(x, y, w, h, 8);
      c.add(g);
      const tank = TANKS[s.tank];
      c.add(textPX(this, x + 10, y + 8, `${i + 1}`, 14, sel ? COLORS.cyan : COLORS.dim));
      c.add(textJP(this, x + 32, y + 6, i === 0 ? 'リーダー' : `仲間${i}`, 13, COLORS.dim));
      c.add(unitImage(this, x + 74, y + 92, s.tank, 0, 2 * PORTRAIT_SCALE));
      c.add(textJP(this, x + 140, y + 24, tank.name, 17, RARITY_COLOR[tank.rarity]));
      c.add(textJP(this, x + 140, y + 48, `固有スキル：${weaponLabel(tank, tank.signature ?? tank.weapons[tank.weapons.length - 1], WEAPONS[tank.signature ?? tank.weapons[tank.weapons.length - 1]].name)}`, 14, COLORS.dim));
      if (s.pilot) {
        const p = PILOTS[s.pilot];
        c.add(this.add.image(x + 160, y + 82, pilotTextureKey(s.pilot)).setScale(0.9));
        c.add(textJP(this, x + 182, y + 72, `${p.name}（${p.skillText}）`, 14, COLORS.green, { wordWrap: { width: 220, useAdvancedWrap: true } }));
      } else {
        c.add(textJP(this, x + 140, y + 74, '装備なし', 14, COLORS.dim));
      }
      if (!active) c.add(textJP(this, x + w - 10, y + 8, '練習では出陣しない', 13, COLORS.dim).setOrigin(1, 0));
      const zone = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        audio.select();
        this.slot = i;
        this.refresh();
      });
      zone.setName(`slot-${i}`);
      c.add(zone);
    }
  }

  private drawDetail() {
    const d = this.detail;
    d.removeAll(true);
    const s = save.team[this.slot];
    const tank = TANKS[s.tank];
    const pilot = s.pilot ? PILOTS[s.pilot] : null;
    const tlb = limitBreakOf(save.tanks[tank.id]);
    const plb = pilot ? limitBreakOf(save.pilots[pilot.id]) : 0;
    const eff = effectiveTankDef(tank.id, pilot?.id, tlb, plb);
    const x0 = 652;
    const y0 = 172;
    const W = 612;
    const H = 264;
    const col = RARITY_COLOR[tank.rarity];
    const g = this.add.graphics();
    g.fillStyle(0x211a2e, 0.92);
    g.fillRoundedRect(x0, y0, W, H, 8);
    g.lineStyle(2, col, 0.9);
    g.strokeRoundedRect(x0, y0, W, H, 8);
    g.fillStyle(col, 0.12);
    g.fillRect(x0 + 2, y0 + 2, 190, H - 4);
    d.add(g);
    // 機体プレビュー（整数倍拡大）
    const px = x0 + 96;
    const py = y0 + 104;
    d.add(this.add.image(px + (tank.barrel.pivotX * 3) / UNIT_SIZE, py + (tank.barrel.pivotY * 3) / UNIT_SIZE, barrelTextureKey(tank.id, 0)).setOrigin(weaponOrigin(tank), 0.5).setScale(3 * PORTRAIT_SCALE).setRotation(-0.55).setVisible(!sheetFor(tank.id) || !!sheetFor(tank.id)!.def.weaponLayer));
    d.add(unitImage(this, px, py, tank.id, 0, 3 * PORTRAIT_SCALE));
    d.add(textPX(this, x0 + 10, y0 + 10, tank.rarity, 12, col));
    d.add(textJP(this, x0 + 182, y0 + 8, tank.role, 14, COLORS.text).setOrigin(1, 0));
    d.add(textJP(this, px, y0 + 110, tank.name, 20, col).setOrigin(0.5, 0));
    d.add(textPX(this, px, y0 + 136, `${tank.nameEn}${tlb ? `  +${tlb}` : ''}`, 9, COLORS.dim).setOrigin(0.5, 0));
    d.add(textJP(this, px, y0 + 152, tank.description, 13, COLORS.dim, { wordWrap: { width: 180, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));

    // 実効性能（パイロット補正込み）
    const sx = x0 + 204;
    d.add(textJP(this, sx, y0 + 8, '性能（補正込み・緑は強化）', 14, COLORS.dim));
    // 2列×3行（スマホでも読める大きさ）
    const row = (k: number, label: string, _base: string, val: string, up: boolean) => {
      const cx = sx + (k % 2) * 124;
      const yy = y0 + 32 + Math.floor(k / 2) * 26;
      d.add(textJP(this, cx, yy, label, 16, COLORS.text));
      d.add(textPX(this, cx + 116, yy + 3, val, 12, up ? COLORS.green : COLORS.text).setOrigin(1, 0));
    };
    const fmt = (v: number) => v.toFixed(2);
    row(0, 'HP', `${tank.maxHp}`, `${eff.maxHp}`, eff.maxHp > tank.maxHp);
    row(1, '攻撃力', `×${fmt(tank.firepower)}`, `×${fmt(eff.firepower)}`, eff.firepower > tank.firepower + 1e-9);
    row(2, '移動力', `${tank.moveRange}`, `${eff.moveRange}`, eff.moveRange > tank.moveRange);
    row(3, '待ち時間', `×${fmt(tank.delayMult)}`, `×${fmt(eff.delayMult)}`, eff.delayMult < tank.delayMult - 1e-9);
    row(4, '破壊力', `×${fmt(tank.craterMult)}`, `×${fmt(eff.craterMult)}`, eff.craterMult > tank.craterMult + 1e-9);
    // 成長：レベル・覚醒・スキルポイント。わざごとのスキルレベルを ＋ で上げる（★＝固有スキル）
    const wy = y0 + 112;
    const lv = heroLevel(save, tank.id);
    const left = skillPointsLeft(save, tank.id);
    d.add(textJP(this, sx, wy, `Lv${lv}  覚醒${awakening(save, tank.id)}  SP ${left}`, 16, left > 0 ? COLORS.yellow : COLORS.dim));
    const sig = tank.signature ?? tank.weapons[tank.weapons.length - 1];
    tank.weapons.forEach((wid, k) => {
      const w = WEAPONS[wid];
      const yy = wy + 28 + k * 32;
      const sl = skillLevelOf(save, tank.id, wid);
      d.add(textJP(this, sx, yy, `${wid === sig ? '★' : '・'}${weaponLabel(tank, wid, w.name)}`, 16, wid === sig ? COLORS.yellow : COLORS.text));
      d.add(textPX(this, sx + 186, yy + 3, `Lv${sl}`, 11, sl > 1 ? COLORS.green : COLORS.dim).setOrigin(1, 0));
      const btn = new NeonButton(this, sx + 220, yy + 10, {
        w: 50,
        h: 30,
        label: '＋',
        size: 18,
        accent: COLORS.green,
        onPress: () => {
          if (raiseSkill(save, tank.id, wid)) {
            persist();
            this.drawDetail();
          }
        },
      }).setName(`skill-${k}`);
      btn.setEnabled(canRaise(save, tank.id, wid));
      d.add(btn);
    });
    if (skillPointsSpent(save, tank.id) > 0) {
      d.add(
        new NeonButton(this, sx + 210, wy + 9, {
          w: 70,
          h: 28,
          label: '振り直し',
          size: 13,
          accent: COLORS.dim,
          onPress: () => {
            resetSkills(save, tank.id);
            persist();
            this.drawDetail();
          },
        }).setName('skill-reset'),
      );
    }
    d.add(textJP(this, sx, y0 + 226, `特性【${tank.trait.name}】${tank.trait.text}`, 13, COLORS.text, { wordWrap: { width: 240, useAdvancedWrap: true } }));

    // パイロット
    const pxx = x0 + 518;
    const pg = this.add.graphics();
    const pcol = pilot ? RARITY_COLOR[pilot.rarity] : COLORS.line;
    pg.fillStyle(0x1e140a, 1);
    pg.fillRoundedRect(pxx - 52, y0 + 12, 104, 104, 6);
    pg.lineStyle(2, pcol, 1);
    pg.strokeRoundedRect(pxx - 52, y0 + 12, 104, 104, 6);
    d.add(pg);
    if (pilot) {
      d.add(this.add.image(pxx, y0 + 64, pilotTextureKey(pilot.id)).setScale(3));
      d.add(textPX(this, pxx - 46, y0 + 18, pilot.rarity, 10, pcol));
      d.add(textJP(this, pxx, y0 + 122, `${pilot.name}${plb ? ` +${plb}` : ''}`, 17, pcol).setOrigin(0.5, 0));
      d.add(textJP(this, pxx, y0 + 144, pilot.title, 13, COLORS.dim).setOrigin(0.5, 0));
      d.add(textJP(this, pxx, y0 + 162, `【${pilot.skillName}】`, 15, COLORS.text).setOrigin(0.5, 0));
      d.add(textJP(this, pxx, y0 + 182, pilot.skillText, 14, COLORS.green, { wordWrap: { width: 132, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
    } else {
      d.add(textJP(this, pxx, y0 + 64, '空き', 18, COLORS.dim).setOrigin(0.5));
      d.add(textJP(this, pxx, y0 + 130, '装備なし', 15, COLORS.dim).setOrigin(0.5, 0));
      d.add(textJP(this, pxx, y0 + 156, '下の一覧から選ぶと\n装備します', 14, COLORS.dim).setOrigin(0.5, 0));
    }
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
