/**
 * 設定の「アカウントを削除」（DECISIONS 683。App Store の審査ガイドライン 5.1.1(v)）。
 * 1. 何が消えるかをアイコンつきで見せる → 2. 最後の確認 → 3. 3つのデータを順に消し、結果を印で見せる。
 * 消せなかった部分があれば理由を出して「もう一度試す」。すべて消せたら端末のセーブも初期化してタイトルへ。
 */
import type Phaser from 'phaser';
import { ACCOUNT_PARTS, deleteAccount, freshDeleteState, type AccountDeleteState, type AccountPart, type PartState } from '../meta/accountDelete';
import { SaveError } from '../meta/cloudSave';
import { finishMailReset, resetSave } from '../meta/store';
import { accountDeleters } from '../net/account';
import { forgetLetters } from '../net/mailbox';
import { haptic } from '../platform/haptics';
import { canUseCloud } from './cloudDialog';
import { menuIconKey } from './menuDock';
import { COLORS, NeonButton, css, openModal, textJP } from './widgets';

type IconId = AccountPart | 'device';

const PART_TEXT: Record<IconId, [string, string]> = {
  pvp: ['対戦のデータ', '守りの編成・守りの記録・対戦用のID'],
  mail: ['メールのデータ', 'プレイヤーID・プレゼントの受け取り記録'],
  cloud: ['クラウドセーブ', 'Appleで連携しているときだけ（Appleでもう一度確認します）'],
  device: ['このスマホの進み具合', '英雄・装備・ダイヤなど（買ったダイヤも消えます。払い戻しはありません）'],
};

/** 消すものの絵：絵があれば使い、無いもの（クラウド・スマホ）は塗りの図形で描く（線の枠は描かない） */
function partIcon(scene: Phaser.Scene, id: IconId, x: number, y: number, size: number): Phaser.GameObjects.GameObject {
  const key = id === 'pvp' ? menuIconKey('battle') : id === 'mail' ? menuIconKey('mail') : '';
  if (key && scene.textures.exists(key)) return scene.add.image(x, y, key).setDisplaySize(size, size);
  const g = scene.add.graphics();
  const s = size / 2;
  if (id === 'cloud') {
    g.fillStyle(0x9fd8f0, 1);
    g.fillCircle(x - s * 0.42, y + s * 0.12, s * 0.38);
    g.fillCircle(x + s * 0.05, y - s * 0.18, s * 0.5);
    g.fillCircle(x + s * 0.5, y + s * 0.12, s * 0.36);
    g.fillRoundedRect(x - s * 0.8, y + s * 0.05, s * 1.6, s * 0.45, s * 0.2);
  } else if (id === 'device') {
    g.fillStyle(0xc9c1dd, 1).fillRoundedRect(x - s * 0.45, y - s * 0.8, s * 0.9, s * 1.6, s * 0.18);
    g.fillStyle(0x2a3550, 1).fillRect(x - s * 0.34, y - s * 0.6, s * 0.68, s * 1.1);
    g.fillStyle(0xc9c1dd, 1).fillCircle(x, y + s * 0.66, s * 0.08);
  } else {
    g.fillStyle(id === 'pvp' ? COLORS.red : 0x5a9ad8, 1).fillCircle(x, y, s * 0.8);
  }
  return g;
}

/** 結果の印：待ち（灰）・作業中（黄の点滅）・消した（緑の✓）・無かった（灰の−）・失敗（赤の×） */
function drawMark(g: Phaser.GameObjects.Graphics, x: number, y: number, st: PartState) {
  g.clear();
  const r = 17;
  const color = { waiting: 0x5a5470, running: COLORS.yellow, done: COLORS.green, skipped: 0x8a84a0, failed: COLORS.red }[st.status];
  g.fillStyle(color, 1).fillCircle(x, y, r);
  g.lineStyle(4, 0x1a0e06, 1);
  if (st.status === 'done') {
    g.beginPath().moveTo(x - 8, y).lineTo(x - 2, y + 7).lineTo(x + 9, y - 7).strokePath();
  } else if (st.status === 'failed') {
    g.lineBetween(x - 7, y - 7, x + 7, y + 7).lineBetween(x - 7, y + 7, x + 7, y - 7);
  } else if (st.status === 'skipped') {
    g.lineBetween(x - 8, y, x + 8, y);
  }
}

