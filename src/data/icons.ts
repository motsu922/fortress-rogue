/**
 * ボタンのアイコン（public/sprites/icons/icon_{ID}.png）。届いた物だけ ICON_IDS に書く。
 * 無いわざ・操作は今までどおり文字のボタン。
 */
import type { TankDef } from './tanks';
import type { WeaponId } from './weapons';

export const ICON_IDS = ['jump', 'hook', 'fire', 'end', 'swap', 'normal_archer', 'normal_mage', 'normal_alchemist'] as const;
const HAVE = new Set<string>(ICON_IDS);

export const iconKey = (id: string) => `icon_${id}`;

/** 基本攻撃の絵は職業（もとの職業）で変える */
const NORMAL_BY_BASE: Record<string, string> = {
  storm: 'normal_archer',
  vulcan: 'normal_mage',
  vulcan_titan: 'normal_alchemist',
  medic: 'normal_cleric',
  phantom_mirage: 'normal_gunner',
};

/** わざのアイコンのテクスチャキー（無ければ undefined） */
export function weaponIcon(def: TankDef, wid: WeaponId): string | undefined {
  const id = wid === 'normal' ? NORMAL_BY_BASE[def.base ?? def.id] : wid;
  return id && HAVE.has(id) ? iconKey(id) : undefined;
}
/** 操作ボタンのアイコン（跳ぶ・フック・放つ・待機・交代） */
export function actionIcon(id: 'jump' | 'hook' | 'fire' | 'end' | 'swap'): string | undefined {
  return HAVE.has(id) ? iconKey(id) : undefined;
}
