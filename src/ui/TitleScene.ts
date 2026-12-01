import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { save } from '../meta/store';
import { barrelTextureKey, UNIT_SCALE, unitImage, weaponOrigin } from '../rendering/sprites';
import { sheetFor } from '../rendering/spriteSheets';
import { services } from './services';
import { COLORS, NeonButton, textJP, textPX, fadeIn } from './widgets';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    fadeIn(this);
    services.bg?.setTheme('sunsetCanyon');
    const cx = 640;
    // 下半分に夕暮れの影（メニューを読みやすく）
    const veil = this.add.graphics();
    veil.fillGradientStyle(0x1a0e06, 0x1a0e06, 0x1a0e06, 0x1a0e06, 0.0, 0.0, 0.6, 0.6);
    veil.fillRect(0, 300, 1280, 420);

    // タイトルロゴ：金の文字・焦げ茶の縁・左右の飾り
    textJP(this, cx, 70, '─  ARC LEGEND  ─', 20, COLORS.yellow).setOrigin(0.5).setStroke('#3a1e08', 6);
    const title = textJP(this, cx, 142, 'アーク・レジェンド', 80, 0xffe08a).setOrigin(0.5);
    title.setStroke('#3a1e08', 14).setShadow(0, 6, '#000000', 8, true, true);
    const shine = textJP(this, cx, 142, 'アーク・レジェンド', 80, 0xffffff).setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: shine, alpha: { from: 0, to: 0.35 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    textJP(this, cx, 214, '〜 弓と魔法で魔物を討つ、ターン制の冒険譚 〜', 22, COLORS.text).setOrigin(0.5).setStroke('#1a0e06', 6);

    // 冒険者（左）とモンスター（右）がにらみ合う
    const lineup: [TankId, number, number, boolean][] = [
      ['storm', 150, 0, false],
      ['vulcan', 290, 0, false],
      ['phantom', 420, 0, false],
      ['goblin_archer', 860, 1, true],
      ['orc_warrior', 1000, 1, true],
      ['orc_chief', 1150, 1, true],
    ];
    lineup.forEach(([id, x, team, flip], i) => {
      const def = TANKS[id];
      const y = 660;
      const k = 3 * UNIT_SCALE;
      const body = unitImage(this, x, y, id, team, k).setFlipX(flip);
      const sheetHidesWeapon = !!sheetFor(id) && !sheetFor(id)!.def.weaponLayer;
      const dir = flip ? -1 : 1;
      const bar = this.add
        .image(x + def.barrel.pivotX * 3 * dir, y + def.barrel.pivotY * 3, barrelTextureKey(id, team))
        .setOrigin(weaponOrigin(def), 0.5)
        .setScale(k)
        .setFlipY(flip)
        .setRotation(flip ? Math.PI + 0.5 : -0.5);
      bar.setDepth(0).setVisible(!sheetHidesWeapon);
      body.setDepth(1);
      this.tweens.add({ targets: [body, bar], y: '-=3', duration: 600 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });

    const items: [string, string, () => void][] = [
      ['遠征', save.run ? `続きから（深度 ${save.run.depth}）` : '道を選んで進み、ボスを目指す', () => this.scene.start('Expedition')],
      ['自由戦闘', '敵・ステージを選んで1戦', () => this.scene.start('Select', { mode: 'vsAi' })],
      ['練習場', 'かかしで狙いを磨く', () => this.scene.start('Select', { mode: 'practice' })],
      ['召喚・宝箱', '仲間と装備を手に入れる', () => this.scene.start('Gacha', { back: { scene: 'Title' } })],
      ['設定', '音・画質・操作', () => this.scene.start('Settings')],
    ];
    const accents = [0xd060ff, COLORS.cyan, COLORS.yellow, 0xffd84d, COLORS.magenta];
    items.forEach(([label, sub, fn], i) => {
      new NeonButton(this, cx, 276 + i * 64, {
        w: 400,
        h: 60,
        label,
        sub,
        size: 24,
        accent: accents[i],
        onPress: () => {
          audio.resume();
          audio.select();
          fn();
        },
      }).setName(`menu-${i}`);
    });
    // はじめての人への道しるべ：最初は遠征、まだ召喚していなければ召喚
    const badge = (i: number, text: string) => {
      const y = 276 + i * 64;
      const b = this.add.container(cx + 300, y);
      const t = textJP(this, 0, 0, text, 17, 0x2a1606).setOrigin(0.5);
      const g = this.add.graphics();
      g.fillStyle(0xffd84d, 1);
      g.fillRoundedRect(-t.width / 2 - 14, -17, t.width + 28, 34, 10);
      g.fillTriangle(-t.width / 2 - 14, -8, -t.width / 2 - 28, 0, -t.width / 2 - 14, 8);
      b.add([g, t]);
      this.tweens.add({ targets: b, x: cx + 292, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    };
    if (save.battlesWon === 0 && !save.run) badge(0, 'はじめはここから！');
    if (save.totalPulls === 0 && save.battlesWon > 0) badge(3, '仲間を呼ぼう');
    textJP(this, 1270, 712, 'Phase 1 試作版 v0.3', 13, COLORS.dim).setOrigin(1, 1);
    textPX(this, 1262, 18, `${save.coins}`, 18, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1262, 48, '所持金貨', 15, COLORS.dim).setOrigin(1, 0);
    textJP(this, 10, 712, '右下のスキルパッドを引っぱって離すと発動・画面スワイプで視点 ／ PC: ←→歩く ↑↓角度 Q/E強さ 1-3わざ Space放つ', 15, COLORS.dim).setOrigin(0, 1);

    this.input.once('pointerdown', () => {
      audio.resume();
      audio.playBgm('title');
    });
    this.input.keyboard?.once('keydown', () => {
      audio.resume();
      audio.playBgm('title');
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Select', { mode: 'vsAi' }));
  }

  update(time: number) {
    services.bg?.setView(0.5 + Math.sin(time / 6000) * 0.35, 0.45, 1.5);
  }
}
