import type { ShotFx } from '../data/heroShots';

/** tools/summon/render-battle.cjs と同じ順。各12コマ、最後の尾だけ繰り返し4コマ。 */
export const ASTRAL = { gate: 0, wave: 12, blast: 24, star: 36, wings: 48, comet: 60 } as const;
export type AstralBurst = Exclude<keyof typeof ASTRAL, 'comet'>;

/** 回復の光・炎・結晶をわざの特性から選ぶ。通常の矢や銃撃は衝撃波だけ。 */
export function impactArt(effect: string, hero?: ShotFx): AstralBurst | null {
  switch (effect) {
    case 'holy': case 'regen': case 'sakura': case 'gold': return 'wings';
    case 'cannon': case 'meteor': case 'keg': case 'burn': return 'blast';
    case 'frost': case 'lightning': case 'chain': case 'moon': case 'shadow_bind': case 'poison': return 'star';
  }
  if (hero === 'holy') return 'wings';
  if (hero === 'flame') return 'blast';
  if (effect === 'magic' || hero === 'ice' || hero === 'stardust' || hero === 'thunder') return 'star';
  return null;
}

/** 衝撃波は地形の穴より外まで届く。範囲攻撃・連鎖でも画面全体を隠さない。 */
export function waveWidth(radius: number, child: boolean) {
  return child ? Math.max(30, Math.min(78, radius * 3)) : Math.max(88, Math.min(238, radius * 4.2));
}
