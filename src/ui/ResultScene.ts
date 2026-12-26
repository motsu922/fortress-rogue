import { modeOpen, clearMessage } from '../meta/modeUnlock';
import { liveOps } from '../net/ops';
import { syncTraining } from '../platform/trainingClock';
import { TEAM_MARK } from '../rendering/teamMark';
import { pauseCoveredBackdrop } from './menuBg';
import { combatantName, matchOpponents, showMatchStats } from './matchStats';
import { showVictory, victoryOrder } from './victoryShowcase';
import { battleXp, giveXp, unitLevel, maxLevel, xpForLevel } from '../meta/progression';
import { equipGear, equippedBy, gearById, slotEquip, slotGearMods, unitById } from '../meta/collection';
import { GEAR_SLOT_LABEL, PILOTS } from '../data/pilots';
import { gearPreview, STAT_NAMES } from './gearPreview';
import type { SelectLaunch } from './SelectScene';
import { TANKS } from '../data/tanks';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { PLAYER_TEAM } from '../core/battle';
import type { ResultBattle as Battle } from '../core/battleResult';
import { launchValley } from './valleyLaunch';
import { battleGems, battleReward } from '../meta/rewards';
import { judgeStars, recordStory } from '../meta/story';
import { noteDaily } from '../meta/daily';
import { ARENA, gateReady, rankIndex, rankOf, recordArena, recordGate } from '../meta/arena';
import { rankEmblem } from './rankEmblem';
import { MELEE, recordMelee } from '../meta/melee';
import { playerName } from '../meta/pvp';
import { pvpBackend } from '../net/pvpBackend';
import { rewardText } from './rewardRow';
import { recordEvent } from '../meta/events';
import { dailyEventKills, dailyEventLeft, recordDailyEvent } from '../meta/dailyEvents';
import { DAILY_EVENTS, DAILY_EVENT_TIERS } from '../data/dailyEvents';
import { EVENT_TIERS } from '../data/events';
import { CURRENCY_COLOR, currencyIcon } from './currency';
import { persist, save } from '../meta/store';
import type { BattleConfig } from './services';
import { COLORS, NeonButton, drawCard, drawRibbon, openModal, panel, sparkles, textJP, fadeIn } from './widgets';
import { FX_ATLAS, PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { blend } from '../rendering/blend';
import { claimDrops, DROP_COLOR } from '../meta/drops';
import type { GearDrop } from '../meta/drops';
import { gearLv, gearRarity, gearSlot, mainText, optText, plusLabel, uniqueInactive } from '../meta/gear';
import type { GearItem } from '../meta/gear';
import { gearKeyActive } from '../combat/loadout';
import { gearIcon } from './gearIcon';
import { battleMaterials } from '../meta/enhance';
import { addMaterials } from '../meta/collection';
import { rareLoot } from '../data/rare';
import { MOBS } from '../data/swarm';
import { MATERIALS } from '../data/materials';
import { settings } from './settings';
import { BOSS_ARTS } from '../data/bossArts';
import { storyStage } from '../data/story';
import type { MaterialId } from '../data/materials';
import { materialIcon } from './materialIcon';
import { monetizeProvider } from '../platform/monetize';
import { adDoubleLeft, claimAdDouble, todayKey } from '../meta/shop';

export class ResultScene extends Phaser.Scene {
  private data0!: { config: BattleConfig; battle: Battle; durationMs: number; drops?: GearDrop[] };
  constructor() {
    super('Result');
  }
  init(data: { config: BattleConfig; battle: Battle; durationMs: number; drops?: GearDrop[] }) {
    this.data0 = data;
  }
  private lvSound = false;
  private comparing = false;
  create() {
    this.lvSound = false;
    this.comparing = false;
    fadeIn(this);
    const result = this.grantRewards();
    const { battle, config } = this.data0;
    const opponents = matchOpponents(config, battle);
    const statsButton = (intro: boolean) => {
      if (!opponents.length) return;
      const enemyMvp = opponents.length === 1 ? opponents[0].rows.find(row => row.mvp) : undefined;
      return new NeonButton(this, intro ? 1020 : 272, intro ? 675 : 570, {
        w: 268, h: intro ? 58 : 72, accent: COLORS.cyan, label: '敵味方の戦績', size: 23,
        sub: !intro && enemyMvp ? '敵MVP　' + combatantName(battle, enemyMvp.id) : undefined, subSize: 16,
        commitOnUp: true, onPress: () => {
          if (this.comparing) return;
          this.comparing = true;
          showMatchStats(this, battle, result.performance, opponents, () => { this.comparing = false; });
        },
      }).setName('match-stats');
    };
    const rewards = () => {
      this.showRewards(result);
      statsButton(false);
    };
    if (!result.win || (settings.skipRepeat && config.story && result.storyRec?.firstClear === false)) return rewards();
    pauseCoveredBackdrop(this);
    this.add.rectangle(640, 360, 2560, 1440, 0x100d23);
    showVictory(this, result.displayTeam, result.performance, result.place, result.live, () => {
      button?.destroy();
      rewards();
    }, () => this.comparing);
    const button = statsButton(true);
  }

  // 勝利画面を開いた時点で保存。演出のスキップや装備の比較で二重に受け取らない。
  private grantRewards() {
    const { battle, config, durationMs } = this.data0;
    const win = battle.result === 'victory';
    const me = battle.tanks.find((t) => t.team === PLAYER_TEAM)!;
    // 混戦（DECISIONS 495）：順位（1〜4位）。2位は負けでも明るい色
    const place = config.melee ? (battle.placements?.[PLAYER_TEAM] ?? 4) : 0;
    // チーム全体の戦績を合算
    const team = battle.tanks.filter((t) => t.team === PLAYER_TEAM);
    const s = team.reduce(
      (acc, t) => {
        for (const k of Object.keys(acc) as (keyof typeof acc)[]) acc[k] += t.stats[k];
        return acc;
      },
      { ...me.stats, damageDealt: 0, damageTaken: 0, shots: 0, hits: 0, perfectHits: 0, terrainDestroyed: 0, kills: 0, links: 0 },
    );
    const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;
    const sec = Math.round(durationMs / 1000);
    // 報酬（AI対戦のみ・自動観戦モードは対象外）
    const auto = typeof location !== 'undefined' && new URLSearchParams(location.search).get('auto') === '1';
    const exp = config.expedition;
    // 経験値（練習モード・自動観戦は除く）。戦闘に出た仲間全員に、勝敗と本人の撃破数で
    const xpOf = new Map<number, { amount: number; from: number; level: number; progress: number; max: boolean }>();
    const giveExp = config.mode === 'vsAi' && !auto;
    if (giveExp) {
      syncTraining();
      // 味方は編成の順に並ぶ：同じ順の個体へ経験値
      team.forEach((t, i) => {
        const m = config.team[i];
        const u = unitById(save, m?.unitUid) ?? save.units.find((x) => x.tank === t.defId);
        if (!u) return;
        const amount = battleXp(win, t.stats.kills);
        const oldXp = u.xp;
        const from = unitLevel(u);
        giveXp(u, amount);
        const level = unitLevel(u);
        const max = level >= maxLevel(u);
        const progress = max ? 1 : (u.xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
        xpOf.set(t.id, { amount: u.xp - oldXp, from, level, progress, max });
      });
    }
    const reward = config.mode === 'vsAi' && !auto && !exp ? battleReward(win, config.difficulty, config.enemyCount, s) : 0;
    if (reward > 0) save.coins += reward;
    // ダイヤ（召喚の通貨）：ストーリーは初めてのクリア・★3、対戦は勝利（ランクで増える）、自由戦闘は勝利で少し。遠征は踏破の報酬で受け取る
    const live = config.mode === 'vsAi' && !auto;
    const story = live && config.story ? judgeStars(config.story.stageId, { win, allAlive: team.every((t) => t.alive), turns: battle.turn, valley: battle.valley }) : null;
    const storyRec = story && config.story ? recordStory(save, config.story.stageId, story.stars) : null;
    const arenaRec = live && config.arena ? (config.arena.gate !== undefined ? recordGate(save, win) : recordArena(save, config.arena.tier, win)) : null;
    const meleeRec = live && config.melee ? recordMelee(save, place) : null;
    // プレイヤーの守りに挑んだ結果を、相手の守りの記録に残す（DECISIONS 352）。混戦は相手の対戦のポイントを動かさないので残さない
    const defUid = config.arena?.uid;
    if (live && defUid) void pvpBackend()?.reportAttack(defUid, playerName(save), win).catch(() => undefined);
    const eventRec = live && config.event ? recordEvent(save, config.event.week, config.event.tier, win, undefined, config.event.limited) : null;
    // 日替わりの収集イベント：勝てば満額、負けても倒した割合だけ（入場の回数を払った戦闘だけ。DECISIONS 470）
    const daily = live ? config.dailyEvent : undefined;
    const dailyKills = daily ? dailyEventKills(battle.tanks) : null;
    const dailyRec = daily?.paid && dailyKills ? recordDailyEvent(save, daily.kind, daily.tier, win, dailyKills.killed, dailyKills.total) : null;
    let gems = storyRec ? storyRec.gems : arenaRec ? arenaRec.gems : meleeRec ? meleeRec.gems : eventRec ? (eventRec.reward?.gems ?? 0) + (eventRec.bonus?.gems ?? 0) : 0;
    if (live && !exp && !storyRec && !arenaRec && !meleeRec && !eventRec && !daily) {
      gems = battleGems(win, config.difficulty);
      if (gems > 0) save.gems += gems;
    }
    // 勝った数（遠征の戦闘も数える。タイトルの道しるべに使う）
    if (config.mode === 'vsAi' && !auto && win) {
      save.battlesWon++;
      noteDaily(save, 'win');
    }
    // 強化の素材（書・強化石・輝石）：練習・自動観戦は無し。勝つと多く、強敵・ボスで増える
    const mats =
      config.mode === 'vsAi' && !auto
        ? battleMaterials(config.seed ?? 0, { win, difficulty: config.difficulty, storyId: config.story?.stageId, kills: s.kills, elite: !!config.rivals?.length || !!config.arena || !!config.melee, boss: config.formation === 'boss' || !!(config.story && storyStage(config.story.stageId)?.boss) })
        : {};
    // レア敵（DECISIONS 478）：倒した分の経験の書などを足す（逃げられた分は無し）
    if (config.mode === 'vsAi' && !auto && (!config.dailyEvent || config.dailyEvent.paid)) {
      const rareKilled = battle.tanks.filter((t) => t.team !== PLAYER_TEAM && t.mob && MOBS[t.mob.kind].rare && !t.alive && !t.fled && !t.dormant).map((t) => t.mob!.kind);
      for (const [k, n] of Object.entries(rareLoot(rareKilled)) as [keyof typeof mats, number][]) mats[k] = (mats[k] ?? 0) + n;
    }
    if (Object.keys(mats).length) addMaterials(save, mats);
    const drops = this.data0.drops ?? [];
    const items = drops.length ? claimDrops(save, config.seed ?? 0, drops) : [];
    if (live || items.length) persist();
    const performance = battle.contrib.performance(team.map(t => t.id));
    const displayTeam = win ? victoryOrder(performance).map(id => battle.tanks[id]) : team;
    (window as unknown as { __result?: unknown }).__result = {
      result: battle.result, stats: s, performance, turns: battle.turn, reward, gems, materials: mats,
      story, arena: arenaRec, melee: meleeRec ? { ...meleeRec, place, placements: battle.placements } : null,
      event: eventRec, dailyEvent: dailyRec, dailyKills, record: battle.record(),
    };
    return { win, place, team, displayTeam, s, acc, sec, exp, xpOf, reward, live, story, storyRec, arenaRec, meleeRec, eventRec, daily, dailyKills, dailyRec, gems, mats, items, performance };
  }

  private showRewards(result: ReturnType<ResultScene['grantRewards']>) {
    const { battle, config } = this.data0;
    const { win, place, team, displayTeam, s, acc, sec, exp, xpOf, reward, live, story, storyRec, arenaRec, meleeRec, eventRec, daily, dailyKills, dailyRec, gems, mats, items } = result;
    const color = place === 2 ? COLORS.cyan : COLORS.red;
    if (win) {
      const shade = this.add.graphics();
      shade.fillGradientStyle(0x100d23, 0x100d23, 0x100d23, 0x100d23, .98, .98, .06, .06);
      shade.fillRect(-640, 0, 2560, 196);
      shade.fillGradientStyle(0x100d23, 0x100d23, 0x100d23, 0x100d23, 0, 0, .84, .84);
      shade.fillRect(-640, 222, 2560, 136);
      shade.fillStyle(0x100d23, .84).fillRect(-640, 358, 2560, 722);
    } else {
      this.add.rectangle(640, 360, 2560, 1440, 0x1a0e06, .6);
      panel(this, 90, 24, 1100, 676, color, .94);
    }
    const rib = this.add.container(640, win ? 60 : 82);
    if (win && this.textures.exists('banner_victory')) {
      rib.add(this.add.image(0, 0, 'banner_victory').setDisplaySize(440, 106));
    } else {
      const plate = this.add.graphics();
      drawRibbon(plate, 0, 0, 420, 86, color);
      rib.add(plate);
    }
    const headline = win ? (live ? '獲得報酬' : '戦闘結果') : place ? `${place}位` : '敗北…';
    const title = textJP(this, 640, rib.y, headline, win ? 34 : 58, win ? 0xffef99 : color)
      .setOrigin(0.5).setStroke('#1a0e06', win ? 6 : 10);
    title.setShadow(0, 4, '#000000', 8, true, true);
    rib.setScale(0.1, 1);
    title.setScale(1.8).setAlpha(0);
    this.tweens.add({ targets: rib, scaleX: 1, duration: 260, ease: 'Cubic.out' });
    this.tweens.add({ targets: title, scale: 1, alpha: 1, delay: 120, duration: 260, ease: 'Back.out' });
    const advice = config.arena ? '編成・装備・技の育て方を見直して、また挑もう'
      : battle.valley ? '技を出す相手とタイミングを見直し、赤い予告を避けよう'
      : s.shots && acc < 50 ? '照準マークに指を滑らせて\n精密狙いで角度を微調整しよう'
      : team.some(t => TANKS[t.defId].intercept) ? '守護役の移動中に見える輪に\n守りたい仲間を入れよう'
      : '味方を少し離して配置し\n範囲攻撃の巻き込みを防ごう';
    if (!win && !story) {
      textJP(this, 144, 63, advice, 18, COLORS.yellow, {lineSpacing: 4}).setName('defeat-advice');
    }
    const subLine = textJP(this, 640, 140, place ? (config.melee?.conquest ? '陣取りの結果' : place === 1 ? '最後まで生き残った' : '混戦の結果') : win ? '' : 'パーティが全滅した', 22, COLORS.text).setOrigin(0.5);
    // ストーリー：取った★と条件。対戦：ポイントの増減とランク
    if (story && config.story) {
      const labels = ['勝利', '誰も倒れず', battle.valley ? battle.valley.goal+'秒以内' : 'ターン内'];
      const hint = battle.valley ? advice : BOSS_ARTS[config.story.stageId]?.hint ?? advice.replace('\n','');
      subLine.setText(win ? '' : hint).setColor('#ffe099').setName('story-advice');
      if (win) story.checks.forEach((ok, k) => {
        const sx = 440 + k * 150;
        textJP(this, sx, 140, '★', 26, ok ? COLORS.yellow : 0x4a4058).setOrigin(0.5).setStroke('#1a0e06', 3);
        textJP(this, sx + 16, 140, labels[k], 16, ok ? COLORS.text : COLORS.dim).setOrigin(0, 0.5);
      });
      if (storyRec?.firstClear) textJP(this, 900, 140, clearMessage(config.story?.stageId ?? ''), 18, COLORS.yellow).setOrigin(0, 0.5).setName('story-first');
      if (storyRec?.soul) textJP(this, 640, 176, `${TANKS[storyRec.soul].name}の魂 ×1 を手に入れた！`, 21, COLORS.cyan).setOrigin(0.5).setStroke('#1a0e06', 4).setName('story-soul');
      if (storyRec?.joined) textJP(this, 640, 176, `${TANKS[storyRec.joined].name}が仲間に加わった！（編成で一行に入れられる）`, 20, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 4).setName('story-joined');
    } else if (arenaRec) {
      const rk = rankOf(arenaRec.points);
      const gateTo = config.arena?.gate;
      if (gateTo !== undefined) subLine.setText(arenaRec.rankUp ? `昇格戦に勝利！　${rk.name}に昇格` : `昇格戦は負け　ポイントは減りません。${ARENA.ranks[gateTo]?.name ?? ''}へ、また挑めます`).setColor(arenaRec.rankUp ? '#ffd84d' : '#ffffff').setName('arena-delta');
      else subLine.setText(`${arenaRec.delta >= 0 ? '+' : ''}${arenaRec.delta}pt　${rk.name} ${arenaRec.points}pt${arenaRec.rankUp ? '　ランクアップ！' : gateReady(save) !== null ? '　昇格戦に挑めます！' : ''}`).setColor(arenaRec.rankUp ? '#ffd84d' : '#ffffff').setName('arena-delta');
      // 上がったランクの紋章（DECISIONS 466）
      if (arenaRec.rankUp) rankEmblem(this, 640 - subLine.width / 2 - 44, 140, rankIndex(arenaRec.points), 64).setName('arena-rankup-emblem');
      if (arenaRec.rankReward) textJP(this, 1170, 46, `${rk.name}到達の報酬\n${rewardText(arenaRec.rankReward)}`, 16, COLORS.yellow).setOrigin(1, 0).setAlign('right').setStroke('#1a0e06', 4).setName('arena-rank-reward');
    }
    if (meleeRec) {
      const rk = rankOf(meleeRec.points);
      subLine.setText(`${place}位　${meleeRec.delta >= 0 ? '+' : ''}${meleeRec.delta}pt　混戦 ${rk.name} ${meleeRec.points}pt${meleeRec.rankUp ? '　ランクアップ！' : ''}`).setColor(meleeRec.rankUp ? '#ffd84d' : '#ffffff').setName('melee-delta');
      if (meleeRec.rankUp) rankEmblem(this, 640 - subLine.width / 2 - 44, 140, rankIndex(meleeRec.points), 64).setName('melee-rankup-emblem');
      // 陣営ごとの順位（右上）
      const rows = this.add.container(1170, 42).setName('melee-placements');
      Object.entries(battle.placements ?? {}).sort((a, b) => a[1] - b[1]).forEach(([tm, pl], i) => {
        const id = Number(tm);
        const name = id === PLAYER_TEAM ? 'あなた' : (config.melee?.names[id - 1] ?? `陣営${tm}`);
        const points = battle.setup?.conquest ? `　${battle.scores?.[id] ?? 0}点` : '';
        const row = textJP(this, 0, 20 * i, `${pl}位 ${TEAM_MARK[id]} ${name}${points}`, 16, MELEE.colors[id])
          .setOrigin(1, 0).setStroke('#1a0e06', 3);
        if (row.width > 244) row.setScale(244 / row.width, 1);
        rows.add(row);
      });
    }
    if (eventRec && config.event) {
      // イベント：その週の初クリアの報酬（3段そろえばボーナスも）
      const label = EVENT_TIERS[config.event.tier]?.label ?? '';
      const got = eventRec.reward ? `${label}クリアの報酬：${rewardText(eventRec.reward)}` : win ? `${label}の初回報酬は受け取り済み` : '';
      if (got) subLine.setText(got).setFontSize(18).setColor(eventRec.reward ? '#ffd84d' : '#ffffff').setName('event-reward');
      if (eventRec.bonus) textJP(this, 1170, 46, `3段クリアのボーナス\n${rewardText(eventRec.bonus)}`, 16, COLORS.yellow).setOrigin(1, 0).setAlign('right').setStroke('#1a0e06', 4).setName('event-bonus');
    }
    if (daily && dailyKills) {
      const head = `${DAILY_EVENTS[daily.kind].name} ${DAILY_EVENT_TIERS[daily.tier]?.label ?? ''}　倒した ${dailyKills.killed} / ${dailyKills.total}`;
      const got = !daily.paid ? '今日の回数を使い切っていたので、イベントの報酬はありません' : dailyRec && Object.keys(dailyRec).length ? `${win ? '' : '倒した分だけ '}${rewardText(dailyRec)}` : '報酬なし（1体も倒せなかった）';
      subLine.setText(`${head}　${got}`).setFontSize(18).setColor(dailyRec && Object.keys(dailyRec).length ? '#ffd84d' : '#ffffff').setName('daily-event-reward');
      if (subLine.width > 1060) subLine.setScale(1060 / subLine.width);
    }
    // 勝利時は顔にかからないようチーム戦績を1行にまとめる。
    const stats: [string, string][] = battle.valley ? [
      ['与ダメージ', String(s.damageDealt)],
      ['回復量', String(result.performance.reduce((sum,r)=>sum+r.healed,0))],
      ['防いだダメージ', String(result.performance.reduce((sum,r)=>sum+r.prevented,0))],
      ['大技', battle.valley.skills.reduce((n,count)=>n+count,0)+'回'],
      ['討伐数', String(battle.valley.kills)],
      ['戦闘時間', Math.ceil(battle.valley.seconds - 1e-6)+'秒'],
    ] : [
      ['与ダメージ', `${win ? result.performance.reduce((sum, row) => sum + row.dealt, 0) : s.damageDealt}`],
      ['命中率', `${acc}%（${s.hits}/${s.shots}）`],
      ['精密命中', `${s.perfectHits}`],
      ['壊した地形', `${s.terrainDestroyed}`],
      ['討伐数', `${s.kills}`],
      ['戦闘時間', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}（${battle.turn}ターン）`],
    ];
    const g = this.add.graphics();
    if (win) {
      g.fillStyle(0x0c091c, .73).fillRoundedRect(130, 249, 1020, 66, 9);
      g.fillStyle(0xdaba78, .8).fillRect(140, 249, 1000, 1);
    }
    stats.forEach(([k, v], i) => {
      if (win) {
        const sx = 215 + i * 170;
        if (i) g.fillStyle(0xceb7f7, .25).fillRect(sx - 85, 264, 1, 38);
        textJP(this, sx, 267, k, 16, COLORS.dim).setOrigin(.5);
        const n = textJP(this, sx, 293, v, 21, COLORS.text).setOrigin(.5);
        if (n.width > 164) n.setScale(164 / n.width, 1);
        return;
      }
      const x = 130 + (i % 3) * 346;
      const y = 166 + Math.floor(i / 3) * 84;
      drawCard(g, x, y, 330, 74, 'plain');
      textJP(this, x + 16, y + 10, k, 17, COLORS.dim);
      textJP(this, x + 314, y + 32, v, 26, COLORS.text).setOrigin(1, 0);
    });
    // 報酬：金貨（左）と戦利品（右：装備・素材）
    const lootY = win ? 476 : 375;
    drawCard(g, 130, lootY - 35, 360, 70, reward > 0 ? 'SSR' : 'plain');
    textJP(this, 148, lootY, '報酬', 20, COLORS.yellow).setOrigin(0, 0.5);
    if (reward > 0 || gems > 0) {
      let px = 214;
      for (const [kind, n] of [['coins', reward], ['gems', gems]] as const) {
        if (n <= 0) continue;
        currencyIcon(this, px + 13, lootY, kind, 28);
        const t = textJP(this, px + 32, lootY, `+${n}`, 26, CURRENCY_COLOR[kind]).setOrigin(0, 0.5).setName(`reward-${kind}`);
        px += 32 + t.width + 22;
      }
    } else textJP(this, 474, lootY, exp ? '遠征の地図で受け取る' : config.mode === 'practice' ? '練習は報酬なし' : '報酬なし', 18, COLORS.dim).setOrigin(1, 0.5);
    drawCard(g, 500, lootY - 35, 650, 70, 'plain');
    textJP(this, 518, items.length ? lootY - 26 : lootY - 13, '戦利品', 20, COLORS.yellow);
    let lx = 618;
    // 倒した敵が落とした装備（勝ち負けに関わらず拾える）
    if (items.length > 0) {
      const shown = items.slice(0, 5);
      textJP(this, 518, lootY + 2, '比較 ▶', 16, COLORS.cyan);
      this.add.zone(547, lootY, 80, 70).setInteractive({ useHandCursor: true }).setName('loot-compare')
        .on('pointerdown', () => this.showLoot(items, 0));
      shown.forEach((it, i) => {
        const r = gearRarity(it);
        const ix = lx + i * 56;
        this.add.zone(ix, lootY, 56, 70).setInteractive({ useHandCursor: true }).setName(`loot-gear-${i}`)
          .on('pointerdown', () => this.showLoot(items, i));
        const glow = this.add.image(ix, lootY, FX_ATLAS, 'fx_glow').setTint(DROP_COLOR[r]).setBlendMode(blend.glow).setScale(0.5).setAlpha(0.8);
        this.tweens.add({ targets: glow, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
        const ic = gearIcon(this, ix, lootY, it.id, 50, r).setScale(0.2);
        this.tweens.add({ targets: ic, scale: 1, delay: 200 + i * 120, duration: 320, ease: 'Back.out' });
      });
      lx += shown.length * 56;
      if (items.length > shown.length) {
        textJP(this, lx - 22, lootY - 13, `+${items.length - shown.length}`, 16, COLORS.text);
        lx += 18;
      }
      lx += 8;
    }
    // 素材：アイコン＋個数
    const matIds = Object.keys(mats) as MaterialId[];
    const matStep = Math.min(74, (1140 - lx) / Math.max(1, matIds.length));
    matIds.forEach((id, i) => {
      const ix = lx + i * matStep;
      const ic = materialIcon(this, ix, lootY, id, Math.min(40, matStep - 4)).setScale(0.2).setName(`loot-${id}`);
      this.tweens.add({ targets: ic, scale: 1, delay: 400 + i * 100, duration: 300, ease: 'Back.out' });
      textJP(this, ix + Math.min(20, matStep - 30), lootY + 24, `×${mats[id]}`, 16, MATERIALS[id].color).setOrigin(0, 1).setStroke('#1a0e06', 4);
    });
    if (items.length === 0 && matIds.length === 0) textJP(this, 618, lootY - 13, 'なし', 20, COLORS.dim);
    // 仲間ごとの経験値。立ち絵と同じ並びで、今回上がったレベルを見せる。
    displayTeam.slice(0, 3).forEach((t, i) => {
      const x = 475 + (i - (displayTeam.length - 1) / 2) * 346;
      const y = win ? 326 : 424;
      const def = TANKS[t.defId];
      const xp = xpOf.get(t.id);
      const up = xp && xp.level > xp.from;
      drawCard(g, x, y, 330, 96, up ? 'SSR' : def.rarity, { pedestal: { x: x + 48, y: y + 90, w: 76 } });
      unitImage(this, x + 48, y + 90, t.defId, 0, 2.2 * PORTRAIT_SCALE).setAlpha(t.alive ? 1 : .5);
      const name = textJP(this, x + 94, y + 10, def.name, 21, COLORS.text);
      if (up && name.width > 139) name.setScale(139 / name.width, 1);
      if (xp) {
        const lv = up ? `Lv.${xp.from} → ${xp.level}` : `Lv.${xp.level}`;
        textJP(this, x + 94, y + 44, lv, 20, up ? COLORS.yellow : COLORS.text).setName(`result-lv-${t.id}`);
        const gain = xp.max && xp.amount === 0 ? 'レベル上限' : `経験値 +${xp.amount}`;
        textJP(this, x + 314, y + 45, gain, 17, COLORS.dim).setOrigin(1, 0);
        g.fillStyle(0x0b0717).fillRoundedRect(x + 94, y + 74, 220, 8, 4);
        const fill = this.add.rectangle(x + 94, y + 75, 220 * xp.progress, 6, up || xp.max ? COLORS.yellow : 0x79dfcd).setOrigin(0).setScale(0, 1);
        this.tweens.add({ targets: fill, scaleX: 1, duration: 510, delay: 140 + i * 80, ease: 'Cubic.out' });
      } else textJP(this, x + 94, y + 46, '経験値なし', 18, COLORS.dim);
      if (up) {
        const lu = textJP(this, x + 316, y + 10, 'Lv UP!', 21, COLORS.yellow).setOrigin(1, 0).setStroke('#1a0e06', 4);
        if (!this.lvSound) {
          this.lvSound = true;
          this.time.delayedCall(win ? 330 : 1600, () => audio.fx('levelup'));
        }
        this.tweens.add({ targets: lu, scale: 1.1, duration: 500, yoyo: true, repeat: -1 });
      }
    });
    const sp = this.add.container(0, 0);
    if (win) sparkles(this, sp, 220, 30, 840, 110, 0xffe8a8, 6);
    if (exp) {
      // 遠征：残りHPを持って地図へ戻る（出撃した仲間の順＝戦闘の味方の順）
      const hp = team.map((t, i) => ({ member: exp.members[i], ratio: t.alive ? t.hp / t.maxHp : 0 }));
      const back = () => this.scene.start('Expedition', { result: { nodeId: exp.nodeId, win, hp } });
      new NeonButton(this, 640, 600, { w: 420, h: 100, label: win ? '遠征の地図へ' : '遠征の結果へ', sub: 'HPを持ったまま戻る', size: 30, accent: COLORS.yellow, onPress: back }).setName('to-expedition');
      this.input.keyboard?.on('keydown-ENTER', () => !this.comparing && back());
      audio.playTitleBgm();
      return;
    }
    if (config.story || config.arena || config.melee || config.event || config.dailyEvent) {
      // ストーリー：勝てば戦闘の後の会話へ。対戦：相手は入れ替わるので、対戦の画面へ戻る。イベント：イベントの画面へ
      const st = config.story;
      const dk = config.dailyEvent;
      const back = st ? () => this.scene.start('Story', { after: { stageId: st.stageId, win, first: storyRec?.firstClear } }) : dk ? () => this.scene.start('DailyEvent', { kind: dk.kind }) : config.event ? () => this.scene.start('Event', { limited: config.event?.limited }) : config.melee ? () => this.scene.start('Melee') : () => this.scene.start('Arena');
      new NeonButton(this, 640, 570, { w: 420, h: 80, label: st ? (win && !(settings.skipRepeat && storyRec?.firstClear === false) ? '物語の続きへ' : 'ストーリーへ') : config.event || dk ? 'イベントへ' : config.melee ? '混戦へ' : '対戦へ', size: 28, accent: COLORS.yellow, onPress: back }).setName('to-mode');
      const canRetry = st || config.event || (dk && dailyEventLeft(save) > 0);
      if (canRetry && !win) {
        new NeonButton(this, 274, 570, {
          w: 282, h: 78, label: '編成を直して再挑戦', size: 21, accent: COLORS.green,
          sub: dk ? '出陣で1回使用' : '仲間・装備を見直す', subSize: 16, commitOnUp: true,
          onPress: () => this.reform(),
        }).setName('retry-team');
      }
      if ((st || config.event) && !win) new NeonButton(this, 330, 650, { w: 260, h: 60, label: 'もう一度', size: 22, onPress: () => this.retry() }).setName('retry');
      // 日替わりの収集イベント：回数が残っていれば、勝っても負けてももう一度（入場でまた1回使う）
      const dLeft = dk ? dailyEventLeft(save) : 0;
      if (dk && dLeft > 0) new NeonButton(this, 330, 650, { w: 260, h: 60, label: '1回使って再挑戦', commitOnUp: true, sub: `残り ${dLeft} 回`, size: 22, subSize: 14, onPress: () => this.retry() }).setName('retry');
      if (modeOpen(save, '召喚')) new NeonButton(this, 640, 650, { w: 260, h: 60, label: '召喚', size: 22, accent: 0xffd84d, onPress: () => this.scene.start('Gacha', { back: { scene: 'Title' } }) }).setName('to-gacha');
      new NeonButton(this, 950, 650, { w: 260, h: 60, label: 'タイトルへ', size: 22, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
      audio.playTitleBgm();
      this.input.keyboard?.on('keydown-ENTER', () => !this.comparing && back());
      if (live && win) this.adDoubleButton(reward, mats);
      return;
    }
    new NeonButton(this, 640, 570, { w: 380, h: 70, label: 'リトライ', sub: 'もう一度戦う', size: 28, accent: COLORS.yellow, onPress: () => this.retry() }).setName('retry');
    new NeonButton(this, 330, 650, { w: 260, h: 60, label: win ? '編成へ' : '編成を直して再挑戦', size: 21, onPress: () => this.scene.start('Select', { config }) }).setName('retry-team');
    if (modeOpen(save, '召喚')) new NeonButton(this, 640, 650, { w: 260, h: 60, label: '召喚', size: 22, accent: 0xffd84d, onPress: () => this.scene.start('Gacha', { back: { scene: 'Title' } }) }).setName('to-gacha');
    new NeonButton(this, 950, 650, { w: 260, h: 60, label: 'タイトルへ', size: 22, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    audio.playTitleBgm();
    this.input.keyboard?.on('keydown-ENTER', () => !this.comparing && this.retry());
    if (live && win) this.adDoubleButton(reward, mats);
  }

  private retry() {
    const config = this.data0.config;
    if (this.data0.battle.valley) { void launchValley(this, config); return; }
    if (config.event?.limited && config.event.limited !== liveOps().event?.id) { this.scene.start('EventHub'); return; }
    // 比較画面で付け替えた装備を、今のパーティでそのまま使う。
    const team = config.team.map(member => {
      const slot = save.team.find(s => s.unit === member.unitUid && s.tank === member.tankId);
      return slot ? { ...member, gearMods: slotGearMods(save, slot), pilotId: slot.pilot } : member;
    });
    this.scene.start('Battle', { config: { ...config, team, seed: undefined } });
  }

  private reform() {
    // 元の味方と乱数は持ち込まず、ステージの敵・地形・風を引き継ぐ。
    const { team: _team, seed: _seed, ...config } = this.data0.config;
    const { story, dailyEvent: daily, event } = config;
    if (daily) config.dailyEvent = { kind: daily.kind, tier: daily.tier };
    const launch: SelectLaunch = {
      title: story ? `ストーリー ${story.stageId}` : daily ? DAILY_EVENTS[daily.kind].name : event?.limited ? '期間限定イベント' : '週替わりイベント',
      sub: story ? storyStage(story.stageId)?.name ?? '' : daily ? `残り ${dailyEventLeft(save)} 回・出陣で1回使用` : EVENT_TIERS[event?.tier ?? 0].label,
      back: story ? { scene: 'Story', data: { after: { stageId: story.stageId, win: false } } }
        : daily ? { scene: 'DailyEvent', data: { kind: daily.kind } } : { scene: 'Event', data: { limited: event?.limited } },
      config,
    };
    this.scene.start('Select', { mode: config.mode, launch });
  }

  /** 取得済みの装備を比べる。結果シーンを作り直さず、報酬処理を繰り返さない。 */
  private showLoot(items: GearItem[], index: number) {
    this.comparing = true;
    const item = items[index];
    const part = gearSlot(item);
    const owner = equippedBy(save, item.uid);
    const m = openModal(this, `戦利品の比較　${index + 1} / ${items.length}`, {
      w: 1120, h: 628, instant: true, onClose: () => (this.comparing = false),
    });
    const { c } = m;
    const redraw = (i: number) => {
      m.close();
      this.showLoot(items, i);
    };
    const color = DROP_COLOR[gearRarity(item)];
    c.add(gearIcon(this, 201, 175, item.id, 100, gearRarity(item)));
    c.add(textJP(this, 285, 116, `${GEAR_SLOT_LABEL[part]}　Lv${gearLv(item)}　${PILOTS[item.id].name}`, 26, color));
    c.add(textJP(this, 285, 163, mainText(item), 22, COLORS.yellow));
    const opts = textJP(this, 285, 203, item.opts.map(o => optText(item, o)).join('　'), 18, COLORS.text);
    if (opts.width > 850) opts.setScale(850 / opts.width);
    c.add(opts);
    save.team.forEach((slot, i) => {
      const x = 115 + i * 355;
      const worn = gearById(save, slotEquip(slot, part));
      const { now, next } = gearPreview(save, slot, part, item.uid);
      const frame = this.add.graphics();
      drawCard(frame, x, 249, 340, 321, owner === i ? 'SSR' : 'plain');
      c.add(frame);
      c.add(textJP(this, x + 170, 279, TANKS[slot.tank].name, 23, COLORS.yellow).setOrigin(0.5));
      c.add(textJP(this, x + 170, 313, worn ? `装備中　${PILOTS[worn.id].name}${plusLabel(worn)}` : '装備なし', 17, COLORS.dim).setOrigin(0.5));
      STAT_NAMES.forEach((name, j) => {
        const d = next[j] - now[j];
        const y = 344 + j * 26;
        c.add(textJP(this, x + 25, y, name, 18, COLORS.text).setOrigin(0, 0.5));
        c.add(textJP(this, x + 314, y, `${now[j]} → ${next[j]}`, 19, d > 0 ? COLORS.green : d < 0 ? COLORS.red : COLORS.dim).setOrigin(1, 0.5));
      });
      const other = [slot.weapon, slot.armor, slot.gear].map(uid => gearById(save, uid)).filter((g): g is GearItem => !!g && gearSlot(g) !== part);
      const invalid = item.opts.filter(o => !gearKeyActive(o.k, slot.tank)).length;
      const note = uniqueInactive(item, [...other, item]) ? '固有効果が重複します' : invalid ? `職業効果 ${invalid} 個は無効` : '';
      c.add(textJP(this, x + 170, 475, note, 16, COLORS.yellow).setOrigin(0.5));
      c.add(new NeonButton(this, x + 170, 527, {
        w: 288, h: 60, label: owner === i ? '装備中' : owner >= 0 ? '他の仲間が装備中' : 'この英雄に装備',
        size: 20, accent: COLORS.green, commitOnUp: true,
        onPress: () => {
          if (equippedBy(save, item.uid) !== -1) return;
          equipGear(save, i, part, item.uid);
          persist();
          redraw(index);
        },
      }).setName(`loot-equip-${i}`).setEnabled(owner < 0));
    });
    if (items.length > 1) for (const dir of [-1, 1]) {
      c.add(new NeonButton(this, 640 + dir * 236, 618, {
        w: 230, h: 60, label: dir < 0 ? '◀ 前の装備' : '次の装備 ▶', size: 21,
        onPress: () => redraw((index + dir + items.length) % items.length),
      }).setName(dir < 0 ? 'loot-prev' : 'loot-next'));
    }
  }

  /** 勝ったあと：広告を最後まで見ると、この戦闘の金貨と素材をもう一度もらえる（1日 AD_DOUBLE.perDay 回まで。DECISIONS 416） */
  private adDoubleButton(coins: number, mats: Partial<Record<MaterialId, number>>) {
    if (coins <= 0 && !Object.keys(mats).length) return;
    const day = todayKey();
    const left = adDoubleLeft(save, day);
    if (left <= 0) return;
    let busy = false;
    const btn = new NeonButton(this, 1000, 570, {
      w: 280,
      h: 70,
      label: '広告を見て報酬2倍',
      sub: `今日あと${left}回`,
      size: 22,
      accent: 0xff9a40,
      onPress: () => {
        if (busy) return;
        busy = true;
        audio.select();
        const done = (ok: boolean) => {
          busy = false;
          if (!this.sys.isActive()) return;
          if (!ok) return this.note('最後まで見ると受け取れます', COLORS.dim);
          if (!claimAdDouble(save, todayKey(), coins, mats)) return this.note('今日の報酬2倍は使い切りました', COLORS.dim);
          noteDaily(save, 'ad');
          persist();
          btn.destroy();
          const t = this.children.getByName('reward-coins') as Phaser.GameObjects.Text | null;
          if (t && coins > 0) t.setText(`+${coins * 2}`);
          this.note(coins > 0 ? `報酬2倍！ 金貨 +${coins}・素材も同じだけ追加` : '報酬2倍！ 素材を同じだけ追加', COLORS.yellow);
        };
        const p = monetizeProvider();
        if (p) void p.rewardedAd('double').then(done, () => done(false));
        else this.fakeAd(done);
      },
    }).setName('result-ad-double');
  }

  private note(text: string, color: number) {
    const t = textJP(this, 0, 0, text, 22, color).setOrigin(0.5).setStroke('#1a0e06', 5);
    const bg = this.add.rectangle(0, 0, t.width + 48, 52, 0x140c1c, 0.92).setStrokeStyle(2, color, 0.8);
    const c = this.add.container(640, 375, [bg, t]).setDepth(6000).setName('result-ad-note');
    this.tweens.add({ targets: c, alpha: 0, delay: 1800, duration: 500, onComplete: () => c.destroy() });
  }

  /** テスト用の広告（ブラウザ版・本物の広告が無いとき）：数秒数えて終わる。途中で閉じると受け取れない */
  private fakeAd(done: (ok: boolean) => void) {
    const root = this.add.container(0, 0).setDepth(6500).setName('result-fake-ad');
    const dim = this.add.rectangle(640, 360, 2560, 1440, 0x050308, 0.94).setInteractive();
    const box = this.add.graphics();
    box.fillStyle(0x1c1426, 1).fillRoundedRect(240, 140, 800, 440, 16).lineStyle(3, 0xff9a40, 1).strokeRoundedRect(240, 140, 800, 440, 16);
    const t = textJP(this, 640, 300, '広告（テスト）', 40, COLORS.text).setOrigin(0.5);
    const sub = textJP(this, 640, 360, '本物の広告に差し替えるまでの仮の画面です', 20, COLORS.dim).setOrigin(0.5);
    let n = 3;
    const cd = textJP(this, 640, 440, `${n}`, 48, 0xff9a40).setOrigin(0.5);
    root.add([dim, box, t, sub, cd]);
    const finish = (ok: boolean) => {
      timer.remove();
      root.destroy(true);
      done(ok);
    };
    const close = new NeonButton(this, 990, 180, { w: 72, h: 52, label: '×', size: 26, accent: COLORS.dim, onPress: () => finish(n <= 0) }).setName('result-ad-close');
    root.add(close);
    const timer = this.time.addEvent({
      delay: 1000,
      repeat: 2,
      callback: () => {
        n--;
        cd.setText(n > 0 ? `${n}` : '報酬を受け取れます');
        if (n <= 0) cd.setFontSize(28);
      },
    });
  }
}
