/**
 * 対戦モード（ランク戦）：ライバルの冒険者パーティ（英雄3人。AIが操作）を3組から選んで挑む。
 * 勝つとランクポイントとダイヤ、負けるとポイントが減る。自由戦闘（条件を選んで1戦）と練習場もここから。DECISIONS 177。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { TANKS } from '../data/tanks';
import { ARENA, arenaOf, arenaOpponents, nextRank, rankIndex, rankOf, rerollArena, teamStrength } from '../meta/arena';
import type { ArenaOpponent } from '../meta/arena';
import { starLabel } from '../meta/collection';
import { persist, save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { currencyIcon, walletBar } from './currency';
import type { SelectLaunch } from './SelectScene';
import { services } from './services';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, sectionTitle, sparkles, textJP, textPX } from './widgets';

const TIER_COLOR = [COLORS.green, COLORS.cyan, COLORS.red];

export class ArenaScene extends Phaser.Scene {
  constructor() {
    super('Arena');
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('sunsetCanyon');
    const veil = this.add.graphics();
    veil.fillStyle(0x1a0e06, 0.6);
    veil.fillRect(0, 0, 1280, 720);
    headerBar(this, '対戦', 'ライバルの冒険者パーティとランク戦');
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
    sectionTitle(this, 44, 512, '勝利の報酬', 260);
    currencyIcon(this, 66, 566, 'gems', 24);
    textJP(this, 84, 566, `ダイヤ ${ARENA.gems.base + rankIndex(st.points) * ARENA.gems.perRank}・金貨・素材`, 16, 0x7fe8ff).setOrigin(0, 0.5);
    textJP(this, 54, 596, 'ランクが高いほどダイヤが増える', 14, COLORS.dim);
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
    textJP(this, mid, 530, `勝ち +${t.win}pt ／ 負け ${t.lose}pt`, 16, COLORS.text).setOrigin(0.5, 0);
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
            enemies: o.heroes.map((h) => ({ tankId: h.tankId, level: h.level, stars: h.stars })),
            arena: { tier: o.tier, name: o.name },
            rivals: undefined,
          },
        };
        this.scene.start('Select', { mode: 'vsAi', launch });
      },
    }).setName(`arena-go-${o.tier}`);
  }
}
