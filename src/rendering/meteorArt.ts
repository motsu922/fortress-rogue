/**
 * 隕石の絵（コード描画。DECISIONS 482）。
 * 以前は 32 ドットのドット絵を 2 倍以上に引き伸ばしていて、ほかの絵より粗く見えた。
 * 一辺 S の高い解像度で、陰影・くぼみ・光る溶岩のひび・熱で光る縁をなめらかに描く。
 * Phaser に依存しない（CanvasRenderingContext2D だけ）ので、見本の書き出しにも使える。
 */
type Ctx = Pick<
  CanvasRenderingContext2D,
  | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'stroke' | 'save' | 'restore' | 'clip' | 'arc' | 'ellipse'
  | 'createRadialGradient' | 'createLinearGradient' | 'fillRect'
> & {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  shadowBlur: number;
  shadowColor: string;
};

/** 決まった形の揺らぎ（毎回同じ形になるように乱数を使わない） */
const wob = (a: number) => Math.sin(a * 5 + 1) * 0.07 + Math.cos(a * 3) * 0.05 + Math.sin(a * 11 + 2) * 0.025;

/** 一辺 S の正方形の中に、中心を原点にした隕石を描く */
export function drawMeteor(ctx: Ctx, S: number) {
  const c = S / 2;
  const r = S * 0.36;
  const outline = (rr: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const k = rr * (1 + wob(a));
      const x = c + Math.cos(a) * k;
      const y = c + Math.sin(a) * k;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  // 熱でにじむ外の光
  const halo = ctx.createRadialGradient(c, c, r * 0.8, c, c, S * 0.5);
  halo.addColorStop(0, 'rgba(255,140,40,0.55)');
  halo.addColorStop(0.5, 'rgba(255,80,20,0.18)');
  halo.addColorStop(1, 'rgba(255,60,10,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);
  // 岩肌：左上が明るく、右下が影
  outline(r);
  const body = ctx.createRadialGradient(c - r * 0.45, c - r * 0.5, r * 0.1, c, c, r * 1.15);
  body.addColorStop(0, '#a8745a');
  body.addColorStop(0.35, '#6e4632');
  body.addColorStop(0.75, '#3e2418');
  body.addColorStop(1, '#1e0e08');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  outline(r);
  ctx.clip();
  // くぼみ（影と、下側の照り返し）
  const pits: [number, number, number][] = [[-0.35, -0.1, 0.17], [0.25, -0.38, 0.12], [0.3, 0.25, 0.2], [-0.15, 0.45, 0.11], [-0.5, 0.3, 0.09], [0.05, 0.02, 0.08]];
  for (const [px, py, pr] of pits) {
    const x = c + px * r;
    const y = c + py * r;
    const g = ctx.createRadialGradient(x - pr * r * 0.3, y - pr * r * 0.3, 0, x, y, pr * r);
    g.addColorStop(0, 'rgba(20,8,4,0.85)');
    g.addColorStop(0.7, 'rgba(30,12,6,0.55)');
    g.addColorStop(1, 'rgba(30,12,6,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, pr * r, pr * r * 0.85, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,140,100,0.35)';
    ctx.lineWidth = S * 0.008;
    ctx.beginPath();
    ctx.arc(x, y, pr * r * 0.9, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  // 溶岩のひび：中心から外へ折れ曲がる筋。外側の赤い光の上に、黄色の芯
  const cracks: [number, number][] = [[0.3, 1], [1.5, 0.8], [2.6, 1.05], [3.8, 0.75], [4.9, 0.9], [5.7, 0.65]];
  const paths: { x: number; y: number }[][] = cracks.map(([a0, len]) => {
    const pts = [{ x: c + Math.cos(a0) * r * 0.08, y: c + Math.sin(a0) * r * 0.08 }];
    let a = a0;
    let x = pts[0].x;
    let y = pts[0].y;
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      a += Math.sin(i * 1.7 + a0 * 3) * 0.45;
      x += Math.cos(a) * ((r * len) / steps);
      y += Math.sin(a) * ((r * len) / steps);
      pts.push({ x, y });
    }
    return pts;
  });
  const strokePaths = (w: number, col: string, blur: number) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = blur;
    ctx.shadowColor = col;
    for (const pts of paths) {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  };
  strokePaths(S * 0.05, 'rgba(255,70,10,0.55)', S * 0.06);
  strokePaths(S * 0.022, '#ff9a20', S * 0.03);
  strokePaths(S * 0.009, '#fff2a0', 0);
  // 中心の熱い核
  const core = ctx.createRadialGradient(c, c, 0, c, c, r * 0.32);
  core.addColorStop(0, 'rgba(255,250,210,1)');
  core.addColorStop(0.4, 'rgba(255,190,60,0.85)');
  core.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = core;
  ctx.fillRect(c - r, c - r, r * 2, r * 2);
  // 落ちる熱で右下の縁が赤く光る
  const rim = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
  rim.addColorStop(0.55, 'rgba(255,90,20,0)');
  rim.addColorStop(1, 'rgba(255,110,30,0.6)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  // 輪郭
  outline(r);
  ctx.strokeStyle = 'rgba(20,8,4,0.9)';
  ctx.lineWidth = S * 0.014;
  ctx.stroke();
}
