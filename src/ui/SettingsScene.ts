import { menuBg } from './menuBg';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { resetSave } from '../meta/store';
import { services } from './services';
import { powerSaveOn, saveSettings, settings } from './settings';
import { COLORS, NeonButton, headerBar, panel, textJP, fadeIn } from './widgets';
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
      ['戦闘の進み方', () => (settings.battleMode === 'realtime' ? 'リアルタイム' : settings.battleMode === 'atb' ? 'セミリアルタイム' : 'ターン制'), () => {
        // ターン制 → セミリアルタイム（行動ゲージ・動いている間は止まる） → リアルタイム
        settings.battleMode = settings.battleMode === 'turn' ? 'atb' : settings.battleMode === 'atb' ? 'realtime' : 'turn';
        settings.battleModeChosen = true;
      }],
      ['画質', () => (settings.quality === 'high' ? '高（エフェクト多め）' : '低（軽量）'), () => {
        settings.quality = settings.quality === 'high' ? 'low' : 'high';
        services.bg?.setQuality(settings.quality);
      }],
      ['省電力（スマホ向け）', () => (powerSaveOn() ? 'ON（発熱をおさえる）' : 'OFF'), () => (settings.powerSave = !powerSaveOn())],
      ['効果音', () => (settings.sfx ? 'ON' : 'OFF'), () => (settings.sfx = !settings.sfx)],
      ['BGM', () => (settings.bgm ? 'ON' : 'OFF'), () => (settings.bgm = !settings.bgm)],
      ['画面振動', () => (settings.shake ? 'ON' : 'OFF'), () => (settings.shake = !settings.shake)],
      ['振動（触覚）', () => (settings.haptics ? 'ON' : 'OFF'), () => {
        settings.haptics = !settings.haptics;
        if (settings.haptics) haptic('medium');
      }],
      ['性能表示（FPS）', () => (settings.showFps ? 'ON' : 'OFF'), () => (settings.showFps = !settings.showFps)],
    ];
    rows.forEach(([label, value, toggle], i) => {
      const y = 120 + i * 56;
      textJP(this, 360, y, label, 24, COLORS.text).setOrigin(0, 0.5);
      const b = new NeonButton(this, 800, y, {
        w: 300,
        h: 48,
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
    let armed = false;
    const reset = new NeonButton(this, 800, 584, {
      w: 300,
      h: 50,
      label: '所持データを初期化',
      size: 16,
      accent: COLORS.red,
      onPress: () => {
        if (!armed) {
          armed = true;
          reset.setLabel('もう一度押すと初期化');
          return;
        }
        resetSave();
        reset.setLabel('初期化しました');
      },
    });
    textJP(this, 360, 584, '所持データ', 24, COLORS.text).setOrigin(0, 0.5);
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
}
