/**
 * ボタンのアイコン（public/sprites/icons/icon_{ID}.png）。届いた物だけ ICON_IDS に書く。
 * 無いわざ・操作は今までどおり文字のボタン。
 */
import type { TankDef } from './tanks';
import type { WeaponId } from './weapons';

export const ICON_IDS = ['jump', 'hook', 'fire', 'end', 'swap', 'normal_archer', 'normal_mage', 'normal_alchemist', 'normal_gunner', 'normal_spear', 'normal_blade', 'double', 'split', 'rail', 'howitzer', 'meteor', 'airstrike', 'quake', 'terrain', 'piercer', 'bullet', 'bullet_pierce', 'island', 'rally', 'repair', 'holy', 'poison', 'snare', 'bulwark', 'guard', 'leap', 'stab', 'normal_cleric', 'thunder', 'ambush',
  // 固有スキル（docs/ART_PROMPTS_SKILL_ICONS.md）
  'dragon_leap', 'seraph_leap', 'root_arrow', 'thunder_spear', 'frost_bolt', 'moon_thunder', 'decoy', 'crimson_dash',
  'sakura_bless', 'sleep_pollen', 'moon_triple', 'powder_keg', 'time_sand', 'gold_flask', 'triple_shot', 'ricochet',
  'cannon', 'revive', 'dice_shot', 'ally_throw'] as const;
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


/** 専用の絵がまだ無いわざは、近い絵を借りる */
const ICON_ALIAS: Partial<Record<string, string>> = {
  bouncer: 'ricochet', flash_bomb: 'holy', hex_bullet: 'poison',
  // 新しい仕組みのわざ（DECISIONS 134。専用の絵は docs/ART_PROMPTS_SKILL_ICONS.md の4・5枚目）
  wind_arrow: 'rail', flame_wave: 'crimson_dash', dark_vortex: 'moon_thunder', swap_blade: 'decoy', shadow_step: 'root_arrow',
  counter_stance: 'guard', gold_shield: 'gold_flask', fire_field: 'howitzer', sakura_field: 'sakura_bless', blizzard: 'frost_bolt', life_drain: 'poison',
};

/** わざのアイコンのテクスチャキー（無ければ undefined） */
export function weaponIcon(def: TankDef, wid: WeaponId): string | undefined {
  // 基本攻撃：名前に「槍」なら投げ槍、刃物なら投げナイフ、それ以外はもとの職業の絵
  const label = def.weaponNames?.[wid] ?? '';
  const normal = /槍/.test(label) ? 'normal_spear' : /剣|刃|手裏剣|クナイ|短剣/.test(label) ? 'normal_blade' : NORMAL_BY_BASE[def.base ?? def.id];
  const id = wid === 'normal' ? normal : HAVE.has(wid) ? wid : ICON_ALIAS[wid];
  return id && HAVE.has(id) ? iconKey(id) : undefined;
}
/** 操作ボタンのアイコン（跳ぶ・フック・放つ・待機・交代） */
export function actionIcon(id: 'jump' | 'hook' | 'fire' | 'end' | 'swap'): string | undefined {
  return HAVE.has(id) ? iconKey(id) : undefined;
}
