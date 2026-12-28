import type Phaser from 'phaser';
import { storyRotation } from '../platform/battleOrientation';
import { clearMessage } from '../meta/modeUnlock';
import { chapterOf } from '../data/story';
import { grantBattle } from './battleRewards';
import { mountWorkPanel, type WorkMenu } from './lifePanel';
import { finishMealBattle, lifeBuff } from '../meta/workshop';
import { recallWorker } from '../meta/life';
import { storyCamp } from './storyCamp';
import type { StoryArena } from './storyArena';
import { HERO_LIST, TANKS } from '../data/tanks';
import { assignHero, slotGearMods } from '../meta/collection';
import { unitLevel } from '../meta/progression';
import type { StoryRoster, StorySession } from '../scroll/storyRoster';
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

/** 章をまたがない。章の最後は通常のリザルトと会話を残す。 */
function following(id:string) {
  const stages=chapterOf(id)?.stages;
  const i=stages?.findIndex(s=>s.id===id)??-1;
  return i<0 ? undefined : stages?.[i+1];
}

/** 1戦ずつ報酬と編成を確定。強化と装備は操作した時点で保存する。 */
export async function launchValley(scene: Phaser.Scene, config: BattleConfig) {
  if (!valleyMode(config) || scene.game.isPaused) return;
  const dk = config.dailyEvent;
  if (dk && new URLSearchParams(location.search).get('auto') !== '1') {
    // 始まりで入場の回数を払う（DECISIONS 470）
    if (!dailyEventKinds().includes(dk.kind) || !spendDailyEvent(save)) { scene.scene.start('DailyEvent', { kind: dk.kind }); return; }
    persist();
    config = { ...config, dailyEvent: { ...dk, paid: true } };
  }
  scene.game.pause();
  scene.input.enabled = false;
  if (scene.input.keyboard) scene.input.keyboard.enabled = false;
  audio.stopBgm();
  const auto = new URLSearchParams(location.search).get('auto') === '1';
  const session:StorySession|undefined = config.story && !auto ?
    {chain:true, tab:'party', slot:0, part:'weapon'} : undefined;
  const menu:WorkMenu={};
  let arena: StoryArena | undefined;
  let finished = false;
  try {
    const { playValley } = await import('../scroll/trial');
    if(session) arena = new (await import('./storyArena')).StoryArena();
    if(session) storyRotation(true);
    for (;;) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const stage = stageFor(config, seed);
      const dropMultiplier = liveOps().drop;
      const back = session?.cleared ? 'マップに戻る' : scene.scene.key === 'Result' ? '結果に戻る' : '編成に戻る';
      const tier = config.event?.tier ?? config.dailyEvent?.tier ?? 0;
      const ctx = config.arena ? { difficulty: config.difficulty } : config.story ? { difficulty: config.difficulty, story: { stageId: config.story.stageId } } : { difficulty: config.difficulty, event: { tier } };
      let roster:StoryRoster|undefined;
      if(config.story && session && arena) {
        const units=save.units.filter(u=>HERO_LIST.some(d=>d.id===u.tank));
        stage.roster=units.map(u=>u.tank);
        roster={
          session,arena,stageId:config.story.stageId,
          camp:(panel,hero,refresh)=>storyCamp(panel,session,hero,refresh),
          life:(panel,active,apply,source)=>mountWorkPanel(panel,active.map(h=>h.id),message=>{
            apply(active.map(h=>lifeBuff(save,units.find(u=>u.tank===h.id)?.uid)),message);
          },menu,source),
          recall:id=>{
            const u=units.find(t=>t.tank===id);
            if(!u || !recallWorker(save,u.uid,Date.now())) return false;
            persist();
            return true;
          },
          members:units.map(u=>({id:u.tank,level:unitLevel(u)})),
          build:(id,index)=>{
            const u=units.find(t=>t.tank===id);
            if(!u || !save.team[index]) return;
            return valleyHero(save,{...save.team[index],unit:u.uid,tank:u.tank});
          },
        };
      }
      const game = await playValley(stage, back, auto || config.arena ? undefined : (e) => valleyDropOf(stage, e, ctx, dropMultiplier),roster);
      if (!game) {
        if(session?.cleared && config.story) scene.scene.start('Story',{chapter:chapterOf(config.story.stageId)?.id});
        return;
      }
      if(!auto && !config.arena) finishMealBattle(save);
      const battle = valleyResult(game);
      // 戦闘を最後まで遊んだ時だけ編成に反映。途中離脱では退避前のセーブを守る。
      if(roster) {
        for(const h of game.heroes) {
          const u=save.units.find(unit=>unit.tank===h.def.id);
          if(u) assignHero(save,u.uid,h.index,Date.now());
        }
        config={...config,team:save.team.map(s=>({tankId:s.tank,pilotId:s.pilot,unitUid:s.unit,gearMods:slotGearMods(save,s)}))};
      }
      const drops = auto ? [] : valleyDrops(game, ctx, dropMultiplier);
      // 日替わり：倒した割合で報酬が決まる。報酬つきの敵を敵の陣営として結果に足す
      if (config.dailyEvent) {
        const { killed, total } = valleyKills(game);
        for (let i = 0; i < total; i++) battle.tanks.push({ id: 100 + i, team: 1, defId: config.team[0].tankId, hp: 0, maxHp: 1, alive: i >= killed,
          stats: { damageDealt: 0, damageTaken: 0, links: 0, kills: 0 } });
      }
      const report = {config:{ ...config, seed, dropMultiplier }, battle, durationMs:game.time*1000, drops};
      const next = roster && session?.chain && window.innerHeight>window.innerWidth && battle.result==='victory'
        ? following(roster.stageId) : undefined;
      if(next && session && roster) {
        const {reward,gems,items,story,storyRec,xpOf}=grantBattle(report);
        const extra=storyRec?.joined ? TANKS[storyRec.joined].name+'が加入' : storyRec?.soul ? TANKS[storyRec.soul].name+'の魂' : '';
        const unlocked=storyRec?.firstClear?clearMessage(roster.stageId):'';
        const levels=Array.from(xpOf.values()).filter(x=>x.level>x.from).length;
        session.cleared=[roster.stageId+' '+ '★'.repeat(story?.stars??1),'コイン+'+reward,
          gems?'ダイヤ+'+gems:'',items.length?'装備'+items.length+'個':'',levels?levels+'人Lv.UP':'',extra,unlocked.includes('解放')?unlocked:''].filter(Boolean).join('　');
        config={team:config.team,difficulty:next.difficulty,boss:!!(next.boss && TANKS[next.enemies[0].id]?.boss),
          enemyCount:next.enemies.length,story:{stageId:next.id}};
        continue;
      }
      const arenaNotice=arena?.close();
      arena=undefined;
      scene.scene.start('Result', { ...report, arenaNotice });
      finished = true;
      audio.jingle(battle.result === 'victory');
      break;
    }
  } catch (error) {
    console.error(error);
    openModal(scene, '見下ろし戦闘を開けませんでした', { w:650, h:210 });
  } finally {
    arena?.close();
    if(session) storyRotation(false);
    scene.input.enabled = true;
    if (scene.input.keyboard) scene.input.keyboard.enabled = true;
    scene.game.resume();
    if (!finished) audio.playTitleBgm();
  }
}
