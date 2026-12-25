import html from '../../scroll.html?raw';
import css from './meadow.css?inline';
import { audio } from '../audio/audio';
import { settings } from '../ui/settings';
import { battleDetail } from '../ui/power';
import { mountMeadow } from './runtime';

import type { ValleyStage } from '../data/scroll';
import type { ScrollBattle } from '../core/scrollBattle';

/** 戦闘中だけ別の描画面を載せる。体験版と途中離脱は結果を渡さない。 */
export function playValley(stage?: ValleyStage, backLabel = 'ホームへ'): Promise<ScrollBattle | undefined> {
  const host = document.createElement('div');
  host.id = 'valley-trial';
  const root = host.attachShadow({ mode: 'open' });
  const page = new DOMParser().parseFromString(html, 'text/html');
  page.body.querySelector('script')?.remove();
  const style = document.createElement('style');
  style.textContent = css;
  const back = document.createElement('button');
  back.id = 'trial-back';
  back.textContent = '‹ '+backLabel;
  root.append(style, ...page.body.children, back);
  if (!stage) root.querySelector('#start div')!.textContent = '顔をタップで手動操作　・　体験版の報酬は本編に引き継がれません';
  if (!settings.bgm && !settings.sfx) root.getElementById('sound')!.hidden = true;
  document.body.append(host);

  return new Promise<ScrollBattle | undefined>(resolve => {
    const controller = new AbortController();
    const close = (battle?: ScrollBattle) => {
      if (controller.signal.aborted) return;
      controller.abort();
      host.remove();
      resolve(battle);
    };
    const home = () => close();
    back.onclick = home;
    void mountMeadow({
      root, home, valley: true, signal: controller.signal, stage, backLabel, finish: stage ? close : undefined,
      fps: () => battleDetail().cap || 60,
      // アプリでは既存の音量設定と iPhone の再生経路をそのまま使う。
      sound: {
        enabled: true,
        play(on) {
          if (on && this.enabled) audio.playBgm('battle', 'grass');
          else audio.stopBgm();
        },
        sound(id) { if (this.enabled) audio.fx(id, .65); },
      },
    }).catch(error => {
      if (controller.signal.aborted) return;
      console.error(error);
      root.getElementById('loading')!.textContent = '読み込めませんでした。戻ってもう一度お試しください。';
    });
  });
}
