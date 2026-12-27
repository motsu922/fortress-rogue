/**
 * 勝利の演出（DECISIONS 747）。とどめの余韻のあと、光の輪と「CLEAR」、紙吹雪を戦場に重ねる。
 * 見た目は meadow.css の #victory。英雄の決めポーズとカメラは ValleyView が受け持つ。
 */
export const VICTORY = {
  /** 文字が出るまでの余韻、飛ばせるようになる時刻、結果へ進む時刻（秒） */
  open: .75, skip: 1.6, end: 5.2,
  paper: 90,
} as const;
const COLORS = ['#ffe15c', '#ff8a5c', '#7ee0ff', '#ff9fd0', '#b8f28a', '#fff6d8'];

interface Paper { x: number; y: number; vx: number; vy: number; w: number; h: number; spin: number; turn: number; color: string }

export class Victory {
  readonly el = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly paper: Paper[] = [];
  private shown = false;
  constructor(root: Element, boss: boolean, sub: string, word = boss ? 'BOSS CLEAR' : 'CLEAR', private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches) {
    this.el.id = 'victory';
    this.el.classList.toggle('boss', boss);
    this.el.hidden = true;
    this.canvas.width = 1280; this.canvas.height = 720;
    const rays = document.createElement('i'), title = document.createElement('b'), small = document.createElement('small');
    [...word].forEach((ch, i) => {
      const s = document.createElement('span');
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      s.style.animationDelay = (.06 * i).toFixed(2) + 's';
      title.append(s);
    });
    small.textContent = sub;
    this.el.append(rays, this.canvas, title, small);
    root.append(this.el);
  }

  /** t＝決着からの秒数、dt＝実時間 */
  tick(t: number, dt: number) {
    if (t < VICTORY.open) return;
    if (!this.shown) {
      this.shown = true; this.el.hidden = false;
      // 左右の下から打ち上げる
      if (!this.calm) for (let i = 0; i < VICTORY.paper; i++) {
        const left = i % 2 === 0, a = (.28 + Math.random() * .3) * Math.PI, v = 620 + Math.random() * 520;
        this.paper.push({ x: left ? -10 : 1290, y: 640, vx: (left ? 1 : -1) * Math.cos(a) * v, vy: -Math.sin(a) * v,
          w: 9 + Math.random() * 9, h: 14 + Math.random() * 10, spin: 4 + Math.random() * 8, turn: Math.random() * 6, color: COLORS[i % COLORS.length] });
      }
    }
    const c = this.canvas.getContext('2d')!;
    c.clearRect(0, 0, 1280, 720);
    for (const p of this.paper) {
      p.vx *= Math.exp(-dt * 1.1); p.vy = Math.min(150, p.vy + 640 * dt);
      p.x += (p.vx + Math.sin(p.turn) * 34) * dt; p.y += p.vy * dt; p.turn += p.spin * dt;
      if (p.y > 740) continue;
      c.save(); c.translate(p.x, p.y); c.rotate(p.turn * .5); c.scale(1, Math.cos(p.turn));
      c.fillStyle = p.color; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
    }
  }
  remove() { this.el.remove(); this.canvas.width = this.canvas.height = 0; }
}
