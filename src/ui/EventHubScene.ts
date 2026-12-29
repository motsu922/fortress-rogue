import { portraitBackdrop } from './portraitLayout';
/**
 * イベントの入口（DECISIONS 470）：今週のイベント（週替わり・DECISIONS 193）と、今日の収集イベント（日替わり）のポスターを並べる。
 * ポスターをタップすると、それぞれのイベントの画面へ。
 */
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { DAILY_EVENTS, DAILY_WEEKEND_POSTER } from '../data/dailyEvents';
import { dailyEventKinds, dailyEventLeft } from '../meta/dailyEvents';
import { liveOps } from '../net/ops';
import { eventDaysLeft, eventLeft, eventOf } from '../meta/events';
import { save } from '../meta/store';
import { walletBar } from './currency';
import { eventPoster } from './eventPoster';
import { loadMenuBg, menuBg } from './menuBg';
import { menuDock } from './menuDock';
import { services } from './services';
import { storyArtKey } from './storyArt';
import { COLORS, NeonButton, fadeIn, headerBar, textJP } from './widgets';

/** 今日の収集イベントのポスター（名前・絵）。土日は5つの扉 */
export function todayDailyPoster(d: Date = new Date()): { poster: string; title: string; sub: string; color: number; kind?: (typeof DAILY_EVENTS)[keyof typeof DAILY_EVENTS]['kind'] } {
  const kinds = dailyEventKinds(d);
  if (kinds.length === 1) {
    const ev = DAILY_EVENTS[kinds[0]];
    return { poster: ev.poster, title: ev.name, sub: `${ev.loot}がたくさん集まる`, color: ev.color, kind: ev.kind };
  }
  return { poster: DAILY_WEEKEND_POSTER, title: '週末の6つの扉', sub: '金貨・強化石・書・装備・輝石・宝晶の大発生から選べる', color: 0xffd84d };
}

export class EventHubScene extends Phaser.Scene {
  constructor() {
    super('EventHub');
  }

  preload() {
    loadMenuBg(this, 'dusk');
  }

  create() {
    if (!modeOpen(save, 'イベント')) { this.scene.start('Title'); return; }
    fadeIn(this);
    if (!menuBg(this, 'dusk')) services.bg?.setTheme('twilightHighland');
    const veil = this.add.graphics();
    veil.fillStyle(0x10081a, 0.45);
    veil.fillRect(-640, -360, 2560, 1440);
    portraitBackdrop(this, 'ui/menu_bg_dusk.webp');
    headerBar(this, 'イベント', 'ポスターをタップして入場');
    menuDock(this);
    walletBar(this, 1256, 6, { size: 16 });

    const W = 580;
    const H = 326;
    const Y = 300;
    // 左：今日の収集イベント（日替わり）
    const today = todayDailyPoster();
    const left = dailyEventLeft(save);
    eventPoster(this, 340, Y, W, H, {
      poster: today.poster,
      title: today.title,
      sub: today.sub,
      tag: '今日の収集イベント',
      color: today.color,
      badge: left > 0 ? `今日 あと${left}回` : '今日は終わり',
      onPress: () => this.scene.start('DailyEvent', today.kind ? { kind: today.kind } : {}),
    }).setName('hub-daily');
    textJP(this, 340, Y + H / 2 + 18, '毎日0時に入れ替わり・1日2回（広告で+1回、2回まで）', 16, COLORS.dim).setOrigin(0.5, 0);

    // 右：今週のイベント（週替わり）
    const ev = eventOf();
    const wl = eventLeft(save);
    eventPoster(this, 940, Y, W, H, {
      artKey: storyArtKey(ev.art),
      artPath: `story/${ev.art}.webp`,
      title: ev.name,
      sub: ev.sub,
      tag: '今週のイベント',
      color: 0x8ad860,
      badge: wl > 0 ? `報酬 あと${wl}段` : '3段クリア済み',
      onPress: () => this.scene.start('Event'),
    }).setName('hub-weekly');
    textJP(this, 940, Y + H / 2 + 18, `あと${eventDaysLeft()}日で入れ替わり・段ごとに週1回の報酬`, 16, COLORS.dim).setOrigin(0.5, 0);

    const limited = liveOps().event;
    if (limited) new NeonButton(this, 695, 676, { w: 500, h: 62, label: '期間限定　' + limited.title.slice(0,14), size: 21, accent: COLORS.yellow, onPress: () => this.scene.start('Event', { limited: limited.id }) }).setName('limited-event');
    new NeonButton(this, 110, 676, { w: 180, h: 62, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') }).setName('hub-back');
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
  }
}
