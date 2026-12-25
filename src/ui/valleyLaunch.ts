import type Phaser from 'phaser';
import { audio } from '../audio/audio';
import { valleyResult } from '../core/battleResult';
import { save } from '../meta/store';
import { makeValleyStage, valleyDrops } from '../meta/valleyStory';
import { liveOps } from '../net/ops';
import type { BattleConfig } from './services';
import { openModal } from './widgets';

/** 出陣と再挑戦の入口。リザルト以外ではセーブに書き込まない。 */
export async function launchValley(scene: Phaser.Scene, config: BattleConfig) {
  if (!config.story || scene.game.isPaused) return;
  const { stageId } = config.story;
  scene.game.pause();
  scene.input.enabled = false;
  if (scene.input.keyboard) scene.input.keyboard.enabled = false;
  audio.stopBgm();
  let finished = false;
  try {
    const { playValley } = await import('../scroll/trial');
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const stage = makeValleyStage(save,stageId,seed);
    const dropMultiplier = liveOps().drop;
    const game = await playValley(stage, scene.scene.key === 'Result' ? '結果に戻る' : '編成に戻る');
    if (!game) return;
    const battle = valleyResult(game);
    const drops = new URLSearchParams(location.search).get('auto') === '1' ? []
      : valleyDrops(game, stageId, config.difficulty, dropMultiplier);
    scene.scene.start('Result', {
      config:{ ...config, seed, dropMultiplier }, battle, durationMs:game.time*1000, drops,
    });
    finished = true;
    audio.jingle(battle.result === 'victory');
  } catch (error) {
    console.error(error);
    openModal(scene, '見下ろし戦闘を開けませんでした', { w:650, h:210 });
  } finally {
    scene.input.enabled = true;
    if (scene.input.keyboard) scene.input.keyboard.enabled = true;
    scene.game.resume();
    if (!finished) audio.playTitleBgm();
  }
}
