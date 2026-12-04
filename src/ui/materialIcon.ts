/**
 * 強化の素材のアイコン（コードで描く。書は表紙の色、石は宝石の形）。中心 x, y・大きさ size。
 * 絵（public/sprites/items/{id}.png → テクスチャ mat_{id}）を使う。読み込めない時はコードで描いた形。
 */
import Phaser from 'phaser';
import { MATERIALS, MATERIAL_LIST } from '../data/materials';
import type { MaterialId } from '../data/materials';

export const materialTexKey = (id: string) => `mat_${id}`;

const shade = (c: number, k: number) => {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const b = Math.min(255, Math.round((c & 255) * k));
  return (r << 16) | (g << 8) | b;
};

/** 起動時に読み込む */
export function loadMaterialImages(scene: Phaser.Scene) {
  for (const m of MATERIAL_LIST) scene.load.image(materialTexKey(m.id), `sprites/items/${m.id}.png`);
}

export function materialIcon(scene: Phaser.Scene, x: number, y: number, id: MaterialId, size: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (scene.textures.exists(materialTexKey(id))) {
    c.add(scene.add.image(0, 0, materialTexKey(id)).setDisplaySize(size, size));
    return c;
  }
  const m = MATERIALS[id];
  const g = scene.add.graphics();
  const s = size / 2;
  if (m.kind === 'book') {
    // 本：ページ（白）・表紙（色）・背（濃い色）・金の飾り
    g.fillStyle(0x1a0e06, 0.9).fillRoundedRect(-s * 0.72, -s * 0.86, s * 1.5, s * 1.78, s * 0.12);
    g.fillStyle(0xf4ead0).fillRect(-s * 0.5, -s * 0.66, s * 1.12, s * 1.42);
    g.fillStyle(m.color).fillRoundedRect(-s * 0.66, -s * 0.8, s * 1.18, s * 1.5, s * 0.1);
    g.fillStyle(shade(m.color, 0.6)).fillRect(-s * 0.66, -s * 0.8, s * 0.22, s * 1.5);
    g.lineStyle(Math.max(1, s * 0.07), 0xffd870).strokeRect(-s * 0.32, -s * 0.5, s * 0.7, s * 0.9);
    g.fillStyle(0xffd870).fillCircle(s * 0.03, -s * 0.05, s * 0.14);
  } else {
    // 宝石：六角形の面に明るい切り子
    const pts = [0, -0.9, 0.78, -0.4, 0.78, 0.45, 0, 0.92, -0.78, 0.45, -0.78, -0.4].map((v) => v * s);
    const poly = (p: number[]) => {
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.closePath();
    };
    g.fillStyle(0x1a0e06, 0.9);
    poly(pts.map((v) => v * 1.12));
    g.fillPath();
    g.fillStyle(shade(m.color, 0.7));
    poly(pts);
    g.fillPath();
    g.fillStyle(m.color);
    poly([0, -0.9 * s, 0.78 * s, -0.4 * s, 0, 0.1 * s, -0.78 * s, -0.4 * s]);
    g.fillPath();
    g.fillStyle(0xffffff, 0.6);
    poly([-0.1 * s, -0.7 * s, 0.35 * s, -0.45 * s, -0.05 * s, -0.2 * s]);
    g.fillPath();
  }
  c.add(g);
  return c;
}
