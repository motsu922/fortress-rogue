import type Phaser from 'phaser';
import { MELEE } from '../meta/melee';

export const TEAM_MARK = ['◆', '▲', '●', '■'] as const;

/** 混戦では英雄の外見や背景にかかわらず、組の色と形を同じにする。 */
export function teamMark(g: Phaser.GameObjects.Graphics, team: number, x: number, y: number, size: number) {
  const face = (r: number, color: number) => {
    g.fillStyle(color);
    switch (TEAM_MARK[team]) {
      case '◆':
        g.fillTriangle(x, y - r, x - r, y, x + r, y);
        g.fillTriangle(x, y + r, x - r, y, x + r, y);
        break;
      case '▲': g.fillTriangle(x, y - r, x - r, y + r * 0.8, x + r, y + r * 0.8); break;
      case '●': g.fillCircle(x, y, r * 0.9); break;
      case '■': g.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); break;
    }
  };
  face(size + 2, 0x150e26);
  face(size, MELEE.colors[team]);
}
