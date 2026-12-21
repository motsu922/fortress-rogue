import type { MonsterId, TankId } from './tanks';

/** 編成での主な役割。敵選びに使う roleClass や、各英雄の得意技を表す role とは独立。 */
export const HERO_TYPES = ['attack', 'guard', 'support', 'special'] as const;
export type HeroType = (typeof HERO_TYPES)[number];
export const HERO_TYPE_LABEL: Record<HeroType, string> = {
  attack: '攻撃', guard: '守護', support: '支援', special: '特殊',
};

// 新しい英雄は必ず1タイプを指定する。旧セーブに残る英雄、敵専用の人型も含む。
const BY_HERO: Partial<Record<TankId, HeroType>> = {
  // 直接攻撃・連撃・高火力
  storm: 'attack', vulcan: 'attack', phantom_mirage: 'attack', phantom: 'attack',
  crimson_sword: 'attack', shadow_hunter: 'attack', storm_dragoon: 'attack',
  iron_gunner: 'attack', cat_blades: 'attack', quick_gunner: 'attack',
  life_mage: 'attack', firework_maker: 'attack', shino: 'attack', glen: 'attack',
  dusk_mage: 'attack', moon_witch: 'attack', shadow_assassin: 'attack',
  hood_sword: 'attack', moon_huntress: 'attack', magic_marksman: 'attack',
  cannon_princess: 'attack', acrobat: 'attack', apprentice_mage: 'attack',
  storm_blaze: 'attack', storm_zenith: 'attack', vulcan_meteor: 'attack',
  phantom_nocturne: 'attack', striker: 'attack', abyss_summoner: 'attack',

  // 前線の維持・かばう・防壁
  guardian: 'guard', dragonblood: 'guard', seraph_knight: 'guard',
  elf_archer: 'guard', drax_hunter: 'guard', baldo: 'guard', setsuna: 'guard',
  shadow_guard: 'guard', drax: 'guard',

  // 回復・強化・弱体化・味方の行動補助
  vulcan_titan: 'support', medic: 'support', frost_witch: 'support',
  smoke_alchemist: 'support', sakura_miko: 'support', twilight_priest: 'support',
  harmonia: 'support', flag_captain: 'support', porter: 'support',
  clock_tinker: 'support', olga: 'support', time_alchemist: 'support',
  gold_alchemist: 'support', saint: 'support',

  // 召喚・設置・空間操作・固有の条件で真価を発揮する技
  abyss_knight: 'special', star_princess: 'special', anemone: 'special',
  flower_fairy: 'special', powder_alchemist: 'special', marionetta: 'special',
  magnet_tinker: 'special', gambler: 'special', zakar: 'special',
  commander: 'special', rookie_guard: 'special',
} satisfies Record<Exclude<TankId, MonsterId>, HeroType>;

export function heroTypeOf(id: TankId): HeroType | undefined {
  return BY_HERO[id];
}
