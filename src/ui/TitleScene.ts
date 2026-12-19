import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { persist, save } from '../meta/store';
import { orbIcon } from './materialIcon';
import { menuBg } from './menuBg';
import { services } from './services';
import { COLORS, NeonButton, openModal, textJP, fadeIn } from './widgets';
import { walletBar } from './currency';
import { STORY_STAGES, storyStage } from '../data/story';
import { nextStoryStage, storyStars } from '../meta/story';
import { arenaOf, rankOf } from '../meta/arena';
import { eventLeft, eventOf } from '../meta/events';
import { codexReadyCount } from '../meta/codex';
import { menuDock, menuIconKey, uiIconKey } from './menuDock';
import { dailyEventLeft } from '../meta/dailyEvents';
import { eventPoster } from './eventPoster';
import { todayDailyPoster } from './EventHubScene';
import { isNativeApp } from '../platform/native';

/** ストーリーのボタンの小見出し：次のステージ（全部クリアなら★の数） */
function storySub(): string {
  const n = nextStoryStage(save);
  if (storyStars(save, n) > 0) return `★ ${STORY_STAGES.reduce((a, s) => a + storyStars(save, s.id), 0)} / ${STORY_STAGES.length * 3}`;
  const s = storyStage(n)!;
  return n === STORY_STAGES[0].id ? '物語のはじまり' : `次は ${s.id} ${s.name}`;
}

