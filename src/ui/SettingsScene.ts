import { menuBg } from './menuBg';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { persist, resetSave, save } from '../meta/store';
import { orbAutoOn, setOrbAuto } from '../meta/orb';
import { services } from './services';
import { powerSaveMaxOn, powerSaveOn, saveSettings, settings } from './settings';
import { COLORS, NeonButton, headerBar, openModal, panel, textJP, fadeIn } from './widgets';
import { walletBar } from './currency';
import { menuDock } from './menuDock';

import { haptic } from '../platform/haptics';
import { monetizeProvider } from '../platform/monetize';
import { openLegal } from './legal';
import { APP_VERSION } from '../data/version';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }
  private back: { scene: string; data?: object } = { scene: 'Title' };

  init(data: { back?: { scene: string; data?: object } }) {
    this.back = data?.back ?? { scene: 'Title' };
  }

  create() {
    fadeIn(this);
    menuBg(this, 'guild');
    // どの画面からでも開ける（DECISIONS 267）：上の帯・所持・メニューのアイコン
    headerBar(this, '設定', '音・画質・操作');
    walletBar(this, 1256, 6, { size: 18 });
    menuDock(this);
    panel(this, 290, 76, 700, 630, COLORS.magenta, 0.92);
    const rows: [string, () => string, () => void][] = [
      ['画質', () => (settings.quality === 'high' ? '高（エフェクト多め）' : '低（軽量）'), () => {
        settings.quality = settings.quality === 'high' ? 'low' : 'high';
        services.bg?.setQuality(settings.quality);
      }],
      // OFF → ON → 強 → OFF（DECISIONS 445）
      ['省電力（スマホ向け）', () => (powerSaveMaxOn() ? '強（戦闘も軽く）' : powerSaveOn() ? 'ON（発熱をおさえる）' : 'OFF'), () => {
        if (!powerSaveOn()) {
          settings.powerSave = true;
          settings.powerSaveMax = false;
        } else if (!settings.powerSaveMax) settings.powerSaveMax = true;
        else {
          settings.powerSave = false;
          settings.powerSaveMax = false;
        }
      }],
      ['効果音', () => (settings.sfx ? 'ON' : 'OFF'), () => (settings.sfx = !settings.sfx)],
      ['BGM', () => (settings.bgm ? 'ON' : 'OFF'), () => (settings.bgm = !settings.bgm)],
      ['画面振動', () => (settings.shake ? 'ON' : 'OFF'), () => (settings.shake = !settings.shake)],
      ['振動（触覚）', () => (settings.haptics ? 'ON' : 'OFF'), () => {
        settings.haptics = !settings.haptics;
        if (settings.haptics) haptic('medium');
      }],
      // 精密狙い：指を止めて細かく狙ったあと、離すと撃つか（DECISIONS 507）
      ['精密狙いで指を離すと', () => (settings.fineReleaseFire !== false ? '発射する' : '発射しない'), () => (settings.fineReleaseFire = settings.fineReleaseFire === false)],
      ['性能表示（FPS）', () => (settings.showFps ? 'ON' : 'OFF'), () => (settings.showFps = !settings.showFps)],
      // 赤★6まで育てたキャラが召喚で出たとき（DECISIONS 419）。所持データに入れる
      ['育て切ったキャラ', () => (orbAutoOn(save) ? 'オーブの欠片に変える' : '手持ちに増やす'), () => {
        setOrbAuto(save, !orbAutoOn(save));
        persist();
      }],
    ];
    rows.forEach(([label, value, toggle], i) => {
      const y = 116 + i * 52;
      textJP(this, 360, y, label, 24, COLORS.text).setOrigin(0, 0.5);
      const b = new NeonButton(this, 800, y, {
        w: 300,
        h: 44,
        label: value(),
        size: 22,
        accent: COLORS.cyan,
        onPress: () => {
          toggle();
          saveSettings();
          audio.resume();
          audio.applySettings();
          b.setLabel(value());
        },
      });
    });
    // データをリセット（DECISIONS 435）：取り消せないので、注意の画面と最後の確認の2段階
    new NeonButton(this, 800, 584, { w: 300, h: 50, label: 'データをリセット', size: 18, accent: COLORS.red, onPress: () => this.confirmReset() }).setName('settings-reset');
    textJP(this, 360, 584, 'データ', 24, COLORS.text).setOrigin(0, 0.5);
    // 規約・ポリシー・法律の表示（審査と法律で必要。DECISIONS 299）
    const links: [string, () => void, string][] = [
      ['利用規約', () => openLegal(this, 'terms'), 'terms'],
      ['プライバシーポリシー', () => openLegal(this, 'privacy'), 'privacy'],
      ['特定商取引法に基づく表記', () => openLegal(this, 'tokushoho'), 'tokushoho'],
      ['資金決済法に基づく表示', () => openLegal(this, 'shikin'), 'shikin'],
    ];
    const prov = monetizeProvider();
    if (prov?.hasPrivacyOptions?.() && prov.showPrivacyOptions) links.push(['広告のプライバシー設定', () => void prov.showPrivacyOptions!(), 'adprivacy']);
    links.forEach(([label, fn, id], i) => {
      new NeonButton(this, 1135, 130 + i * 62, { w: 250, h: 50, label, size: 15, accent: COLORS.dim, onPress: fn }).setName(`settings-legal-${id}`);
    });
    textJP(this, 1135, 130 + links.length * 62, `バージョン ${APP_VERSION}`, 16, COLORS.dim).setOrigin(0.5, 0.5).setName('settings-version');
    const leave = () => this.scene.start(this.back.scene, this.back.data);
    new NeonButton(this, 640, 660, { w: 260, h: 56, label: '戻る', size: 24, accent: COLORS.magenta, onPress: leave }).setName('settings-back');
    this.input.keyboard?.on('keydown-ESC', leave);
  }

  /** リセットの1段階目：何が消えるかを見せる */
  private confirmReset() {
    const m = openModal(this, 'データをリセット', { w: 760, h: 440, accent: COLORS.red });
    const body = [
      'これまでの進み具合をすべて消して、はじめからやり直します。',
      '・英雄・装備・素材・コイン・ダイヤ',
      '・ストーリー・遠征・対戦などの進み具合',
      '・お金で買ったダイヤやアイテムも消えます（払い戻しはありません）',
      '元に戻すことはできません。音や画質の設定はそのまま残ります。',
    ].join('\n');
    m.c.add(textJP(this, m.x + 50, m.y + 80, body, 20, COLORS.text, { lineSpacing: 10, wordWrap: { width: m.w - 100, useAdvancedWrap: true } }).setName('reset-warning'));
    m.c.add(new NeonButton(this, 640 - 150, m.y + m.h - 60, { w: 240, h: 56, label: 'やめる', size: 22, accent: COLORS.cyan, onPress: () => m.close() }).setName('reset-cancel'));
    m.c.add(new NeonButton(this, 640 + 150, m.y + m.h - 60, { w: 240, h: 56, label: 'リセットに進む', size: 22, accent: COLORS.red, onPress: () => { m.close(); this.finalReset(); } }).setName('reset-next'));
  }

  /** リセットの2段階目：最後の確認。押すと消して、タイトルから始め直す */
  private finalReset() {
    const m = openModal(this, '最後の確認', { w: 640, h: 340, accent: COLORS.red });
    m.c.add(textJP(this, 640, m.y + 110, '本当にすべてのデータを消しますか？\nこの操作は取り消せません。', 24, COLORS.text, { align: 'center', lineSpacing: 10 }).setOrigin(0.5, 0.5).setName('reset-final-text'));
    m.c.add(new NeonButton(this, 640 - 140, m.y + m.h - 64, { w: 230, h: 56, label: 'やめる', size: 22, accent: COLORS.cyan, onPress: () => m.close() }).setName('reset-final-cancel'));
    m.c.add(new NeonButton(this, 640 + 140, m.y + m.h - 64, {
      w: 230, h: 56, label: '消す', size: 22, accent: COLORS.red,
      onPress: () => {
        resetSave();
        haptic('medium');
        this.scene.start('Title');
      },
    }).setName('reset-final-ok'));
  }
}
