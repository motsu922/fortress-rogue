/**
 * どの画面からでも開けるメニュー（DECISIONS 267）：召喚・ショップ・ミッション・メール・お知らせ・設定。
 * 戦闘以外の画面の上の帯（所持ダイヤ・金貨のすぐ左）に、アイコンを横一列に並べる。
 * 絵は public/sprites/icons/icon_menu_{ID}.png（tools/sprites/convert_menu_icons.py で切り出す）。読めなかったときは図形で描いた仮のアイコン。
 */
import { modeOpen } from '../meta/modeUnlock';
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { deliveryCount } from '../net/mailbox';
import { dailyReadyCount } from '../meta/daily';
import { unclaimedMailCount, unreadNewsCount } from '../meta/inbox';
import { save } from '../meta/store';
import { COLORS, GOLD, textJP } from './widgets';

export type MenuId = 'summon' | 'shop' | 'mission' | 'mail' | 'news' | 'settings';

interface MenuDef {
  id: MenuId;
  label: string;
  /** 開く画面 */
  scene: string;
  /** 仮のアイコンの背景の色 */
  color: number;
}

/** 左から順に */
export const MENU: MenuDef[] = [
  { id: 'summon', label: '召喚', scene: 'Gacha', color: 0x8a4ad8 },
  { id: 'shop', label: 'ショップ', scene: 'Shop', color: 0xd8782a },
  { id: 'mission', label: 'ミッション', scene: 'Daily', color: 0x3a9a4a },
  { id: 'mail', label: 'メール', scene: 'Mail', color: 0x3a8ad8 },
  { id: 'news', label: 'お知らせ', scene: 'News', color: 0xc83a3a },
  { id: 'settings', label: '設定', scene: 'Settings', color: 0x4a6a9a },
];

/** 届いた絵の ID（届いたらここに足す） */
export const MENU_ICON_IDS: MenuId[] = ['summon', 'shop', 'mission', 'mail', 'news', 'settings'];
/** メニューのほかの絵（タイトルのボタンなど。art/source/icons/menu_icons2.png） */
export const MENU_ART_IDS = ['battle', 'shield', 'party', 'bag', 'story', 'potion', 'forge', 'gift', 'event', 'trophy', 'gate', 'expedition'] as const;
/** 画面のアイコン集（art/source/icons/ui_icons3.png。tools/sprites/convert_ui_icons.py。DECISIONS 269） */
export const UI_ICON_IDS = ['swords', 'shield', 'wizard_hat', 'mace', 'bow', 'axe', 'helmet', 'armor', 'gauntlet', 'boots', 'ring', 'crystal', 'potion_red', 'potion_blue', 'herb', 'meat', 'bread', 'treasure', 'party', 'person', 'handshake', 'map', 'compass', 'flag', 'hourglass', 'fast_forward', 'refresh', 'gear', 'scales', 'castle'] as const;
export type UiIconId = (typeof UI_ICON_IDS)[number];
export const uiIconKey = (id: UiIconId) => `icon_ui_${id}`;
export const menuIconKey = (id: MenuId | (typeof MENU_ART_IDS)[number]) => `icon_menu_${id}`;

/** 画面のアイコン集の絵（UI_ICON_IDS、menu: を付けると MENU_ART_IDS）。読めていなければ淡い金の丸 */
export function uiIconOr(scene: Phaser.Scene, id: string, x: number, y: number, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Arc {
  const key = id.startsWith('menu:') ? menuIconKey(id.slice(5) as (typeof MENU_ART_IDS)[number]) : uiIconKey(id as UiIconId);
  if (scene.textures.exists(key)) return scene.add.image(x, y, key).setDisplaySize(size, size);
  return scene.add.circle(x, y, size * 0.32, GOLD, 0.7);
}

/** 並びの右端のアイコンの中心・間隔・アイコンの大きさ */
export const DOCK = { right: 1036, y: 25, step: 64, size: 42 };

/** 赤い丸の印に出す数（0 なら出さない。-1 は「！」） */
export function badgeOf(id: MenuId): number {
  switch (id) {
    case 'summon':
      return save.totalPulls === 0 && save.battlesWon > 0 ? -1 : 0;
    case 'mission':
      return dailyReadyCount(save);
    case 'mail':
      return unclaimedMailCount(save) + deliveryCount();
    case 'news':
      return unreadNewsCount(save);
    default:
      return 0;
  }
}

/** 八角形の頂点 */
function octagon(r: number): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  return pts;
}

