import type Phaser from 'phaser';
import { save } from '../meta/store';
import { liveOps, syncOps } from '../net/ops';
import { EVENTS } from '../data/events';

const readKey = 'ac.opened.';
export function hasNews() {
  try {
    return liveOps().active.some((c) => c.send && !localStorage.getItem(readKey + c.id));
  } catch {
    return false;
  }
}
export function openOps(scene: Phaser.Scene) {
  if (document.getElementById('arch-inbox')) return;
  const panel = document.createElement('dialog');
  panel.id = 'arch-inbox';
  panel.style.cssText =
    'width:min(85vw,760px);height:80dvh;background:#112637;color:#fff5dd;border:2px solid #efc983;border-radius:15px;padding:0 16px 12px;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;font:15px/1.55 system-ui;overflow-wrap:anywhere';
  const node = (parent: HTMLElement, tag: string, text = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  const head = node(panel, 'div');
  head.style.cssText =
    'background:#112637;position:sticky;top:0;padding:7px 0;display:flex;gap:6px;border-bottom:1px solid #526776';
  const content = node(panel, 'section');
  let busy = false;
  function button(p: HTMLElement, label: string, run: () => void | Promise<void>) {
    const b = node(p, 'button', label) as HTMLButtonElement;
    b.style.cssText =
      'border:1px solid #b39355;border-radius:9px;padding:8px 14px;font-weight:bold;font-size:14px;color:#fff3d3;background:#285370;min-height:42px;touch-action:manipulation';
    b.onclick = async () => {
      if (busy) return;
      busy = true;
      b.disabled = true;
      try {
        await run();
      } catch {
        node(content, 'p', '通信または保存ができませんでした。接続を確認し、もう一度お試しください。');
      } finally {
        busy = false;
        b.disabled = false;
      }
    };
    return b;
  }
  function card(title: string, body: string) {
    const c = node(content, 'article');
    c.style.cssText = 'background:#19384c;border-radius:10px;padding:12px 16px;margin:10px 0;white-space:pre-line';
    node(c, 'strong', title).style.color = '#ffdc86';
    node(c, 'p', body).style.margin = '5px 0';
    return c;
  }
  function news() {
    content.replaceChildren();
    for (const c of liveOps().active) {
      if (!c.send) continue;
      const event = EVENTS.find((e) => e.id === c.event);
      const info = [
        event?.name,
        c.drop !== 1 && '装備ドロップ率 ×' + c.drop,
        c.insight !== 1 && '閃き確率 ×' + c.insight,
        c.xp !== 1 && '訓練経験値 ×' + c.xp,
      ].filter(Boolean);
      card(
        c.title,
        [c.body, info.join('　'), new Date(c.end).toLocaleString('ja-JP') + ' まで'].filter(Boolean).join('\n'),
      );
      try {
        localStorage.setItem(readKey + c.id, '1');
      } catch {
        /* 閲覧は可能 */
      }
    }
    if (!content.childElementCount) node(content, 'p', '現在、新しいお知らせはありません。');
  }
  async function mail() {
    content.replaceChildren();
    node(content, 'p', '受信箱を確認中…');
    const api = await import('../net/mail');
    const known = await api.identity();
    content.replaceChildren();
    if (!known) {
      const c = card(
        '運営メールの受け取り',
        'この端末用の匿名IDを作成し、登録日時と報酬の受取記録をFirebaseに保存します。登録後に届いたメールを受け取れます。メールアドレスは不要です。',
      );
      button(c, '受信箱を作る', async () => {
        await api.register();
        await mail();
      });
      return;
    }
    const id = card('メール用プレイヤーID', known);
    id.style.userSelect = 'text';
    button(id, 'IDをコピー', async () => {
      await navigator.clipboard.writeText(known);
      node(id, 'small', ' コピーしました');
    });
    button(id, '受信箱を削除', async () => {
      if (
        window.confirm('メール用IDと受取記録を削除します。未受取のメールにもアクセスできなくなります。削除しますか？')
      ) {
        await api.eraseInbox();
        await mail();
      }
    });
    const letters = await api.inbox(known);
    if (!letters.length) node(content, 'p', '届いているメールはありません。');
    for (const l of letters) {
      const gift = [l.gems && '無償ダイヤ ×' + l.gems, l.coins && '金貨 ×' + l.coins, l.stone && '強化石 ×' + l.stone]
        .filter(Boolean)
        .join('　');
      const c = card(
        l.subject,
        [l.letter, gift, l.expiry.toDate().toLocaleString('ja-JP') + ' まで'].filter(Boolean).join('\n'),
      );
      if (!gift) continue;
      if (save.mailReceipts?.includes(l.id)) node(c, 'b', '受取済み');
      else
        button(c, '受け取る', async () => {
          await api.claim(known, l);
          await mail();
        });
    }
  }
  button(head, 'お知らせ', async () => {
    await syncOps();
    news();
  });
  button(head, '運営メール', mail);
  button(head, '閉じる', () => panel.close()).style.marginLeft = 'auto';
  document.body.append(panel);
  panel.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  const remove = () => panel.remove();
  scene.events.once('shutdown', remove);
  panel.onclose = () => {
    scene.events.off('shutdown', remove);
    remove();
    if (scene.sys.isActive()) scene.scene.restart();
  };
  panel.addEventListener('keydown', (e) => e.stopPropagation());
  panel.showModal();
  news();
}
