import type Phaser from 'phaser';
import { services } from './services';
import { powerSaveOn } from './settings';

/**
 * 省電力（DECISIONS 321）：スマホの発熱・電池の減りを抑える。
 * - 120Hz などの速い画面でも 1秒に60コマまで（それ以上は見た目がほぼ同じで負荷だけ倍）
 * - 戦闘・召喚の演出以外（メニュー）は 1秒に30コマ
 * - 背景の絵（別のキャンバス）は 1秒に30コマまで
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

export function wantedFps(save: boolean, smooth: boolean, fast: boolean): number {
  if (!save) return 0;
  if (!smooth) return 30;
  return fast ? 60 : 0; // 60Hz の画面で 60 を指定すると、わずかなずれでコマが飛ぶので指定しない
}

export function installPowerSave(game: Phaser.Game): void {
  measureDisplay();
  let cur = -1;
  const apply = () => {
    const save = powerSaveOn();
    const smooth = SMOOTH_SCENES.some((k) => game.scene.isActive(k));
    const fps = wantedFps(save, smooth, fastDisplay);
    services.bg?.setMaxFps?.(save ? 30 : 0);
    if (fps === cur) return;
    cur = fps;
    const loop = game.loop as unknown as { setFPSLimit?: (n: number) => void };
    loop.setFPSLimit?.(fps);
  };
  window.setInterval(apply, 400);
  apply();
}
