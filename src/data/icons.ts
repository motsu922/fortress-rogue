/**
 * ボタンのアイコン（art/icons_cut/icon_{ID}.png を public/sprites/icons/skill_icons.png にまとめた物）。届いた物だけ ICON_IDS に書く。
 * 無いわざ・操作は今までどおり文字のボタン。
 */
import type { TankDef } from './tanks';
import type { WeaponId } from './weapons';

export const ICON_IDS = ['bloom', 'purge_return', 'frozen_ground', 'miasma_cloud', 'drill_shot', 'abyss_call', 'knock_strike', 'wrath_burst', 'soul_chain', 'wing_rescue', 'crimson_slash', 'puppet_thread', 'star_gate', 'jump', 'hook', 'fire', 'end', 'swap', 'normal_archer', 'normal_mage', 'normal_alchemist', 'normal_gunner', 'normal_spear', 'normal_blade', 'double', 'split', 'rail', 'howitzer', 'meteor', 'airstrike', 'quake', 'terrain', 'piercer', 'bullet', 'bullet_pierce', 'island', 'rally', 'repair', 'holy', 'poison', 'snare', 'bulwark', 'guard', 'leap', 'stab', 'normal_cleric', 'thunder', 'ambush',
  // 固有スキル（docs/ART_PROMPTS_SKILL_ICONS.md）
  'moon_night', 'storm_cloud', 'sanctuary', 'dragon_leap', 'seraph_leap', 'root_arrow', 'thunder_spear', 'frost_bolt', 'moon_thunder', 'decoy', 'crimson_dash',
  'sakura_bless', 'sleep_pollen', 'moon_triple', 'powder_keg', 'time_sand', 'gold_flask', 'triple_shot', 'ricochet',
  'cannon', 'revive', 'dice_shot', 'ally_throw',
  'bouncer', 'flash_bomb', 'hex_bullet', 'wind_arrow', 'flame_wave', 'dark_vortex', 'swap_blade', 'shadow_step',
  'counter_stance', 'gold_shield', 'fire_field', 'sakura_field', 'blizzard', 'life_drain',
  'puppet_turret', 'puppet_volley', 'encore',
  // 蔓の矢（リーフェ。DECISIONS 393）
  'vine_wall', 'vine_bridge'] as const;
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


/** 専用の絵がまだ無いわざは、近い絵を借りる（新しいわざを足したらここに書く。絵が届いたら消す。docs/ART_PROMPTS_ANEMONE_HARMONIA.md） */
const ICON_ALIAS: Partial<Record<string, string>> = { tin_soldier: 'puppet_turret', puppet_knight: 'puppet_turret', grand_finale: 'puppet_volley', tune_up: 'repair', mod_scatter: 'split', mod_homing: 'rally', duel_shot: 'rail', oath_shield: 'gold_shield', puppet_guard: 'guard' };

/** わざのアイコンのテクスチャキー（無ければ undefined） */
export function weaponIcon(def: TankDef, wid: WeaponId): string | undefined {
  // 基本攻撃：名前に「槍」「銛」なら投げ槍、刃物なら投げナイフ、それ以外はもとの職業の絵
  const label = def.weaponNames?.[wid] ?? '';
  const normal = /槍|銛/.test(label) ? 'normal_spear' : /剣|刃|手裏剣|クナイ|短剣/.test(label) ? 'normal_blade' : NORMAL_BY_BASE[def.base ?? def.id];
  const id = wid === 'normal' ? normal : HAVE.has(wid) ? wid : ICON_ALIAS[wid];
  return id && HAVE.has(id) ? iconKey(id) : undefined;
}
/** 操作ボタンのアイコン（跳ぶ・フック・放つ・待機・交代） */
export function actionIcon(id: 'jump' | 'hook' | 'fire' | 'end' | 'swap'): string | undefined {
  return HAVE.has(id) ? iconKey(id) : undefined;
}
