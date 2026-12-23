import type Phaser from 'phaser';
import { bossArt, chapterBossKey } from '../data/bossArts';
import type { TankId } from '../data/tanks';
import { requestSheets } from './sheetLoader';
import { sheetFor } from './spriteSheets';

// 章ボス専用の戦闘シート（PixelLab で描いた6動作。DECISIONS 660）。通常の魔物と仲間のシートには触れない。
export { chapterBossKey };

/** 章ボスのシートを読む（シーンの preload の中で呼ぶ） */
export function loadChapterBoss(scene: Phaser.Scene, stage: string) {
  requestSheets(scene, [chapterBossKey(stage)], undefined, true);
}

export function chapterSheet(id: TankId, stage?: string) {
  return stage && bossArt(stage, id) ? sheetFor(chapterBossKey(stage)) : null;
}
