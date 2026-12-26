import type Phaser from 'phaser';
import { audio } from '../audio/audio';
import { valleyResult } from '../core/battleResult';
import { DAILY_EVENTS } from '../data/dailyEvents';
import { dailyEventKinds, spendDailyEvent } from '../meta/dailyEvents';
import { persist, save } from '../meta/store';
import { eventValleyStage, valleyKills } from '../meta/valleyModes';
import { makeValleyStage, valleyDropOf, valleyDrops, valleyHero } from '../meta/valleyStory';
import { duelHero, duelStage } from '../meta/duel';
import type { ValleyStage } from '../data/scroll';
import { liveOps } from '../net/ops';
import type { BattleConfig } from './services';
import { openModal } from './widgets';

/** 見下ろし戦闘で遊ぶ設定か（ストーリー・週替わりイベント・日替わりイベント・対戦。DECISIONS 716・751） */
export const valleyMode = (c: BattleConfig) => !!(c.arena || c.story || c.event || c.dailyEvent);

function stageFor(config: BattleConfig, seed: number): ValleyStage {
  if (config.story) return makeValleyStage(save, config.story.stageId, seed);
  if (config.arena) return duelStage(save.team.slice(0, 3).map(s => valleyHero(save, s)), (config.enemies ?? []).map(duelHero), seed, config.arena.name);
  const enemies = (config.enemies ?? []).map((e) => ({ tankId: e.tankId, mob: e.mob, splitFrom: e.splitFrom }));
  if (config.dailyEvent) return eventValleyStage(save, config.dailyEvent.tier, enemies, seed, DAILY_EVENTS[config.dailyEvent.kind].name);
  return eventValleyStage(save, config.event!.tier, enemies, seed, 'イベント');
}

/** 出陣と再挑戦の入口。リザルト以外ではセーブに書き込まない（日替わりイベントの入場の回数だけは戦闘の始まりで払う） */
export async function launchValley(scene: Phaser.Scene, config: BattleConfig) {
  if (!valleyMode(config) || scene.game.isPaused) return;
  const dk = config.dailyEvent;
  if (dk && new URLSearchParams(location.search).get('auto') !== '1') {
    // ターン制の戦闘と同じく、始まりで入場の回数を払う（DECISIONS 470）
    if (!dailyEventKinds().includes(dk.kind) || !spendDailyEvent(save)) { scene.scene.start('DailyEvent', { kind: dk.kind }); return; }
    persist();
    config = { ...config, dailyEvent: { ...dk, paid: true } };
  }
  scene.game.pause();
  scene.input.enabled = false;
  if (scene.input.keyboard) scene.input.keyboard.enabled = false;
  audio.stopBgm();
  let finished = false;
  try {
    const { playValley } = await import('../scroll/trial');
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const stage = stageFor(config, seed);
    const dropMultiplier = liveOps().drop;
    const back = scene.scene.key === 'Result' ? '結果に戻る' : '編成に戻る';
    const auto = new URLSearchParams(location.search).get('auto') === '1';
    const tier = config.event?.tier ?? config.dailyEvent?.tier ?? 0;
    const ctx = config.arena ? { difficulty: config.difficulty } : config.story ? { difficulty: config.difficulty, story: { stageId: config.story.stageId } } : { difficulty: config.difficulty, event: { tier } };
    const game = await playValley(stage, back, auto || config.arena ? undefined : (e) => valleyDropOf(stage, e, ctx, dropMultiplier));
    if (!game) return;
    const battle = valleyResult(game);
    const drops = auto ? [] : valleyDrops(game, ctx, dropMultiplier);
    // 日替わり：倒した割合で報酬が決まる。報酬つきの敵を敵の陣営として結果に足す
    if (config.dailyEvent) {
      const { killed, total } = valleyKills(game);
      for (let i = 0; i < total; i++) battle.tanks.push({ id: 100 + i, team: 1, defId: config.team[0].tankId, hp: 0, maxHp: 1, alive: i >= killed,
        stats: { damageDealt: 0, damageTaken: 0, shots: 0, hits: 0, perfectHits: 0, terrainDestroyed: 0, links: 0, kills: 0 } });
    }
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