/** 仮のアイコン（金の八角形の枠・色の背景・白い図形） */
function placeholderIcon(scene: Phaser.Scene, d: MenuDef, s: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const r = s / 2;
  g.fillStyle(0x000000, 0.35);
  g.fillPoints(octagon(r + 1).map((p) => p.add(new Phaser.Math.Vector2(0, 2))), true);
  g.fillStyle(d.color, 1);
  g.fillPoints(octagon(r), true);
  g.fillStyle(0xffffff, 0.18);
  g.fillCircle(0, -r * 0.25, r * 0.6);
  g.lineStyle(3, GOLD, 1);
  g.strokePoints(octagon(r), true);
  const w = 0xfff6e0;
  g.fillStyle(w, 1);
  g.lineStyle(2.5, w, 1);
  const k = r / 21;
  switch (d.id) {
    case 'summon':
      // 魔法陣と結晶
      g.strokeEllipse(0, 9 * k, 30 * k, 10 * k);
      g.fillPoints([new Phaser.Math.Vector2(0, -14 * k), new Phaser.Math.Vector2(7 * k, -2 * k), new Phaser.Math.Vector2(0, 8 * k), new Phaser.Math.Vector2(-7 * k, -2 * k)], true);
      break;
    case 'shop':
      // 袋と金貨
      g.fillCircle(-2 * k, 4 * k, 10 * k);
      g.fillTriangle(-8 * k, -9 * k, 4 * k, -9 * k, -2 * k, -2 * k);
      g.fillStyle(0xffd040, 1);
      g.fillCircle(9 * k, 9 * k, 5 * k);
      break;
    case 'mission':
      // 巻物とチェック
      g.fillRect(-10 * k, -12 * k, 20 * k, 24 * k);
      g.lineStyle(3, 0x3a9a4a, 1);
      g.beginPath();
      g.moveTo(-6 * k, 0);
      g.lineTo(-1 * k, 5 * k);
      g.lineTo(7 * k, -6 * k);
      g.strokePath();
      break;
    case 'mail':
      // 封筒
      g.fillRect(-13 * k, -8 * k, 26 * k, 17 * k);
      g.lineStyle(2, 0x3a8ad8, 1);
      g.beginPath();
      g.moveTo(-13 * k, -8 * k);
      g.lineTo(0, 2 * k);
      g.lineTo(13 * k, -8 * k);
      g.strokePath();
      break;
    case 'news':
      // ベル
      g.fillCircle(0, -3 * k, 8 * k);
      g.fillRect(-8 * k, -3 * k, 16 * k, 9 * k);
      g.fillRect(-12 * k, 5 * k, 24 * k, 4 * k);
      g.fillCircle(0, 12 * k, 3 * k);
      break;
    case 'settings':
      // 歯車
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.fillCircle(Math.cos(a) * 10 * k, Math.sin(a) * 10 * k, 3.5 * k);
      }
      g.fillCircle(0, 0, 10 * k);
      g.fillStyle(d.color, 1);
      g.fillCircle(0, 0, 4 * k);
      break;
  }
  return g;
}

/**
 * 画面の上の帯にメニューのアイコンを並べる。今いる画面のアイコンは光らせて、押しても何もしない。
 * 戻り先は今の画面（開いたときのデータごと）。backing：帯の無い画面（タイトル）用の下地。
 */
export function menuDock(scene: Phaser.Scene, opts: { backing?: boolean; depth?: number; returnData?: () => object } = {}): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0).setDepth(opts.depth ?? 90).setName('menu-dock');
  const here = scene.scene.key;
  const items = MENU.filter(d => d.id === 'summon' ? here !== 'Title' && modeOpen(save, '召喚') : d.id !== 'shop' || here !== 'Title');
  const n = items.length;
  const x0 = DOCK.right - (n - 1) * DOCK.step;
  if (opts.backing) {
    const g = scene.add.graphics();
    const x = x0 - DOCK.step / 2 - 4;
    g.fillStyle(0x101834, 0.84).fillRoundedRect(x, -12, n * DOCK.step + 8, 75, 14);
    g.lineStyle(2, GOLD, 0.9).strokeRoundedRect(x, -12, n * DOCK.step + 8, 75, 14);
    c.add(g);
  }
  items.forEach((d, i) => {
    const x = x0 + i * DOCK.step;
    const item = scene.add.container(x, DOCK.y).setName(`dock-${d.id}`);
    const current = d.scene === here;
    if (current) {
      const glow = scene.add.graphics();
      glow.fillGradientStyle(0xf1ac4a, 0xf1ac4a, 0xf1ac4a, 0xf1ac4a, 0.03, 0.03, 0.35, 0.35);
      glow.fillRect(-29, -25, 58, 57);
      glow.fillStyle(0xffeb95).fillRect(-29, 31, 58, 3);
      item.add(glow);
    }
    const key = menuIconKey(d.id);
    const icon = scene.textures.exists(key) ? scene.add.image(0, -1, key).setDisplaySize(DOCK.size + 8, DOCK.size + 8) : placeholderIcon(scene, d, DOCK.size);
    item.add(icon);
    const label = textJP(scene, 0, DOCK.size / 2 + 5, d.label, 14, current ? COLORS.yellow : COLORS.text).setOrigin(0.5).setStroke('#140a1c', 4);
    if (label.width > DOCK.step - 2) label.setScale((DOCK.step - 2) / label.width);
    item.add(label);
    const b = badgeOf(d.id);
    if (b !== 0) {
      const bx = DOCK.size / 2 - 2;
      const by = -DOCK.size / 2 + 8;
      const bg = scene.add.graphics();
      const width = b > 9 ? 28 : 21;
      bg.fillStyle(0x4c142a).fillRoundedRect(bx - width / 2 - 1, by - 11, width + 2, 23, 10);
      bg.fillStyle(0xc42a3e).fillRoundedRect(bx - width / 2, by - 10, width, 20, 10);
      bg.lineStyle(1.5, 0xffdfa2).strokeRoundedRect(bx - width / 2, by - 10, width, 20, 10);
      item.add([bg, textJP(scene, bx, by, b < 0 ? '!' : String(Math.min(b, 99)), 14, 0xffffff).setOrigin(0.5)]);
    }
    const hit = scene.add.zone(0, 4, DOCK.step - 4, 58).setInteractive({ useHandCursor: true });
    item.add(hit);
    hit.on('pointerdown', () => scene.tweens.add({ targets: icon, scale: icon.scale * 0.88, duration: 60, yoyo: true }));
    hit.on('pointerup', () => {
      if (current) return;
      audio.resume();
      audio.select();
      // 戻り先：今の画面（開いたときのデータごと）
      const back = { scene: here, data: opts.returnData?.() ?? scene.sys.settings.data as object | undefined };
      scene.scene.start(d.scene, { back });
    });
    c.add(item);
  });
  return c;
}
