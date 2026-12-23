import type Phaser from 'phaser';
import { watchThermalState } from '../platform/thermal';
import { services } from './services';
import { powerSaveMaxOn, powerSaveOn } from './settings';

/**
 * 省電力（DECISIONS 321）：スマホの発熱・電池の減りを抑える。
 * - 120Hz などの速い画面でも 1秒に60コマまで（それ以上は見た目がほぼ同じで負荷だけ倍）
 * - 戦闘・召喚の演出以外（メニュー）は 1秒に30コマ
 * - ホーム放置中と背景は20コマ、全員オートは30コマ。iOSの発熱判定に合わせてさらに軽くする（621）
 * - iOS が「熱い」（段階2）・「とても熱い」（段階3）と知らせたら、省電力が OFF でも 30・20コマに抑える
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
let auto = false;
let thermal = 0;

/** 省電力が OFF でも軽くする iOS の発熱の段階（2＝熱い：30コマ、3＝とても熱い：20コマ） */
export const THERMAL_FORCE_LEVEL = 2;

// 画面だけを調整し、戦闘の物理・AI・速度は変えない。
// 省電力 OFF：冷えている間は上限なし。iOS が熱いと知らせたら（段階2以上）設定に関係なく ON の時と同じだけ軽くする。
export function renderBudget(save: boolean, max: boolean, level: number, idleHome: boolean, autoBattle: boolean) {
  if (!save && level < THERMAL_FORCE_LEVEL) return { cap: 0, background: 0, air: 1, particles: 1 };
  if (!save) max = autoBattle = false;
  const light = autoBattle || level >= 1;
  const hot = level >= 2;
  const critical = level >= 3;
  let cap = max || light ? 30 : 0;
  if (critical) cap = 20;
  if (idleHome) cap = hot || max ? 15 : 20;
  // 「強」の天候は戦場の作成時点で既に2割に抑えている。
  const air = max ? 1 : light ? 0.5 : 0.75;
  return {
    cap,
    background: critical ? 10 : hot || max ? 12 : light ? 15 : 20,
    air: critical ? 0 : hot ? 0.3 : air,
    particles: critical ? 0.35 : hot || max ? 0.55 : light ? 0.75 : 1,
  };
}
let budget = renderBudget(false, false, 0, false, false);
export function battleDetail() { return budget; }
let applyNow: (() => void) | null = null;
let applyQueued = false;
/**
 * 戦闘の画面が止まっているか（BattleScene が毎コマ知らせる）。
 * コマ数の上限は、そのコマの処理が終わってから変える（DECISIONS 458）。Phaser のコマの処理の中で
 * setFPSLimit を呼ぶと、描く輪（requestAnimationFrame）が2本になり、1コマに2回ずつ描いてしまう。
 */
export function setBattleCalm(c: boolean, allAuto = false): void {
  if (c === calm && auto === allAuto) return;
  calm = c;
  auto = allAuto;
  queueApply();
}

function queueApply(): void {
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
  let lastInput = performance.now();
  let home = false;
  const touch = () => {
    lastInput = performance.now();
    if (home && cur < 30) queueApply();
  };
  window.addEventListener?.('pointerdown', touch, { passive: true, capture: true });
  window.addEventListener?.('keydown', touch, { capture: true });
  const apply = () => {
    const save = powerSaveOn();
    const smooth = SMOOTH_SCENES.some((k) => game.scene.isActive(k));
    const still = calm && game.scene.isActive('Battle') && !game.scene.isActive('Summon');
    // 入力待ちの静かな画面でも背景の再描画を抑える。戦闘と召喚は除外。
    const title = !smooth && ['Title','Select','Training','Story','Shop','Gacha'].some(k => game.scene.isActive(k));
    if (title && !home) lastInput = performance.now();
    home = title;
    const max = powerSaveMaxOn();
    const idle = home && performance.now() - lastInput >= 5000;
    budget = renderBudget(save, max, thermal, idle, auto && game.scene.isActive('Battle'));
    const fps = budget.cap || wantedFps(save, smooth, fastDisplay, still, max);
    services.bg?.setMaxFps?.(budget.background);
    if (fps === cur) return;
    cur = fps;
    const loop = game.loop as unknown as { setFPSLimit?: (n: number) => void };
    loop.setFPSLimit?.(fps);
  };
  applyNow = apply;
  watchThermalState(level => {
    thermal = level;
    queueApply();
  });
  window.setInterval(apply, 400);
  apply();
}
