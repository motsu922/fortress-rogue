/**
 * 対戦（闘技場）の画面の絵：背景・相手の札の枠（鉄・金）・見出しの旗・VS の演出・紋章の台座。DECISIONS 468。
 * 絵は public/ui/arena/*.webp（有輝さんの画像生成。原本は arch-chronicle/arena_ui）。読めない時は今までの見た目のまま
 */
import Phaser from 'phaser';
import { pauseCoveredBackdrop } from './menuBg';
import { LOGICAL_H, LOGICAL_W } from './services';

const ART = ['arena_bg', 'arena_card', 'arena_card_gate', 'arena_banner', 'arena_vs', 'arena_plinth'] as const;
export type ArenaArt = (typeof ART)[number];
export const arenaKey = (id: ArenaArt) => `ui_${id}`;
export const hasArena = (scene: Phaser.Scene, id: ArenaArt) => scene.textures.exists(arenaKey(id));

export function loadArenaArt(scene: Phaser.Scene) {
  for (const id of ART) scene.load.image(arenaKey(id), `ui/arena/${id}.webp`);
  scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, (k: string) => {
    if (k.startsWith('ui_arena_') && scene.textures.exists(k)) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
  });
}

/** 闘技場の背景を画面いっぱいに敷く（無ければ null） */
export function arenaBg(scene: Phaser.Scene): Phaser.GameObjects.Image | null {
  if (!hasArena(scene, 'arena_bg')) return null;
  const img = scene.add.image(LOGICAL_W / 2, LOGICAL_H / 2, arenaKey('arena_bg')).setDepth(-1000).setName('menu-bg');
  const sw = Math.max(scene.scale.width, LOGICAL_W);
  const sh = Math.max(scene.scale.height, LOGICAL_H);
  img.setScale(Math.max(sw / img.width, sh / img.height));
  pauseCoveredBackdrop(scene);
  return img;
}

/** 絵を置く（無ければ null）。中心 x, y・大きさ w×h */
export function arenaImage(scene: Phaser.Scene, id: ArenaArt, x: number, y: number, w: number, h: number): Phaser.GameObjects.Image | null {
  if (!hasArena(scene, id)) return null;
  return scene.add.image(x, y, arenaKey(id)).setDisplaySize(w, h);
}
