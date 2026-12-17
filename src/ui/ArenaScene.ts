/**
 * 対戦モード（ランク戦）：ライバルの冒険者パーティ（英雄3人。AIが操作）を3組から選んで挑む。
 * 勝つとランクポイントとダイヤ、負けるとポイントが減る。自由戦闘（条件を選んで1戦）と練習場もここから。DECISIONS 177。
 */
import Phaser from 'phaser';
import { menuDock } from './menuDock';
import { audio } from '../audio/audio';
import { TANKS } from '../data/tanks';
import { ARENA, arenaHeroMods, arenaOf, arenaOpponents, ensureSeason, gateOpponent, gateReady, nextRank, rankIndex, rankOf, rerollArena, seasonDaysLeft, seasonName, teamStrength } from '../meta/arena';
import { PVP } from '../data/pvp';
import { applyDefenseLogs, buildDefense, cycleName, pickOpponents, playerName, pvpOf } from '../meta/pvp';
import type { PvpOpponent, RemoteDefense } from '../meta/pvp';
import { pvpBackend } from '../net/pvpBackend';
import { starLabel } from '../meta/collection';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { currencyIcon, walletBar } from './currency';
import type { SelectLaunch } from './SelectScene';
import { menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, sectionTitle, sparkles, textJP, textPX } from './widgets';
import { rewardRow } from './rewardRow';
import { rankEmblem } from './rankEmblem';

const TIER_COLOR = [COLORS.green, COLORS.cyan, COLORS.red];

/** 届いたプレイヤーの守り（対戦の画面に入るたびに取り直す。入れ替えでは取り直さない）。DECISIONS 352 */
let remote: { list: RemoteDefense[]; uid: string | null } | null = null;
type NetState = 'off' | 'loading' | 'online' | 'error';

export class ArenaScene extends Phaser.Scene {
  constructor() {
    super('Arena');
  }

  private net: NetState = 'off';
  private cards: Phaser.GameObjects.GameObject[] = [];
  private netText?: Phaser.GameObjects.Text;

