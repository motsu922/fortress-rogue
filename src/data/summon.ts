import type { Rarity } from './tanks';

/** 動画は抽選済みの札にだけ依存する。単発・10連・召喚券で共通。 */
export const SUMMON_FILMS = {
  R:   { src: 'summon/astral_r.mp4', name: '星降りの泉', color: 0x6abfff, tone: 0 },
  SR:  { src: 'summon/astral_sr.mp4', name: '双星の共鳴', color: 0xdb82ff, tone: 1 },
  SSR: { src: 'summon/astral_ssr.mp4', name: '天界の翼', color: 0xffdb73, tone: 2 },
} as const;

export function summonTier(results: readonly { rarity: Rarity }[]): Rarity {
  if (results.some(r => r.rarity === 'SSR')) return 'SSR';
  return results.some(r => r.rarity === 'SR') ? 'SR' : 'R';
}
