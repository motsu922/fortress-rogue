import type Phaser from 'phaser';
import { liveOps, syncOps } from '../net/ops';
import { EVENTS } from '../data/events';

export class InboxTimeout extends Error {}
export async function waitForInbox<T>(task: Promise<T>, step: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new InboxTimeout(step + 'に時間がかかっています。通信を確認し、再読み込みしてください。')),
          12000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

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
  function button(label: string, run: () => void) {
    const b = node(head, 'button', label) as HTMLButtonElement;
    b.style.cssText =
      'border:1px solid #b39355;border-radius:9px;padding:8px 14px;font-weight:bold;font-size:14px;color:#fff3d3;background:#285370;min-height:42px;touch-action:manipulation';
    b.onclick = run;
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
  let showMail = false;
  button('お知らせ', () => void syncOps().then(news)).style.borderColor = '#ffdc86';
  button('メール', () => {
    showMail = true;
    panel.close();
  });
  button('閉じる', () => panel.close()).style.marginLeft = 'auto';
  document.body.append(panel);
  const remove = () => panel.remove();
  scene.events.once('shutdown', remove);
  panel.onclose = () => {
    scene.events.off('shutdown', remove);
    remove();
    if (!scene.sys.isActive()) return;
    if (showMail) scene.scene.start('Mail', { back: { scene: scene.scene.key } });
    else scene.scene.restart();
  };
  panel.addEventListener('keydown', (e) => e.stopPropagation());
  panel.showModal();
  news();
}
