import type Phaser from 'phaser';

/**
 * 画面の縦横比が 16:9 と違う端末では、ゲームの左右（または上下）に背景だけの帯が出る。
 * その帯を暗くぼかし、ゲームとの境に細い金の縁を引いて「額縁」に見せる（DECISIONS 200）。
 * 帯の中は背景の絵（地面の無い景色）がそのまま見えて、戦場が途中で切れたように見えていた。
 */
const SIDES = ['left', 'right', 'top', 'bottom'] as const;
type Side = (typeof SIDES)[number];
const EDGE: Record<Side, string> = { left: 'border-right', right: 'border-left', top: 'border-bottom', bottom: 'border-top' };
const FADE: Record<Side, string> = { left: 'to right', right: 'to left', top: 'to bottom', bottom: 'to top' };

export function installSideFrame(game: Phaser.Game): void {
  const els = {} as Record<Side, HTMLDivElement>;
  for (const s of SIDES) {
    const d = document.createElement('div');
    d.className = 'side-frame';
    d.style.cssText = [
      'position:fixed',
      'z-index:1',
      'pointer-events:none',
      'display:none',
      `background:linear-gradient(${FADE[s]}, rgba(10,6,22,0.62), rgba(10,6,22,0.86))`,
      'backdrop-filter:blur(5px) saturate(0.6)',
      '-webkit-backdrop-filter:blur(5px) saturate(0.6)',
      `${EDGE[s]}:2px solid rgba(214,176,98,0.85)`,
      'box-shadow:0 0 12px rgba(0,0,0,0.6)',
    ].join(';');
    document.body.appendChild(d);
    els[s] = d;
  }
  const place = (d: HTMLDivElement, x: number, y: number, w: number, h: number) => {
    const show = w >= 2 && h >= 2;
    d.style.display = show ? 'block' : 'none';
    if (!show) return;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    d.style.width = `${w}px`;
    d.style.height = `${h}px`;
  };
  const layout = () => {
    const r = game.canvas.getBoundingClientRect();
    const W = window.innerWidth;
    const H = window.innerHeight;
    place(els.left, 0, 0, Math.floor(r.left), H);
    place(els.right, Math.ceil(r.right), 0, W - Math.ceil(r.right), H);
    place(els.top, Math.floor(r.left), 0, Math.ceil(r.width), Math.floor(r.top));
    place(els.bottom, Math.floor(r.left), Math.ceil(r.bottom), Math.ceil(r.width), H - Math.ceil(r.bottom));
  };
  game.scale.on('resize', layout);
  window.addEventListener('resize', () => requestAnimationFrame(layout));
  window.addEventListener('orientationchange', () => setTimeout(layout, 300));
  game.events.once('ready', layout);
  requestAnimationFrame(layout);
}
