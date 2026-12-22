/**
 * 週替わりイベント：今週のイベント（月曜に入れ替わる）の3段（初級・中級・上級）。
 * それぞれ、その週の初めてのクリアで報酬。3段とも勝つとボーナス。DECISIONS 193。
 */
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { menuDock } from './menuDock';
import { audio } from '../audio/audio';
import { liveOps } from '../net/ops';
import { EVENTS, EVENT_ALL_BONUS, EVENT_TIERS } from '../data/events';
import { TANKS } from '../data/tanks';
import { eventDaysLeft, eventOf, eventState, weekIndex } from '../meta/events';
import { starLabel } from '../meta/collection';
import { save } from '../meta/store';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { walletBar } from './currency';
import { rewardRow } from './rewardRow';
import type { SelectLaunch } from './SelectScene';
import { services } from './services';
import { storyBackdrop } from './storyArt';
import { COLORS, NeonButton, drawCard, fadeIn, headerBar, textJP } from './widgets';

const TIER_COLOR = [COLORS.green, COLORS.cyan, COLORS.red];
const TIER_CARD = ['R', 'SR', 'SSR'] as const;

export class EventScene extends Phaser.Scene {
  constructor() {
    super('Event');
  }

  private special?: ReturnType<typeof liveOps>['event'];
  create(data?: {limited?: string}) {
    this.special = data?.limited ? liveOps().event : undefined;
    if (data?.limited && data.limited !== this.special?.id) { this.scene.start('EventHub'); return; }
    if (!modeOpen(save, 'イベント')) { this.scene.start('Title'); return; }
    fadeIn(this);
    services.bg?.setTheme('twilightHighland');
    const week = weekIndex();
    const ev = EVENTS.find(e => e.id === this.special?.event) ?? eventOf(week);
    const st = eventState(save, week, this.special?.id);
    storyBackdrop(this, ev.art);
    const veil = this.add.graphics();
    veil.fillStyle(0x10081a, 0.55);
    veil.fillRect(-640, -360, 2560, 1440);
    headerBar(this, 'イベント', this.special ? '期間限定・' + new Date(this.special.end).toLocaleString('ja-JP') + 'まで' : `今週のイベント・あと${eventDaysLeft()}日で入れ替わり`);
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });

    // 上：イベントの名前・ひとこと・3段クリアのボーナス
    const g = this.add.graphics();
    drawCard(g, 40, 70, 1200, 118, 'SR');
    textJP(this, 70, 86, ev.name, 36, COLORS.yellow).setStroke('#1a0e06', 6).setName('event-name');
    textJP(this, 72, 140, ev.sub, 18, COLORS.text);
    textJP(this, 1210, 92, `3段クリアのボーナス（${st.cleared.length} / 3）`, 16, st.bonus ? COLORS.green : COLORS.dim).setOrigin(1, 0);
    const bonusRow = this.add.container(0, 0);
    const bw = rewardRow(this, EVENT_ALL_BONUS, 0, 0, 28, bonusRow, 18);
    bonusRow.setPosition(1210 - bw, 142);
    if (st.bonus) {
      bonusRow.setAlpha(0.45);
      textJP(this, 1210 - bw - 16, 142, '受け取り済み', 16, COLORS.green).setOrigin(1, 0.5);
    }

    EVENT_TIERS.forEach((_, i) => this.drawTier(i, 40 + i * 408));
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('EventHub') }).setName('event-back');
    textJP(this, 1250, 676, '報酬は各開催中に1回（段ごと）。何度でも挑めて、金貨と素材はいつももらえる', 15, COLORS.dim).setOrigin(1, 0.5);
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('EventHub'));
  }

  private drawTier(i: number, x: number) {
    const week = weekIndex();
    const ev = EVENTS.find(e => e.id === this.special?.event) ?? eventOf(week);
    const t = EVENT_TIERS[i];
    const tier = ev.tiers[i];
    const done = eventState(save, week, this.special?.id).cleared.includes(i);
    const g = this.add.graphics();
    const w = 384;
    drawCard(g, x, 204, w, 436, TIER_CARD[i]);
    const mid = x + w / 2;
    textJP(this, mid, 220, t.label, 30, TIER_COLOR[i]).setOrigin(0.5, 0).setStroke('#1a0e06', 6);
    textJP(this, mid, 262, `目安 Lv${t.level}〜　敵 ${tier.enemies.length}体`, 16, COLORS.dim).setOrigin(0.5, 0);
    // 敵（左から並べる。ボスは小さめ）
    const n = tier.enemies.length;
    tier.enemies.forEach((e, k) => {
      const d = TANKS[e.id];
      const ex = mid + (k - (n - 1) / 2) * (n > 3 ? 84 : 104);
      unitImage(this, ex, 410, e.id, 1, (d.boss ? 1.0 : 2.0) * PORTRAIT_SCALE).setFlipX(true);
      // 4体並びで隣の名前と重ならないよう、上下に互い違いにずらして縮める
      const room = n > 3 ? 78 : 96;
      const nm = textJP(this, ex, 422 + (n > 3 && k % 2 ? 16 : 0), d.name, 13, COLORS.text).setOrigin(0.5, 0).setStroke('#1a0e06', 3);
      if (nm.width > room) nm.setScale(room / nm.width);
      if (e.level) textJP(this, ex, 442 + (n > 3 && k % 2 ? 16 : 0), `Lv${e.level} ${starLabel(e.stars ?? 3)}`, 12, COLORS.yellow).setOrigin(0.5, 0);
    });
    // 今週の初クリアの報酬
    textJP(this, mid, 476, done ? '初回報酬：受け取り済み' : '初クリアの報酬', 15, done ? COLORS.green : COLORS.dim).setOrigin(0.5, 0);
    const row = this.add.container(0, 0);
    const rw = rewardRow(this, t.reward, 0, 0, 28, row, 17);
    row.setPosition(mid - Math.min(rw, w - 30) / 2, 520);
    if (rw > w - 30) row.setScale((w - 30) / rw);
    if (done) row.setAlpha(0.45);
    new NeonButton(this, mid, 592, {
      w: 280,
      h: 62,
      label: done ? 'もう一度挑む' : '挑む',
      size: 26,
      accent: TIER_COLOR[i],
      onPress: () => {
        audio.resume();
        audio.select();
        const boss = !!TANKS[tier.enemies[0].id]?.boss;
        const launch: SelectLaunch = {
          title: `イベント：${ev.name}`,
          sub: `${t.label}${done ? '' : '・初クリアで報酬'}`,
          back: { scene: 'Event', data: { limited: this.special?.id } },
          config: {
            mode: 'vsAi',
            difficulty: t.difficulty,
            formation: boss ? 'boss' : '3',
            enemyCount: tier.enemies.length,
            stageId: ev.stageId,
            enemies: tier.enemies.map((e) => ({ tankId: e.id, level: e.level, stars: e.stars })),
            event: { week, tier: i, limited: this.special?.id },
            rivals: undefined,
          },
        };
        this.scene.start('Select', { mode: 'vsAi', launch });
      },
    }).setName(`event-go-${i}`);
  }
}
