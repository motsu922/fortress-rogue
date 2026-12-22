import type Phaser from 'phaser';
import { bossArt } from '../data/bossArts';
import type { TankId } from '../data/tanks';
import { ANIM_NAMES, registerSheet, sheetFor } from './spriteSheets';

// 章専用の絵だけ別キーにする。通常の魔物と仲間のシートには触れない。
export function loadChapterBoss(scene: Phaser.Scene, stage: string) {
  const key = 'chapter-boss-' + stage;
  if (scene.textures.exists(key)) return;
  const file = 'bosses/' + stage + '.png';
  const height = [68, 124, 108, 148, 96, 108, 124, 52, 60, 98, 144, 108][Number(stage.split('-')[0]) - 1];
  const def = { file, frameWidth: height * 1.5, frameHeight: height, scale: height >= 96 && height !== 148 ? 2 : 1,
    animations: Object.fromEntries(ANIM_NAMES.map(name => [name, { row: 0, frames: 1, fps: 1 }])) };
  scene.load.spritesheet(key, file, def);
  scene.load.once('filecomplete-spritesheet-' + key, () => registerSheet(key, key, def, def.frameWidth));
}

export function chapterSheet(id: TankId, stage?: string) {
  return stage && bossArt(stage, id) ? sheetFor('chapter-boss-' + stage) : null;
}
