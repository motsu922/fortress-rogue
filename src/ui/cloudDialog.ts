import type Phaser from 'phaser';
import { Capacitor } from '@capacitor/core';
import { cloudLink, save } from '../meta/store';
import { SaveError, summary } from '../meta/cloudSave';

export const canUseCloud =
  Capacitor.getPlatform() === 'ios' ||
  (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_PROJECT_ID === 'demo-arch');
export function openCloud(scene: Phaser.Scene, onClose?: () => void) {
  if (document.getElementById('cloud-save')) return;
  const panel = document.createElement('dialog');
  panel.id = 'cloud-save';
  panel.style.cssText =
    'width:min(84vw,680px);max-height:82dvh;padding:0;background:#10273a;border:2px solid #e8c57a;border-radius:17px;color:#fffcf0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;font:15px/1.5 system-ui';
  const node = (parent: HTMLElement, tag: string, text: string, css = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    parent.append(el);
    return el;
  };
  const head = node(
    panel,
    'header',
    '',
    'position:sticky;top:0;background:#10273a;display:flex;align-items:center;padding:6px 16px;border-bottom:1px solid #406078',
  );
  node(head, 'strong', 'クラウドセーブ・引き継ぎ', 'font-size:18px;color:#ffdd91;flex:1');
  const body = node(panel, 'section', '', 'padding:10px 16px 16px');
  const message = node(head, 'span', '', 'font-size:13px;color:#81efec');
  let busy = false;
  const api = import('../net/cloud');
  type Action = () => Promise<void> | void;
  async function run(action: Action) {
    if (busy) return;
    busy = true;
    message.textContent = '通信中…';
    try {
      await action();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      const msg =
        e instanceof SaveError
          ? e.message
          : code === 'cancelled'
            ? 'サインインをキャンセルしました。'
            : code === 'auth/operation-not-allowed'
              ? 'Apple連携はまだ利用できません。'
              : code === 'auth/user-mismatch'
                ? '連携したApple Accountを選んでください。'
                : '通信または認証に失敗しました。接続を確認してやり直してください。';
      body.querySelector('[role=alert]')?.remove();
      const alert = node(body, 'div', msg, 'padding:10px;color:#ffcca3');
      alert.role = 'alert';
      body.prepend(alert);
      panel.scrollTop = 0;
      if (!body.querySelector('button')) button(body, '再読み込み', () => show());
    } finally {
      busy = false;
      message.textContent = '';
    }
  }
  function button(parent: HTMLElement, text: string, action: Action, color = '#216179') {
    const btn = node(
      parent,
      'button',
      text,
      'border-radius:10px;border:1px solid #88b7bb;background:' +
        color +
        ';color:white;padding:9px 14px;min-height:44px;margin:4px 6px 4px 0;font:bold 15px system-ui;touch-action:manipulation',
    );
    btn.onclick = () => void run(action);
    return btn;
  }
  const card = (title: string, desc: string) => {
    const el = node(body, 'div', '', 'background:#1b3b52;border-radius:11px;padding:10px 14px;margin:0 0 8px');
    node(el, 'strong', title, 'color:#ffdc8a');
    node(el, 'div', desc, 'margin-top:3px;white-space:pre-line');
  };
  function confirmAction(title: string, desc: string, label: string, action: Action) {
    body.replaceChildren();
    panel.scrollTop = 0;
    card(title, desc);
    button(body, 'やめる', () => show());
    button(body, label, action, '#883d45');
  }
  async function show(note = '') {
    const cloud = await api;
    const uid = await cloud.current();
    body.replaceChildren();
    panel.scrollTop = 0;
    if (note || cloud.warning) node(body, 'div', note || cloud.warning, 'color:#92f1e1;padding-bottom:8px');
    card('このiPhone', summary(save));
    if (!uid) {
      node(
        body,
        'p',
        '旧端末ではサインイン後に「この進行を保存」を選びます。新端末では同じApple Accountでサインインし、内容を確認して引き継ぎます。',
        'margin:6px 0',
      );
      button(
        body,
        Capacitor.getPlatform() === 'ios' ? ' Appleでサインイン' : 'Appleでサインイン',
        async () => {
          await cloud.login();
          await show();
        },
        '#000',
      ).style.cssText += ';width:100%;font-size:18px;border-color:#000';
      node(
        body,
        'small',
        '連携は任意です。保存を選ぶと進行・所持品・購入記録をクラウドに保存します。端末設定、対戦・メール用の匿名IDと未受取メールは移りません。',
      );
      return;
    }
    const linked = cloudLink?.uid === uid;
    let remote: Awaited<ReturnType<typeof cloud.inspect>>;
    try {
      remote = await cloud.inspect();
    } catch (e) {
      button(body, '再読み込み', () => show());
      accountActions();
      throw e;
    }

    if (cloudLink && !linked)
      card('別のアカウントです', 'サインアウトして、連携済みのApple Accountで入り直してください。');
    else if (!remote) {
      if (cloudLink) card('保存が見つかりません', '一度サインアウトしてからアカウントをご確認ください。');
      else {
        card(
          'クラウドに保存はありません',
          '初めての保存後は自動で更新します。機種変更前は旧端末で保存完了を確認してください。',
        );
        button(body, 'この進行を保存', async () => {
          await cloud.upload(true);
          await show('保存しました。自動保存が有効です。');
        });
      }
    } else {
      card('クラウド　' + remote.date, summary(remote.data));
      if (linked && cloudLink?.stamp === remote.stamp) {
        node(body, 'div', '自動保存設定済み ・ 機種変更前は「今すぐ保存」を押してください。');
        button(body, '今すぐ保存', async () => {
          await cloud.upload();
          await show('保存しました。新端末で同じApple Accountを選んでください。');
        });
      } else {
        if (linked) node(body, 'div', '別の端末の保存があります。この端末からの自動保存は停止します。');
        button(body, 'このiPhoneに引き継ぐ', () =>
          confirmAction(
            '引き継ぎの確認',
            'このiPhone　' +
              summary(save) +
              '\nクラウド　' +
              summary(remote.data) +
              '\nこの端末の進行をクラウドの内容に置き換え、再起動します。合算はできません。旧端末の自動保存は止まります。',
            '置き換えて再起動',
            async () => {
              await cloud.transfer(remote);
              location.reload();
            },
          ),
        );
      }
    }
    accountActions();
    function accountActions() {
      button(
        body,
        'サインアウト',
        () =>
          confirmAction(
            '自動保存を止めます',
            '端末とクラウドの保存は残ります。再連携時はクラウドの進行を引き継ぎます。',
            'サインアウト',
            async () => {
              await cloud.disconnect();
              await show('サインアウトしました。');
            },
          ),
        '#344555',
      );
      if (!cloudLink || linked)
        button(
          body,
          'アカウント削除',
          () =>
            confirmAction(
              'クラウド用アカウントを削除',
              'Appleで再認証するとクラウドセーブと連携用IDを完全に削除します。取り消せません。この端末の進行、対戦とメールの匿名IDは残ります（まとめて消すときは設定の「アカウントを削除」）。',
              '再認証して削除',
              async () => {
                const manual = await cloud.disconnect(true);
                await show(
                  manual
                    ? 'クラウドと連携用IDを削除しました。Apple側の連携を解除するには、iPhoneの「設定」→ ご自分の名前 →「Appleでサインイン」→ このゲームの「削除」を選んでください。'
                    : 'クラウドと連携用IDを削除しました。',
                );
              },
            ),
          '#603643',
        );
    }
  }
  button(head, '閉じる', () => panel.close(), '#294254');
  panel.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  panel.addEventListener('keydown', (e) => e.stopPropagation());
  const remove = () => panel.remove();
  scene.events.once('shutdown', remove);
  panel.onclose = () => {
    scene.events.off('shutdown', remove);
    remove();
    onClose?.();
  };
  document.body.append(panel);
  panel.showModal();
  void run(() => show());
}
