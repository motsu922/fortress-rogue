/**
 * 通貨の表示：ダイヤ（召喚）と金貨（強化）。アイコンは絵（cur_gems / cur_coins）。読めない時はコードで描く。DECISIONS 175。
 */
import Phaser from 'phaser';
import { save } from '../meta/store';
import { COLORS, textJP, textPX } from './widgets';

export type Currency = 'gems' | 'coins';
export const CURRENCY_NAME: Record<Currency, string> = { gems: 'ダイヤ', coins: '金貨' };
export const CURRENCY_COLOR: Record<Currency, number> = { gems: 0x7fe8ff, coins: COLORS.yellow };

/** 起動時に読み込む（public/sprites/ui/cur_gems.png・cur_coins.png） */
export function loadCurrencyImages(scene: Phaser.Scene) {
  for (const k of ['gems', 'coins'] as Currency[]) scene.load.image(`cur_${k}`, `sprites/ui/cur_${k}.png`);
}

/** 通貨のアイコン（中心 x, y・大きさ size） */
export function currencyIcon(scene: Phaser.Scene, x: number, y: number, kind: Currency, size: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = `cur_${kind}`;
  if (scene.textures.exists(key)) {
    c.add(scene.add.image(0, 0, key).setDisplaySize(size, size));
    return c;
  }
  const g = scene.add.graphics();
  const s = size / 2;
  if (kind === 'coins') {
    g.fillStyle(0x5a3a08).fillCircle(0, 0, s);
    g.fillStyle(0xffc838).fillCircle(0, 0, s * 0.86);
    g.lineStyle(Math.max(1, s * 0.12), 0xc88a10).strokeCircle(0, 0, s * 0.58);
    g.fillStyle(0xfff0a0, 0.9).fillCircle(-s * 0.3, -s * 0.32, s * 0.18);
  } else {
    const tri = (pts: number[], col: number) => {
      g.fillStyle(col);
      g.fillTriangle(pts[0] * s, pts[1] * s, pts[2] * s, pts[3] * s, pts[4] * s, pts[5] * s);
    };
    // ブリリアントカットのダイヤ：上の冠（明るい）と下の尖り（濃い）
    g.fillStyle(0x0a2a40).fillPoints([new Phaser.Math.Vector2(-s, -s * 0.3), new Phaser.Math.Vector2(-s * 0.5, -s * 0.85), new Phaser.Math.Vector2(s * 0.5, -s * 0.85), new Phaser.Math.Vector2(s, -s * 0.3), new Phaser.Math.Vector2(0, s)], true);
    const k = 0.86;
    tri([-k, -0.3, -0.45 * k, -0.78, 0, -0.3], 0xbaf6ff);
    tri([-0.45 * k, -0.78, 0.45 * k, -0.78, 0, -0.3], 0xe8fdff);
    tri([0.45 * k, -0.78, k, -0.3, 0, -0.3], 0x9eeaff);
    tri([-k, -0.3, 0, -0.3, 0, 0.86], 0x48c8f0);
    tri([0, -0.3, k, -0.3, 0, 0.86], 0x2a98d0);
    g.fillStyle(0xffffff, 0.85).fillRect(-s * 0.42, -s * 0.66, s * 0.22, s * 0.12);
  }
  c.add(g);
  return c;
}

/**
 * 画面右上の所持数：右端 right・上 y から、ダイヤと金貨を横に並べる（右が金貨）。
 * 返り値は入れ物（名前 wallet-gems / wallet-coins の数字を持つ）。
 */
export function walletBar(scene: Phaser.Scene, right: number, y: number, opts: { size?: number; stroke?: string; kinds?: Currency[] } = {}): Phaser.GameObjects.Container {
  const size = opts.size ?? 18;
  const kinds = opts.kinds ?? ['gems', 'coins'];
  const c = scene.add.container(0, 0);
  let x = right;
  for (const kind of [...kinds].reverse()) {
    const t = textPX(scene, x, y, `${save[kind]}`, size, CURRENCY_COLOR[kind]).setOrigin(1, 0).setName(`wallet-${kind}`);
    if (opts.stroke) t.setStroke(opts.stroke, 5);
    const iy = y + t.height / 2;
    const icon = currencyIcon(scene, x - t.width - size * 0.9, iy, kind, size * 1.5);
    c.add([icon, t]);
    x -= t.width + size * 2.4 + 14;
  }
  if(scene.scale.height>=scene.scale.width && right===1256) {
    const factor=Math.min(1.16,188/Math.max(1,right-x-14));
    c.setScale(factor).setPosition(right*(1-factor),28-(y+size*.7)*factor);
  }
  return c;
}

/** 通貨つきの短い表記（例：ダイヤ 900） */
export function priceText(kind: Currency, n: number): string {
  return `${CURRENCY_NAME[kind]} ${n}`;
}

/** 小さなラベル（所持の見出しなど） */
export function walletCaption(scene: Phaser.Scene, right: number, y: number, text: string, size = 14) {
  return textJP(scene, right, y, text, size, COLORS.dim).setOrigin(1, 0);
}
