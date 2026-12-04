import type { TankId } from './tanks';

/**
 * キャラの一枚絵（立ち絵・キービジュアル。docs/ART_PROMPTS_SPLASH.md で作ったもの）。
 * public/portraits/<id>.webp（480×640・3:4・背景は透過）。tools/portraits/cut_portraits.py で数体まとめたシートから切り出す。
 * 2026-12-02 に全41体そろった。新しいキャラは絵が届いたらここに足す。無いキャラはドット絵のまま。
 */
export const PORTRAITS: readonly TankId[] = [
  // 騎士
  'guardian', 'rookie_guard', 'crimson_sword', 'dragonblood', 'shadow_guard', 'abyss_knight', 'seraph_knight',
  // 弓使い
  'storm', 'elf_archer', 'shadow_hunter', 'storm_dragoon', 'moon_huntress',
  // 魔法使い
  'vulcan', 'apprentice_mage', 'dusk_mage', 'frost_witch', 'moon_witch', 'star_princess', 'abyss_summoner',
  // 錬金術師
  'porter', 'vulcan_titan', 'smoke_alchemist', 'powder_alchemist', 'time_alchemist', 'gold_alchemist',
  // 銃士
  'gambler', 'phantom_mirage', 'iron_gunner', 'quick_gunner', 'magic_marksman', 'cannon_princess',
  // 盗賊
  'phantom', 'cat_blades', 'acrobat', 'shadow_assassin', 'hood_sword',
  // 聖職者
  'medic', 'sakura_miko', 'twilight_priest', 'flower_fairy', 'saint',
];

/** 絵（一枚絵・ドット絵）がまだ届いていないキャラ。ドット絵は似たキャラの絵を色違いで借りている（public/sprites/manifest.json の standIn。DECISIONS 195） */
export const ART_PENDING: readonly TankId[] = ['anemone', 'harmonia'];

const SET = new Set<TankId>(PORTRAITS);
export const PORTRAIT_W = 480;
export const PORTRAIT_H = 640;

export function hasPortrait(id: TankId): boolean {
  return SET.has(id);
}
export function portraitUrl(id: TankId): string {
  return `portraits/${id}.webp`;
}
export function portraitKey(id: TankId): string {
  return `portrait_${id}`;
}
