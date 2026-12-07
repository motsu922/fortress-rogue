/**
 * 古びた地図の紙（羊皮紙）をプログラムで描いたテクスチャ。黄ばんだ紙・しみ・焦げた縁・ちぎれた輪郭・
 * うすい経緯線・海岸線・山・点線の道・方位磁針。同じ大きさなら一度だけ作る。DECISIONS 297。
 * 絵（public/ui/parchment_map.webp）が届いていればそちらを使う。
 */
import Phaser from 'phaser';
import { Rng } from '../core/rng';

export const PARCHMENT_ART = 'ui_parchment_map';

export function parchmentKey(scene: Phaser.Scene, w: number, h: number): string {
  if (scene.textures.exists(PARCHMENT_ART)) return PARCHMENT_ART;
  const key = `parchment_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  const ctx = tex.getContext();
  const r = new Rng(9137);
  const rnd = (a: number, b: number) => a + r.next() * (b - a);

  // ちぎれた輪郭（端を少しでこぼこに）で切り抜く
  const m = 6;
  ctx.save();
  ctx.beginPath();
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const n = Math.max(8, Math.round(Math.hypot(x1 - x0, y1 - y0) / 14));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const j = i === n ? 0 : rnd(-1, 1) * 4;
      ctx.lineTo(x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j);
    }
  };
  ctx.moveTo(m, m);
  edge(m, m, w - m, m, 0, 1);
  edge(w - m, m, w - m, h - m, -1, 0);
  edge(w - m, h - m, m, h - m, 0, -1);
  edge(m, h - m, m, m, 1, 0);
  ctx.closePath();
  ctx.clip();

  // 紙の地：上が少し明るい黄ばみ
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#e9d5a6');
  base.addColorStop(0.5, '#dcc38f');
  base.addColorStop(1, '#ccae78');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // 紙のむら（小さな点）と繊維
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = r.next() < 0.5 ? `rgba(120,80,40,${rnd(0.02, 0.07)})` : `rgba(255,245,215,${rnd(0.03, 0.08)})`;
    ctx.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3));
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < (w * h) / 900; i++) {
    const x = rnd(0, w);
    const y = rnd(0, h);
    const a = rnd(0, Math.PI);
    const l = rnd(4, 14);
    ctx.strokeStyle = `rgba(110,75,35,${rnd(0.04, 0.1)})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // しみ（大きな茶色のにじみ）
  for (let i = 0; i < 9; i++) {
    const x = rnd(0, w);
    const y = rnd(0, h);
    const rr = rnd(40, 150);
    const g = ctx.createRadialGradient(x, y, rr * 0.2, x, y, rr);
    g.addColorStop(0, `rgba(140,95,45,${rnd(0.06, 0.14)})`);
    g.addColorStop(0.8, `rgba(140,95,45,${rnd(0.03, 0.06)})`);
    g.addColorStop(1, 'rgba(140,95,45,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }

  // 地図：経緯線（うすい格子）
  ctx.strokeStyle = 'rgba(95,60,28,0.1)';
  ctx.lineWidth = 1;
  for (let x = 40; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 40; y < h; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // 海岸線（島や大陸）：でこぼこの輪郭と、内側に沿った短い線（陸の陰影）
  const islands: { x: number; y: number }[] = [];
  const island = (cx: number, cy: number, rx: number, ry: number) => {
    const pts: [number, number][] = [];
    const n = 44;
    const ph = [rnd(0, 6), rnd(0, 6), rnd(0, 6)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + 0.22 * Math.sin(a * 3 + ph[0]) + 0.12 * Math.sin(a * 5 + ph[1]) + 0.06 * Math.sin(a * 11 + ph[2]);
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    ctx.fillStyle = 'rgba(150,115,60,0.1)';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    // 海側の波線（輪郭を外に2重）
    for (const [s, al] of [[1.08, 0.12], [1.16, 0.07]] as const) {
      ctx.strokeStyle = `rgba(90,60,30,${al})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const px = cx + (x - cx) * s;
        const py = cy + (y - cy) * s;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(85,50,22,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    // 山（小さな山形）と森（小さな丸）
    for (let i = 0; i < Math.round((rx * ry) / 1400); i++) {
      const a = rnd(0, Math.PI * 2);
      const d = Math.sqrt(r.next()) * 0.65;
      const x = cx + Math.cos(a) * rx * d;
      const y = cy + Math.sin(a) * ry * d;
      if (r.next() < 0.6) {
        const s = rnd(6, 11);
        ctx.strokeStyle = 'rgba(85,50,22,0.38)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - s, y + s * 0.6);
        ctx.lineTo(x, y - s * 0.6);
        ctx.lineTo(x + s, y + s * 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - s * 0.6);
        ctx.lineTo(x + s * 0.3, y + s * 0.6);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(85,60,22,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, rnd(3, 5), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    islands.push({ x: cx, y: cy });
  };
  island(w * 0.2, h * 0.3, w * 0.13, h * 0.2);
  island(w * 0.56, h * 0.62, w * 0.17, h * 0.22);
  island(w * 0.86, h * 0.24, w * 0.09, h * 0.14);
  island(w * 0.12, h * 0.82, w * 0.06, h * 0.08);
  // 点線の道（島から島へ）と、行き先の×印
  ctx.strokeStyle = 'rgba(130,40,25,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  islands.slice(0, 3).forEach((p, i) => {
    if (!i) return ctx.moveTo(p.x, p.y);
    const q = islands[i - 1];
    ctx.quadraticCurveTo((p.x + q.x) / 2, Math.min(p.y, q.y) - h * 0.15, p.x, p.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const X = islands[2];
  ctx.strokeStyle = 'rgba(140,35,20,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(X.x - 9, X.y - 9);
  ctx.lineTo(X.x + 9, X.y + 9);
  ctx.moveTo(X.x + 9, X.y - 9);
  ctx.lineTo(X.x - 9, X.y + 9);
  ctx.stroke();
  // 方位磁針（右下）
  const cx = w - 90;
  const cy = h - 90;
  ctx.strokeStyle = 'rgba(85,50,22,0.35)';
  ctx.lineWidth = 1.5;
  for (const rr of [46, 40]) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const L = i % 2 ? 26 : 54;
    const s = i % 2 ? 5 : 8;
    ctx.fillStyle = i === 0 ? 'rgba(140,35,20,0.45)' : 'rgba(85,50,22,0.3)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L);
    ctx.lineTo(cx + Math.cos(a + Math.PI / 2) * s, cy + Math.sin(a + Math.PI / 2) * s);
    ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * s, cy + Math.sin(a - Math.PI / 2) * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(85,50,22,0.45)';
  ctx.font = 'bold 15px serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 58);

  // 焦げた縁：外ほど濃い茶色
  const burn = (x0: number, y0: number, x1: number, y1: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(70,40,15,0.75)');
    g.addColorStop(0.35, 'rgba(110,70,30,0.25)');
    g.addColorStop(1, 'rgba(110,70,30,0)');
    return g;
  };
  const B = 46;
  ctx.fillStyle = burn(0, 0, 0, B);
  ctx.fillRect(0, 0, w, B);
  ctx.fillStyle = burn(0, h, 0, h - B);
  ctx.fillRect(0, h - B, w, B);
  ctx.fillStyle = burn(0, 0, B, 0);
  ctx.fillRect(0, 0, B, h);
  ctx.fillStyle = burn(w, 0, w - B, 0);
  ctx.fillRect(w - B, 0, B, h);
  // 四隅をさらに暗く
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 120);
    g.addColorStop(0, 'rgba(60,32,12,0.6)');
    g.addColorStop(1, 'rgba(60,32,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 120, y - 120, 240, 240);
  }
  ctx.restore();
  // 縁の焦げ線
  ctx.strokeStyle = 'rgba(50,28,10,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(m + 1, m + 1, w - m * 2 - 2, h - m * 2 - 2);
  tex.refresh();
  return key;
}
