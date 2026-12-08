/**
 * 装備品の絵（public/sprites/gear/gear_{ID}.png）とレアリティの枠（frame_r/sr/ssr.png）。
 * 画像が無い時はコードで描いたドット絵（pilotTextureKey）を同じ大きさで出す。
 */
import Phaser from 'phaser';
import { PILOT_LIST } from '../data/pilots';
import { GEAR_KEY, type GearKey } from '../data/gear';
import type { Rarity } from '../data/tanks';
import { pilotTextureKey } from '../rendering/sprites';

/** public/sprites/gear に絵がある装備 */
export const GEAR_ART = new Set([
  'hal', 'mina', 'gou', 'sora', 'kaze', 'rei', 'kagura', 'jin', 'artemis', 'crow', 'elena',
  'w_sword', 'w_dagger', 'w_axe', 'w_bow', 'w_staff', 'a_leather', 'a_plate', 'a_robe', 'a_dragon',
]);
/** 効果（主効果・オプション・基礎性能）のアイコン public/sprites/icons/opt_{キー}.png（DECISIONS 309） */
export const optTexKey = (k: GearKey) => `opt_${k}`;
export const gearTexKey = (id: string) => `gear_${id}`;
export const frameTexKey = (r: Rarity) => `frame_${r.toLowerCase()}`;

/** 起動時に読み込む */
export function loadGearImages(scene: Phaser.Scene) {
  // 絵の無い装備はコードのドット絵（絵が届いたら GEAR_ART に足す。DECISIONS 306・309）
  for (const p of PILOT_LIST) if (GEAR_ART.has(p.id)) scene.load.image(gearTexKey(p.id), `sprites/gear/gear_${p.id}.png`);
  for (const k of Object.keys(GEAR_KEY) as GearKey[]) scene.load.image(optTexKey(k), `sprites/icons/opt_${k}.png`);
  for (const r of ['r', 'sr', 'ssr']) scene.load.image(`frame_${r}`, `sprites/gear/frame_${r}.png`);
}

/**
 * 装備の絵を size×size で置く（中心 x, y）。rarity を渡すとその枠を後ろに重ね、SSR は枠が少し脈打つ。
 * 返り値は入れ物（container に add して使う）。
 */
export function gearIcon(scene: Phaser.Scene, x: number, y: number, id: string, size: number, rarity?: Rarity): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (rarity && scene.textures.exists(frameTexKey(rarity))) {
    const f = scene.add.image(0, 0, frameTexKey(rarity)).setDisplaySize(size, size);
    c.add(f);
    if (rarity === 'SSR') scene.tweens.add({ targets: f, alpha: 0.75, duration: 700, yoyo: true, repeat: -1 });
  }
  const key = scene.textures.exists(gearTexKey(id)) ? gearTexKey(id) : pilotTextureKey(id);
  const inner = rarity ? size * 0.72 : size;
  c.add(scene.add.image(0, 0, key).setDisplaySize(inner, inner));
  return c;
}

/** 効果のアイコンを size×size で置く（中心 x, y）。絵が無ければ null */
export function optIcon(scene: Phaser.Scene, x: number, y: number, k: GearKey, size: number, dim = false): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(optTexKey(k))) return null;
  const im = scene.add.image(x, y, optTexKey(k)).setDisplaySize(size, size);
  if (dim) im.setAlpha(0.4);
  return im;
}
