import type { TankId } from './tanks';

/**
 * キャラの一枚絵（立ち絵・キービジュアル。docs/ART_PROMPTS_SPLASH.md で作ったもの）。
 * public/portraits/<id>.webp（480×640・3:4・背景は透過）。tools/portraits/cut_portraits.py で数体まとめたシートから切り出す。
 * 2026-12-02 に全41体そろった。新しいキャラは絵が届いたらここに足す。無いキャラはドット絵のまま。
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
 * ストーリーにだけ出る人の立ち絵（キャラではないので召喚・編成には出ない。DECISIONS 432）。
 * public/portraits/story_<id>.webp（480×640・透過）。原画は art/source/portraits/story/。
 */
export type StoryFace = 'baldo' | 'olga' | 'zakar' | 'drax';
export const STORY_FACES: readonly StoryFace[] = ['baldo', 'olga', 'zakar', 'drax'];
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
 * - 絵の下（足）は TALK_TOP + 高さ の所。低い絵（しゃがむ・横に広い）でも、せりふの枠の上の端 TALK_FLOOR より上には浮かせない。
 * - 横は絵の重さの中心を、置く位置（x）に合わせる。右に立つ人は左右反転するので中心も反転。
 */
export const TALK_TOP = 130;
export const TALK_FIG_H = 560;
export const TALK_FIG_W = 500;
export const TALK_FLOOR = 540;
export function talkFit(box: { top: number; bottom: number; left: number; right: number; cx: number }, flip: boolean): { scale: number; originX: number; originY: number; footY: number } {
  const h = Math.max(1, box.bottom - box.top);
  const w = Math.max(1, box.right - box.left);
  const scale = Math.min(TALK_FIG_H / h, TALK_FIG_W / w);
  const footY = Math.max(TALK_TOP + h * scale, TALK_FLOOR);
  const ox = box.cx / PORTRAIT_W;
  return { scale, originX: flip ? 1 - ox : ox, originY: box.bottom / PORTRAIT_H, footY };
}
