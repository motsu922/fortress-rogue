/**
 * メニュー画面の背景（1枚絵。DECISIONS 276）。public/ui/menu_bg_{ID}.webp（原本は art/source/menu_bg/）。
 * 画面全体を覆う大きさで、いちばん奥に敷く。横長の絵なので、切れる左右の量は focusX（0＝左端を見せる〜1＝右端）で決める。
 * この絵が画面を覆う間、裏の戦闘背景の描画を休む。
 */
import Phaser from 'phaser';
import { LOGICAL_H, LOGICAL_W, services } from './services';

export type MenuBgId = 'guild' | 'camp' | 'dusk' | 'day';
export const MENU_BG_IDS: MenuBgId[] = ['guild', 'camp', 'dusk', 'day'];
export const menuBgKey = (id: MenuBgId) => `menu_bg_${id}`;
export const menuBgUrl = (id: MenuBgId) => `ui/menu_bg_${id}.webp`;

export const DESTINATIONS = 'home-destinations';

export function loadMenuBg(scene: Phaser.Scene, id: MenuBgId) {
  if (!scene.textures.exists(menuBgKey(id))) scene.load.image(menuBgKey(id), menuBgUrl(id));
}

/** 見せたい所（横）：ギルドは暖炉と掲示板、野営地はたき火、夕暮れは浮遊城、昼は橋と城 */
const FOCUS_X: Record<MenuBgId, number> = { guild: 0.3, camp: 0.3, dusk: 0.3, day: 0.4 };

/** 背景を敷く（読み込めていなければ何もしない＝今までのドット絵の背景のまま）。戻り値は絵 */
export function menuBg(scene: Phaser.Scene, id: MenuBgId): Phaser.GameObjects.Image | null {
  const key = menuBgKey(id);
  if (!scene.textures.exists(key)) return null;
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  const img = scene.add.image(LOGICAL_W / 2, LOGICAL_H / 2, key).setDepth(-1000).setName('menu-bg');
  const sw = Math.max(scene.scale.width, LOGICAL_W);
  const sh = Math.max(scene.scale.height, LOGICAL_H);
  const s = Math.max(sw / img.width, sh / img.height);
  img.setScale(s);
  // 左右にはみ出す分を、見せたい側へ寄せる
  const spare = img.width * s - sw;
  img.x += (0.5 - FOCUS_X[id]) * spare;
  pauseCoveredBackdrop(scene);
  return img;
}

export function pauseCoveredBackdrop(scene: Phaser.Scene) {
  const bg = services.bg;
  if (!bg?.pause) return;
  bg.pause();
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => bg.start());
}
