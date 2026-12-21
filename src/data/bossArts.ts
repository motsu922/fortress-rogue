import type { TankId } from './tanks';

export type BossFilm = 'cleave' | 'venom' | 'amethyst' | 'shatter' | 'quake' | 'eclipse';
type Art = { owner: TankId; name: string; film: BossFilm; base: number; size: number };
export const BOSS_ARTS: Record<string, Art> = {
  '1-6': { owner: 'orc_chief', name: '断崖の大薙ぎ', film: 'cleave', base: 165, size: 190 },
  '2-6': { owner: 'hydra', name: '三頭の毒雨', film: 'venom', base: 185, size: 72 },
  '3-6': { owner: 'dragon', name: '紫晶の咆哮', film: 'amethyst', base: 225, size: 740 },
  '4-6': { owner: 'golem', name: '星環破砕', film: 'shatter', base: 235, size: 185 },
  '5-6': { owner: 'cyclops', name: '大地隆起', film: 'quake', base: 245, size: 230 },
  '6-6': { owner: 'dragon', name: '影竜の吐息', film: 'amethyst', base: 260, size: 820 },
  '7-6': { owner: 'hydra', name: '冥府の毒沼', film: 'venom', base: 260, size: 95 },
  '8-6': { owner: 'abyss_summoner', name: '冥界の光柱', film: 'eclipse', base: 260, size: 56 },
  '9-6': { owner: 'abyss_summoner', name: '魂の断罪', film: 'eclipse', base: 285, size: 70 },
  '10-6': { owner: 'dragonblood_giant', name: '竜血地裂斬', film: 'quake', base: 300, size: 290 },
  '11-6': { owner: 'dragonblood_hydra', name: '血毒の大渦', film: 'venom', base: 310, size: 108 },
  '12-6': { owner: 'dragon', name: '終焉の逆鱗', film: 'amethyst', base: 340, size: 920 },
};

export function bossArt(stage: string, id: TankId) {
  const art = BOSS_ARTS[stage];
  return art?.owner === id ? art : undefined;
}
