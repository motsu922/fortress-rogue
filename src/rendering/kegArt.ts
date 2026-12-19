/**
 * ボルカの爆薬樽の絵（DECISIONS 481）。それまでは 12×13 の四角を重ねただけで、しょぼかった（有輝さん 12/19）。
 * 木の板の胴・ふくらみの陰影・鉄のたが・びょう・赤い火の印・導火線を、4倍の解像度でコード描画する。
 * 導火線の先の火花は BattleScene が粒で出す（KEG_FUSE_TIP）。
 */
export const KEG_ART_KEY = 'keg_art';
/** 世界座標での絵の大きさ（置いたときの幅・高さ） */
export const KEG_W = 24;
export const KEG_H = 30;
const S = 4; // 解像度の倍率
/** 絵の左上から見た導火線の先（世界座標）。置いた樽は下中央が原点なので、そこからのずれに直して使う */
export const KEG_FUSE_TIP = { x: 7, y: -27 };

export function drawPowderKeg(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = KEG_W * S;
  c.height = KEG_H * S;
  const g = c.getContext('2d')!;
  g.scale(S, S);
  g.imageSmoothingEnabled = false;
  const cx = KEG_W / 2;
  const top = 8; // 胴の上端（上に導火線の余白）
  const bot = KEG_H - 1;
  const h = bot - top;
  const half = (t: number) => 8 + 3 * Math.sin(Math.PI * t); // 上下は細く、まん中がふくらむ

  // 胴の形
  const body = new Path2D();
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = cx - half(t);
    const y = top + h * t;
    if (i === 0) body.moveTo(x, y);
    else body.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    body.lineTo(cx + half(t), top + h * t);
  }
  body.closePath();

  // 木の胴：左右が暗く、左寄りに光
  const wood = g.createLinearGradient(cx - 11, 0, cx + 11, 0);
  wood.addColorStop(0, '#3a1e0c');
  wood.addColorStop(0.25, '#9a5e2c');
  wood.addColorStop(0.4, '#c88a48');
  wood.addColorStop(0.7, '#7a4620');
  wood.addColorStop(1, '#2a1408');
  g.fillStyle = wood;
  g.fill(body);

  // 板の継ぎ目（ふくらみに沿った縦の線）
  g.save();
  g.clip(body);
  g.strokeStyle = 'rgba(40,18,6,0.7)';
  g.lineWidth = 0.5;
  for (const k of [-0.66, -0.33, 0, 0.33, 0.66]) {
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = cx + k * half(t);
      const y = top + h * t;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  // 木目の細い明るい線
  g.strokeStyle = 'rgba(255,210,150,0.25)';
  for (const k of [-0.5, 0.15]) {
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      g.lineTo(cx + k * half(t) + 0.8, top + h * t);
    }
    g.stroke();
  }

  // 鉄のたが（3本）
  for (const t of [0.12, 0.5, 0.88]) {
    const y = top + h * t;
    const w = half(t) + 0.4;
    const band = g.createLinearGradient(0, y - 1.4, 0, y + 1.4);
    band.addColorStop(0, '#9aa0aa');
    band.addColorStop(0.45, '#50545e');
    band.addColorStop(1, '#22242a');
    g.fillStyle = band;
    g.fillRect(cx - w, y - 1.4, w * 2, 2.8);
    // びょう
    g.fillStyle = '#d8dce4';
    for (const k of [-0.7, 0, 0.7]) g.fillRect(cx + k * w - 0.5, y - 0.5, 1, 1);
  }

  // 赤い火の印（まん中の板に塗った札）
  const my = top + h * 0.31;
  g.fillStyle = '#b01818';
  g.beginPath();
  g.moveTo(cx, my - 4);
  g.lineTo(cx + 4, my);
  g.lineTo(cx, my + 4);
  g.lineTo(cx - 4, my);
  g.closePath();
  g.fill();
  g.strokeStyle = '#ffd040';
  g.lineWidth = 0.6;
  g.stroke();
  // 炎の形
  g.fillStyle = '#ffe070';
  g.beginPath();
  g.moveTo(cx, my - 2.6);
  g.quadraticCurveTo(cx + 2, my, cx + 1.2, my + 1.6);
  g.quadraticCurveTo(cx, my + 2.4, cx - 1.2, my + 1.6);
  g.quadraticCurveTo(cx - 1.8, my, cx, my - 2.6);
  g.fill();
  g.fillStyle = '#ff8a20';
  g.fillRect(cx - 0.5, my, 1, 1.3);
  g.restore();

  // ふた（上の楕円）
  g.fillStyle = '#5a3216';
  g.beginPath();
  g.ellipse(cx, top + 0.6, half(0) - 0.3, 2, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#a8703a';
  g.beginPath();
  g.ellipse(cx, top + 0.4, half(0) - 1.6, 1.3, 0, 0, Math.PI * 2);
  g.fill();

  // 輪郭
  g.strokeStyle = '#140a04';
  g.lineWidth = 0.8;
  g.stroke(body);

  // 導火線：ふたの穴から右上へ曲がる縄
  g.strokeStyle = '#1a120c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(cx + 1, top);
  g.quadraticCurveTo(cx + 1, top - 5, cx + KEG_FUSE_TIP.x, KEG_H + KEG_FUSE_TIP.y);
  g.stroke();
  g.strokeStyle = '#8a7050';
  g.lineWidth = 0.7;
  g.stroke();
  // 火のついた先
  g.fillStyle = '#ffd040';
  g.beginPath();
  g.arc(cx + KEG_FUSE_TIP.x, KEG_H + KEG_FUSE_TIP.y, 1.2, 0, Math.PI * 2);
  g.fill();
  return c;
}
