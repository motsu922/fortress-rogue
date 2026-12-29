import { syncTraining } from '../platform/trainingClock';
import { victoryOrder } from './victoryShowcase';
import { battleXp, catchUpLevel, catchUpXp, giveXp, unitLevel, maxLevel, xpForLevel } from '../meta/progression';
import { unitById } from '../meta/collection';
import { PLAYER_TEAM } from '../core/types';
import type { ResultBattle as Battle } from '../core/battleResult';
import { battleReward } from '../meta/rewards';
import { judgeStars, recordStory } from '../meta/story';
import { noteDaily } from '../meta/daily';
import { recordArena, recordGate } from '../meta/arena';
import { playerName } from '../meta/pvp';
import { pvpBackend } from '../net/pvpBackend';
import { recordEvent } from '../meta/events';
import { recordDailyEvent } from '../meta/dailyEvents';
import { persist, save } from '../meta/store';
import type { BattleConfig } from './services';
import { claimDrops } from '../meta/drops';
import type { GearDrop } from '../meta/drops';
import { battleMaterials } from '../meta/enhance';
import { addMaterials } from '../meta/collection';
import { storyStage } from '../data/story';

export type BattleReport = { config: BattleConfig; battle: Battle; durationMs: number; drops?: GearDrop[]; arenaNotice?: string };

/** 勝利画面・縦持ちの連戦とも、1戦につき一度だけ確定する。 */
export function grantBattle(data:BattleReport) {
  const { battle, config } = data;
  const win = battle.result === 'victory';
  // チーム全体の戦績を合算
  const team = battle.tanks.filter((t) => t.team === PLAYER_TEAM);
  const s = team.reduce(
    (acc, t) => {
      for (const k of Object.keys(acc) as (keyof typeof acc)[]) acc[k] += t.stats[k];
      return acc;
    },
    { damageDealt: 0, damageTaken: 0, kills: 0, links: 0 },
  );
  // 報酬（AI対戦のみ・自動観戦モードは対象外）
  const auto = typeof location !== 'undefined' && new URLSearchParams(location.search).get('auto') === '1';
  const live = !auto;
  // 経験値（自動観戦は除く）。戦闘に出た仲間全員に、勝敗と本人の撃破数で
  const xpOf = new Map<number, { amount: number; bonus: number; from: number; level: number; progress: number; max: boolean }>();
  if (live) {
    syncTraining();
    // 交代があれば、3人分の基本経験値を出場時間で按分。撃破分は倒した本人に。
    let share=0;
    const base=battleXp(win,0);
    const goal=win && config.story ? catchUpLevel(save) : 1;
    team.forEach((t, i) => {
      const m = config.team[i];
      const u = (m?.tankId===t.defId ? unitById(save, m.unitUid) : undefined) ?? save.units.find((x) => x.tank === t.defId);
      if (!u) return;
      const before=Math.round(share);
      share+=base*(battle.valley.participation?.[i]??1);
      const amount = Math.round(share)-before + battleXp(win,t.stats.kills)-base;
      const oldXp = u.xp;
      const from = unitLevel(u);
      const bonus=catchUpXp(u,amount,goal);
      giveXp(u, amount+bonus);
      const level = unitLevel(u);
      const max = level >= maxLevel(u);
      const progress = max ? 1 : (u.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
      xpOf.set(t.id, { amount: u.xp - oldXp, bonus, from, level, progress, max });
    });
  }
  const reward = live ? battleReward(win, config.difficulty, config.enemyCount, s) : 0;
  if (reward > 0) save.coins += reward;
  // ダイヤ（召喚の通貨）：ストーリーは初めてのクリア・★3、対戦は勝利（ランクで増える）
  const story = live && config.story ? judgeStars(config.story.stageId, { win, allAlive: team.every((t) => t.alive), valley: battle.valley }) : null;
  const storyRec = story && config.story ? recordStory(save, config.story.stageId, story.stars) : null;
  const arenaRec = live && config.arena ? (config.arena.gate !== undefined ? recordGate(save, win) : recordArena(save, config.arena.tier, win)) : null;
  // プレイヤーの守りに挑んだ結果を、相手の守りの記録に残す（DECISIONS 352）
  const defUid = config.arena?.uid;
  if (live && defUid) void pvpBackend()?.reportAttack(defUid, playerName(save), win).catch(() => undefined);
  const eventRec = live && config.event ? recordEvent(save, config.event.week, config.event.tier, win, undefined, config.event.limited) : null;
  // 日替わりの収集イベント：勝てば満額、負けても倒した割合だけ（入場の回数を払った戦闘だけ。DECISIONS 470）
  const daily = live ? config.dailyEvent : undefined;
  const foes = battle.tanks.filter(t => t.team !== PLAYER_TEAM);
  const dailyKills = daily ? { killed: foes.filter(t => !t.alive).length, total: foes.length } : null;
  const dailyRec = daily?.paid && dailyKills ? recordDailyEvent(save, daily.kind, daily.tier, win, dailyKills.killed, dailyKills.total) : null;
  const gems = storyRec ? storyRec.gems : arenaRec ? arenaRec.gems : eventRec ? (eventRec.reward?.gems ?? 0) + (eventRec.bonus?.gems ?? 0) : 0;
  // 勝った数（遠征の戦闘も数える。タイトルの道しるべに使う）
  if (live && win) {
    save.battlesWon++;
    noteDaily(save, 'win');
  }
  // 強化の素材（書・強化石・輝石）：自動観戦は無し。勝つと多く、強敵・ボスで増える
  const mats =
    live
      ? battleMaterials(config.seed ?? 0, { win, difficulty: config.difficulty, storyId: config.story?.stageId, kills: s.kills, elite: !!config.arena, boss: !!config.boss || !!(config.story && storyStage(config.story.stageId)?.boss) })
      : {};
  if (Object.keys(mats).length) addMaterials(save, mats);
  const drops = data.drops ?? [];
  const items = drops.length ? claimDrops(save, config.seed ?? 0, drops) : [];
  if (live || items.length) persist();
  const performance = battle.contrib.performance(team.map(t => t.id));
  // 交代で4人以上出場した場合も、活躍した3人とMVPを大きく見せる。
  const score=(r:typeof performance[number])=>r.dealt+r.prevented+r.chain+r.healed;
  const top=performance.length<=3 ? performance : [...performance].sort((a,b)=>Number(b.mvp)-Number(a.mvp)||score(b)-score(a)).slice(0,3);
  const displayTeam = win ? victoryOrder(top).map(id => battle.tanks[id]) : team.slice(0,3);
  (window as unknown as { __result?: unknown }).__result = {
    result: battle.result, stats: s, performance, reward, gems, materials: mats,
    story, arena: arenaRec,
    event: eventRec, dailyEvent: dailyRec, dailyKills, record: battle.record(),
  };
  return { win, team, displayTeam, s, xpOf, reward, live, story, storyRec, arenaRec, eventRec, daily, dailyKills, dailyRec, gems, mats, items, performance };
}
