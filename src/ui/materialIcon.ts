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

/** オーブの品（DECISIONS 419） */
export type OrbItemId = 'orb_shard' | 'orb' | 'awaken_stone' | 'reforge_stone';
/**
 * 絵がそろったオーブの品（public/sprites/items/{id}.png）。ここに足した物だけ起動時に読む。
 * 無い物はコードで描いた仮の形で出す
 */
export const ORB_ART: OrbItemId[] = ['orb_shard', 'orb', 'awaken_stone', 'reforge_stone'];
export function loadOrbImages(scene: Phaser.Scene) {
  for (const id of ORB_ART) scene.load.image(materialTexKey(id), `sprites/items/${id}.png`);
}

const ORB_COLOR: Record<OrbItemId, number> = { orb_shard: 0x8fd8ff, orb: 0x6aa8ff, awaken_stone: 0xff6a8a, reforge_stone: 0x7fe0a0 };

/** オーブの品のアイコン（中心 x, y・大きさ size） */
export function orbIcon(scene: Phaser.Scene, x: number, y: number, id: OrbItemId, size: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (scene.textures.exists(materialTexKey(id))) {
    c.add(scene.add.image(0, 0, materialTexKey(id)).setDisplaySize(size, size));
    return c;
  }
  const g = scene.add.graphics();
  const s = size / 2;
  const col = ORB_COLOR[id];
  const poly = (p: number[]) => {
    g.beginPath();
    g.moveTo(p[0] * s, p[1] * s);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * s, p[i + 1] * s);
    g.closePath();
    g.fillPath();
  };
  if (id === 'orb') {
    // 光る玉
    g.fillStyle(col, 0.25).fillCircle(0, 0, s * 0.95);
    g.fillStyle(0x1a0e06, 0.9).fillCircle(0, 0, s * 0.78);
    g.fillStyle(shade(col, 0.6)).fillCircle(0, 0, s * 0.7);
    g.fillStyle(col).fillCircle(-s * 0.08, -s * 0.08, s * 0.56);
    g.fillStyle(0xffffff, 0.7).fillCircle(-s * 0.26, -s * 0.28, s * 0.16);
  } else if (id === 'orb_shard') {
    // 割れたかけら3つ
    g.fillStyle(0x1a0e06, 0.9);
    poly([-0.75, 0.1, -0.25, -0.7, 0.05, 0.05, -0.4, 0.6]);
    g.fillStyle(col);
    poly([-0.66, 0.08, -0.26, -0.56, -0.02, 0.04, -0.4, 0.48]);
    g.fillStyle(shade(col, 0.7));
    poly([0.05, -0.2, 0.6, -0.75, 0.78, 0.0, 0.3, 0.3]);
    poly([0.0, 0.4, 0.45, 0.25, 0.55, 0.8, 0.1, 0.82]);
    g.fillStyle(0xffffff, 0.6);
    poly([-0.4, -0.2, -0.28, -0.42, -0.2, -0.16]);
  } else {
    // 石：ひし形の宝石（覚醒石は赤、錬成石は緑）
    g.fillStyle(0x1a0e06, 0.9);
    poly([0, -0.98, 0.72, 0, 0, 0.98, -0.72, 0]);
    g.fillStyle(shade(col, 0.65));
    poly([0, -0.86, 0.62, 0, 0, 0.86, -0.62, 0]);
    g.fillStyle(col);
    poly([0, -0.86, 0.62, 0, 0, 0.2, -0.62, 0]);
    g.fillStyle(0xffffff, 0.6);
    poly([-0.12, -0.6, 0.12, -0.42, -0.14, -0.2]);
    if (id === 'reforge_stone') {
      g.lineStyle(Math.max(1, s * 0.09), 0xffffff, 0.85);
      g.beginPath();
      g.arc(0, 0.1 * s, 0.3 * s, Math.PI * 1.1, Math.PI * 2.4);
      g.strokePath();
    }
  }
  c.add(g);
  return c;
}
