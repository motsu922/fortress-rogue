import { modeOpen } from '../meta/modeUnlock';
import { teamMark } from '../rendering/teamMark';
/**
 * 混戦（4陣営のバトルロイヤル。DECISIONS 495）：自分の3人＋相手3組（他のプレイヤーの守り。居なければライバルのAI）。
 * 全滅した順に4位〜1位。順位で混戦のポイントが増減する（対戦のランクとは別）。対戦の画面から入る。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { PVP } from '../data/pvp';
import { CONQUEST } from '../data/conquest';
import { TANKS } from '../data/tanks';
import { ARENA, arenaHeroMods, arenaOf, nextRank, rankIndex, rankOf, seasonDaysLeft, seasonName, teamStrength } from '../meta/arena';
import { starLabel } from '../meta/collection';
import { MELEE, ensureMeleeSeason, meleeOf, meleeOpponents } from '../meta/melee';
import { pvpOf } from '../meta/pvp';
import type { PvpOpponent, RemoteDefense } from '../meta/pvp';
import { persist, save } from '../meta/store';
import { pvpBackend } from '../net/pvpBackend';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { loadArenaArt, arenaBg } from './arenaLook';
import { currencyIcon, walletBar } from './currency';
import { menuBg } from './menuBg';
import { menuDock } from './menuDock';
import { rankEmblem } from './rankEmblem';
import { rewardRow } from './rewardRow';
import type { SelectLaunch } from './SelectScene';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, sectionTitle, textJP, textPX } from './widgets';

/** 届いたプレイヤーの守り（混戦の画面に入るたびに取り直す。入れ替えでは取り直さない） */
let remote: { list: RemoteDefense[]; uid: string | null } | null = null;

export class MeleeScene extends Phaser.Scene {
  constructor() {
    super('Melee');
  }
  private cards: Phaser.GameObjects.GameObject[] = [];
  private netText?: Phaser.GameObjects.Text;

  preload() {
    loadArenaArt(this, ['arena_bg']);
  }

