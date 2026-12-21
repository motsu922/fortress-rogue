/**
 * 図鑑：英雄・装備・魔物の一覧（手に入れた／倒したものは姿と名前、まだのものは影）。
 * 集めた数の節目で報酬を受け取れる。DECISIONS 194。
 */
import Phaser from 'phaser';
import { heroTypeIcon } from './heroType';
import { menuDock } from './menuDock';
import { audio } from '../audio/audio';
import { CODEX_KINDS, CODEX_MILESTONES } from '../data/codex';
import type { CodexKind } from '../data/codex';
import { PILOT_LIST } from '../data/pilots';
import { HERO_LIST, MONSTER_LIST, type TankId } from '../data/tanks';
import { claimMilestone, codexCount, codexOf, codexTotal, milestoneNeed, milestoneStatus } from '../meta/codex';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { walletBar } from './currency';
import { gearIcon } from './gearIcon';
import { rewardRow, rewardText } from './rewardRow';
import { loadMenuBg, menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, textJP, textPX } from './widgets';

const RARITY_ORDER = { SSR: 0, SR: 1, R: 2 } as const;
const COLS = 8;
const CELL_W = 100;
const CELL_H = 86;
const GRID_X = 36;
const GRID_Y = 128;

export class CollectionScene extends Phaser.Scene {
  private kind: CodexKind = 'hero';
  private toastText: string | null = null;

  constructor() {
    super('Collection');
  }

  init(data: { kind?: CodexKind; toast?: string }) {
    this.kind = data?.kind ?? 'hero';
    this.toastText = data?.toast ?? null;
  }

  preload() {
    loadMenuBg(this, 'guild');
  }

