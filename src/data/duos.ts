import type { TankId } from './tanks';
import type { WeaponId } from './weapons';

// 固有連携（DECISIONS 562）。2人の並び順は不問。指定の技を使った本人から相棒に届く。
// value は手番の短縮量、または最大HP・攻撃力に対する百分率。実機確認まで仮。
export interface Duo {
  title: string;
  from: TankId;
  skill: WeaponId;
  to: TankId;
  effect: 'shield' | 'heal' | 'attack' | 'haste';
  value: number;
  /** 最初の連携が成功するまで使えるもう1つの技（DECISIONS 565） */
  opener?: WeaponId;
  reinforce?: boolean;
}

function duo(title: string, from: TankId, skill: WeaponId, to: TankId, effect: Duo['effect'], value: number, opener?: WeaponId, reinforce?: boolean): Duo {
  return { title, from, skill, to, effect, value, opener, reinforce };
}

export const DUOS: readonly Duo[] = [
  duo('鉄壁の門', 'baldo', 'bulwark', 'dragonblood', 'shield', 9),
  duo('双盾', 'guardian', 'oath_shield', 'baldo', 'heal', 10),
  duo('救護陣', 'baldo', 'knock_strike', 'medic', 'shield', 8),
  duo('門の誓い', 'flag_captain', 'sun_banner', 'baldo', 'haste', 50, 'flag_throw'),
  duo('竜の守り', 'dragonblood', 'bulwark', 'guardian', 'shield', 10),
  duo('竜の祈り', 'twilight_priest', 'life_drain', 'dragonblood', 'heal', 7),
  duo('竜狩の盾', 'drax_hunter', 'terrain', 'dragonblood', 'haste', 45, 'normal'),
  duo('飛び盾', 'porter', 'ally_throw', 'guardian', 'shield', 12, 'normal', true),
  duo('十字砲火', 'iron_gunner', 'bullet_pierce', 'quick_gunner', 'haste', 30),
  duo('照準共有', 'phantom_mirage', 'duel_shot', 'iron_gunner', 'attack', 16),
  duo('装甲兵', 'clock_tinker', 'tin_soldier', 'iron_gunner', 'shield', 7),
  duo('早撃ち', 'quick_gunner', 'triple_shot', 'phantom_mirage', 'attack', 15),
  duo('勝負師', 'gambler', 'dice_shot', 'quick_gunner', 'attack', 10, 'bouncer'),
  duo('必中祈願', 'twilight_priest', 'rally', 'phantom_mirage', 'shield', 9),
  duo('追い風', 'flag_captain', 'flag_throw', 'storm', 'haste', 30),
  duo('雷の旗', 'storm_dragoon', 'thunder_spear', 'flag_captain', 'shield', 9),
  duo('森の追手', 'elf_archer', 'vine_wall', 'shadow_hunter', 'attack', 16),
  duo('蔓の銛', 'drax_hunter', 'normal', 'elf_archer', 'haste', 30),
  duo('運命の灯', 'gambler', 'bouncer', 'twilight_priest', 'haste', 45),
  duo('星花火', 'firework_maker', 'firework', 'star_princess', 'attack', 10),
  duo('猫人形', 'anemone', 'puppet_turret', 'cat_blades', 'shield', 7),
  duo('鋼の牙', 'vulcan_titan', 'mod_scatter', 'cat_blades', 'attack', 14),
  duo('狩猟改造', 'vulcan_titan', 'mod_homing', 'drax_hunter', 'attack', 15, 'mod_scatter'),
  duo('煙火玉', 'phantom', 'snare', 'vulcan_titan', 'shield', 9),
  duo('魔導機関', 'olga', 'thunder', 'clock_tinker', 'haste', 45, 'rally'),
  duo('人形教室', 'anemone', 'puppet_guard', 'olga', 'heal', 10, 'puppet_turret'),
  duo('魔法剣', 'guardian', 'leap', 'olga', 'haste', 30),
  duo('森の歌', 'harmonia', 'sleep_pollen', 'elf_archer', 'shield', 8, 'normal'),
  duo('幸運の糸', 'marionetta', 'puppet_knight', 'gambler', 'attack', 11, 'puppet_thread'),
  duo('桜吹雪', 'sakura_miko', 'sakura_field', 'storm', 'attack', 15, 'normal'),
  duo('風切り', 'storm', 'split', 'phantom', 'haste', 40),
  duo('救いの光', 'medic', 'repair', 'seraph_knight', 'shield', 9, 'holy'),
  duo('氷の包帯', 'frost_witch', 'frost_bolt', 'medic', 'haste', 35, 'frozen_ground'),
  duo('夜の花', 'shadow_hunter', 'root_arrow', 'sakura_miko', 'haste', 40),
  duo('隠密行', 'shino', 'smoke_step', 'shadow_hunter', 'attack', 16, 'smoke_flash'),
  duo('雷と刃', 'crimson_sword', 'flame_wave', 'storm_dragoon', 'attack', 14, 'crimson_slash'),
  duo('雷人形', 'storm_dragoon', 'storm_cloud', 'anemone', 'haste', 45, 'normal'),
  duo('星の歌', 'star_princess', 'star_gate', 'harmonia', 'haste', 40, 'airstrike'),
  duo('星の加護', 'seraph_knight', 'wing_rescue', 'star_princess', 'shield', 10),
  duo('花火玉', 'powder_alchemist', 'powder_keg', 'firework_maker', 'attack', 15),
  duo('夜空一閃', 'firework_maker', 'starmine', 'shino', 'haste', 45),
  duo('熱々弁当', 'porter', 'rally', 'life_mage', 'shield', 10, 'normal'),
  duo('磁力投げ', 'magnet_tinker', 'magnet_shot', 'porter', 'haste', 35, 'big_magnet'),
  duo('猫の歌', 'cat_blades', 'swap_blade', 'harmonia', 'shield', 8, 'stab'),
  duo('星の導き', 'vulcan', 'meteor', 'marionetta', 'haste', 45),
  duo('魔力供給', 'vulcan', 'thunder', 'clock_tinker', 'shield', 9, 'meteor'),
  duo('閃光剣', 'shino', 'iai', 'vulcan', 'attack', 9, 'smoke_flash'),
  duo('影祓い', 'sakura_miko', 'purge_return', 'abyss_knight', 'heal', 8),
  duo('爆炎斬', 'crimson_sword', 'crimson_slash', 'powder_alchemist', 'haste', 45),
  duo('冥炎弾', 'zakar', 'meteor', 'powder_alchemist', 'attack', 14, 'airstrike'),
  duo('磁氷', 'magnet_tinker', 'big_magnet', 'frost_witch', 'attack', 15),
  duo('毒の磁場', 'smoke_alchemist', 'miasma_cloud', 'magnet_tinker', 'haste', 45),
  duo('毒の刃', 'phantom', 'stab', 'smoke_alchemist', 'attack', 10),
  duo('紅の花', 'flower_fairy', 'bloom', 'crimson_sword', 'heal', 9),
  duo('命の糸', 'life_mage', 'life_flame', 'marionetta', 'shield', 10),
  duo('冥府の花', 'zakar', 'normal', 'flower_fairy', 'haste', 30),
  duo('天罰', 'seraph_knight', 'sanctuary', 'zakar', 'attack', 15),
  duo('氷の鎖', 'abyss_knight', 'soul_chain', 'frost_witch', 'haste', 45, 'abyss_call'),
  duo('影の花園', 'flower_fairy', 'sleep_pollen', 'abyss_knight', 'shield', 8),
  duo('毒針', 'clock_tinker', 'tune_up', 'smoke_alchemist', 'attack', 16, 'tin_soldier'),
  duo('灯火の盾', 'dragonblood', 'wrath_burst', 'life_mage', 'haste', 45, 'dragon_leap'),
];

export function duoFor(a: TankId, b: TankId): Duo | undefined {
  return DUOS.find(d => (d.from === a && d.to === b) || (d.from === b && d.to === a));
}
