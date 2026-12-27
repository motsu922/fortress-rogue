import Phaser from 'phaser';

/**
 * 画面の固まり防止（DECISIONS 492）。
 * Phaser は1コマの処理の途中でエラーが起きると、次のコマを予約しないまま止まる（RequestAnimationFrame.step が
 * callback のあとで次を予約するため）。どこか1か所の不具合で、画面が固まって操作できなくなる。
 * ここでは場面ごとの更新・描画と、ゲーム全体の1コマを try/catch で包み、エラーは記録して次のコマへ進める。
 * 記録は window.__errors と localStorage（最後の20件）に残す（不具合の報告・e2e で読む）。
 */
const KEY = 'fortress-rogue.errors.v1';
const MAX = 20;

export interface CrashRecord {
  at: string;
  where: string;
  scene: string;
  message: string;
  stack: string;
  count: number;
}

const records: CrashRecord[] = [];

export function crashRecords(): readonly CrashRecord[] {
  return records;
}

/** 前に起動したときの記録も残し、設定の画面で読めるようにする（DECISIONS 768） */
function restoreRecords() {
  try {
    const old: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(old)) records.push(...old.filter((r) => r && typeof r.message === 'string' && typeof r.at === 'string').slice(-MAX));
  } catch {
    /* 読めなければ空から始める */
  }
}

function report(where: string, scene: string, e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e));
  const message = err.message || String(e);
  const prev = records.find((r) => r.where === where && r.scene === scene && r.message === message);
  if (prev) {
    // 毎コマ同じエラーが出ても記録とログは増やしすぎない
    prev.count++;
    if (prev.count === 10 || prev.count === 100 || prev.count % 1000 === 0) persistRecords();
    return;
  }
  const rec: CrashRecord = { at: new Date().toISOString(), where, scene, message, stack: (err.stack ?? '').split('\n').slice(0, 8).join('\n'), count: 1 };
  records.push(rec);
  if (records.length > MAX) records.shift();
  console.error(`[crashGuard] ${where} ${scene}:`, err);
  persistRecords();
}

function persistRecords() {
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    /* 保存できなくても続ける */
  }
}

function guardScene(s: Phaser.Scene) {
  const sys = s.sys as Phaser.Scenes.Systems & { __guarded?: boolean };
  if (sys.__guarded) return;
  sys.__guarded = true;
  const step = sys.step.bind(sys);
  const render = sys.render.bind(sys);
  const key = s.scene.key;
  sys.step = (time: number, delta: number) => {
    try {
      step(time, delta);
    } catch (e) {
      report('update', key, e);
    }
  };
  sys.render = (renderer: Phaser.Renderer.Canvas.CanvasRenderer | Phaser.Renderer.WebGL.WebGLRenderer) => {
    try {
      render(renderer);
    } catch (e) {
      report('render', key, e);
    }
  };
}

export function installCrashGuard(game: Phaser.Game): void {
  restoreRecords();
  (window as unknown as { __errors: readonly CrashRecord[] }).__errors = records;
  const wrapLoop = () => {
    const loop = game.loop as Phaser.Core.TimeStep & { callback: (time: number, delta: number) => void };
    const cb = loop.callback;
    loop.callback = (time: number, delta: number) => {
      try {
        cb(time, delta);
      } catch (e) {
        report('step', '-', e);
      }
    };
  };
  // READY の直後に loop.start が callback を入れるので、包むのは最初のコマ（PRE_STEP）で
  game.events.once(Phaser.Core.Events.READY, () => {
    for (const s of game.scene.scenes) guardScene(s);
  });
  game.events.once(Phaser.Core.Events.PRE_STEP, wrapLoop);
  window.addEventListener('error', (ev) => report('window', '-', ev.error ?? ev.message));
  window.addEventListener('unhandledrejection', (ev) => report('promise', '-', ev.reason));
}
