import { readingPanel } from './readingPanel';
import { portraitBackdrop, portraitPage, header, band, bottom } from './portraitLayout';
import { nameDialog } from './nameDialog';
import { playerName } from '../meta/pvp';
import { loadMenuBg, menuBg } from './menuBg';
import Phaser from 'phaser';
import {canUseCloud, openCloud} from './cloudDialog';
import { openAccountDelete } from './accountDeleteDialog';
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
import { enabledOps } from '../net/ops';
import { mailboxId, forgetLetters, started } from '../net/mailbox';
import { waitForInbox } from './opsInbox';
import { crashRecords } from './crashGuard';
import { APP_VERSION } from '../data/version';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }
  private back: { scene: string; data?: object } = { scene: 'Title' };

  init(data: { back?: { scene: string; data?: object } }) {
    this.back = data?.back ?? { scene: 'Title' };
  }

  preload() {
    loadMenuBg(this, 'guild');
  }

  create() {
    fadeIn(this);
    menuBg(this, 'guild');
    // どの画面からでも開ける（DECISIONS 267）：上の帯・所持・メニューのアイコン
    portraitBackdrop(this);
    headerBar(this, '設定', '音・画質・データ');
    walletBar(this, 1256, 6, { size: 18 });
    menuDock(this);
    panel(this, 290, 76, 700, 630, COLORS.magenta, 0.92);
    const rows: [string, () => string, () => void][] = [
      ['画質', () => (settings.quality === 'high' ? 'ふつう' : '低（軽さ優先）'), () => {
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
      ['クリア済みの演出・会話', () => settings.skipRepeat ? 'スキップ' : '見る', () => (settings.skipRepeat = !settings.skipRepeat)],
      ['性能表示（FPS）', () => (settings.showFps ? 'ON' : 'OFF'), () => (settings.showFps = !settings.showFps)],
      // 赤★6まで育てたキャラが召喚で出たとき（DECISIONS 419）。所持データに入れる
      ['赤★6の再召喚', () => (orbAutoOn(save) ? 'オーブの欠片に変える' : '魂として持つ'), () => {
        setOrbAuto(save, !orbAutoOn(save));
        persist();
      }],
    ];
    const tall=this.scale.height>=this.scale.width;
    if(tall) panel(this,416,800,448,rows.length*68+16,COLORS.magenta,.96);
    rows.forEach(([label, value, toggle], i) => {
      const y = tall?842+i*68:99+i*47;
      const title=textJP(this, tall?431:360, y, label, tall?18:24, COLORS.text).setOrigin(0, 0.5);
      if(tall && title.width>192) title.setScale(192/title.width);
      const b = new NeonButton(this, tall?743:800, y, {
        w: tall?218:300,
        h: tall?58:44,
        label: value(),
        size: tall?16:22,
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
    if (canUseCloud) new NeonButton(this, 146, 252, {
      w: 246, h: 88, label: 'クラウドセーブ', sub: 'Apple連携・引き継ぎ', size: 23, subSize: 16, accent: COLORS.cyan,
      onPress: () => openCloud(this),
    }).setName('settings-cloud');
    if (enabledOps) new NeonButton(this, 146, 358, {
      w: 246, h: 88, label: 'プレイヤーID', sub: '確認・コピー', size: 23, subSize: 16, accent: COLORS.cyan,
      onPress: () => void this.mailSettings(),
    }).setName('settings-mail');
    new NeonButton(this, 146, 464, {
      w: 246, h: 88, label: 'プレイヤー名', sub: playerName(save), size: 23, subSize: 16, accent: COLORS.yellow,
      onPress: () => nameDialog(this, () => this.scene.restart({ back: this.back })),
    }).setName('settings-name');
    // アカウントを削除（DECISIONS 683）：対戦・メール・クラウドのサーバーのデータをまとめて消し、端末も初期化する
    textJP(this, 360, 532, 'アカウント', 24, COLORS.text).setOrigin(0, 0.5);
    new NeonButton(this, 800, 532, { w: 300, h: 46, label: 'アカウントを削除', size: 18, accent: COLORS.red, onPress: () => openAccountDelete(this) }).setName('settings-account-delete');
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
    if(tall) portraitPage(this,[...header,band(799,817+rows.length*68,414,866),
      ...(canUseCloud?[band(200,304,10,281,.65)]:[]),
      ...(enabledOps?[band(306,411,10,281,.65)]:[]),
      band(413,516,10,281,.65),
      band(96,176+links.length*62+(crashRecords().length?28:0),1001,1269,.71),
      band(503,612,630,970,.83),bottom(band(619,700,488,792,.68))]);
    links.forEach(([label, fn, id], i) => {
      new NeonButton(this, 1135, 130 + i * 62, { w: 250, h: 50, label, size: 15, accent: COLORS.dim, onPress: fn }).setName(`settings-legal-${id}`);
    });
    textJP(this, 1135, 130 + links.length * 62, `バージョン ${APP_VERSION}`, 16, COLORS.dim).setOrigin(0.5, 0.5).setName('settings-version');
    // 不具合が起きた端末でだけ出す。固まったときの原因を、写真で伝えられるように（DECISIONS 768）
    if (crashRecords().length) new NeonButton(this, 1135, 176 + links.length * 62, { w: 250, h: 46, label: '不具合の記録', size: 16, accent: COLORS.dim, onPress: () => this.showCrashes() }).setName('settings-crashes');
    const leave = () => this.scene.start(this.back.scene, this.back.data);
    new NeonButton(this, 640, 660, { w: 260, h: 56, label: '戻る', size: 24, accent: COLORS.magenta, onPress: leave }).setName('settings-back');
    this.input.keyboard?.on('keydown-ESC', leave);
  }

  private showCrashes() {

    const text = crashRecords().slice(-4).reverse().map((r) =>
      `${new Date(r.at).toLocaleString('ja-JP')}　${r.where} ${r.scene}　${r.count}回\n${r.message.slice(0, 160)}\n${r.stack.split('\n').slice(1, 4).map((l) => l.trim().slice(0, 100)).join('\n')}`).join('\n\n');
    if(this.scale.height>=this.scale.width) return readingPanel(this,'不具合の記録',[['',text]]);
    const modal = openModal(this, '不具合の記録', { w: 1180, h: 640 });
    modal.c.add(textJP(this, 640, 130, text, 16, COLORS.text, { wordWrap: { width: 1080, useAdvancedWrap: true }, lineSpacing: 3 }).setOrigin(0.5, 0).setName('crash-text'));
  }

  private async mailSettings() {
    const modal = openModal(this, 'プレイヤーID', { w: 800, h: 360 });
    const line = textJP(this, 640, 330, '確認中…', 22, COLORS.text, { align: 'center', lineSpacing: 9 }).setOrigin(0.5);
    modal.c.add(line);
    try {
      const uid = await waitForInbox(mailboxId(), 'メールの確認');
      if (!line.active) return;
      if (!uid) {
        line.setText(started() ? '運営メールを利用できません。' : '最初の戦闘の案内が始まると、運営メールが届くようになります。');
        return;
      }
      line.setName('mail-player-id').setText('お問い合わせや個別のプレゼント配布に使うIDです。\n' + uid);
      modal.c.add(new NeonButton(this, 474, 454, {
        w: 240, h: 58, label: 'IDをコピー', size: 21, accent: COLORS.cyan,
        onPress: async () => {
          try { await navigator.clipboard.writeText(uid); if (line.active) line.setText('コピーしました\n' + uid); }
          catch { if (line.active) line.setText('コピーできませんでした\n' + uid); }
        },
      }));
      const remove = new NeonButton(this, 784, 454, {
        w: 320, h: 58, label: 'メールデータを削除', size: 18, accent: COLORS.red,
        onPress: async () => {
          if (!window.confirm('IDと運営メールの受取記録を削除します。以前のメールは読めなくなり、次回は新しいIDが発行されます。削除しますか？')) return;
          remove.setEnabled(false);
          try {
            await (await import('../net/mail')).eraseInbox();
            forgetLetters();
            if (line.active) { modal.close(); this.scene.restart(); }
          } catch {
            if (line.active) { line.setText('削除できませんでした。もう一度お試しください。'); remove.setEnabled(true); }
          }
        },
      }).setName('mail-delete');
      modal.c.add(remove);
    } catch {
      if (line.active) line.setText('メールを確認できませんでした。通信を確認してください。');
    }
  }

  /** リセットの1段階目：何が消えるかを見せる */
  private confirmReset() {
    const m = openModal(this, 'データをリセット', { w: 760, h: 470, accent: COLORS.red });
    const body = [
      'これまでの進み具合をすべて消して、はじめからやり直します。',
      '・英雄・装備・素材・コイン・ダイヤ',
      '・ストーリー・遠征・闘技場などの進み具合',
      '・お金で買ったダイヤやアイテムも消えます（払い戻しはありません）',
      'プレイヤーIDが変わり、以前の個別メールは読めなくなります。',
      '期限内の全員向けプレゼントは再び受け取れます。',
      'クラウドのデータと音・画質の設定は残り、自動保存は止まります。',
      'サーバーのデータも消すときは「アカウントを削除」を使ってください。',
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
        forgetLetters();
        resetSave();
        haptic('medium');
        this.scene.start('Title');
      },
    }).setName('reset-final-ok'));
  }
}
