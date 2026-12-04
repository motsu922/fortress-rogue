/**
 * 報酬（ダイヤ・金貨・素材）の表し方：アイコンを横に並べる・文で書く。対戦のシーズン・イベント・図鑑で使う。DECISIONS 192。
 */
import Phaser from 'phaser';
import { MATERIALS } from '../data/materials';
import type { MaterialId } from '../data/materials';
import type { ShopBag } from '../data/shop';
import { currencyIcon } from './currency';
import { materialIcon } from './materialIcon';
import { COLORS, textJP } from './widgets';

/** 「アイコン ×数」を横に並べる。並べた幅を返す。c を渡すとその中へ入れる */
export function rewardRow(scene: Phaser.Scene, bag: ShopBag, x: number, y: number, size = 28, c?: Phaser.GameObjects.Container, fontSize = 17): number {
  let cx = x;
  for (const [k, n] of Object.entries(bag)) {
    if (!n) continue;
    const icon = k === 'coins' || k === 'gems' ? currencyIcon(scene, cx + size / 2, y, k, size) : materialIcon(scene, cx + size / 2, y, k as MaterialId, size);
    const t = textJP(scene, cx + size + 4, y, `×${n}`, fontSize, COLORS.text).setOrigin(0, 0.5);
    c?.add([icon, t]);
    cx += size + 8 + t.width + 10;
  }
  return cx - x;
}

/** 文で書く（「ダイヤ +100　強化石×10」） */
export function rewardText(bag: ShopBag): string {
  return (
    Object.entries(bag)
      .filter(([, n]) => n)
      .map(([k, n]) => (k === 'gems' ? `ダイヤ +${n}` : k === 'coins' ? `金貨 +${n}` : `${MATERIALS[k as MaterialId]?.name ?? k}×${n}`))
      .join('　') || 'なし'
  );
}
