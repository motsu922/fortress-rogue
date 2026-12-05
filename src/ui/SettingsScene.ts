import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { resetSave } from '../meta/store';
import { services } from './services';
import { saveSettings, settings } from './settings';
import { COLORS, NeonButton, panel, textJP, fadeIn } from './widgets';

import { haptic } from '../platform/haptics';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }
  create() {
    fadeIn(this);
    panel(this, 290, 40, 700, 666, COLORS.magenta, 0.92);
    textJP(this, 640, 84, '設定', 40, COLORS.yellow).setOrigin(0.5).setStroke('#1a0e06', 8);
    textJP(this, 640, 120, 'OPTIONS', 16, COLORS.dim).setOrigin(0.5);
    const rows: [string, () => string, () => void][] = [
      ['戦闘の進み方', () => (settings.battleMode === 'realtime' ? 'リアルタイム' : settings.battleMode === 'atb' ? 'セミリアルタイム' : 'ターン制'), () => {
        // ターン制 → セミリアルタイム（行動ゲージ・動いている間も溜まる） → リアルタイム
        settings.battleMode = settings.battleMode === 'turn' ? 'atb' : settings.battleMode === 'atb' ? 'realtime' : 'turn';
        settings.battleModeChosen = true;
      }],
      ['画質', () => (settings.quality === 'high' ? '高（エフェクト多め）' : '低（軽量）'), () => {
        settings.quality = settings.quality === 'high' ? 'low' : 'high';
        services.bg?.setQuality(settings.quality);
      }],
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
      const y = 166 + i * 58;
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
    new NeonButton(this, 640, 660, { w: 260, h: 56, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
  }
}
