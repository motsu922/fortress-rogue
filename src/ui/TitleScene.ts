import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { save } from '../meta/store';
import { services } from './services';
import { COLORS, NeonButton, textJP, fadeIn } from './widgets';
import { walletBar } from './currency';
import { STORY_STAGES, storyStage } from '../data/story';
import { nextStoryStage, storyStars } from '../meta/story';
import { arenaOf, rankOf } from '../meta/arena';
import { eventDaysLeft, eventLeft, eventOf } from '../meta/events';
import { codexReadyCount } from '../meta/codex';
import { menuDock, menuIconKey, uiIconKey } from './menuDock';
import { PORTRAITS } from '../data/portraits';
import { contentTop, loadPortrait } from './portrait';

/** ストーリーのボタンの小見出し：次のステージ（全部クリアなら★の数） */
function storySub(): string {
  const n = nextStoryStage(save);
  if (storyStars(save, n) > 0) return `★ ${STORY_STAGES.reduce((a, s) => a + storyStars(save, s.id), 0)} / ${STORY_STAGES.length * 3}`;
  const s = storyStage(n)!;
  return n === STORY_STAGES[0].id ? '物語のはじまり' : `次は ${s.id} ${s.name}`;
}

/** メニュー（右の列）：1段目の高さ・段の間隔・列の中心と幅・ボタンの高さ。ロゴは左（DECISIONS 173・267） */
const MENU_Y = 168;
const MENU_STEP = 96;
const MENU_X = 940;
const MENU_W = 470;
const MENU_H = 82;
/** ロゴ（左）：中心と幅 */
const LOGO = { x: 350, y: 500, w: 680 };
/** 背景に大きく出すキャラの一枚絵（左。絵の描かれている上端を top に合わせる。DECISIONS 272・273） */
const HERO_ART = { x: 380, top: 24, h: 980 };
/** 敵だけのキャラ（手に入らない）は出さない */
const TITLE_ART_SKIP = new Set<TankId>(['shadow_guard', 'abyss_summoner']);

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  /** 左に一枚絵を大きく出す。読み込めたらふわっと出して、ゆっくり上下させる */
  private showHeroArt() {
    const pool = PORTRAITS.filter((id) => !TITLE_ART_SKIP.has(id) && TANKS[id] && !TANKS[id].retired && !TANKS[id].monster);
    const id = pool[Math.floor(Math.random() * pool.length)];
    if (!id) return;
    let gone = false;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => (gone = true));
    loadPortrait(this, id, (key) => {
      if (gone) return;
      const k = HERO_ART.h / this.textures.get(key).getSourceImage().height;
      // 台紙の上の透明な所を除いて、絵の上端をそろえる（しゃがんだ絵でも顔が上に来る）
      const y = HERO_ART.top - contentTop(this, key) * k;
      const img = this.add.image(HERO_ART.x, y + 24, key).setOrigin(0.5, 0).setScale(k).setDepth(2).setAlpha(0).setName('title-hero');
      this.tweens.add({ targets: img, alpha: 1, y, duration: 600, ease: 'Quad.out', onComplete: () => {
        this.tweens.add({ targets: img, y: y - 6, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      } });
    });
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('dayMeadow');
    // 下半分に夕暮れの影（メニューを読みやすく）
    const veil = this.add.graphics();
    veil.fillGradientStyle(0x10204a, 0x10204a, 0x10204a, 0x10204a, 0.0, 0.0, 0.45, 0.45);
    veil.fillRect(-640, 420, 2560, 660);

    // タイトルロゴ（アーチクロニクル。public/ui/title_logo.webp）。読み込み前・失敗時は文字で代わりに出す
    // ロゴの後ろの淡い光（背景のキャラ絵の上でも文字が読めるように）
    const halo = this.add.graphics().setDepth(4);
    for (let r = 10; r >= 1; r--) {
      halo.fillStyle(0xffffff, 0.045);
      halo.fillEllipse(LOGO.x, LOGO.y + 20, LOGO.w * (0.5 + r * 0.06), LOGO.w * (0.28 + r * 0.035));
    }
    const fallback = textJP(this, LOGO.x, LOGO.y, 'アーチクロニクル', 56, 0x1a2a6a).setOrigin(0.5).setStroke('#ffffff', 12).setDepth(5);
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
      const logo = this.add.image(LOGO.x, LOGO.y, 'title_logo').setDepth(5);
      logo.setScale(LOGO.w / logo.width).setAlpha(0);
      this.tweens.add({ targets: logo, alpha: 1, duration: 500, ease: 'Quad.out' });
      // ゆっくり光る
      const shine = this.add.image(LOGO.x, LOGO.y, 'title_logo').setDepth(5).setScale(logo.scale).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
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
    // キャラの一枚絵を1枚、大きく（開くたびにランダム。DECISIONS 272）
    this.showHeroArt();

    // 冒険の行き先だけを大きく並べる。召喚・ショップ・ミッション・メール・お知らせ・設定は上のアイコンから（DECISIONS 267）
    const items: [string, string, () => void, string][] = [
      ['ストーリー', storySub(), () => this.scene.start('Story'), uiIconKey('castle')],
      ['遠征', save.run ? `続きから（深度 ${save.run.depth}）` : '道を選んで進み、ボスを目指す', () => this.scene.start('Expedition'), menuIconKey('expedition')],
      ['対戦', `ランク戦（${rankOf(arenaOf(save).points).name}）・自由戦闘`, () => this.scene.start('Arena'), menuIconKey('battle')],
      ['イベント', `今週：${eventOf().name}（あと${eventDaysLeft()}日）`, () => this.scene.start('Event'), menuIconKey('event')],
      ['図鑑', '集めた英雄・装備・倒した魔物', () => this.scene.start('Collection'), menuIconKey('story')],
    ];
    const accents = [COLORS.yellow, 0xd060ff, COLORS.cyan, 0xff7a5a, 0x9ae07a];
    items.forEach(([label, sub, fn, icon], i) => {
      new NeonButton(this, MENU_X, MENU_Y + i * MENU_STEP, {
        w: MENU_W,
        h: MENU_H,
        label,
        sub,
        icon,
        size: 34,
        subSize: 17,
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
    if (save.battlesWon > 0 && eventLeft(save) > 0) badge(3, `今週 あと${eventLeft(save)}段`);
    if (codexReadyCount(save) > 0) badge(4, `報酬 ×${codexReadyCount(save)}`);
    menuDock(this, { backing: true });
    textJP(this, 1270, 712, 'Phase 1 試作版 v0.3', 13, COLORS.dim).setOrigin(1, 1);
    walletBar(this, 1262, 8, { size: 18, stroke: '#10204a' });
    textJP(this, 1262, 38, 'ダイヤ：召喚　金貨：強化', 13, 0xffffff).setOrigin(1, 0).setStroke('#10204a', 4);
    textJP(this, 10, 712, '戦場のどこでも引っぱって離すと放つ・2本指で視点 ／ PC: ←→歩く ↑↓角度 Q/E強さ 1-3わざ Space放つ', 15, COLORS.dim).setOrigin(0, 1);

    this.input.once('pointerdown', () => {
      audio.resume();
      audio.playTitleBgm();
    });
    this.input.keyboard?.once('keydown', () => {
      audio.resume();
      audio.playTitleBgm();
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Select', { mode: 'vsAi' }));
  }

  update(time: number) {
    services.bg?.setView(0.5 + Math.sin(time / 6000) * 0.35, 0.45, 1.5);
  }
}