/** 失敗の理由を、やさしい言葉に */
function reasonOf(error: unknown): string {
  if (error instanceof SaveError) return error.message;
  if ((error as { code?: string })?.code === 'cancelled') return 'Appleの確認がキャンセルされました';
  return 'つながりませんでした';
}

export function openAccountDelete(scene: Phaser.Scene) {
  const m = openModal(scene, 'アカウントを削除', { w: 900, h: 560, accent: COLORS.red });
  m.c.add(textJP(scene, m.x + 50, m.y + 66, 'サーバーにあるあなたのデータを消して、このスマホもはじめからに戻します。', 19, COLORS.text));
  (['pvp', 'mail', 'cloud', 'device'] as IconId[]).forEach((id, i) => {
    const y = m.y + 140 + i * 74;
    m.c.add(partIcon(scene, id, m.x + 86, y, 52));
    m.c.add(textJP(scene, m.x + 130, y - 14, PART_TEXT[id][0], 21, COLORS.yellow).setOrigin(0, 0.5));
    m.c.add(textJP(scene, m.x + 130, y + 14, PART_TEXT[id][1], 16, COLORS.dim).setOrigin(0, 0.5));
  });
  m.c.add(
    textJP(scene, m.x + 50, m.y + 432, '取り消せません。消したデータは元に戻せません。\n音・画質などの設定は、このスマホに残ります。', 17, COLORS.red, { lineSpacing: 6 }).setName('account-delete-warning'),
  );
  m.c.add(new NeonButton(scene, 640 - 150, m.y + m.h - 52, { w: 240, h: 54, label: 'やめる', size: 22, accent: COLORS.cyan, onPress: () => m.close() }).setName('account-delete-cancel'));
  m.c.add(
    new NeonButton(scene, 640 + 150, m.y + m.h - 52, {
      w: 240, h: 54, label: '削除に進む', size: 22, accent: COLORS.red,
      onPress: () => {
        m.close();
        finalConfirm(scene);
      },
    }).setName('account-delete-next'),
  );
}

function finalConfirm(scene: Phaser.Scene) {
  const m = openModal(scene, '最後の確認', { w: 680, h: 360, accent: COLORS.red });
  const note = canUseCloud ? '\nAppleで連携しているときは、このあとAppleの確認が出ます。' : '';
  m.c.add(
    textJP(scene, 640, m.y + 120, '本当にアカウントを削除しますか？\nこの操作は取り消せません。' + note, 22, COLORS.text, { align: 'center', lineSpacing: 10 })
      .setOrigin(0.5, 0.5)
      .setName('account-delete-final-text'),
  );
  m.c.add(new NeonButton(scene, 640 - 140, m.y + m.h - 60, { w: 230, h: 56, label: 'やめる', size: 22, accent: COLORS.cyan, onPress: () => m.close() }).setName('account-delete-final-cancel'));
  m.c.add(
    new NeonButton(scene, 640 + 140, m.y + m.h - 60, {
      w: 230, h: 56, label: '削除する', size: 22, accent: COLORS.red,
      onPress: () => {
        m.close();
        runDelete(scene);
      },
    }).setName('account-delete-final-ok'),
  );
}