  create(data?: { keep?: boolean }) {
    fadeIn(this);
    services.bg?.setTheme('sunsetCanyon');
    menuBg(this, 'dusk');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    // シーズン（月ごと）の切り替え：前のシーズンの報酬を渡す（DECISIONS 192）
    ensureSeason(save);
    persist();
    headerBar(this, '対戦', '他のプレイヤーの守り・ライバルとランク戦');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });
    this.drawRank();
    this.netText = textJP(this, 1252, 59, '', 13, COLORS.dim).setOrigin(1, 0).setName('arena-net');
    this.drawOpponents();
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    new NeonButton(this, 370, 676, {
      w: 220,
      h: 62,
      label: '相手を入れ替える',
      size: 18,
      accent: COLORS.dim,
      onPress: () => {
        rerollArena(save);
        persist();
        audio.select();
        this.scene.restart({ keep: true });
      },
    }).setName('arena-reroll');
    new NeonButton(this, 610, 676, { w: 220, h: 62, label: '守りの編成', sub: '名前・守りの記録', size: 18, accent: COLORS.green, onPress: () => this.showDefense() }).setName('arena-defense');
    new NeonButton(this, 860, 676, { w: 220, h: 62, label: '自由戦闘', sub: '敵・ステージを選ぶ', size: 18, accent: COLORS.cyan, onPress: () => this.scene.start('Select', { mode: 'vsAi' }) }).setName('arena-free');
    new NeonButton(this, 1110, 676, { w: 220, h: 62, label: '練習場', sub: 'かかしで狙いを磨く', size: 18, accent: COLORS.yellow, onPress: () => this.scene.start('Select', { mode: 'practice' }) }).setName('arena-practice');
    this.connect(!!data?.keep);
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
    // 前のシーズンの結果を一度だけ知らせる
    const last = arenaOf(save).last;
    if (last) {
      arenaOf(save).last = null;
      persist();
      this.showSeasonEnd(last);
    }
  }

  /** 相手の札3つ（プレイヤーの守りが届いていれば、それを段ごとに。足りない段はAIのライバル） */
  private opponents(): (PvpOpponent & { gate?: number })[] {
    const ai = arenaOpponents(save);
    const list: (PvpOpponent & { gate?: number })[] = remote ? pickOpponents(remote.list, remote.uid, teamStrength(save).power, arenaOf(save).seed, ai) : ai;
    // 昇格戦に挑めるときは、格上の札の代わりに門番（DECISIONS 464）
    const gate = gateReady(save);
    if (gate !== null) list[2] = { ...gateOpponent(save, gate), gate };
    return list;
  }
  private drawOpponents() {
    for (const o of this.cards) o.destroy();
    const before = new Set(this.children.list);
    this.opponents().forEach((o, i) => this.drawOpponent(o, 490 + i * 300));
    this.cards = this.children.list.filter((o) => !before.has(o));
    this.showNet();
  }
  private showNet() {
    const t = { off: 'オフライン：AIのライバルと対戦', loading: '通信中…', online: 'オンライン：他のプレイヤーの守りと対戦', error: 'つながりません：AIのライバルと対戦' }[this.net];
    this.netText?.setText(t).setColor(this.net === 'online' ? '#7fe8a0' : '#a89cb8');
  }

  /** 通信：自分の守りを置く → 守りの記録を反映 → 相手の守りを集める（DECISIONS 352） */
  private connect(keep: boolean) {
    const be = pvpBackend();
    if (!be) {
      this.net = 'off';
      this.showNet();
      return;
    }
    if (keep && remote) {
      this.net = 'online';
      this.showNet();
      return;
    }
    this.net = 'loading';
    this.showNet();
    const st = arenaOf(save);
    void (async () => {
      const uid = await be.uid();
      const logs = await be.myLogs(pvpOf(save).logSeen ?? 0, PVP.logKeep);
      const got = applyDefenseLogs(save, logs);
      const d = buildDefense(save);
      if (d) {
        await be.putDefense(d);
        pvpOf(save).sentAt = Date.now();
      }
      persist();
      const list = await be.findDefenses(Math.max(0, st.points - PVP.searchBelow), st.points + PVP.searchAbove, 40);
      return { uid, list, got };
    })().then(
      ({ uid, list, got }) => {
        if (!this.scene.isActive()) return;
        remote = { uid, list };
        this.net = 'online';
        this.drawOpponents();
        if (got.fresh.length) this.showDefenseNews(got.fresh.length, got.delta, got.fresh.filter((l) => !l.attackerWon).length);
      },
      () => {
        if (!this.scene.isActive()) return;
        this.net = 'error';
        this.showNet();
      },
    );
  }

  /** 留守のあいだの守りの結果 */
  private showDefenseNews(n: number, delta: number, held: number) {
    const m = openModal(this, '守りの結果', { w: 640, h: 320 });
    const cx = m.x + m.w / 2;
    m.c.add(textJP(this, cx, m.y + 110, `${n}回 挑まれて、${held}回 守り切りました`, 22, COLORS.text).setOrigin(0.5).setName('defense-news'));
    m.c.add(textJP(this, cx, m.y + 170, `${delta >= 0 ? '+' : ''}${delta}pt`, 36, delta >= 0 ? COLORS.yellow : COLORS.red).setOrigin(0.5).setStroke('#1a0e06', 6));
    m.c.add(textJP(this, cx, m.y + 230, `守り切ると +${PVP.defendWin}pt、破られると ${PVP.defendLose}pt`, 16, COLORS.dim).setOrigin(0.5));
  }

  /** 守りの編成：今の編成がそのまま守りになる。名前（組み合わせから選ぶ）と、守りの記録 */
  private showDefense() {
    const m = openModal(this, '守りの編成', { w: 1000, h: 600 });
    const x0 = m.x + 40;
    m.c.add(textJP(this, x0, m.y + 84, '今の編成（3人・装備・スキル）が、そのまま守りになります。他のプレイヤーが挑むと、AIが動かします。', 15, COLORS.dim));
    const name = textJP(this, x0 + 120, m.y + 136, playerName(save), 26, COLORS.yellow).setOrigin(0, 0.5).setName('defense-name');
    m.c.add(textJP(this, x0, m.y + 136, '名前', 18, COLORS.dim).setOrigin(0, 0.5));
    m.c.add(name);
    const cyc = (part: 'a' | 'b', x: number, label: string) =>
      m.c.add(
        new NeonButton(this, x, m.y + 136, {
          w: 130,
          h: 40,
          label,
          size: 15,
          accent: COLORS.cyan,
          onPress: () => {
            name.setText(cycleName(save, part));
            persist();
            audio.select();
          },
        }),
      );
    cyc('a', m.x + m.w - 250, '前を変える');
    cyc('b', m.x + m.w - 110, '後ろを変える');
    const d = buildDefense(save);
    if (!d) m.c.add(textJP(this, x0, m.y + 200, '3人の編成を組むと、守りに登録されます', 18, COLORS.red));
    d?.heroes.forEach((h, k) => {
      const hx = x0 + k * 300;
      const hy = m.y + 170;
      const hg = this.add.graphics();
      drawCard(hg, hx, hy, 280, 96, TANKS[h.tankId].rarity);
      m.c.add(hg);
      m.c.add(unitImage(this, hx + 46, hy + 90, h.tankId, 1, 2 * PORTRAIT_SCALE));
      m.c.add(textJP(this, hx + 96, hy + 14, TANKS[h.tankId].name, 18, COLORS.text));
      m.c.add(textJP(this, hx + 96, hy + 44, `Lv${h.level}　${starLabel(h.stars)}`, 16, COLORS.yellow));
      m.c.add(textJP(this, hx + 96, hy + 68, `装備 ${h.gear.length}つ`, 14, COLORS.dim));
    });
    m.c.add(textJP(this, x0, m.y + 300, '守りの記録', 18, COLORS.dim));
    const logs = pvpOf(save).logs ?? [];
    if (!logs.length) m.c.add(textJP(this, x0, m.y + 336, pvpBackend() ? 'まだ誰にも挑まれていません' : 'オフラインのため、守りの記録はありません', 16, COLORS.dim).setName('defense-log-empty'));
    logs.slice(0, 7).forEach((l, i) => {
      const y = m.y + 336 + i * 30;
      const dt = new Date(l.at);
      m.c.add(textJP(this, x0, y, `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`, 15, COLORS.dim));
      m.c.add(textJP(this, x0 + 130, y, l.attackerName, 16, COLORS.text));
      m.c.add(textJP(this, x0 + 420, y, l.attackerWon ? `破られた ${PVP.defendLose}pt` : `守り切った +${PVP.defendWin}pt`, 16, l.attackerWon ? COLORS.red : COLORS.green));
    });
  }

  private showSeasonEnd(last: { season: string; rank: number; reward: Record<string, number> }) {
    const r = ARENA.ranks[last.rank];
    const m = openModal(this, `${seasonName(last.season)} 終了`, { w: 760, h: 420 });
    const cx = m.x + m.w / 2;
    m.c.add(textJP(this, cx, m.y + 110, '最高ランク', 20, COLORS.dim).setOrigin(0.5));
    m.c.add(rankEmblem(this, cx - 150, m.y + 156, last.rank, 96));
    m.c.add(textJP(this, cx + 20, m.y + 156, r.name, 40, r.color).setOrigin(0.5).setStroke('#1a0e06', 6).setName('season-rank'));
    m.c.add(textJP(this, cx, m.y + 214, 'シーズンの報酬を受け取りました', 20, COLORS.text).setOrigin(0.5));
    const row = this.add.container(0, 0);
    const w = rewardRow(this, last.reward, 0, 0, 32, row, 20);
    row.setPosition(cx - w / 2, m.y + 266);
    m.c.add(row);
    m.c.add(textJP(this, cx, m.y + 318, `ポイントは半分になって、新しいシーズンが始まります`, 16, COLORS.dim).setOrigin(0.5));
    sparkles(this, m.c, m.x + 60, m.y + 80, m.w - 120, 200, 0xffe8a8, 8);
  }

  /** シーズンの報酬の一覧（ランク到達・シーズン終了） */
  private showSeasonTable() {
    const st = arenaOf(save);
    const best = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
    const m = openModal(this, `${seasonName(st.season ?? '')}の報酬`, { w: 1040, h: 600 });
    const x0 = m.x + 40;
    m.c.add(textJP(this, x0, m.y + 92, 'ランク', 16, COLORS.dim));
    m.c.add(textJP(this, x0 + 190, m.y + 92, '初めて上がったとき', 16, COLORS.dim));
    m.c.add(textJP(this, x0 + 540, m.y + 92, 'シーズン終了（その月の最高ランク）', 16, COLORS.dim));
    ARENA.ranks.forEach((r, k) => {
      const y = m.y + 140 + k * 66;
      const g = this.add.graphics();
      g.fillStyle(k === best ? 0x3a2a10 : 0x140a1c, 0.85).fillRoundedRect(x0 - 12, y - 26, m.w - 56, 56, 10);
      if (k === best) g.lineStyle(2, COLORS.yellow, 0.9).strokeRoundedRect(x0 - 12, y - 26, m.w - 56, 56, 10);
      m.c.add(g);
      m.c.add(rankEmblem(this, x0 + 16, y, k, 48));
      m.c.add(textJP(this, x0 + 46, k === best ? y - 8 : y, r.name, 20, r.color).setOrigin(0, 0.5).setStroke('#1a0e06', 4));
      if (k === best) m.c.add(textJP(this, x0 + 46, y + 15, 'いま', 13, COLORS.yellow).setOrigin(0, 0.5));
      const up = ARENA.rankUpRewards[k];
      if (Object.keys(up).length) {
        const c = this.add.container(0, 0);
        rewardRow(this, up, x0 + 190, y, 26, c, 16);
        if (k <= (st.rankClaim ?? 0)) c.setAlpha(0.4);
        m.c.add(c);
        if (k <= (st.rankClaim ?? 0)) m.c.add(textJP(this, x0 + 470, y, '済', 16, COLORS.green).setOrigin(0.5));
      } else m.c.add(textJP(this, x0 + 190, y, '—', 16, COLORS.dim).setOrigin(0, 0.5));
      const c2 = this.add.container(0, 0);
      rewardRow(this, ARENA.seasonRewards[k], x0 + 540, y, 26, c2, 16);
      m.c.add(c2);
    });
  }

  /** 左：今のランク・ポイント・戦績・自分の戦力 */
  private drawRank() {
    const st = arenaOf(save);
    const r = rankOf(st.points);
    const g = this.add.graphics();
    drawCard(g, 24, 76, 300, 560, rankIndex(st.points) >= 3 ? 'SSR' : 'SR');
    textJP(this, 174, 100, 'いまのランク', 18, COLORS.dim).setOrigin(0.5, 0);
    // ランクの紋章（DECISIONS 466）
    rankEmblem(this, 174, 202, rankIndex(st.points), 150).setName('arena-emblem');
    if (rankIndex(st.points) >= 4) sparkles(this, this.add.container(0, 0), 104, 128, 140, 148, 0xffffff, 3);
    textJP(this, 174, 280, r.name, 30, r.color).setOrigin(0.5, 0).setStroke('#1a0e06', 6).setName('arena-rank');
    textPX(this, 174, 326, `${st.points} pt`, 26, COLORS.text).setOrigin(0.5, 0).setName('arena-points');
    const nx = nextRank(st.points);
    const gate = gateReady(save);
    textJP(this, 174, 366, gate !== null ? `昇格戦に勝つと${ARENA.ranks[gate].name}！` : nx ? `${nx.name}まで あと ${nx.need}pt` : '最高ランク！', 16, gate !== null ? COLORS.yellow : COLORS.dim)
      .setOrigin(0.5, 0)
      .setName('arena-next');
    sectionTitle(this, 44, 404, '戦績', 260);
    textJP(this, 54, 444, `${st.wins}勝 ${st.losses}敗`, 22, COLORS.text);
    textJP(this, 54, 478, `最高 ${st.best}pt（${rankOf(st.best).name}）`, 16, COLORS.dim);
    // シーズン：残り日数と、今の最高ランクでもらえる報酬
    sectionTitle(this, 44, 512, `${seasonName(st.season ?? '')}　あと${seasonDaysLeft()}日`, 260);
    const best = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
    textJP(this, 54, 548, `終了時の報酬（${ARENA.ranks[best].name}）`, 14, COLORS.dim);
    const row = this.add.container(0, 0);
    const w = rewardRow(this, ARENA.seasonRewards[best], 0, 0, 22, row, 14);
    row.setPosition(174 - w / 2, 576);
    if (w > 270) row.setScale(270 / w).setX(174 - 135);
    new NeonButton(this, 174, 612, { w: 240, h: 38, label: '報酬の一覧', size: 16, accent: COLORS.yellow, onPress: () => this.showSeasonTable() }).setName('arena-season-table');
  }

  /** 相手の札：強さの段・名前・英雄3人（Lv・星）・戦力・勝ち負けのポイント・挑む */
  private drawOpponent(o: PvpOpponent & { gate?: number }, cx: number) {
    const t = ARENA.tiers[o.tier];
    const gate = o.gate !== undefined ? ARENA.gates[o.gate] : null;
    const x = cx - 140;
    const g = this.add.graphics();
    drawCard(g, x, 76, 280, 560, o.tier === 2 ? 'SSR' : o.tier === 1 ? 'SR' : 'R');
    const mid = x + 140;
    if (gate && o.gate !== undefined) {
      g.lineStyle(4, COLORS.yellow, 0.95).strokeRoundedRect(x + 2, 78, 276, 556, 16);
      sparkles(this, this.add.container(0, 0), x + 20, 84, 240, 60, 0xffe8a8, 4);
    }
    const head = gate && o.gate !== undefined ? `昇格戦：${ARENA.ranks[o.gate].name}へ` : o.uid ? `${t.label}・プレイヤー` : t.label;
    // 昇格戦は左に上がる先のランクの紋章（DECISIONS 466）
    if (gate && o.gate !== undefined) rankEmblem(this, x + 34, 104, o.gate, 44);
    const headText = gate ? textJP(this, x + 60, 94, head, 18, COLORS.yellow).setOrigin(0, 0) : textJP(this, mid, 92, head, 20, TIER_COLOR[o.tier]).setOrigin(0.5, 0);
    if (gate && headText.width > 206) headText.setScale(206 / headText.width);
    headText.setStroke('#1a0e06', 4).setName(gate ? 'arena-gate' : o.uid ? `arena-player-${o.tier}` : '');
    textJP(this, mid, 124, o.name, 24, COLORS.text).setOrigin(0.5, 0);
    const me = teamStrength(save).power;
    // 門番は戦力の代わりにひとこと（DECISIONS 464）
    if (gate) textJP(this, mid, 160, `「${gate.line}」`, 14, COLORS.yellow).setOrigin(0.5, 0);
    else textJP(this, mid, 160, `戦力 ${o.power}（自分 ${me}）`, 15, o.power > me ? COLORS.red : COLORS.dim).setOrigin(0.5, 0);
    o.heroes.forEach((h, k) => {
      const hy = 200 + k * 108;
      const hg = this.add.graphics();
      drawCard(hg, x + 14, hy, 252, 98, TANKS[h.tankId].rarity);
      unitImage(this, x + 62, hy + 92, h.tankId, 1, 2 * PORTRAIT_SCALE).setFlipX(true);
      const d = TANKS[h.tankId];
      const nm = textJP(this, x + 112, hy + 10, d.name, 18, COLORS.text);
      if (nm.width > 146) nm.setScale(146 / nm.width);
      textJP(this, x + 112, hy + 38, d.role, 13, COLORS.dim);
      textJP(this, x + 112, hy + 62, `Lv${h.level}　${starLabel(h.stars)}`, 16, COLORS.yellow);
    });
    const winGems = (ARENA.gems.base + rankIndex(arenaOf(save).points) * ARENA.gems.perRank) * (gate ? ARENA.gateGemsMult : 1);
    if (gate) textJP(this, mid, 520, `戦力 ${o.power}・負けても減らない`, 15, COLORS.text).setOrigin(0.5, 0);
    else textJP(this, mid, 520, `勝ち +${t.win}pt ／ 負け ${t.lose}pt`, 16, COLORS.text).setOrigin(0.5, 0);
    currencyIcon(this, mid - 56, 552, 'gems', 20);
    textJP(this, mid - 42, 552, `勝利で +${winGems}`, 15, 0x7fe8ff).setOrigin(0, 0.5);
    new NeonButton(this, mid, 590, {
      w: 240,
      h: 62,
      label: '挑む',
      size: 26,
      accent: TIER_COLOR[o.tier],
      onPress: () => {
        const launch: SelectLaunch = {
          title: gate ? `昇格戦：${o.name}` : `対戦：${o.name}`,
          sub: gate && o.gate !== undefined ? `勝てば${ARENA.ranks[o.gate].name}に昇格` : `${t.label}・勝ち +${t.win}pt`,
          back: { scene: 'Arena' },
          config: {
            mode: 'vsAi',
            difficulty: o.uid ? PVP.defenseAi : t.difficulty,
            formation: '3',
            enemyCount: 3,
            stageId: 'random',
            enemies: o.heroes.map((h) => ({ tankId: h.tankId, level: h.level, stars: h.stars, gearMods: arenaHeroMods(h), ...(h.skills ? { skillLevels: h.skills } : {}) })),
            arena: { tier: o.tier, name: o.name, ...(o.uid ? { uid: o.uid } : {}), ...(o.gate !== undefined ? { gate: o.gate } : {}) },
            rivals: undefined,
          },
        };
        this.scene.start('Select', { mode: 'vsAi', launch });
      },
    }).setName(gate ? 'arena-go-gate' : `arena-go-${o.tier}`);
  }
}
