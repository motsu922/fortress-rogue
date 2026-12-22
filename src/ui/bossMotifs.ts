import type Phaser from 'phaser';
import type { StrikeZone } from '../combat/bossStrike';
import { BOSS_ARTS } from '../data/bossArts';

// 各判定と同じ領域・時刻を使う。毎フレーム手持ちのGraphicsを描き直すだけで、画像や粒子は増やさない。
export function bossMotif(g: Phaser.GameObjects.Graphics, stage: string, z: StrikeZone, t: number, alpha: number) {
  const { x, y, rx, ry } = z;
  switch (BOSS_ARTS[stage].pattern) {
    case 'fangs': {
      // 薙ぎ払いの左端から順に上下の牙を閉じる。
      for (let i = 0; i < 7; i++) {
        const u = (i + .5) / 7;
        const cx = x + (2 * u - 1) * rx;
        const depth = ry * (1.15 - Math.min(1, Math.abs(t - (.22 + .4 * u)) * 6)) * (i % 2 ? .72 : 1);
        for (const side of [-1, 1]) {
          const edge = y + side * ry;
          g.fillStyle(0x6117b4, .9 * alpha).fillTriangle(cx - 12, edge, cx + 12, edge, cx + 4, edge - side * (depth + 6));
          g.fillStyle(0xfff0ff, alpha).fillTriangle(cx - 9, edge, cx + 7, edge, cx + 4, edge - side * depth);
        }
      }
      break;
    }
    case 'mirror':
      if (z.delay) {
        for (let i = 0; i < 3; i++) {
          g.lineStyle(3, 0xe696ff, alpha).strokeEllipse(x, y, 28 + i * 14, 110 + Math.sin(t * 8 + i) * 18);
        }
      }
      break;
    case 'judgement': {
      const r = 25 + 40 * Math.max(0, 1 - t * 3);
      g.lineStyle(3, 0xffdfa0, alpha).strokeCircle(x, y, r);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * i / 4 + t;
        g.lineBetween(x + r * Math.cos(a), y + r * Math.sin(a), x + (r + 12) * Math.cos(a), y + (r + 12) * Math.sin(a));
      }
      break;
    }
    case 'rupture':
      for (let i = -2; i <= 2; i++) {
        const h = ry * 2 * Math.max(0, 1 - Math.abs(t - .46) * 4);
        const cx = x + i * rx * .36;
        g.fillStyle(0xff5400, alpha).fillTriangle(cx - 18, y + ry, cx + 18, y + ry, cx + i * 8, y + ry - h);
        g.fillStyle(0xffdb54, alpha).fillTriangle(cx - 8, y + ry, cx + 8, y + ry, cx + i * 6, y + ry - h * .87);
      }
      break;
    case 'vortex':
      g.lineStyle(4, 0xff306b, alpha);
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + t * 6;
        g.beginPath().arc(x, y, rx * (1 - .8 * t), a, a + 1.5).strokePath();
      }
      break;
    case 'extinction':
      if (!z.cone) {
        const ty = y - ry + ry * 2 * Math.max(0, Math.min(1, (t - .24) / .2));
        for (let i = -1; i <= 1; i++) {
          const cx = x + rx * i * .62;
          g.fillStyle(0xfff5db, alpha).fillTriangle(cx - 11, ty - 88, cx + 11, ty - 88, cx, ty);
          g.fillCircle(cx - 6, ty - 88, 8).fillCircle(cx + 6, ty - 88, 8);
        }
      }
      break;
  }
}