/** メニュー（右の列）：1段目の高さ・段の間隔・列の中心と幅・ボタンの高さ。ロゴは左（DECISIONS 173・267） */
const MENU_Y = 160;
const MENU_STEP = 92;
const MENU_X = 940;
const MENU_W = 470;
const MENU_H = 82;
/** ロゴ（左）：中心と幅 */
const LOGO = { x: 352, y: 246, w: 640 };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('dayMeadow');
    menuBg(this, 'day');
    // 下半分に夕暮れの影（メニューを読みやすく）
    const veil = this.add.graphics();
    veil.fillGradientStyle(0x10204a, 0x10204a, 0x10204a, 0x10204a, 0.0, 0.0, 0.45, 0.45);
    veil.fillRect(-640, 420, 2560, 660);

    // タイトルロゴ（アーチクロニクル。public/ui/title_logo.webp）。読み込み前・失敗時は文字で代わりに出す
    const fallback = textJP(this, LOGO.x, LOGO.y, 'アーチクロニクル', 64, 0x1a2a6a).setOrigin(0.5).setStroke('#ffffff', 12);
    // 画面を作っている最中は sys.isActive() が false なので、画面を離れたかは shutdown で見る
    let gone = false;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (gone = true));
    let shown = false;
    const showLogo = () => {
      if (gone || shown || !this.textures.exists('title_logo')) return;
      shown = true;
      fallback.destroy();
      const tex = this.textures.get('title_logo');
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const logo = this.add.image(LOGO.x, LOGO.y, 'title_logo');
      logo.setScale(LOGO.w / logo.width).setAlpha(0);
      this.tweens.add({ targets: logo, alpha: 1, duration: 500, ease: 'Quad.out' });
      // ゆっくり光る
      const shine = this.add.image(LOGO.x, LOGO.y, 'title_logo').setScale(logo.scale).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      this.tweens.add({ targets: shine, alpha: { from: 0, to: 0.12 }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: 600 });
    };
    if (this.textures.exists('title_logo')) showLogo();
    else {
      // 起動時に読めなかったとき：読み直す（失敗したら少し待ってもう一度。最大3回）
      let tries = 0;
      const fetchLogo = () => {
        if (gone || this.textures.exists('title_logo')) return showLogo();
        tries++;
        this.load.image('title_logo', 'ui/title_logo.webp');
        this.load.once('complete', () => {
          if (this.textures.exists('title_logo')) showLogo();
          else if (tries < 3) this.time.delayedCall(1500, fetchLogo);
        });
        this.load.start();
      };
      fetchLogo();
    }
    // 冒険の行き先だけを大きく並べる。召喚・ショップ・ミッション・メール・お知らせ・設定は上のアイコンから（DECISIONS 267）
    const items: [string, string, () => void, string][] = [
      ['ストーリー', storySub(), () => this.scene.start('Story', {}), uiIconKey('castle')],
      ['遠征', save.run ? `続きから（深度 ${save.run.depth}）` : '道を選んで進み、ボスを目指す', () => this.scene.start('Expedition'), menuIconKey('expedition')],
      ['対戦', `ランク戦（${rankOf(arenaOf(save).points).name}）・自由戦闘`, () => this.scene.start('Arena'), menuIconKey('battle')],
      ['イベント', `今日：${todayDailyPoster().title}・今週：${eventOf().name}`, () => this.scene.start('EventHub'), menuIconKey('event')],
      ['図鑑', '集めた英雄・装備・倒した魔物', () => this.scene.start('Collection'), menuIconKey('story')],
      ['編成', '英雄の強化・装備・3人の並び', () => this.scene.start('Select', { mode: 'vsAi', edit: true }), menuIconKey('party')],
    ];
    const accents = [COLORS.yellow, 0xd060ff, COLORS.cyan, 0xff7a5a, 0x9ae07a, 0x7ab8ff];
    // いちばん押してほしいストーリーを大きく目立たせ、ほかは少し小さく（位置はそのまま。DECISIONS 477）
    const glowG = this.add.graphics().setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
    const glow = { k: 0 };
    this.tweens.add({ targets: glow, k: 1, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut', onUpdate: () => {
      glowG.clear();
      glowG.lineStyle(10, COLORS.yellow, 0.12 + glow.k * 0.22);
      glowG.strokeRoundedRect(MENU_X - (MENU_W + 34) / 2 - 4, MENU_Y - (MENU_H + 16) / 2 - 4, MENU_W + 42, MENU_H + 24, 14);
    } });
    items.forEach(([label, sub, fn, icon], i) => {
      const main = i === 0;
      new NeonButton(this, MENU_X, MENU_Y + i * MENU_STEP, {
        w: main ? MENU_W + 34 : MENU_W,
        h: main ? MENU_H + 16 : MENU_H - 10,
        label,
        sub,
        icon,
        size: main ? 40 : 30,
        subSize: main ? 18 : 15,
        accent: accents[i],
        onPress: () => {
          audio.resume();
          audio.select();
          fn();
        },
      })
        .setName(`menu-${i}`)
        .setDepth(20);
    });
    // はじめての人への道しるべ・受け取れる物の札（ボタンの右上に貼る）
    const badge = (i: number, text: string) => {
      const y = MENU_Y + i * MENU_STEP - MENU_H / 2;
      const t = textJP(this, 0, 0, text, 18, 0x2a1606).setOrigin(0.5);
      const x = MENU_X + MENU_W / 2 - t.width / 2 - 24;
      const b = this.add.container(x, y).setDepth(21);
      const g = this.add.graphics();
      g.fillStyle(0xffd84d, 1);
      g.lineStyle(2, 0x2a1606, 1);
      g.fillRoundedRect(-t.width / 2 - 14, -16, t.width + 28, 32, 10);
      g.strokeRoundedRect(-t.width / 2 - 14, -16, t.width + 28, 32, 10);
      b.add([g, t]);
      this.tweens.add({ targets: b, y: y - 5, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    };
    if (save.battlesWon === 0 && !save.run) badge(0, 'はじめはここから！');
    if (save.battlesWon > 0 && dailyEventLeft(save) > 0) badge(3, `今日 あと${dailyEventLeft(save)}回`);
    else if (save.battlesWon > 0 && eventLeft(save) > 0) badge(3, `今週 あと${eventLeft(save)}段`);
    // 今日の収集イベントのポスター（ロゴの下）。タップで入場（DECISIONS 470）
    const today = todayDailyPoster();
    const dleft = dailyEventLeft(save);
    eventPoster(this, LOGO.x, 568, 500, 180, {
      poster: today.poster,
      title: today.title,
      tag: '今日の収集イベント',
      color: today.color,
      badge: dleft > 0 ? `あと${dleft}回` : undefined,
      onPress: () => this.scene.start('DailyEvent', today.kind ? { kind: today.kind } : {}),
    })
      .setDepth(15)
      .setName('title-daily-poster');
    if (codexReadyCount(save) > 0) badge(4, `報酬 ×${codexReadyCount(save)}`);
    menuDock(this, { backing: true });
    textJP(this, 1270, 712, 'Phase 1 試作版 v0.3', 13, COLORS.text).setOrigin(1, 1).setStroke('#10204a', 4);
    walletBar(this, 1262, 8, { size: 18, stroke: '#10204a' });
    textJP(this, 1262, 38, 'ダイヤ：召喚　金貨：強化', 13, 0xffffff).setOrigin(1, 0).setStroke('#10204a', 4);
    textJP(this, 10, 712, '戦場のどこでも引っぱって離すと放つ・2本指で視点 ／ PC: ←→歩く ↑↓角度 Q/E強さ 1-3わざ Space放つ', 15, COLORS.text).setOrigin(0, 1).setStroke('#10204a', 4);

    // iPhone アプリはタップを待たずに音を始められる（Capacitor が WebView の自動再生を許している）ので、
    // タイトルが出たらすぐ BGM を鳴らす。断られたら下のタップで鳴る（DECISIONS 504）。ブラウザはタップを待つ
    if (isNativeApp()) {
      audio.resume();
      audio.playTitleBgm();
    }
    this.input.once('pointerdown', () => {
      audio.resume();
      audio.playTitleBgm();
    });
    this.input.keyboard?.once('keydown', () => {
      audio.resume();
      audio.playTitleBgm();
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Select', { mode: 'vsAi' }));
    this.orbNotice();
  }

  /** 前からいた溢れたキャラを欠片に変えたお知らせ（一度だけ。DECISIONS 419） */
  private orbNotice() {
    const n = save.orb?.notice;
    if (!n) return;
    const m = openModal(this, 'オーブの欠片', {
      w: 760,
      h: 380,
      onClose: () => {
        if (save.orb) delete save.orb.notice;
        persist();
      },
    });
    m.c.add(orbIcon(this, 640, m.y + 120, 'orb_shard', 80));
    m.c.add(
      textJP(
        this,
        640,
        m.y + 180,
        `赤★6まで育て切ったキャラの、まだ育てていない同名 ${n.units}体を\nオーブの欠片 ${n.shards}個に変えました。\n欠片はショップの「オーブ」でオーブ・覚醒石・錬成石にできます。\n（育てた個体・編成中の個体はそのまま。設定で切り替えられます）`,
        19,
        COLORS.text,
        { align: 'center', lineSpacing: 8 },
      ).setOrigin(0.5, 0),
    );
  }

  update(time: number) {
    services.bg?.setView(0.5 + Math.sin(time / 6000) * 0.35, 0.45, 1.5);
  }
}
