/**
 * 装備品の絵（public/sprites/gear/gear_{ID}.png）とレアリティの枠（frame_r/sr/ssr.png）。
 * 画像が無い時はコードで描いたドット絵（pilotTextureKey）を同じ大きさで出す。
 */
import Phaser from 'phaser';
import { PILOT_LIST } from '../data/pilots';
import type { GearKey } from '../data/gear';
import type { Rarity } from '../data/tanks';
import { pilotTextureKey } from '../rendering/sprites';

/** public/sprites/gear に絵がある装備 */
export const GEAR_ART = new Set([
  'hal', 'mina', 'gou', 'sora', 'kaze', 'rei', 'kagura', 'jin', 'artemis', 'crow', 'elena',
  'w_sword', 'w_dagger', 'w_axe', 'w_bow', 'w_staff', 'a_leather', 'a_plate', 'a_robe', 'a_dragon',
]);
/**
 * 効果（主効果・オプション・基礎性能）のアイコン。1枚の絵 public/sprites/icons/opt_sheet.png に
 * 64×64 で横8つずつ、この順に並ぶ（公開先のファイル数の上限があるので1枚にまとめた。DECISIONS 309）
 */
export const OPT_SHEET: readonly GearKey[] = [
  'hp', 'atk', 'def', 'spd', 'move', 'guide', 'wind', 'weak', 'crater', 'hookCost', 'hookRange', 'support',
  'boss', 'status', 'lowAtk', 'lowDef', 'chainDmg', 'chainPow', 'blast', 'area', 'dot', 'healRecv', 'killHeal', 'far', 'near',
  'c_guard', 'c_archer', 'c_mage', 'c_alch', 'c_gun', 'c_thief', 'c_cleric',
  // 伝説の装備の固有効果（5段目。DECISIONS 316）
  'u_duration', 'u_cleanse', 'u_killCd', 'u_headCd', 'u_headStreak',
];
const OPT_SHEET_KEY = 'opt_sheet';
/**
 * 装備の画面の記号。1枚の絵 public/sprites/icons/ui_gear_sheet.png に 64×64 で横5つずつ、この順（DECISIONS 310）
 */
export const UI_GEAR_SHEET_KEY = 'ui_gear_sheet';
export const UI_GEAR = { lock: 0, unlock: 1, filter: 2, sort: 3, up: 4, down: 5, enhance: 6, sell: 7, look: 8, level: 9 } as const;
/** 記号を size×size で置く。絵が無ければ null */
export function uiGearIcon(scene: Phaser.Scene, x: number, y: number, k: keyof typeof UI_GEAR, size: number): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(UI_GEAR_SHEET_KEY)) return null;
  return scene.add.image(x, y, UI_GEAR_SHEET_KEY, UI_GEAR[k]).setDisplaySize(size, size);
}
export const gearTexKey = (id: string) => `gear_${id}`;
/** 伝説の装備の絵：1枚の絵 public/sprites/gear/legend_sheet.png に 256×256 で横に、この順（DECISIONS 316）。枠は frame_legend */
export const LEGEND_SHEET: readonly string[] = ['l_scythe', 'l_musket', 'l_holy', 'l_monocle', 'l_mask'];
const LEGEND_SHEET_KEY = 'legend_sheet';
const LEGEND_FRAME_KEY = 'frame_legend';
/** 伝説の装備が落ちたときの光の柱（128×256 の6コマ） */
export const DROP_LEGEND_KEY = 'drop_legend';
export const frameTexKey = (r: Rarity) => `frame_${r.toLowerCase()}`;

/** 起動時に読み込む */
export function loadGearImages(scene: Phaser.Scene) {
  // 絵の無い装備はコードのドット絵（絵が届いたら GEAR_ART に足す。DECISIONS 306・309）
  for (const p of PILOT_LIST) if (GEAR_ART.has(p.id)) scene.load.image(gearTexKey(p.id), `sprites/gear/gear_${p.id}.png`);
  scene.load.spritesheet(UI_GEAR_SHEET_KEY, 'sprites/icons/ui_gear_sheet.png', { frameWidth: 64, frameHeight: 64 });
  scene.load.spritesheet(LEGEND_SHEET_KEY, 'sprites/gear/legend_sheet.png', { frameWidth: 256, frameHeight: 256 });
  scene.load.image(LEGEND_FRAME_KEY, 'sprites/gear/frame_legend.png');
  scene.load.spritesheet(DROP_LEGEND_KEY, 'sprites/fx/drop_legend.png', { frameWidth: 128, frameHeight: 256 });
  scene.load.spritesheet(OPT_SHEET_KEY, 'sprites/icons/opt_sheet.png', { frameWidth: 64, frameHeight: 64 });
  for (const r of ['r', 'sr', 'ssr']) scene.load.image(`frame_${r}`, `sprites/gear/frame_${r}.png`);
}

/**
 * 装備の絵を size×size で置く（中心 x, y）。rarity を渡すとその枠を後ろに重ね、SSR は枠が少し脈打つ。
 * 返り値は入れ物（container に add して使う）。
 */
export function gearIcon(scene: Phaser.Scene, x: number, y: number, id: string, size: number, rarity?: Rarity): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const lf = LEGEND_SHEET.indexOf(id);
  // 伝説の装備は専用の赤橙の枠（DECISIONS 316）
  const fk = rarity && (lf >= 0 && scene.textures.exists(LEGEND_FRAME_KEY) ? LEGEND_FRAME_KEY : frameTexKey(rarity));
  if (fk && scene.textures.exists(fk)) {
    const f = scene.add.image(0, 0, fk).setDisplaySize(size, size);
    c.add(f);
    if (rarity === 'SSR') scene.tweens.add({ targets: f, alpha: 0.75, duration: 700, yoyo: true, repeat: -1 });
  }
  const inner = rarity ? size * 0.72 : size;
  if (lf >= 0 && scene.textures.exists(LEGEND_SHEET_KEY)) {
    c.add(scene.add.image(0, 0, LEGEND_SHEET_KEY, lf).setDisplaySize(inner, inner));
    return c;
  }
  const key = scene.textures.exists(gearTexKey(id)) ? gearTexKey(id) : pilotTextureKey(id);
  c.add(scene.add.image(0, 0, key).setDisplaySize(inner, inner));
  return c;
}

/** 効果のアイコンを size×size で置く（中心 x, y）。絵が無ければ null */
export function optIcon(scene: Phaser.Scene, x: number, y: number, k: GearKey, size: number, dim = false): Phaser.GameObjects.Image | null {
  const f = OPT_SHEET.indexOf(k);
  if (f < 0 || !scene.textures.exists(OPT_SHEET_KEY)) return null;
  const im = scene.add.image(x, y, OPT_SHEET_KEY, f).setDisplaySize(size, size);
  if (dim) im.setAlpha(0.4);
  return im;
}