function runDelete(scene: Phaser.Scene) {
  const m = openModal(scene, 'アカウントを削除', { w: 820, h: 500, accent: COLORS.red, closable: false });
  const marks = new Map<AccountPart, { g: Phaser.GameObjects.Graphics; why: Phaser.GameObjects.Text; x: number; y: number }>();
  ACCOUNT_PARTS.forEach((id, i) => {
    const y = m.y + 120 + i * 76;
    m.c.add(partIcon(scene, id, m.x + 90, y, 50));
    m.c.add(textJP(scene, m.x + 134, y - 10, PART_TEXT[id][0], 21, COLORS.text).setOrigin(0, 0.5));
    const why = textJP(scene, m.x + 134, y + 16, '', 15, COLORS.red).setOrigin(0, 0.5);
    const g = scene.add.graphics();
    m.c.add([why, g]);
    marks.set(id, { g, why, x: m.x + m.w - 90, y });
  });
  const msg = textJP(scene, 640, m.y + 360, '消しています…', 18, COLORS.dim, { align: 'center', lineSpacing: 6, wordWrap: { width: m.w - 80, useAdvancedWrap: true } })
    .setOrigin(0.5, 0)
    .setName('account-delete-message');
  m.c.add(msg);
  const buttons: NeonButton[] = [];
  const clearButtons = () => buttons.splice(0).forEach((b) => b.destroy());
  const pulses: Phaser.Tweens.Tween[] = [];
  const show = (state: AccountDeleteState) => {
    pulses.splice(0).forEach((t) => t.stop());
    for (const id of ACCOUNT_PARTS) {
      const r = marks.get(id)!;
      const st = state[id];
      drawMark(r.g, r.x, r.y, st);
      r.g.setAlpha(1);
      if (st.status === 'running') pulses.push(scene.tweens.add({ targets: r.g, alpha: 0.35, duration: 380, yoyo: true, repeat: -1 }));
      r.why.setText(st.status === 'failed' ? reasonOf(st.error) : st.status === 'skipped' ? 'サーバーにデータはありません' : '');
      r.why.setColor(st.status === 'failed' ? css(COLORS.red) : css(COLORS.dim));
    }
  };
  let state = freshDeleteState();
  show(state);
  const attempt = async () => {
    clearButtons();
    msg.setText('消しています…').setColor(css(COLORS.dim));
    const result = await deleteAccount(accountDeleters({ cloud: canUseCloud }), {
      previous: state,
      onProgress: (s) => {
        if (m.c.active) show(s);
      },
      resetLocal: () => {
        forgetLetters();
        resetSave();
        // 運営メールはいま消したので、リセット後に古いIDを消し直す必要はない（チュートリアルまで新しいIDは作らない）
        finishMailReset();
      },
    });
    state = result.parts;
    if (!m.c.active) {
      if (result.reset) scene.scene.start('Title');
      return;
    }
    show(state);
    if (result.complete) {
      haptic('medium');
      const manual = state.cloud.appleManual
        ? '\nAppleの連携も外すには、iPhoneの「設定」→ ご自分の名前 →「Appleでサインイン」→ このゲームを選んで「削除」してください。'
        : '';
      msg.setText('アカウントを削除しました。はじめから遊べます。' + manual).setColor(css(COLORS.text));
      buttons.push(
        new NeonButton(scene, 640, m.y + m.h - 50, { w: 260, h: 54, label: 'タイトルへ', size: 22, accent: COLORS.cyan, onPress: () => scene.scene.start('Title') }).setName('account-delete-done'),
      );
    } else {
      msg.setText('消せなかったものがあります。電波のよい所でもう一度試してください。\nこのスマホのデータは、すべて消せるまで残します。').setColor(css(COLORS.red));
      buttons.push(
        new NeonButton(scene, 640 - 150, m.y + m.h - 50, { w: 240, h: 54, label: 'あとで', size: 22, accent: COLORS.cyan, onPress: () => m.close() }).setName('account-delete-later'),
        new NeonButton(scene, 640 + 150, m.y + m.h - 50, { w: 240, h: 54, label: 'もう一度試す', size: 22, accent: COLORS.red, onPress: () => void attempt() }).setName('account-delete-retry'),
      );
    }
    m.c.add(buttons);
  };
  void attempt();
}
