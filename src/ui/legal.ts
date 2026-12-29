import { readingPanel } from './readingPanel';
/**
 * 法律の表示・プライバシーポリシー・利用規約を出す窓（DECISIONS 299）。長い文はページに分け、前へ・次へでめくる。
 */
import type Phaser from 'phaser';
import { LEGAL } from '../data/legal';
import type { LegalId } from '../data/legal';
import { COLORS, NeonButton, openModal, textJP } from './widgets';

const W = 1000;
const H = 640;
/** 本文を置ける高さ（題名の帯・閉じるボタンと、下のページ送りの間） */
const TOP = 96;
const BOTTOM = H - 90;
const HEAD_W = 230;

export function openLegal(scene: Phaser.Scene, id: LegalId): void {
  const doc = LEGAL[id];
  if(scene.scale.height>=scene.scale.width) return readingPanel(scene,doc.title,doc.sections);
  const m = openModal(scene, doc.title, { w: W, h: H });
  const { c, x, y } = m;
  const items: Phaser.GameObjects.GameObject[][] = [[]];
  let cy = y + TOP;
  for (const [head, body] of doc.sections) {
    const h = textJP(scene, x + 40, cy, head, 18, COLORS.yellow, { wordWrap: { width: HEAD_W - 20 } });
    const b = textJP(scene, x + 40 + HEAD_W, cy, body, 18, COLORS.text, { wordWrap: { width: W - 80 - HEAD_W }, lineSpacing: 4 });
    const rowH = Math.max(h.height, b.height) + 14;
    if (cy + rowH > y + BOTTOM && items[items.length - 1].length) {
      items.push([]);
      cy = y + TOP;
      h.setY(cy);
      b.setY(cy);
    }
    items[items.length - 1].push(h, b);
    c.add([h, b]);
    cy += rowH;
  }
  if (items.length <= 1) return;
  let page = 0;
  const label = textJP(scene, x + W / 2, y + H - 46, '', 18, COLORS.dim).setOrigin(0.5);
  c.add(label);
  const prev = new NeonButton(scene, x + W / 2 - 200, y + H - 46, { w: 150, h: 50, label: '前へ', size: 20, accent: COLORS.cyan, onPress: () => show(page - 1) }).setName('legal-prev');
  const next = new NeonButton(scene, x + W / 2 + 200, y + H - 46, { w: 150, h: 50, label: '次へ', size: 20, accent: COLORS.cyan, onPress: () => show(page + 1) }).setName('legal-next');
  c.add([prev, next]);
  const show = (p: number) => {
    page = Math.max(0, Math.min(items.length - 1, p));
    items.forEach((list, i) => list.forEach((o) => (o as Phaser.GameObjects.Text).setVisible(i === page)));
    label.setText(`${page + 1} / ${items.length}`);
    prev.setEnabled(page > 0);
    next.setEnabled(page < items.length - 1);
  };
  show(0);
}
