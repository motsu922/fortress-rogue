/**
 * 効果音の音源（public/audio/sfx/{id}.mp3。元の生成音は art/source/audio/sfx）。
 * ElevenLabs の Sound Effects で docs/ART_PROMPTS_SFX.md のプロンプトから作り、
 * 頭の無音を切って音量をそろえたもの（DECISIONS 209）。読み込めない音は今までの合成音で鳴らす。
 */
import type { ShotFx } from './heroShots';
import type { TankId } from './tanks';

export const COMMON_SFX_IDS = [
  'bow', 'magic_cast', 'gun', 'cannon', 'throw', 'holy_cast', 'spear_throw', 'slash',
  'explode_s', 'explode_l', 'hit', 'slash_hit', 'bounce', 'split', 'thunder', 'fire', 'ice', 'poison', 'wall',
  'heal', 'buff', 'link', 'ultimate', 'airstrike', 'revive', 'turret',
  'step', 'jump', 'land', 'fall', 'defeat', 'charge',
  'click', 'select', 'cancel', 'turn_mine', 'turn_enemy', 'reward', 'levelup',
  'chest', 'reveal_r', 'reveal_sr', 'reveal_ssr', 'drop',
  // SSR の大技の演出（DECISIONS 578）
  'ssr_dark', 'ssr_light', 'bloom', 'firework_launch', 'firework_burst', 'shino_flash',
  // 英雄ごとの投げる物の音と、着弾に重ねる音（DECISIONS 579）
  'shot_spear', 'shot_fireball', 'shot_blade', 'shot_bottle', 'shot_icicle', 'shot_card', 'shot_shuriken',
  'shot_star', 'shot_note', 'shot_dark', 'shot_thunder', 'shot_gear', 'shot_rock', 'shot_wind',
  'hit_flame', 'hit_ice', 'hit_thunder', 'hit_petal', 'hit_star', 'hit_shadow', 'hit_holy', 'hit_leaf',
  'hit_metal', 'hit_glass', 'hit_note', 'hit_gear', 'hit_rock',
] as const;

/** 先バレは提供されたステレオ音源をそのまま使い、召喚画面で初めて読み込む。 */
export const SFX_IDS = [...COMMON_SFX_IDS, 'summon_alert'] as const;
export type SfxId = (typeof SFX_IDS)[number];

/** 鳴らす大きさ（音源はどれも同じくらいの大きさにそろえてある。何度も鳴る音・画面の音は小さめ） */
export const SFX_VOL: Partial<Record<SfxId, number>> = {
  click: 0.35,
  select: 0.4,
  cancel: 0.4,
  step: 0.3,
  hit: 0.6,
  bounce: 0.5,
  split: 0.5,
  turn_mine: 0.5,
  turn_enemy: 0.5,
  charge: 0.35,
  jump: 0.5,
  land: 0.55,
  summon_alert: 0.45,
  firework_burst: 0.9, // 破裂の一瞬が大きく、平均の大きさは控えめ
};
export const SFX_DEFAULT_VOL = 0.7;

export const sfxUrl = (id: SfxId) => `audio/sfx/sfx_${id}.mp3`;

/** 英雄ごとの投げる物の音（heroShots.ts の thing に合わせる）。無い英雄は職業の音（shotSfx）。 */
const HERO_LAUNCH_SFX: Partial<Record<TankId, SfxId>> = {
  storm_dragoon: 'shot_spear', flag_captain: 'shot_spear', drax_hunter: 'shot_spear',
  vulcan: 'shot_fireball', life_mage: 'shot_fireball',
  crimson_sword: 'shot_blade', abyss_knight: 'shot_blade', guardian: 'shot_blade', seraph_knight: 'shot_blade',
  dragonblood: 'shot_blade', baldo: 'shot_blade',
  powder_alchemist: 'shot_bottle', smoke_alchemist: 'shot_bottle', vulcan_titan: 'shot_bottle',
  frost_witch: 'shot_icicle',
  gambler: 'shot_card', sakura_miko: 'shot_card',
  cat_blades: 'shot_shuriken', phantom: 'shot_shuriken', clock_tinker: 'shot_shuriken',
  star_princess: 'shot_star', firework_maker: 'shot_star', flower_fairy: 'shot_star',
  harmonia: 'shot_note',
  zakar: 'shot_dark', shino: 'shot_dark',
  olga: 'shot_thunder',
  anemone: 'shot_gear', marionetta: 'shot_gear', magnet_tinker: 'shot_gear',
  porter: 'shot_rock',
  storm: 'shot_wind', elf_archer: 'shot_wind',
};

/** 撃った音：英雄の投げる物の音があればそれ、無ければ職業の音 */
export function launchSfx(defId: string, projectile: string | undefined, chassis: string | undefined): SfxId {
  return HERO_LAUNCH_SFX[defId as TankId] ?? (projectile === 'rock' ? 'shot_rock' : shotSfx(projectile, chassis));
}

/** 着弾の爆発音に重ねる音（英雄の演出の種類ごと） */
export const IMPACT_SFX: Record<ShotFx, SfxId> = {
  flame: 'hit_flame', ice: 'hit_ice', thunder: 'hit_thunder', petal: 'hit_petal', stardust: 'hit_star',
  shadow: 'hit_shadow', holy: 'hit_holy', leaf: 'hit_leaf', gunfire: 'hit_metal', poison: 'hit_glass',
  note: 'hit_note', gear: 'hit_gear', rock: 'hit_rock',
};

/** 撃ったときの音：弾の見た目（職業）ごとに分ける */
export function shotSfx(projectile: string | undefined, chassis: string | undefined): SfxId {
  switch (projectile) {
    case 'arrow':
    case 'feather':
      return 'bow';
    case 'bullet':
      return 'gun';
    case 'bomb':
    case 'rock':
      return 'cannon';
    case 'potion':
      return 'throw';
    case 'blade':
    case 'axe':
      return 'spear_throw';
    default:
      return chassis === 'medic' ? 'holy_cast' : 'magic_cast';
  }
}