  create() {
    fadeIn(this);
    if (!menuBg(this, 'guild')) services.bg?.setTheme('twilightHighland');
    const veil = this.add.graphics();
    veil.fillStyle(0x10081a, 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    headerBar(this, '図鑑', '集めた英雄・装備、倒した魔物。数の節目で報酬');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });
    codexOf(save);
    // 種類のタブ
    CODEX_KINDS.forEach((k, i) => {
      const on = k.kind === this.kind;
      new NeonButton(this, 140 + i * 210, 96, {
        w: 196,
        h: 46,
        label: `${k.label} ${codexCount(save, k.kind)}/${codexTotal(k.kind)}`,
        size: 18,
        accent: on ? COLORS.yellow : COLORS.dim,
        onPress: () => {
          if (on) return;
          audio.select();
          this.scene.restart({ kind: k.kind });
        },
      }).setName(`codex-tab-${k.kind}`);
    });
    this.drawGrid();
    this.drawMilestones();
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') }).setName('codex-back');
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
    if (this.toastText) this.toast(this.toastText);
  }

  /** 左：一覧（8列）。まだのものは影と「？？？」 */
  private drawGrid() {
    const c = codexOf(save);
    type Cell = { id: string; hero?: TankId; name: string; rarity: 'R' | 'SR' | 'SSR' | 'plain'; known: boolean; note?: string; draw: (x: number, y: number, known: boolean) => Phaser.GameObjects.GameObject };
    let cells: Cell[];
    if (this.kind === 'hero') {
      const seen = new Set(c.heroes);
      cells = [...HERO_LIST]
        .sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity])
        .map((t) => ({ id: t.id, hero: t.id, name: t.name, rarity: t.rarity, known: seen.has(t.id), draw: (x, y) => unitImage(this, x, y, t.id, 0, 1.4 * PORTRAIT_SCALE) }));
    } else if (this.kind === 'gear') {
      const seen = new Set(c.gear);
      // 装備は1つずつレアリティが違う（強さの点数で決まる）ので、図鑑は種類だけ：枠の色なし（DECISIONS 308）
      cells = [...PILOT_LIST].map((p) => ({ id: p.id, name: p.name, rarity: 'plain' as const, known: seen.has(p.id), draw: (x, y) => gearIcon(this, x, y - 22, p.id, 52) }));
    } else {
      cells = MONSTER_LIST.map((m) => ({
        id: m.id,
        name: m.name,
        rarity: m.boss ? 'SSR' : 'R',
        known: (c.kills[m.id] ?? 0) > 0,
        note: (c.kills[m.id] ?? 0) > 0 ? `討伐 ${c.kills[m.id]}` : undefined,
        draw: (x, y) => unitImage(this, x, y, m.id, 1, (m.boss ? 0.55 : 1.3) * PORTRAIT_SCALE).setFlipX(true),
      }));
    }
    const g = this.add.graphics();
    cells.forEach((cell, i) => {
      const x = GRID_X + (i % COLS) * CELL_W;
      const y = GRID_Y + Math.floor(i / COLS) * CELL_H;
      drawCard(g, x, y, CELL_W - 8, CELL_H - 8, cell.known ? cell.rarity : 'plain', { dim: !cell.known });
      const cx = x + (CELL_W - 8) / 2;
      const img = cell.draw(cx, y + 56, cell.known) as Phaser.GameObjects.Image | Phaser.GameObjects.Container;
      if (!cell.known) {
        if ('setTint' in img) (img as Phaser.GameObjects.Image).setTint(0x000000);
        else (img as Phaser.GameObjects.Container).list.forEach((o) => (o as Phaser.GameObjects.Image).setTint?.(0x000000));
        img.setAlpha(0.55);
      }
      const nm = textJP(this, cx, y + 60, cell.known ? cell.name : '？？？', 12, cell.known ? COLORS.text : COLORS.dim).setOrigin(0.5, 0).setStroke('#1a0e06', 3);
      if (nm.width > CELL_W - 14) nm.setScale((CELL_W - 14) / nm.width);
      if (cell.hero && cell.known) heroTypeIcon(this, cell.hero, x + 16, y + 16, 26);
      if (cell.note) textJP(this, x + CELL_W - 14, y + 6, cell.note, 11, COLORS.yellow).setOrigin(1, 0).setStroke('#1a0e06', 3);
    });
  }

  /** 右：集めた数と、節目の報酬（受け取る） */
  private drawMilestones() {
    const kind = this.kind;
    const def = CODEX_KINDS.find((k) => k.kind === kind)!;
    const g = this.add.graphics();
    drawCard(g, 860, 124, 390, 516, 'SR');
    const have = codexCount(save, kind);
    const total = codexTotal(kind);
    textJP(this, 1055, 140, kind === 'monster' ? '倒した魔物の種類' : `集めた${def.label}`, 17, COLORS.dim).setOrigin(0.5, 0);
    textPX(this, 1055, 166, `${have} / ${total}`, 34, COLORS.yellow).setOrigin(0.5, 0).setName('codex-count');
    const ms = CODEX_MILESTONES[kind];
    const step = Math.min(56, 400 / ms.length);
    ms.forEach((m, i) => {
      const y = 236 + i * step;
      const need = milestoneNeed(kind, m);
      const st = milestoneStatus(save, kind, m);
      const rg = this.add.graphics();
      rg.fillStyle(st === 'ready' ? 0x3a2a10 : 0x140a1c, 0.85).fillRoundedRect(874, y - step / 2 + 3, 362, step - 6, 8);
      textJP(this, 886, y, m.need === 'all' ? '全部' : `${need}${def.unit}`, 16, st === 'claimed' ? COLORS.dim : COLORS.text).setOrigin(0, 0.5);
      const row = this.add.container(0, 0);
      const w = rewardRow(this, m.reward, 0, 0, 20, row, 13);
      row.setPosition(946, y);
      if (w > 180) row.setScale(180 / w);
      if (st === 'claimed') row.setAlpha(0.4);
      if (st === 'ready') {
        new NeonButton(this, 1184, y, {
          w: 92,
          h: Math.min(40, step - 10),
          label: '受け取る',
          size: 14,
          accent: COLORS.yellow,
          onPress: () => {
            const bag = claimMilestone(save, kind, i);
            if (!bag) return;
            audio.select();
            persist();
            this.scene.restart({ kind, toast: `${m.need === 'all' ? '全部' : `${need}${def.unit}`}の報酬！\n${rewardText(bag)}` });
          },
        }).setName(`codex-claim-${kind}-${i}`);
      } else textJP(this, 1184, y, st === 'claimed' ? '済' : `あと${need - have}`, 14, st === 'claimed' ? COLORS.green : COLORS.dim).setOrigin(0.5);
    });
  }

  private toast(text: string) {
    const t = textJP(this, 640, 360, text, 26, COLORS.yellow).setOrigin(0.5).setAlign('center').setStroke('#1a0e06', 8).setDepth(100);
    this.tweens.add({ targets: t, y: 320, alpha: 0, delay: 1100, duration: 500, onComplete: () => t.destroy() });
  }
}
