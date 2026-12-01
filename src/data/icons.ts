/**
 * ボタンのアイコン（public/sprites/icons/icon_{ID}.png）。届いた物だけ ICON_IDS に書く。
 * 無いわざ・操作は今までどおり文字のボタン。
 */
import type { TankDef } from './tanks';
import type { WeaponId } from './weapons';

export const ICON_IDS = ['jump', 'hook', 'fire', 'end', 'swap', 'normal_archer', 'normal_mage', 'normal_alchemist', 'normal_gunner', 'normal_spear', 'normal_blade', 'double', 'split', 'rail', 'howitzer', 'meteor', 'airstrike', 'quake', 'terrain', 'piercer', 'bullet', 'bullet_pierce', 'island', 'rally', 'repair', 'holy', 'poison', 'snare', 'bulwark', 'guard', 'leap', 'stab', 'normal_cleric', 'thunder', 'ambush'] as const;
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

/** キャラ固有のわざは、近い絵のアイコンを使う（専用のアイコンが届くまで） */
const UNIQUE_ICON: Partial<Record<WeaponId, string>> = {
  dragon_leap: 'quake', seraph_leap: 'leap', crimson_dash: 'leap', root_arrow: 'snare', thunder_spear: 'thunder',
  frost_bolt: 'snare', moon_thunder: 'thunder', decoy: 'ambush', sakura_bless: 'repair', sleep_pollen: 'poison',
  moon_triple: 'split', powder_keg: 'terrain', time_sand: 'rally', gold_flask: 'snare', triple_shot: 'bullet', ricochet: 'bullet_pierce', cannon: 'howitzer', revive: 'holy',
};

/** わざのアイコンのテクスチャキー（無ければ undefined） */
export function weaponIcon(def: TankDef, wid: WeaponId): string | undefined {
  // 基本攻撃：名前に「槍」なら投げ槍、刃物なら投げナイフ、それ以外はもとの職業の絵
  const label = def.weaponNames?.[wid] ?? '';
  const normal = /槍/.test(label) ? 'normal_spear' : /剣|刃|手裏剣|クナイ|短剣/.test(label) ? 'normal_blade' : NORMAL_BY_BASE[def.base ?? def.id];
  const id = wid === 'normal' ? normal : (UNIQUE_ICON[wid] ?? wid);
  return id && HAVE.has(id) ? iconKey(id) : undefined;
}
/** 操作ボタンのアイコン（跳ぶ・フック・放つ・待機・交代） */
export function actionIcon(id: 'jump' | 'hook' | 'fire' | 'end' | 'swap'): string | undefined {
  return HAVE.has(id) ? iconKey(id) : undefined;
}
