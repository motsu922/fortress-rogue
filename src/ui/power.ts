import type Phaser from 'phaser';
import { services } from './services';
import { powerSaveMaxOn, powerSaveOn } from './settings';

/**
 * 省電力（DECISIONS 321）：スマホの発熱・電池の減りを抑える。
 * - 120Hz などの速い画面でも 1秒に60コマまで（それ以上は見た目がほぼ同じで負荷だけ倍）
 * - 戦闘・召喚の演出以外（メニュー）は 1秒に30コマ
 * - 背景の絵（別のキャンバス）は 1秒に30コマまで
 * - 戦闘でも、何も動いていない間（狙いを考えている間・敵が考えている間）は 1秒に30コマ。
 *   弾が飛ぶ・カメラが動く・指で触る・キャラが動くと、すぐ 60 に戻る（DECISIONS 444）
 * - 省電力「強」（設定で選んだとき）：戦闘・召喚もずっと 30コマ（DECISIONS 445）
 * - コマ数の上限は、Phaser のコマの処理の外で変える（中で変えると1コマに2回描く。DECISIONS 458）
 */
const SMOOTH_SCENES = ['Battle', 'Summon'];
let fastDisplay = false;

/** 画面の書き換えの速さを測る（60Hz より速い画面か） */
function measureDisplay(): void {
  const ts: number[] = [];
  const tick = (t: number) => {
    ts.push(t);
    if (ts.length < 40) requestAnimationFrame(tick);
    else {
      const d = ts.slice(10).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1).sort((a, b) => a - b);
      fastDisplay = d[Math.floor(d.length / 2)] < 12;
    }
  };
  requestAnimationFrame(tick);
}

/** 2コマに1回きっちり描く上限（30 だと時刻のわずかな揺れで 3コマ空くことがある） */
export const CALM_FPS = 32;
let calm = false;
let applyNow: (() => void) | null = null;
let applyQueued = false;
/**
 * 戦闘の画面が止まっているか（BattleScene が毎コマ知らせる）。
 * コマ数の上限は、そのコマの処理が終わってから変える（DECISIONS 458）。Phaser のコマの処理の中で
 * setFPSLimit を呼ぶと、描く輪（requestAnimationFrame）が2本になり、1コマに2回ずつ描いてしまう。
 */
export function setBattleCalm(c: boolean): void {
  if (c === calm) return;
  calm = c;
  if (!applyNow || applyQueued) return;
  applyQueued = true;
  setTimeout(() => {
    applyQueued = false;
    applyNow?.();
  }, 0);
}

export function wantedFps(save: boolean, smooth: boolean, fast: boolean, still = false, max = false): number {
  if (!save) return 0;
  if (!smooth || max) return 30; // 省電力「強」は戦闘・召喚も 30（DECISIONS 445）
  if (still) return CALM_FPS;
  return fast ? 60 : 0; // 60Hz の画面で 60 を指定すると、わずかなずれでコマが飛ぶので指定しない
}

export function installPowerSave(game: Phaser.Game): void {
  measureDisplay();
  let cur = -1;
  const apply = () => {
    const save = powerSaveOn();
    const smooth = SMOOTH_SCENES.some((k) => game.scene.isActive(k));
    const still = calm && game.scene.isActive('Battle') && !game.scene.isActive('Summon');
    const fps = wantedFps(save, smooth, fastDisplay, still, powerSaveMaxOn());
    services.bg?.setMaxFps?.(save ? 30 : 0);
    if (fps === cur) return;
    cur = fps;
    const loop = game.loop as unknown as { setFPSLimit?: (n: number) => void };
    loop.setFPSLimit?.(fps);
  };
  applyNow = apply;
  window.setInterval(apply, 400);
  apply();
}