  create(data?: { keep?: boolean }) {
    if (!modeOpen(save, '対戦')) { this.scene.start('Title'); return; }
    fadeIn(this);
    const bg = arenaBg(this) ?? menuBg(this, 'dusk');
    if (!bg) services.bg?.setTheme('sunsetCanyon');
    audio.playBgm('title', 'arena');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, bg ? 0.4 : 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    ensureMeleeSeason(save);
    persist();
    headerBar(this, '混戦', '4組のバトルロイヤル：デスマッチ・陣取り');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });
    this.drawRank();
    this.netText = textJP(this, 1252, 59, '', 13, COLORS.dim).setOrigin(1, 0).setName('melee-net');
    this.drawOpponents();
    this.drawRules();
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Arena', { keep: true }) }).setName('melee-back');
    new NeonButton(this, 370, 676, {
      w: 220,
      h: 62,
      label: '相手を入れ替える',
      size: 18,
      accent: COLORS.dim,
      onPress: () => {
        meleeOf(save).seed++;
        persist();
        audio.select();
        this.scene.restart({ keep: true });
      },
    }).setName('melee-reroll');
    new NeonButton(this, 610, 676, { w: 220, h: 62, label: '報酬の一覧', sub: 'シーズン終了の報酬', size: 18, accent: COLORS.yellow, onPress: () => this.showSeasonTable() }).setName('melee-season-table');
    this.connect(!!data?.keep);
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Arena', { keep: true }));
    const last = meleeOf(save).last;
    if (last) {
      meleeOf(save).last = null;
      persist();
      const m = openModal(this, `${seasonName(last.season)}（混戦）の結果`, { w: 640, h: 340 });
      const cx = m.x + m.w / 2;
      m.c.add(textJP(this, cx, m.y + 110, `最高ランク：${ARENA.ranks[last.rank].name}`, 24, ARENA.ranks[last.rank].color).setOrigin(0.5));
      const row = this.add.container(0, 0);
      const w = rewardRow(this, last.reward, 0, 0, 26, row, 16);
      row.setPosition(cx - w / 2, m.y + 170);
      m.c.add(row);
      m.c.add(new NeonButton(this, cx, m.y + m.h - 60, { w: 220, h: 56, label: '受け取った', size: 20, accent: COLORS.yellow, onPress: () => m.close() }));
    }
  }

  private opponents(): PvpOpponent[] {
    return meleeOpponents(save, remote);
  }

  /** 通信：届いている守りを集める（自分の守りを置く・記録の反映は対戦の画面で） */
  private connect(keep: boolean) {
    const be = pvpBackend();
    if (!be || pvpOf(save).optOut) {
      remote = null;
      this.showNet('off');
      return;
    }
    if (keep && remote) {
      this.showNet('online');
      return;
    }
    this.showNet('loading');
    const pts = arenaOf(save).points;
    void (async () => {
      const uid = await be.uid();
      const list = await be.findDefenses(Math.max(0, pts - PVP.searchBelow), pts + PVP.searchAbove, 40);
      return { uid, list };
    })().then(
      (r) => {
        if (!this.scene.isActive()) return;
        remote = r;
        this.drawOpponents();
        this.showNet('online');
      },
      () => {
        if (this.scene.isActive()) this.showNet('error');
      },
    );
  }
  private showNet(s: 'off' | 'loading' | 'online' | 'error') {
    const t = { off: 'オフライン：AIのライバルと混戦', loading: '通信中…', online: 'オンライン：他のプレイヤーの守りと混戦', error: 'つながりません：AIのライバルと混戦' }[s];
    this.netText?.setText(t).setColor(s === 'online' ? '#7fe8a0' : '#a89cb8');
  }

  /** 左：混戦のランク・ポイント・戦績・シーズン */
  private drawRank() {
    const st = meleeOf(save);
    const r = rankOf(st.points);
    const g = this.add.graphics();
    drawCard(g, 24, 76, 300, 560, rankIndex(st.points) >= 3 ? 'SSR' : 'SR');
    textJP(this, 174, 92, '混戦のランク', 18, COLORS.dim).setOrigin(0.5, 0);
    rankEmblem(this, 174, 196, rankIndex(st.points), 140).setName('melee-emblem');
    textJP(this, 174, 276, r.name, 30, r.color).setOrigin(0.5, 0).setStroke('#1a0e06', 6).setName('melee-rank');
    textPX(this, 174, 320, `${st.points} pt`, 26, COLORS.text).setOrigin(0.5, 0).setName('melee-points');
    const nx = nextRank(st.points);
    textJP(this, 174, 360, nx ? `${nx.name}まで あと ${nx.need}pt` : '最高ランク！', 16, COLORS.dim).setOrigin(0.5, 0);
    sectionTitle(this, 44, 400, '戦績', 260);
    textJP(this, 54, 440, `${st.played}戦　1位 ${st.firsts}回`, 22, COLORS.text).setName('melee-record');
    textJP(this, 54, 474, `最高 ${st.best}pt（${rankOf(st.best).name}）`, 16, COLORS.dim);
    sectionTitle(this, 44, 508, `${seasonName(st.season ?? '')}　あと${seasonDaysLeft()}日`, 260);
    const best = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
    textJP(this, 54, 544, `終了時の報酬（${ARENA.ranks[best].name}）`, 14, COLORS.dim);
    const row = this.add.container(0, 0);
    const w = rewardRow(this, MELEE.seasonRewards[best], 0, 0, 22, row, 14);
    row.setPosition(174 - w / 2, 574);
    if (w > 270) row.setScale(270 / w).setX(174 - 135);
  }

  /** 相手3組の札（横に並べる） */
  private drawOpponents() {
    for (const o of this.cards) o.destroy();
    const before = new Set(this.children.list);
    const me = teamStrength(save).power;
    this.opponents().forEach((o, i) => {
      const x = 350 + i * 302;
      const g = this.add.graphics();
      drawCard(g, x, 80, 290, 330, o.tier === 2 ? 'SSR' : o.tier === 1 ? 'SR' : 'R');
      teamMark(g, i + 1, x + 16, 109, 11);
      textJP(this, x + 32, 90, o.uid ? `陣営${i + 1}・プレイヤー` : `陣営${i + 1}・ライバル`, 15, MELEE.colors[i + 1]).setStroke('#1a0e06', 4).setName(o.uid ? `melee-player-${i}` : '');
      const nm = textJP(this, x + 32, 112, o.name, 20, COLORS.text);
      if (nm.width > 246) nm.setScale(246 / nm.width);
      textJP(this, x + 145, 142, `戦力 ${o.power}（自分 ${me}）`, 14, o.power > me ? COLORS.red : COLORS.dim).setOrigin(0.5, 0);
      o.heroes.forEach((h, k) => {
        const hy = 168 + k * 78;
        const hg = this.add.graphics();
        drawCard(hg, x + 12, hy, 266, 70, TANKS[h.tankId].rarity);
        unitImage(this, x + 50, hy + 64, h.tankId, 1, 1.5 * PORTRAIT_SCALE).setFlipX(true);
        const d = TANKS[h.tankId];
        const t = textJP(this, x + 92, hy + 8, d.name, 17, COLORS.text);
        if (t.width > 176) t.setScale(176 / t.width);
        textJP(this, x + 92, hy + 38, `Lv${h.level}　${starLabel(h.stars)}`, 15, COLORS.yellow);
      });
    });
    this.cards = this.children.list.filter((o) => !before.has(o));
  }

  /** 順位ごとのポイント・ダイヤと、挑むボタン */
  private drawRules() {
    const g = this.add.graphics();
    drawCard(g, 350, 422, 894, 92, 'plain');
    const rank = rankIndex(meleeOf(save).points);
    MELEE.points.forEach((p, i) => {
      const cx = 350 + 112 + i * 223;
      textJP(this, cx, 434, `${i + 1}位`, 20, i === 0 ? COLORS.yellow : COLORS.text).setOrigin(0.5, 0);
      textJP(this, cx, 462, `${p >= 0 ? '+' : ''}${p}pt`, 18, p >= 0 ? COLORS.green : COLORS.red).setOrigin(0.5, 0);
      const gems = MELEE.gems.base[i] > 0 ? MELEE.gems.base[i] + rank * MELEE.gems.perRank : 0;
      if (gems > 0) {
        currencyIcon(this, cx - 30, 496, 'gems', 16);
        textJP(this, cx - 18, 496, `+${gems}`, 14, 0x7fe8ff).setOrigin(0, 0.5);
      }
    });
    // ふたつの遊び方（DECISIONS 496）：デスマッチ（生き残り）と陣取り（拠点の奪い合い）。ポイントは共通
    new NeonButton(this, 590, 590, { w: 400, h: 86, label: 'デスマッチ', sub: '全滅した組から4位・3位…。最後の1組が1位', size: 28, subSize: 13, accent: COLORS.red, onPress: () => this.go(false) }).setName('melee-go');
    new NeonButton(this, 1005, 590, { w: 400, h: 86, label: '陣取り', sub: `拠点3つの奪い合い・${CONQUEST.turns}手番で点の多い順`, size: 28, subSize: 13, accent: COLORS.green, onPress: () => this.go(true) }).setName('melee-go-conquest');
    textJP(this, 797, 528, '陣取りでは倒れても少しあとに自分の陣から戻る。どちらで遊んでも混戦のポイントが増減する', 14, COLORS.dim).setOrigin(0.5, 0);
  }

  private go(conquest: boolean) {
    const ops = this.opponents();
    const launch: SelectLaunch = {
      title: conquest ? '混戦：陣取り（拠点の奪い合い）' : '混戦：4組のデスマッチ',
      sub: ops.map((o) => o.name).join('・'),
      back: { scene: 'Melee', data: { keep: true } },
      config: {
        mode: 'vsAi',
        difficulty: PVP.defenseAi,
        formation: '3',
        enemyCount: 9,
        stageId: 'random',
        enemies: ops.flatMap((o, i) => o.heroes.map((h) => ({ tankId: h.tankId, level: h.level, stars: h.stars, gearMods: arenaHeroMods(h), team: i + 1, ...(h.skills ? { skillLevels: h.skills } : {}) }))),
        melee: { names: ops.map((o) => o.name), uids: ops.map((o) => o.uid ?? null), ...(conquest ? { conquest: true } : {}) },
        arena: undefined,
        rivals: undefined,
      },
    };
    this.scene.start('Select', { mode: 'vsAi', launch });
  }

  private showSeasonTable() {
    const m = openModal(this, '混戦：シーズン終了の報酬', { w: 760, h: 520 });
    const st = meleeOf(save);
    const best = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
    ARENA.ranks.forEach((r, i) => {
      const y = m.y + 96 + i * 62;
      const mine = i === best;
      m.c.add(rankEmblem(this, m.x + 70, y + 20, i, 44));
      m.c.add(textJP(this, m.x + 104, y + 6, `${r.name}（${r.min}pt〜）`, 18, mine ? COLORS.yellow : r.color));
      const row = this.add.container(m.x + 330, y + 20);
      rewardRow(this, MELEE.seasonRewards[i], 0, 0, 22, row, 14);
      m.c.add(row);
    });
    m.c.add(textJP(this, m.x + m.w / 2, m.y + m.h - 40, `シーズンが変わると、ポイントは${Math.round(MELEE.seasonCarry * 100)}%に`, 14, COLORS.dim).setOrigin(0.5));
  }
}
