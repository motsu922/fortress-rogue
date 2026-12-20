import type { Rarity } from './tanks';

/** 札をめくってからだけ使う色。 */
export const SUMMON_COLORS = { R: 0x6abfff, SR: 0xdb82ff, SSR: 0xffdb73 } as const;

export const RITUAL_MS = 4600;
export const ALERT_START = 1050;
export const ALERT_END = 3450;

export interface RitualPlan {
  tint: 'azure' | 'violet' | 'amber';
  alertAt: number | null;
  vibrateAt: number | null;
}

/** 抽選済みの札は読み取るだけ。音と光の抽選はガチャの乱数列から独立させる。 */
export function planRitual(results: readonly { rarity: Rarity }[], visualRandom: () => number): RitualPlan {
  const count = results.filter(r => r.rarity === 'SSR').length;
  const sr = results.some(r => r.rarity === 'SR');
  // どの色でも逆転できる。赤いイルミネーションだけがSSR確定。頻度は仮。
  const roll = visualRandom();
  const tint = roll < (count ? 0.67 : sr ? 0.18 : 0.04) ? 'amber'
    : roll < (count ? 0.93 : sr ? 0.8 : 0.25) ? 'violet' : 'azure';
  const alertAt = count && visualRandom() < 0.5
    ? ALERT_START + Math.floor(visualRandom() * (ALERT_END - ALERT_START)) : null;
  return { tint, alertAt, vibrateAt: count >= 2 ? (alertAt ?? 3070) : null };
}
