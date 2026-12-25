import type Phaser from 'phaser';
import { PLAYER_TEAM } from '../core/battle';
import type { ResultBattle as Battle } from '../core/battleResult';
import type { PerformanceRow } from '../core/contrib';
import { MOBS } from '../data/swarm';
import { TANKS } from '../data/tanks';
import { MELEE } from '../meta/melee';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { TEAM_MARK } from '../rendering/teamMark';
import type { BattleConfig } from './services';
import { METRICS } from './victoryShowcase';
import { COLORS, NeonButton, openModal, textJP } from './widgets';

export function matchOpponents(config: BattleConfig, battle: Battle) {
  if (config.mode !== 'vsAi' || config.story || config.event || config.dailyEvent || config.expedition) return [];
  const teams = [...new Set(battle.tanks.map(t => t.team))].filter(id => id !== PLAYER_TEAM);
  return teams.flatMap(id => {
    const name = config.arena?.name || config.melee?.names[id - 1] || (teams.length > 1 ? `敵チーム${id}` : '敵チーム');
    const rows = battle.contrib.performance(battle.tanks.filter(t => t.team === id).map(t => t.id));
    // 自由戦闘にレア敵が加わっても、4人ずつ表示。MVPはページで分けず陣営単位。
    const pages = Math.ceil(rows.length / 4);
    return Array.from({ length: pages }, (_, i) => ({
      id, label: name + (pages > 1 ? `  ${i + 1}/${pages}` : ''), rows: rows.slice(i * 4, i * 4 + 4),
    }));
  });
}

export function combatantName(battle: Battle, id: number) {
  const t = battle.tanks[id];
  return t.mob ? MOBS[t.mob.kind].name : TANKS[t.defId].name;
}

export function showMatchStats(scene: Phaser.Scene, battle: Battle, allies: PerformanceRow[],
  opponents: ReturnType<typeof matchOpponents>, onClose: () => void) {
  const m = openModal(scene, '敵味方の戦績', { w: 1120, h: 634, onClose });
  m.root.setName('match-modal');
  const content = scene.add.container(0, 0).setName('match-table');
  m.c.add(content);
  const label = (x: number, y: number, s: string, size: number, color: number, width: number, origin = .5) => {
    const text = textJP(scene, x, y, s, size, color).setOrigin(origin, .5);
    if (text.width > width) text.setScale(width / text.width, 1);
    content.add(text);
    return text;
  };
  const column = (i: number) => 543 + i * 170;
  const draw = (index: number) => {
    content.removeAll(true);
    const enemy = opponents[index];
    const rows = [...allies, ...enemy.rows];
    const g = scene.add.graphics();
    content.add(g);
    opponents.forEach((op, i) => {
      const x = 535 + (i - (opponents.length - 1) / 2) * 294;
      const color = MELEE.colors[op.id];
      const name = TEAM_MARK[op.id] + ' ' + op.label;
      if (opponents.length === 1) {
        label(640, 99, '対戦相手　' + name, 26, color, 650);
        return;
      }
      if (i === index) {
        g.fillStyle(color, .17).fillRoundedRect(x - 139, 76, 278, 48, 10);
        g.fillStyle(color).fillRect(x - 118, 122, 236, 3);
        label(x, 100, name, 22, color, 258);
      } else {
        const button = new NeonButton(scene, x, 100, { w: 278, h: 50, label: name, size: 20, accent: color, onPress: () => draw(i) });
        if (button.label.width > 246) button.label.setScale(246 / button.label.width, 1);
        content.add(button.setName('match-tab-' + i));
      }
    });
    label(275, 153, 'キャラクター', 21, COLORS.text, 240);
    const maxima = METRICS.map(([key]) => Math.max(1, ...rows.map(row => row[key])));
    METRICS.forEach(([, title, hex], i) => label(column(i), 153, title, 21, parseInt(hex.slice(1), 16), 163));
    const height = Math.min(76, Math.floor(460 / rows.length));
    const start = 180 + (460 - height * rows.length) / 2;
    rows.forEach((row, i) => {
      const ally = i < allies.length;
      const side = ally ? PLAYER_TEAM : enemy.id;
      const color = MELEE.colors[side];
      const y = start + (i + .5) * height + (ally ? 0 : 10);
      const top = y - height / 2;
      g.fillStyle(color, i % 2 ? .09 : .14).fillRoundedRect(110, top, 1060, height - 4, 8);
      g.fillStyle(color).fillRoundedRect(110, top, 5, height - 4, 2);
      label(152, y, ally ? '味方' : '敵', 20, color, 55);
      const unit = unitImage(scene, 216, y + height * .37, battle.tanks[row.id].defId, Math.min(2, side), 1.55 * PORTRAIT_SCALE);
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
  };
  draw(0);
}
