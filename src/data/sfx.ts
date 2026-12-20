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
  glen: 'shot_fireball', setsuna: 'shot_icicle',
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

/** 原音の下に重ねる短い低音。開始Hz、着地Hz、秒、強さ、余韻の音程Hz（任意）。
 * 打撃は急降下、回復・報酬は上行。繰り返す足音や操作音は短く抑える。 */
export type BassCue = readonly [from: number, to: number, sec: number, level: number, tail?: number];
export const SFX_BASS: Record<SfxId, BassCue> = {
  bow: [184, 92, .17, .091], magic_cast: [98, 147, .26, .081], gun: [192, 78, .12, .105],
  cannon: [138, 57, .29, .112], throw: [166, 104, .13, .066], holy_cast: [110, 165, .32, .078],
  spear_throw: [165, 82, .21, .092], slash: [185, 123, .13, .076], slash_hit: [135, 65, .25, .157],
  explode_s: [148, 73, .22, .116], explode_l: [132, 55, .43, .155], hit: [167, 88, .16, .101],
  bounce: [131, 196, .12, .062], split: [185, 110, .13, .066], thunder: [156, 62, .36, .143],
  fire: [147, 73, .34, .126], ice: [147, 98, .25, .109, 196], poison: [110, 73, .29, .086],
  wall: [145, 82, .23, .102], heal: [110, 110, .27, .077, 165], buff: [131, 131, .23, .078, 196],
  link: [98, 98, .21, .086, 147], ultimate: [110, 110, .33, .106, 165],
  airstrike: [165, 65, .46, .108], revive: [98, 98, .36, .104, 196], turret: [165, 82, .17, .095],
  step: [137, 93, .079, .043], jump: [98, 165, .13, .065], land: [133, 68, .19, .113],
  fall: [165, 55, .44, .089], defeat: [110, 73, .46, .116, 55], charge: [82, 123, .31, .067],
  click: [203, 116, .078, .063], select: [196, 147, .125, .066], cancel: [147, 98, .105, .056],
  turn_mine: [131, 131, .18, .068, 196], turn_enemy: [124, 82, .22, .074],
  reward: [110, 110, .25, .089, 165], levelup: [131, 131, .35, .096, 196],
  chest: [166, 82, .23, .103], reveal_r: [165, 110, .14, .073], reveal_sr: [98, 98, .25, .098, 147],
  reveal_ssr: [131, 65, .38, .145, 131], drop: [110, 165, .23, .089],
  summon_alert: [196, 98, .184, .108],
  // 専用音も共通音と同じ経路で鳴らす。着弾は爆発に重なるので短く、控えめに。
  ssr_dark: [131, 62, .41, .091], ssr_light: [98, 147, .31, .078, 196],
  bloom: [98, 131, .37, .091, 196], firework_launch: [82, 164, .33, .103],
  firework_burst: [114, 55, .42, .139], shino_flash: [196, 82, .24, .128],
  shot_spear: [165, 82, .21, .092], shot_fireball: [147, 73, .28, .109],
  shot_blade: [185, 110, .16, .078], shot_bottle: [165, 110, .14, .066],
  shot_icicle: [147, 196, .2, .078], shot_card: [185, 123, .11, .065],
  shot_shuriken: [196, 98, .12, .08], shot_star: [98, 147, .22, .075],
  shot_note: [110, 110, .22, .073, 165], shot_dark: [131, 65, .3, .098],
  shot_thunder: [156, 78, .24, .109], shot_gear: [165, 82, .19, .093],
  shot_rock: [137, 68, .24, .105], shot_wind: [174, 116, .17, .071],
  hit_flame: [147, 73, .19, .073], hit_ice: [196, 147, .14, .059],
  hit_thunder: [156, 78, .19, .083], hit_petal: [131, 165, .17, .053],
  hit_star: [147, 196, .18, .062], hit_shadow: [124, 62, .22, .074],
  hit_holy: [110, 165, .21, .064], hit_leaf: [164, 110, .14, .055],
  hit_metal: [185, 92, .14, .065], hit_glass: [196, 131, .14, .058],
  hit_note: [147, 147, .2, .062], hit_gear: [165, 82, .14, .074],
  hit_rock: [137, 68, .18, .076],
};
