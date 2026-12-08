/**
 * 対戦モード（ランク戦）：ライバルの冒険者パーティ（英雄3人。AIが操作）を3組から選んで挑む。
 * 勝つとランクポイントとダイヤ、負けるとポイントが減る。自由戦闘（条件を選んで1戦）と練習場もここから。DECISIONS 177。
 */
import Phaser from 'phaser';
import { menuDock } from './menuDock';
import { audio } from '../audio/audio';
import { TANKS } from '../data/tanks';
import { ARENA, arenaHeroMods, arenaOf, arenaOpponents, ensureSeason, nextRank, rankIndex, rankOf, rerollArena, seasonDaysLeft, seasonName, teamStrength } from '../meta/arena';
import type { ArenaOpponent } from '../meta/arena';
import { starLabel } from '../meta/collection';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { currencyIcon, walletBar } from './currency';
import type { SelectLaunch } from './SelectScene';
import { menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, openModal, sectionTitle, sparkles, textJP, textPX } from './widgets';
import { rewardRow } from './rewardRow';

const TIER_COLOR = [COLORS.green, COLORS.cyan, COLORS.red];

export class ArenaScene extends Phaser.Scene {
  constructor() {
    super('Arena');
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('sunsetCanyon');
    menuBg(this, 'dusk');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    // シーズン（月ごと）の切り替え：前のシーズンの報酬を渡す（DECISIONS 192）
    ensureSeason(save);
    persist();
    headerBar(this, '対戦', 'ライバルの冒険者パーティとランク戦');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });
    this.drawRank();
    arenaOpponents(save).forEach((o, i) => this.drawOpponent(o, 490 + i * 300));
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    new NeonButton(this, 430, 676, {
      w: 260,
      h: 62,
      label: '相手を入れ替える',
      size: 20,
      accent: COLORS.dim,
      onPress: () => {
        rerollArena(save);
        persist();
        audio.select();
        this.scene.restart();
      },
    }).setName('arena-reroll');
    new NeonButton(this, 790, 676, { w: 230, h: 62, label: '自由戦闘', sub: '敵・ステージを選ぶ', size: 20, accent: COLORS.cyan, onPress: () => this.scene.start('Select', { mode: 'vsAi' }) }).setName('arena-free');
    new NeonButton(this, 1080, 676, { w: 230, h: 62, label: '練習場', sub: 'かかしで狙いを磨く', size: 20, accent: COLORS.yellow, onPress: () => this.scene.start('Select', { mode: 'practice' }) }).setName('arena-practice');
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
    // 前のシーズンの結果を一度だけ知らせる
    const last = arenaOf(save).last;
    if (last) {
      arenaOf(save).last = null;
      persist();
      this.showSeasonEnd(last);
    }
  }

  private showSeasonEnd(last: { season: string; rank: number; reward: Record<string, number> }) {
    const r = ARENA.ranks[last.rank];
    const m = openModal(this, `${seasonName(last.season)} 終了`, { w: 760, h: 420 });
    const cx = m.x + m.w / 2;
    m.c.add(textJP(this, cx, m.y + 110, '最高ランク', 20, COLORS.dim).setOrigin(0.5));
    m.c.add(textJP(this, cx, m.y + 156, r.name, 40, r.color).setOrigin(0.5).setStroke('#1a0e06', 6).setName('season-rank'));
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
      m.c.add(textJP(this, x0, y, r.name, 22, r.color).setOrigin(0, 0.5).setStroke('#1a0e06', 4));
      if (k === best) m.c.add(textJP(this, x0 + 120, y, 'いま', 14, COLORS.yellow).setOrigin(0, 0.5));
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
    // ランクの紋章（盾の形）
    const em = this.add.graphics();
    em.fillStyle(0x1a0e06, 0.9).fillRoundedRect(114, 136, 120, 132, 18);
    em.fillStyle(r.color, 1).fillRoundedRect(122, 144, 104, 116, 14);
    em.fillStyle(0xffffff, 0.35).fillRoundedRect(130, 150, 88, 30, 10);
    textPX(this, 174, 202, `${rankIndex(st.points) + 1}`, 44, 0x1a0e06).setOrigin(0.5);
    if (rankIndex(st.points) >= 4) sparkles(this, this.add.container(0, 0), 110, 130, 130, 140, 0xffffff, 3);
    textJP(this, 174, 280, r.name, 30, r.color).setOrigin(0.5, 0).setStroke('#1a0e06', 6).setName('arena-rank');
    textPX(this, 174, 326, `${st.points} pt`, 26, COLORS.text).setOrigin(0.5, 0).setName('arena-points');
    const nx = nextRank(st.points);
    textJP(this, 174, 366, nx ? `${nx.name}まで あと ${nx.need}pt` : '最高ランク！', 16, COLORS.dim).setOrigin(0.5, 0);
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
  private drawOpponent(o: ArenaOpponent, cx: number) {
    const t = ARENA.tiers[o.tier];
    const x = cx - 140;
    const g = this.add.graphics();
    drawCard(g, x, 76, 280, 560, o.tier === 2 ? 'SSR' : o.tier === 1 ? 'SR' : 'R');
    const mid = x + 140;
    textJP(this, mid, 92, t.label, 20, TIER_COLOR[o.tier]).setOrigin(0.5, 0).setStroke('#1a0e06', 4);
    textJP(this, mid, 124, o.name, 24, COLORS.text).setOrigin(0.5, 0);
    const me = teamStrength(save).power;
    textJP(this, mid, 160, `戦力 ${o.power}（自分 ${me}）`, 15, o.power > me ? COLORS.red : COLORS.dim).setOrigin(0.5, 0);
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
    textJP(this, mid, 520, `勝ち +${t.win}pt ／ 負け ${t.lose}pt`, 16, COLORS.text).setOrigin(0.5, 0);
    currencyIcon(this, mid - 56, 552, 'gems', 20);
    textJP(this, mid - 42, 552, `勝利で +${ARENA.gems.base + rankIndex(arenaOf(save).points) * ARENA.gems.perRank}`, 15, 0x7fe8ff).setOrigin(0, 0.5);
    new NeonButton(this, mid, 590, {
      w: 240,
      h: 62,
      label: '挑む',
      size: 26,
      accent: TIER_COLOR[o.tier],
      onPress: () => {
        const launch: SelectLaunch = {
          title: `対戦：${o.name}`,
          sub: `${t.label}・勝ち +${t.win}pt`,
          back: { scene: 'Arena' },
          config: {
            mode: 'vsAi',
            difficulty: t.difficulty,
            formation: '3',
            enemyCount: 3,
            stageId: 'random',
            enemies: o.heroes.map((h) => ({ tankId: h.tankId, level: h.level, stars: h.stars, gearMods: arenaHeroMods(h) })),
            arena: { tier: o.tier, name: o.name },
            rivals: undefined,
          },
        };
        this.scene.start('Select', { mode: 'vsAi', launch });
      },
    }).setName(`arena-go-${o.tier}`);
  }
}
