import type { StoryRoster } from './storyRoster';
import html from '../../scroll.html?raw';
import css from './meadow.css?inline';
import portraitCss from './storyPortrait.css?inline';
import type { LootOf } from './lootShow';
import { audio } from '../audio/audio';
import { saveSettings, settings } from '../ui/settings';
import { isStyle } from '../data/battleStyles';
import { battleDetail } from '../ui/power';
import { mountMeadow, type OrderMemory } from './runtime';
import type { MeadowSound } from './assets';

import type { ValleyStage } from '../data/scroll';
import type { ScrollBattle } from '../core/scrollBattle';

/** 選んだ作戦を端末の設定に残し、次の戦闘でも使う（DECISIONS 721） */
function orderMemory(): OrderMemory {
  const old = settings.valleyOrders;
  const memory: OrderMemory = {
    skillAuto: old?.skillAuto === true,
    styles: Object.fromEntries(Object.entries(old?.styles ?? {}).filter(([, v]) => isStyle(v))) as OrderMemory['styles'],
    save() { settings.valleyOrders = { styles: { ...memory.styles }, skillAuto: memory.skillAuto }; saveSettings(); },
  };
  return memory;
}

/** 戦闘中だけ別の描画面を載せる。体験版と途中離脱は結果を渡さない。 */
export function playValley(stage?: ValleyStage, backLabel = 'ホームへ', loot?: LootOf, roster?: StoryRoster): Promise<ScrollBattle | undefined> {
  const host = document.createElement('div');
  host.id = 'valley-trial';
  const root = host.attachShadow({ mode: 'open' });
  const page = new DOMParser().parseFromString(html, 'text/html');
  page.body.querySelector('script')?.remove();
  const style = document.createElement('style');
  style.textContent = css + (roster ? portraitCss : '');
  const back = document.createElement('button');
  back.id = 'trial-back';
  back.textContent = '‹ '+backLabel;
  root.append(style, ...page.body.children, back);
  if (!stage) root.querySelector('#start div')!.textContent = '戦いはオート。作戦と技を指示しよう　・　体験版の報酬は本編に引き継がれません';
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
      root, home, valley: true, orders: orderMemory(), signal: controller.signal, stage, loot, roster, backLabel, finish: stage ? close : undefined,
      fps: () => battleDetail().cap || 60, light: settings.quality === 'low',
      // アプリでは既存の音量設定と iPhone の再生経路をそのまま使う。
      sound: {
        enabled: true,
        play(on) {
          if (on) audio.preloadBgm('win');
          if (on && this.enabled) audio.playBgm('battle', 'grass');
          else audio.stopBgm();
        },
        sound(id) { if (this.enabled) audio.fx(id, .65); },
        fanfare() { if (this.enabled) audio.jingle(true); else audio.stopBgm(); },
    loot(tier) { if (this.enabled) audio.drop(tier); },
      },
    }).catch(error => {
      if (controller.signal.aborted) return;
      console.error(error);
      root.getElementById('loading')!.textContent = '読み込めませんでした。戻ってもう一度お試しください。';
    });
  });
}

/** 続けて戦う場（遠征。DECISIONS 716）：同じ描画面の上で戦闘を何度も始め、戦闘の合間は layer に分かれ道などを出す */
export interface ValleySession {
  /** 戦闘の合間に出す板（戦場の止まった絵の上） */
  layer: HTMLElement;
  /** 戦闘を始める。勝ち負けが付けば止まった戦場を残して返す。戻るボタンなら undefined */
  fight(stage: ValleyStage, loot?: LootOf): Promise<ScrollBattle | undefined>;
  close(): void;
}

export function openValleySession(backLabel: string, extraCss = ''): ValleySession {
  const host = document.createElement('div');
  host.id = 'valley-trial';
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css + extraCss;
  const layer = document.createElement('div');
  layer.id = 'route-layer';
  layer.hidden = true;
  root.append(style, layer);
  document.body.append(host);
  let controller: AbortController | undefined;
  const sound: Pick<MeadowSound, 'enabled' | 'play' | 'sound'> & { fanfare(): void; loot(tier: number): void } = {
    enabled: true,
    play(on) {
      if (on) audio.preloadBgm('win');
      if (on && this.enabled) audio.playBgm('battle', 'grass');
      else audio.stopBgm();
    },
    sound(id) { if (this.enabled) audio.fx(id, .65); },
    fanfare() { if (this.enabled) audio.jingle(true); else audio.stopBgm(); },
    loot(tier) { if (this.enabled) audio.drop(tier); },
  };
  const clear = () => {
    controller?.abort();
    controller = undefined;
    for (const el of [...root.children]) if (el !== style && el !== layer) el.remove();
  };
  return {
    layer,
    fight(stage, loot) {
      clear();
      const page = new DOMParser().parseFromString(html, 'text/html');
      page.body.querySelector('script')?.remove();
      const back = document.createElement('button');
      back.id = 'trial-back';
      back.textContent = '‹ ' + backLabel;
      root.insertBefore(back, layer);
      for (const el of [...page.body.children]) root.insertBefore(el, back);
      if (!settings.bgm && !settings.sfx) root.getElementById('sound')!.hidden = true;
      layer.hidden = true;
      const c = new AbortController();
      controller = c;
      return new Promise<ScrollBattle | undefined>(resolve => {
        back.onclick = () => { clear(); resolve(undefined); };
        void mountMeadow({
          root, valley: true, orders: orderMemory(), signal: c.signal, stage, loot, backLabel,
          home: () => { clear(); resolve(undefined); },
          finish: (battle) => {
            // 止まった戦場の絵は残す（次の戦闘を始めるか、閉じるまで）
            root.getElementById('overlay')!.hidden = true;
            back.hidden = true;
            resolve(battle);
          },
          fps: () => battleDetail().cap || 60, light: settings.quality === 'low',
          sound,
        }).catch(error => {
          if (c.signal.aborted) return;
          console.error(error);
          root.getElementById('loading')!.textContent = '読み込めませんでした。戻ってもう一度お試しください。';
        });
      });
    },
    close() { clear(); host.remove(); },
  };
}
