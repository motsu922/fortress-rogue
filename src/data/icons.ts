/**
 * ボタンのアイコン（art/icons_cut/icon_{ID}.png を public/sprites/icons/skill_icons.webp にまとめた物）。届いた物だけ ICON_IDS に書く。
 * 無いわざ・操作は今までどおり文字のボタン。
 */
import type { TankDef } from './tanks';
import type { WeaponId } from './weapons';

export const FORM_ICONS = ['glen_fist', 'glen_nest', 'glen_roar', 'setsuna_fang', 'setsuna_garden', 'setsuna_howl'] as const;
export const ICON_IDS = [...FORM_ICONS, 'bloom', 'purge_return', 'frozen_ground', 'miasma_cloud', 'drill_shot', 'abyss_call', 'knock_strike', 'wrath_burst', 'soul_chain', 'wing_rescue', 'crimson_slash', 'puppet_thread', 'star_gate', 'jump', 'hook', 'fire', 'end', 'swap', 'normal_archer', 'normal_mage', 'normal_alchemist', 'normal_gunner', 'normal_spear', 'normal_blade', 'double', 'split', 'rail', 'howitzer', 'meteor', 'airstrike', 'quake', 'terrain', 'piercer', 'bullet', 'bullet_pierce', 'island', 'rally', 'repair', 'holy', 'poison', 'snare', 'bulwark', 'guard', 'leap', 'stab', 'normal_cleric', 'thunder', 'ambush',
  // 固有スキル（docs/ART_PROMPTS_SKILL_ICONS.md）
  'moon_night', 'storm_cloud', 'sanctuary', 'dragon_leap', 'seraph_leap', 'root_arrow', 'thunder_spear', 'frost_bolt', 'moon_thunder', 'decoy', 'crimson_dash',
  'sakura_bless', 'sleep_pollen', 'moon_triple', 'powder_keg', 'time_sand', 'gold_flask', 'triple_shot', 'ricochet',
  'cannon', 'revive', 'dice_shot', 'ally_throw',
  'bouncer', 'flash_bomb', 'hex_bullet', 'wind_arrow', 'flame_wave', 'dark_vortex', 'swap_blade', 'shadow_step',
  'counter_stance', 'gold_shield', 'fire_field', 'sakura_field', 'blizzard', 'life_drain',
  'puppet_turret', 'puppet_volley', 'encore',
  // 蔓の矢（リーフェ。DECISIONS 393）
  'vine_wall', 'vine_bridge',
  // 借りていた絵の作り直し（DECISIONS 482。枠は tools/sprites/reframe_icons.py で今までの枠にそろえた）
  'tin_soldier', 'puppet_knight', 'grand_finale', 'tune_up', 'mod_scatter', 'mod_homing', 'duel_shot', 'oath_shield', 'puppet_guard',
  // 組み合わせの4人のわざ（DECISIONS 480・497）
  'flame_bolt', 'life_flame', 'magnet_shot', 'big_magnet', 'magnet_crush', 'firework', 'starmine', 'flag_throw', 'banner_call', 'sun_banner',
  // 再燃（イグニス。DECISIONS 506）
  'rekindle', 'iai', 'smoke_step', 'smoke_flash', 'night_fireworks',
  // ストーリーの専用キャラのわざ（DECISIONS 479・497。わざの元は共通のわざなので HERO_ICON で付け替える）
  'zakar_gate', 'zakar_dragons', 'drax_net', 'drax_wall', 'baldo_repulse', 'baldo_gate_shield', 'olga_thunder', 'olga_teaching'] as const;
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
const ICON_ALIAS: Partial<Record<string, string>> = {};

/** 共通のわざを作り変えて使うキャラ（ストーリーの専用キャラ。DECISIONS 479）の専用の絵（DECISIONS 497） */
const HERO_ICON: Partial<Record<string, Partial<Record<string, string>>>> = {
  glen: { normal: 'glen_fist', fire_field: 'glen_nest', flame_wave: 'glen_roar' },
  setsuna: { normal: 'setsuna_fang', frozen_ground: 'setsuna_garden', blizzard: 'setsuna_howl' },
  zakar: { meteor: 'zakar_gate', airstrike: 'zakar_dragons' },
  drax_hunter: { terrain: 'drax_net', bulwark: 'drax_wall' },
  baldo: { knock_strike: 'baldo_repulse', bulwark: 'baldo_gate_shield' },
  elf_archer: { leaf_arrow: 'vine_bridge', vine_bind: 'vine_wall' },
  iron_gunner: { drill_shot: 'bullet_pierce' },
  olga: { thunder: 'olga_thunder', rally: 'olga_teaching' },
};

/** わざのアイコンのテクスチャキー（無ければ undefined） */
export function weaponIcon(def: TankDef, wid: WeaponId): string | undefined {
  // 基本攻撃：名前に「槍」「銛」なら投げ槍、刃物なら投げナイフ、それ以外はもとの職業の絵
  const label = def.weaponNames?.[wid] ?? '';
  const normal = /槍|銛/.test(label) ? 'normal_spear' : /剣|刃|手裏剣|クナイ|短剣/.test(label) ? 'normal_blade' : NORMAL_BY_BASE[def.base ?? def.id];
  const own = HERO_ICON[def.id]?.[wid];
  const id = own && HAVE.has(own) ? own : wid === 'normal' ? normal : HAVE.has(wid) ? wid : ICON_ALIAS[wid];
  return id && HAVE.has(id) ? iconKey(id) : undefined;
}
/** 操作ボタンのアイコン（跳ぶ・フック・放つ・待機・交代） */
export function actionIcon(id: 'jump' | 'hook' | 'fire' | 'end' | 'swap'): string | undefined {
  return HAVE.has(id) ? iconKey(id) : undefined;
}
