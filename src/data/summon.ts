import type { BackgroundThemeId } from './stages';

/**
 * 召喚の演出の空（DECISIONS 156）。抽選は済んでいるので、結果に合わせて空を選ぶ（演出用の乱数を渡す）。
 * - ふつう：明るい昼の3種からランダム
 * - 夕焼け：SSR が期待できる（SSR がいれば 40%、いなくても 12% の「はずれの夕焼け」）
 * - 満天の星：SSR 確定（SSR がいるときの 60%。SSR がいないときは出ない）
 */
export const SUMMON_DAY_SKIES: BackgroundThemeId[] = ['dayMeadow', 'dayCanyon', 'dayPeaks'];
export const SUNSET_WITH_SSR = 0.4;
export const SUNSET_TEASE = 0.12;

export function summonSky(hasSsr: boolean, rand: () => number): BackgroundThemeId {
  const a = rand();
  if (hasSsr) return a < SUNSET_WITH_SSR ? 'goldenSunset' : 'starryNight';
  if (a < SUNSET_TEASE) return 'goldenSunset';
  return SUMMON_DAY_SKIES[Math.floor(rand() * SUMMON_DAY_SKIES.length) % SUMMON_DAY_SKIES.length];
}
