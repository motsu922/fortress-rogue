import Phaser from 'phaser';
import type { StoryKey } from '../data/storyDesign';

/**
 * 攻略のかぎ（DECISIONS 426）の絵。新しく絵を作らず、わざのアイコン（skill_icons.png から切り出した icon_<id>）を借りる。
 * 地形を壊す＝地割れ、まっすぐ＝照準の矢、貫く＝壁を抜ける矢、上から＝隕石、跳ね返す＝跳ねる弾、跳ぶ＝羽の靴、守る＝盾。
 */
export const STORY_KEY_ICON: Record<StoryKey, string> = {
  break: 'quake',
  straight: 'rail',
  pierce: 'piercer',
  above: 'meteor',
  bounce: 'ricochet',
  leap: 'jump',
  guard: 'guard',
};

/** 絵が無いとき（読み込み前など）の代わりの色 */
const KEY_COLOR: Record<StoryKey, number> = {
  break: 0xe0803a, straight: 0x5aa8ff, pierce: 0x9aa8c0, above: 0xff6a3a, bounce: 0xd8b040, leap: 0x8ad8ff, guard: 0x6ad070,
};

/** かぎのアイコン（中心 x,y・一辺 size）。絵が無ければ色の丸 */
export function storyKeyIcon(scene: Phaser.Scene, x: number, y: number, key: StoryKey, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  const tex = `icon_${STORY_KEY_ICON[key]}`;
  if (scene.textures.exists(tex)) return scene.add.image(x, y, tex).setDisplaySize(size, size);
  const g = scene.add.graphics();
  g.fillStyle(KEY_COLOR[key], 1).fillCircle(x, y, size * 0.42);
  return g;
}

/** ✓（緑の丸）または ✗（赤の丸）。線の枠は使わず、塗りの丸に白い太線の記号 */
export function drawCheckMark(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, ok: boolean) {
  g.fillStyle(0x000000, 0.35).fillCircle(x + 1, y + 2, r);
  g.fillStyle(ok ? 0x3faa4a : 0xd8484a, 1).fillCircle(x, y, r);
  g.lineStyle(Math.max(2.5, r * 0.32), 0xffffff, 1);
  if (ok) {
    g.beginPath();
    g.moveTo(x - r * 0.5, y + r * 0.02);
    g.lineTo(x - r * 0.12, y + r * 0.42);
    g.lineTo(x + r * 0.55, y - r * 0.38);
    g.strokePath();
  } else {
    const d = r * 0.42;
    g.lineBetween(x - d, y - d, x + d, y + d);
    g.lineBetween(x - d, y + d, x + d, y - d);
  }
}

/** ふんわり光る丸（線の枠の代わりに、外へ行くほど薄い塗りを重ねる） */
export function drawSoftGlow(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, alpha = 0.5) {
  for (let i = 0; i < 4; i++) g.fillStyle(color, alpha * (0.16 + i * 0.12)).fillCircle(x, y, r * (1 - i * 0.18));
}
