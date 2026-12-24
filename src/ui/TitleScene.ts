import { modeHint, modeOpen, type ModeName } from '../meta/modeUnlock';
import Phaser from 'phaser';
import {canUseCloud, openCloud} from './cloudDialog';
import { requestSheets, releaseSheets } from '../rendering/sheetLoader';
import { insightEye } from '../rendering/insightEye';
import { nameDialog } from './nameDialog';
import { prepareInbox } from '../net/mailbox';
import { enabledOps } from '../net/ops';
import { hasNews, openOps } from './opsInbox';
import { syncTraining } from '../platform/trainingClock';
import { traineeOf, trainingNotice, trainingSlots } from '../meta/training';
import { audio } from '../audio/audio';
import { cloudLink, persist, save } from '../meta/store';
import { orbIcon } from './materialIcon';
import { DESTINATIONS, MENU_BG_IDS, menuBg, menuBgKey } from './menuBg';
import { releaseArenaArt } from './arenaLook';
import { menuHero } from '../rendering/sprites';
import { powerSaveMaxOn } from './settings';
import { services } from './services';
import { COLORS, NeonButton, openModal, textJP, fadeIn } from './widgets';
import { walletBar } from './currency';
import { STORY_STAGES, storyStage } from '../data/story';
import { nextStoryStage, storyStars } from '../meta/story';
import { arenaOf, rankOf } from '../meta/arena';
import { eventLeft, eventOf } from '../meta/events';
import { menuDock, menuIconKey, uiIconKey } from './menuDock';
import { dailyEventLeft } from '../meta/dailyEvents';
import { eventPoster, posterKey } from './eventPoster';
import { SHARD_KEY } from './storyArt';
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
const LOGO = { x: 352, y: 165, w: 600 };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  preload() {
    releaseArenaArt(this);
    for (const id of MENU_BG_IDS) {
      if (id !== 'day' && this.textures.exists(menuBgKey(id))) this.textures.remove(menuBgKey(id));
    }
    const party = new Set<string>(save.team.map(s => s.tank));
    releaseSheets(this.textures, party);
    for (const key of ['astral_176', 'astral_96', 'banner_clash', 'banner_victory']) {
      if (this.textures.exists(key)) this.textures.remove(key);
    }
    // 前の画面を閉じた時点で、後から読み直せる大きな絵だけを登録の古い順に整理する。
    const keys = this.textures.getTextureKeys();
    const today = posterKey(todayDailyPoster().poster);
    const trim = (prefix: string, keep: number) => {
      const loaded = keys.filter(k => k.startsWith(prefix) && k !== SHARD_KEY && k !== today);
      for (const key of loaded.slice(0, -keep)) this.textures.remove(key);
    };
    trim('portrait_', 6);
    trim('story_', 2);
    trim('poster_', 2);
    trim('thumb_', 8);
    requestSheets(this, party, undefined, true);
  }

  create() {
    syncTraining();
    fadeIn(this);
    const backdrop = menuBg(this, 'day');
    if (!backdrop) services.bg?.setTheme('dayMeadow');
    this.homeParty();
    if (!powerSaveMaxOn()) {
      // 薄い雲が城の上空を通る。草原には風に流れる小さな葉。
      for (let i = 0; i < 3; i++) {
        const cloud = this.add.graphics().setDepth(-8).setPosition(i * 261 - 90, 46 + (i % 2) * 114);
        for (let j = 0; j < 6; j++) cloud.fillStyle(0xfff9ec, 0.065).fillEllipse(j * 26, 0, 126, 16 + (j % 3) * 10);
        this.tweens.add({ targets: cloud, x: cloud.x + 146, duration: 19000 + 3200 * i, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      for (let i = 0; i < 7; i++) {
        const leaf = this.add.ellipse(-42, 430 + i * 40, 9, 4, 0xcde96b).setDepth(-1);
        this.tweens.add({ targets: leaf, x: 720, angle: 410, y: leaf.y + 76, duration: 6700 + i * 460, delay: 1200 * i, repeat: -1 });
      }
    }
    // 下半分に薄い影（メニューを読みやすく）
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
    // 4つの行き先の下にショップ・召喚と編成・訓練を配置。
    const items: [ModeName | 'ストーリー', string, () => void, string][] = [
      ['ストーリー', storySub(), () => this.scene.start('Story', {}), uiIconKey('castle')],
      ['遠征', save.run ? `続きから（深度 ${save.run.depth}）` : '', () => this.scene.start('Expedition'), menuIconKey('expedition')],
      ['対戦', `ランク戦　${rankOf(arenaOf(save).points).name}`, () => this.scene.start('Arena'), menuIconKey('battle')],
      ['イベント', `今週　${eventOf().name}`, () => this.scene.start('EventHub'), menuIconKey('event')],
    ];
    // いちばん押してほしいストーリーを大きく目立たせ、ほかは少し小さく（位置はそのまま。DECISIONS 477）
    items.forEach(([label, sub, fn, icon], i) => {
      const main = i === 0;
      const locked = label !== 'ストーリー' && !modeOpen(save, label);
      if (locked) sub = modeHint(label);
      const button = new NeonButton(this, MENU_X, MENU_Y + i * MENU_STEP, {
        w: main ? MENU_W + 34 : MENU_W,
        h: main ? MENU_H + 16 : MENU_H - 10,
        label,
        sub: sub || undefined,
        simple: !main,
        icon,
        size: main ? 40 : 30,
        subSize: main ? 18 : 15,
        primary: main,
        accent: 0xeab968,
        onPress: () => {
          audio.resume();
          audio.select();
          fn();
        },
      })
        .setName(`menu-${i}`)
        .setDepth(20);
      this.destination(button, i, main);
      if (locked) {
        button.setEnabled(false).setAlpha(.86);
        button.label.setColor('#ccd2da');
        button.sub?.setColor('#ffe79a');
      }
    });
    const commerce = (id: 'shop' | 'summon', x: number, label: string, target: 'Shop' | 'Gacha', fill: number) => {
      const locked = id === 'summon' && !modeOpen(save, '召喚');
      const button = new NeonButton(this, x, MENU_Y + 4 * MENU_STEP, {
        simple: true, sub: locked ? modeHint('召喚') : undefined, subSize: 15,
        w: (MENU_W - 14) / 2, h: MENU_H - 10, label, size: 28, icon: menuIconKey(id), fill,
        accent: COLORS.yellow, onPress: () => {
          audio.resume();
          audio.select();
          this.scene.start(target, { back: { scene: 'Title' } });
        },
      }).setName('menu-' + id).setDepth(20);
      if (locked) {
        button.setEnabled(false).setAlpha(.86);
        button.sub?.setColor('#ffe79a');
      }
    };
    commerce('shop', MENU_X - 121, 'ショップ', 'Shop', 0x653829);
    commerce('summon', MENU_X + 121, '召喚', 'Gacha', 0x43286d);
    const party = new NeonButton(this, MENU_X, MENU_Y + 5 * MENU_STEP, {
      w: MENU_W, h: MENU_H - 10, label: '編成・訓練', simple: true, sub: ' ', size: 29, subSize: 16,
      icon: menuIconKey('party'), accent: 0xeab968,
      onPress: () => {
        audio.resume();
        audio.select();
        this.scene.start('Select', { mode: 'vsAi', edit: true });
      },
    }).setName('menu-5').setDepth(20);
    party.label.setOrigin(0, 0.5).setX(-MENU_W / 2 + 86);
    party.sub!.setOrigin(0, 0.5).setX(-MENU_W / 2 + 86);
    const updateTraining = () => {
      const n = trainingNotice(save), active = save.training?.slots.filter(Boolean).length ?? 0;
      party.sub!.setText(n ? '新しい閃き ×' + n : '訓練 ' + active + ' / ' + trainingSlots(save))
        .setColor(n ? '#ffdf74' : '#b7efff');
    };
    updateTraining();
    this.time.addEvent({ delay: 2000, loop: true, callback: updateTraining });
    // はじめての人への道しるべ・受け取れる物の札（ボタンの右上に貼る）
    const badge = (i: number, text: string) => {
      const y = MENU_Y + i * MENU_STEP - MENU_H / 2 - (i === 0 ? 15 : 0);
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
    const events = modeOpen(save, 'イベント');
    if (events && dailyEventLeft(save) === 0 && eventLeft(save) > 0) badge(3, `今週 あと${eventLeft(save)}段`);
    new NeonButton(this, LOGO.x, 470, {
      w: 360, h: 56, hitHeight: 66, label: '見下ろし体験　風車の丘', size: 23,
      icon: uiIconKey('compass'), fill: 0x10505a, accent: COLORS.yellow, commitOnUp: true,
      onPress: () => void this.tryValley(!backdrop),
    }).setName('title-valley').setDepth(20);
    // 今日の収集イベントのポスター（ロゴの下）。タップで入場（DECISIONS 470）
    const today = todayDailyPoster();
    const dleft = dailyEventLeft(save);
    eventPoster(this, 356, 586, 628, 162, {
      poster: today.poster,
      title: today.title,
      tag: '今日の収集イベント',
      color: today.color,
      dim: !events,
      badge: !events ? modeHint('イベント') : dleft > 0 ? `あと${dleft}回` : undefined,
      onPress: () => events && this.scene.start('DailyEvent', today.kind ? { kind: today.kind } : {}),
    })
      .setDepth(15)
      .setName('title-daily-poster');
    if (save.totalPulls === 0 && modeOpen(save, '召喚')) badge(4, '初召喚');
    let dock = menuDock(this, { backing: true });
    const refreshMail = () => {
      dock.destroy();
      dock = menuDock(this, { backing: true });
    };
    window.addEventListener('arch-mail-ready', refreshMail);
    this.events.once('shutdown', () => window.removeEventListener('arch-mail-ready', refreshMail));
    prepareInbox(true);
    if (!save.pvp?.nickname && (isNativeApp() || new URLSearchParams(location.search).has('nameSetup'))) {
      nameDialog(this);
    }
    walletBar(this, 1262, 8, { size: 18, stroke: '#10204a' });
    textJP(this, 1262, 38, 'ダイヤ：召喚　金貨：強化', 13, 0xffffff).setOrigin(1, 0).setStroke('#10204a', 4);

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
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Select', { mode: 'vsAi', edit: true }));
    if (canUseCloud) {
      const button = new NeonButton(this, 380, 35, {
        w: 202, h: 50, label: 'データ引き継ぎ', size: 20, accent: COLORS.cyan, onPress: () => openCloud(this),
      }).setDepth(60).setName('title-cloud');
      const update = (warning: string) => {
        if (button.active) button.setLabel(warning ? '⚠ 保存を確認' : 'データ引き継ぎ');
      };
      const listener = (e: Event) => update((e as CustomEvent<string>).detail);
      window.addEventListener('arch-cloud-warning', listener);
      this.events.once('shutdown', () => window.removeEventListener('arch-cloud-warning', listener));
      if (cloudLink) void import('../net/cloud').then(m => update(m.warning)).catch(() => update('offline'));
    }
    if (enabledOps) {
      const inbox = new NeonButton(this, 154, 35, { w: 218, h: 50, simple: true, label: 'お知らせ・メール', size: 20, accent: COLORS.yellow, onPress: () => openOps(this) }).setDepth(60).setName('ops-inbox');
      const dot = this.add.circle(inbox.x+101,14,9,0xff4433).setDepth(61).setVisible(hasNews());
      this.time.addEvent({delay:10000,loop:true,callback:()=>dot.setVisible(hasNews())});
    }
    this.orbNotice();
  }

  private async tryValley(animatedBg: boolean) {
    if (this.game.isPaused) return;
    this.game.pause();
    this.input.enabled = false;
    if (this.input.keyboard) this.input.keyboard.enabled = false;
    if (animatedBg) services.bg?.pause?.();
    audio.resume();
    audio.stopBgm();
    try {
      const { playValley } = await import('../scroll/trial');
      await playValley();
    } catch (error) {
      console.error(error);
      openModal(this, '風車の丘を開けませんでした', { w: 650, h: 210 });
    } finally {
      this.input.enabled = true;
      if (this.input.keyboard) this.input.keyboard.enabled = true;
      if (animatedBg) services.bg?.start();
      this.game.resume();
      audio.playTitleBgm();
    }
  }

  /** 既存の背景画の中央を行き先の小窓に。ボタンの中に置くので押し込みも一緒に動く。 */
  private destination(btn: NeonButton, frame: number, main: boolean) {
    if (!this.textures.exists(DESTINATIONS)) return;
    const w = main ? 204 : 166;
    const right = (main ? MENU_W + 34 : MENU_W) / 2;
    const art = this.add.image(right - 9, 0, DESTINATIONS, frame).setOrigin(1, 0.5).setAlpha(0.9);
    btn.addAt(art, 1);
    const tx = -right + (main ? 108 : 86);
    btn.label.setOrigin(0, 0.5).setX(tx).setColor(main ? '#fff2bf' : '#fff7e5');
    if (btn.sub) {
      btn.sub.setOrigin(0, 0.5).setX(tx).setColor(main ? '#ffdfbd' : '#dddaf1').setStroke('#17142e', 3);
      btn.sub.setScale(Math.min(1, (right - tx - w * 0.54) / btn.sub.width));
    }
  }

  /** 編成の3人を実際の待機モーションで並べる。中央がリーダー。 */
  private homeParty() {
    const cx = LOGO.x;
    const floor = this.add.graphics();
    floor.fillStyle(0x0a1029, 0.44).fillEllipse(cx, 451, 476, 57);
    floor.fillStyle(0x19132d, 0.98).fillEllipse(cx, 442, 458, 64);
    floor.lineStyle(3, 0xbf8744, 1).strokeEllipse(cx, 442, 458, 64);
    floor.fillStyle(0x263055, 0.98).fillEllipse(cx, 433, 458, 64);
    floor.lineStyle(3, 0xffdfa0, 1).strokeEllipse(cx, 433, 458, 64);
    floor.lineStyle(1.5, 0xc2b2ff, 0.72).strokeEllipse(cx, 433, 420, 54);
    for (const i of [1, 2, 0]) {
      const slot = save.team[i];
      if (!slot) continue;
      const x = cx + [0, -134, 134][i], y = i ? 428 : 448;
      floor.fillStyle(0x080a1c, 0.82).fillEllipse(x, y, 98, 15);
      floor.lineStyle(1.5, i ? 0x93eaff : 0xffda78, 0.8).strokeEllipse(x, y, 104, 17);
      const hero = menuHero(this, x, y - 2, slot.tank, i ? 5.8 : 6.8).setFlipX(i === 2).setName('home-unit-' + i);
      insightEye(hero, slot.tank, traineeOf(save, slot.unit)?.insight?.q);
    }
    if (powerSaveMaxOn()) return;
    for (let i = 0; i < 20; i++) {
      const mote = this.add.star(86 + i * 28, 432 - (i * 47) % 120, 4, 1, i % 3 ? 3 : 6, 0xffdf79).setAlpha(0);
      this.tweens.add({ targets: mote, alpha: 0.95, y: mote.y - 45, x: mote.x + 13, duration: 1400 + (i % 5) * 300,
        delay: (i * 97) % 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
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
        `赤★6まで育てた英雄の魂 ${n.units}個を\nオーブの欠片 ${n.shards}個に変えました。\n欠片はショップの「オーブ」でオーブ・覚醒石・錬成石にできます。\n（再召喚で魂を欠片に変えるかどうかは設定で選べます）`,
        19,
        COLORS.text,
        { align: 'center', lineSpacing: 8 },
      ).setOrigin(0.5, 0),
    );
  }

}
