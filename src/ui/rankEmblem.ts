/**
 * 対戦のランクの紋章（public/sprites/ranks/rank_{id}.png → テクスチャ rank_{id}）。DECISIONS 466。
 * 絵が読めない時は、ランクの色の盾をコードで描く
 */
import Phaser from 'phaser';
import { ARENA } from '../meta/arena';

const RANK_ART = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend'];
const key = (rank: number) => `rank_${RANK_ART[rank] ?? RANK_ART[0]}`;
export const rankImage = (rank: number) => 'sprites/ranks/' + key(rank) + '.png';

export function loadRankEmblems(scene: Phaser.Scene) {
  RANK_ART.forEach((_, k) => scene.load.image(key(k), rankImage(k)));
  scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, (k: string) => {
    if (k.startsWith('rank_') && scene.textures.exists(k)) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
  });
}

/** ランク rank の紋章（中心 x, y・一辺 size） */
export function rankEmblem(scene: Phaser.Scene, x: number, y: number, rank: number, size: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (scene.textures.exists(key(rank))) {
    c.add(scene.add.image(0, 0, key(rank)).setDisplaySize(size, size));
    return c;
  }
  const r = ARENA.ranks[rank] ?? ARENA.ranks[0];
  const s = size / 2;
  const g = scene.add.graphics();
  g.fillStyle(0x1a0e06, 0.9).fillRoundedRect(-s * 0.8, -s * 0.9, s * 1.6, s * 1.8, s * 0.25);
  g.fillStyle(r.color, 1).fillRoundedRect(-s * 0.68, -s * 0.78, s * 1.36, s * 1.56, s * 0.2);
  g.fillStyle(0xffffff, 0.35).fillRoundedRect(-s * 0.56, -s * 0.68, s * 1.12, s * 0.4, s * 0.12);
  c.add(g);
  return c;
}
