/**
 * 戦闘ごとの背景（DECISIONS 479）：同じ戦場でも、章や遠征の深さで背景を変える（夜・雨・雪・朝焼け・霧・夕暮れ、
 * 新しい絵の雪原・火山・墓地・砂漠の遺跡）。戦場の形は変わらない。対戦・日替わり・週替わりは元の背景のまま。
 */
import type { BackgroundThemeId, BaseThemeId } from './stages';

/** ストーリーの章ごとの付け替え（元の背景 → 使う背景）。書いていない背景は元のまま */
const STORY_THEME: Record<number, Partial<Record<BaseThemeId, BackgroundThemeId>>> = {
  2: { twilightHighland: 'graveyard', sunsetCanyon: 'rainCanyon', monsterLair: 'mistLair' },
  3: { skyRuins: 'dawnRuins' },
  4: { dayMeadow: 'nightMeadow', sunsetCanyon: 'rainCanyon' },
  5: { sunsetCanyon: 'desertRuins', dayMeadow: 'desertRuins' },
  6: { twilightHighland: 'snowHighland', dayMeadow: 'snowField' },
  7: { dayMeadow: 'duskMeadow', skyRuins: 'dawnRuins' },
  8: { dayMeadow: 'graveyard', sunsetCanyon: 'graveyard', twilightHighland: 'graveyard', monsterLair: 'mistLair' },
  9: { sunsetCanyon: 'volcano', twilightHighland: 'graveyard' },
  10: { dayMeadow: 'nightMeadow', sunsetCanyon: 'volcano', monsterLair: 'volcano' },
  11: { sunsetCanyon: 'rainCanyon', twilightHighland: 'snowHighland' },
  12: { sunsetCanyon: 'graveyard', dayMeadow: 'snowField' },
};

/** 遠征：深いほど変わった背景が出る */
const EXPEDITION_POOL: { depth: number; pool: BackgroundThemeId[] }[] = [
  { depth: 7, pool: ['volcano', 'graveyard', 'mistLair', 'snowField'] },
  { depth: 5, pool: ['snowField', 'snowHighland', 'desertRuins', 'nightMeadow'] },
  { depth: 3, pool: ['duskMeadow', 'rainCanyon', 'dawnRuins'] },
];
const ALL: BackgroundThemeId[] = ['nightMeadow', 'rainCanyon', 'snowHighland', 'dawnRuins', 'mistLair', 'duskMeadow', 'snowField', 'volcano', 'graveyard', 'desertRuins'];

// 通常の掛け算では大きなシードで下位ビットが丸められ、自由戦闘がほぼ常に元の背景になっていた。
const pick = (seed: number, n: number) => (Math.imul(seed, 2654435761) >>> 0) % n;

export function battleTheme(base: BackgroundThemeId, ctx: { storyId?: string; expeditionDepth?: number; free?: boolean; seed: number }): BackgroundThemeId {
  if (ctx.storyId) {
    const ch = Number(ctx.storyId.split('-')[0]);
    return STORY_THEME[ch]?.[base as BaseThemeId] ?? base;
  }
  if (ctx.expeditionDepth !== undefined) {
    const band = EXPEDITION_POOL.find((b) => ctx.expeditionDepth! >= b.depth);
    if (!band || pick(ctx.seed, 10) < 4) return base;
    return band.pool[pick(ctx.seed >>> 3, band.pool.length)];
  }
  if (ctx.free) return pick(ctx.seed, 2) === 0 ? base : ALL[pick(ctx.seed >>> 5, ALL.length)];
  return base;
}
