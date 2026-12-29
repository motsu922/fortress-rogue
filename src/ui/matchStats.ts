import { portraitPage, band, row } from './portraitLayout';
import type Phaser from 'phaser';
import { PLAYER_TEAM } from '../core/types';
import type { ResultBattle as Battle } from '../core/battleResult';
import type { PerformanceRow } from '../core/contrib';
import { TANKS } from '../data/tanks';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import type { BattleConfig } from './services';
import { METRICS } from './victoryShowcase';
import { COLORS, openModal, textJP } from './widgets';

/** 自分・相手の色 */
const SIDE_COLOR = [0x7fe8ff, 0xff6a5a];

/** 対戦の相手チームの戦績。対戦以外は無し */
export function matchOpponent(config: BattleConfig, battle: Battle) {
  if (!config.arena) return null;
  return { name: config.arena.name, rows: battle.contrib.performance(battle.tanks.filter(t => t.team !== PLAYER_TEAM).map(t => t.id)) };
}

export const combatantName = (battle: Battle, id: number) => TANKS[battle.tanks[id].defId].name;

export function showMatchStats(scene: Phaser.Scene, battle: Battle, allies: PerformanceRow[],
  enemy: NonNullable<ReturnType<typeof matchOpponent>>, onClose: () => void) {
  const m = openModal(scene, '敵味方の戦績', { w: 1120, h: 634, onClose });
  m.root.setName('match-modal');
  portraitPage(scene,[band(75,128,268,1012),band(128,664,100,795),row([100,128,455,664],[795,128,1165,664])],m.root);
  const content = scene.add.container(0, 0).setName('match-table');
  m.c.add(content);
  const label = (x: number, y: number, s: string, size: number, color: number, width: number, origin = .5) => {
    const text = textJP(scene, x, y, s, size, color).setOrigin(origin, .5);
    if (text.width > width) text.setScale(width / text.width, 1);
    content.add(text);
    return text;
  };
  const column = (i: number) => 543 + i * 170;
  const rows = [...allies, ...enemy.rows];
  const g = scene.add.graphics();
  content.add(g);
  label(640, 99, '対戦相手　' + enemy.name, 26, SIDE_COLOR[1], 650);
  label(275, 153, 'キャラクター', 21, COLORS.text, 240);
  const maxima = METRICS.map(([key]) => Math.max(1, ...rows.map(row => row[key])));
  METRICS.forEach(([, title, hex], i) => label(column(i), 153, title, 21, parseInt(hex.slice(1), 16), 163));
  const height = Math.min(76, Math.floor(460 / rows.length));
  const start = 180 + (460 - height * rows.length) / 2;
  rows.forEach((row, i) => {
    const ally = i < allies.length;
    const side = ally ? 0 : 1;
    const color = SIDE_COLOR[side];
    const y = start + (i + .5) * height + (ally ? 0 : 10);
    const top = y - height / 2;
    g.fillStyle(color, i % 2 ? .09 : .14).fillRoundedRect(110, top, 1060, height - 4, 8);
    g.fillStyle(color).fillRoundedRect(110, top, 5, height - 4, 2);
    label(152, y, ally ? '味方' : '敵', 20, color, 55);
    const unit = unitImage(scene, 216, y + height * .37, battle.tanks[row.id].defId, side, 1.55 * PORTRAIT_SCALE);
    unit.setScale(unit.scaleX * Math.min(1, (height - 5) / unit.displayHeight, 76 / unit.displayWidth));
    content.add(unit);
    label(259, y, combatantName(battle, row.id), 23, COLORS.text, row.mvp ? 124 : 187, 0);
    if (row.mvp) {
      g.fillStyle(0x68431d).fillRoundedRect(389, y - 16, 61, 30, 7);
      g.lineStyle(1.5, 0xffcf66).strokeRoundedRect(389, y - 16, 61, 30, 7);
      label(420, y, 'MVP', 19, 0xffe582, 57).setName('match-mvp-' + row.id);
    }
    METRICS.forEach(([key, , hex], j) => {
      const x = column(j), value = row[key], tint = parseInt(hex.slice(1), 16);
      label(x, y - 5, value.toLocaleString('ja-JP'), 27, value ? tint : 0xb7b3c8, 144).setName(`match-${row.id}-${key}`);
      g.fillStyle(0x0f0e22, .68).fillRect(x - 64, y + 15, 128, 4);
      if (value) g.fillStyle(tint, .85).fillRect(x - 64, y + 15, 128 * value / maxima[j], 4);
    });
  });
}
