import type { TankId } from './tanks';

/**
 * キャラの立ち絵（DECISIONS 613・739・740）。public/portraits/<id>.webp は 480×640・透過。
 * 新しいキャラは絵が届いたらここに足す。無いキャラはドット絵のまま。
 */
export const PORTRAITS: readonly TankId[] = [
  // 騎士
  'guardian', 'rookie_guard', 'crimson_sword', 'dragonblood', 'shadow_guard', 'drax', 'drax_hunter', 'baldo', 'abyss_knight', 'seraph_knight', 'flag_captain', 'setsuna',
  // 弓使い
  'storm', 'elf_archer', 'shadow_hunter', 'storm_dragoon', 'moon_huntress',
  // 魔法使い
  'vulcan', 'apprentice_mage', 'dusk_mage', 'frost_witch', 'moon_witch', 'star_princess', 'abyss_summoner', 'zakar', 'olga', 'life_mage', 'firework_maker', 'glen',
  // 錬金術師
  'porter', 'vulcan_titan', 'smoke_alchemist', 'powder_alchemist', 'time_alchemist', 'gold_alchemist', 'anemone', 'clock_tinker', 'marionetta', 'magnet_tinker',
  // 銃士
  'gambler', 'phantom_mirage', 'iron_gunner', 'quick_gunner', 'magic_marksman', 'cannon_princess',
  // 盗賊
  'phantom', 'cat_blades', 'acrobat', 'shadow_assassin', 'hood_sword', 'shino',
  // 聖職者
  'medic', 'sakura_miko', 'twilight_priest', 'flower_fairy', 'saint', 'harmonia',
];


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

/**
 * 会話で指定する立ち絵。敵や別の姿も、召喚・編成の対象を変えずに表示できる。
 * public/portraits/story_<id>.webp（480×640・透過）。
 */
export const STORY_FACES = [
  'baldo', 'olga', 'zakar', 'drax',
  'goblin_bomber', 'goblin_shaman', 'orc_warrior', 'harpy', 'orc_chief',
  'dark_elf_sniper', 'necromancer', 'hydra', 'dragon', 'shadow_dragon',
  'golem', 'cyclops', 'dragonblood_shaman',
] as const;
export type StoryFace = (typeof STORY_FACES)[number];
export function storyFaceUrl(id: StoryFace): string {
  return `portraits/story_${id}.webp`;
}
export function storyFaceKey(id: StoryFace): string {
  return `portrait_story_${id}`;
}

/**
 * 会話の場面で立ち絵をそろえる（DECISIONS 430）。台紙の中の絵の大きさ・位置は絵ごとにばらばらなので、
 * 絵のある範囲（box：台紙のドット）から、拡大率と置く位置を決める。
 * - 立っている絵は、絵の高さを TALK_FIG_H にそろえる（頭の高さがそろう）。横に広い絵は幅 TALK_FIG_W までに抑える。
 * - 目の高さがわかればそこを、未指定なら上端をそろえる。低い絵でも足は TALK_FLOOR より上には浮かせない。
 * - 横は絵の重さの中心を、置く位置（x）に合わせる。右に立つ人は左右反転するので中心も反転。
 */
export const TALK_TOP = 130;
export const TALK_FIG_H = 560;
export const TALK_FIG_W = 500;
export const TALK_FLOOR = 540;
export function talkFit(box: { top: number; bottom: number; left: number; right: number; cx: number }, flip: boolean, eyeY?: number): { scale: number; originX: number; originY: number; footY: number } {
  const h = Math.max(1, box.bottom - box.top);
  const w = Math.max(1, box.right - box.left);
  const scale = Math.min(TALK_FIG_H / h, TALK_FIG_W / w);
  // 帽子・旗・髪を含む上端では目の位置がずれる。せりふ枠に足が届く範囲で視線をそろえる。
  const footY = eyeY === undefined
    ? Math.max(TALK_TOP + h * scale, TALK_FLOOR)
    : Math.min(720, Math.max(TALK_FLOOR, 80 + h * scale, 264 + (box.bottom - eyeY) * scale));
  // 左右の画面端から250pxの位置に立つ。外向きに伸ばした武器や袖も画面内に残す。
  const ox = Math.min(box.cx, box.left + TALK_FIG_W / 2 / scale) / PORTRAIT_W;
  return { scale, originX: flip ? 1 - ox : ox, originY: box.bottom / PORTRAIT_H, footY };
}
