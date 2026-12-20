import type { Rarity } from './tanks';

/** 札をめくってからだけ使う色。 */
export const SUMMON_COLORS = { R: 0x6abfff, SR: 0xdb82ff, SSR: 0xffdb73 } as const;

export const RITUAL_MS = 4600;
export const ALERT_START = 1050;
export const ALERT_END = 3450;
/** SSRが2個以上のとき、祭壇が開く前に1回だけ長く振動する。 */
export const SUMMON_VIBRATION_MS = 900;
/** SSRを含む召喚1回あたりの先バレ確率。複数当選でも抽選は1回。 */
const SSR_ALERT_RATE = 0.75;
/** SSR2個以上の全召喚に占める虹の割合。赤と虹を合わせて上の75%。 */
const MULTI_SSR_RAINBOW_RATE = 0.5;

export interface RitualPlan {
  tint: 'azure' | 'violet' | 'amber';
  alertColor: 'red' | 'rainbow' | null;
  alertAt: number | null;
  vibrateAt: number | null;
}

/** 抽選済みの札は読み取るだけ。音と光の抽選はガチャの乱数列から独立させる。 */
export function planRitual(results: readonly { rarity: Rarity }[], visualRandom: () => number): RitualPlan {
  const count = results.filter(r => r.rarity === 'SSR').length;
  const sr = results.some(r => r.rarity === 'SR');
  // どの色でも逆転できる。色の割合は仮。赤はSSR確定、虹はSSR2個以上確定。
  const roll = visualRandom();
  const tint = roll < (count ? 0.67 : sr ? 0.18 : 0.04) ? 'amber'
    : roll < (count ? 0.93 : sr ? 0.8 : 0.25) ? 'violet' : 'azure';
  // 同じ乱数で判定し、先バレ75%にさらに50%を掛けない。
  const cue = count > 0 ? visualRandom() : 1;
  const alertColor = cue >= SSR_ALERT_RATE ? null
    : count >= 2 && cue < MULTI_SSR_RAINBOW_RATE ? 'rainbow' : 'red';
  const alertAt = alertColor === null ? null
    : ALERT_START + Math.floor(visualRandom() * (ALERT_END - ALERT_START));
  return { tint, alertColor, alertAt, vibrateAt: count >= 2 ? (alertAt ?? 3070) : null };
}
