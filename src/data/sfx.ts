/**
 * 効果音の音源（public/audio/sfx/{id}.mp3。元の生成音は art/source/audio/sfx）。
 * ElevenLabs の Sound Effects で docs/ART_PROMPTS_SFX.md のプロンプトから作り、
 * 頭の無音を切って音量をそろえたもの（DECISIONS 209）。読み込めない音は今までの合成音で鳴らす。
 */
export const COMMON_SFX_IDS = [
  'bow', 'magic_cast', 'gun', 'cannon', 'throw', 'holy_cast', 'spear_throw', 'slash',
  'explode_s', 'explode_l', 'hit', 'slash_hit', 'bounce', 'split', 'thunder', 'fire', 'ice', 'poison', 'wall',
  'heal', 'buff', 'link', 'ultimate', 'airstrike', 'revive', 'turret',
  'step', 'jump', 'land', 'fall', 'defeat', 'charge',
  'click', 'select', 'cancel', 'turn_mine', 'turn_enemy', 'reward', 'levelup',
  'chest', 'reveal_r', 'reveal_sr', 'reveal_ssr', 'drop',
  // SSR の大技の演出（DECISIONS 578）
  'ssr_dark', 'ssr_light', 'bloom', 'firework_launch', 'firework_burst', 'shino_flash',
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
