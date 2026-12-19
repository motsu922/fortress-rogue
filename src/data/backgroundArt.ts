import type { BackgroundThemeId } from './stages';

/**
 * 生成した絵の背景と地面（docs/ART_PROMPTS_BACKGROUND.md・DECISIONS 197）。届いて変換した物だけ書く。
 * 書いていないテーマは、プログラムで描く今までの背景・地面のまま。
 * - layers：public/backgrounds/{ID}_far.png（遠景・塗りつぶし）と {ID}_mid.png（中景・透明）
 * - ground：public/terrain/{ID}.png（土・岩・木の板・草の帯を横に並べた1枚）。grassTop は草の帯の上の、葉先だけの行数
 */
export interface BackgroundArt {
  layers?: boolean;
  /** 別のテーマの絵を借りる（召喚の空など。DECISIONS 241） */
  from?: BackgroundThemeId;
  /** 借りた絵の色味を変える：色・強さ・重ね方（multiply＝暗く、screen＝明るく、overlay＝色づけ） */
  grade?: { color: string; alpha: number; op: 'multiply' | 'screen' | 'overlay' | 'source-over' };
  /** 空に星をちりばめる（満天の星） */
  stars?: boolean;
  /** 天気（DECISIONS 479）：戦闘の画面の手前に降らせる（雪・雨・火の粉の灰・霧） */
  weather?: 'snow' | 'rain' | 'ash' | 'mist';
  ground?: { grassTop: number };
}

export const BG_ART: Partial<Record<BackgroundThemeId, BackgroundArt>> = {
  dayMeadow: { layers: true, ground: { grassTop: 20 } },
  sunsetCanyon: { layers: true, ground: { grassTop: 18 } },
  twilightHighland: { layers: true, ground: { grassTop: 15 } },
  skyRuins: { layers: true, ground: { grassTop: 10 } },
  monsterLair: { layers: true, ground: { grassTop: 13 } },
  // 召喚の演出の空（DECISIONS 156）：プログラムの古い絵ではなく、生成した絵を借りて色味を変える（DECISIONS 241）
  dayCanyon: { layers: true, from: 'skyRuins' },
  dayPeaks: { layers: true, from: 'dayMeadow', grade: { color: '#bfe0ff', alpha: 0.18, op: 'multiply' } },
  goldenSunset: { layers: true, from: 'sunsetCanyon', grade: { color: '#ffb040', alpha: 0.3, op: 'overlay' } },
  starryNight: { layers: true, from: 'twilightHighland', grade: { color: '#141a48', alpha: 0.55, op: 'multiply' }, stars: true },
  // ── 増やした背景（DECISIONS 479）：今の絵の色変え＋天気。地面の絵も借りる ──
  nightMeadow: { layers: true, from: 'dayMeadow', grade: { color: '#1a2458', alpha: 0.62, op: 'multiply' }, stars: true },
  rainCanyon: { layers: true, from: 'sunsetCanyon', grade: { color: '#4a5a78', alpha: 0.55, op: 'multiply' }, weather: 'rain' },
  snowHighland: { layers: true, from: 'twilightHighland', grade: { color: '#dfe8ff', alpha: 0.38, op: 'screen' }, weather: 'snow' },
  dawnRuins: { layers: true, from: 'skyRuins', grade: { color: '#ff9a7a', alpha: 0.32, op: 'overlay' } },
  mistLair: { layers: true, from: 'monsterLair', grade: { color: '#5a8a70', alpha: 0.35, op: 'multiply' }, weather: 'mist' },
  duskMeadow: { layers: true, from: 'dayMeadow', grade: { color: '#ff8040', alpha: 0.34, op: 'overlay' } },
  // 新しい絵の4種（絵が届いたら layers・ground だけにして from・grade を外す）。届くまでは色変えで代わりに
  snowField: { layers: true, from: 'dayMeadow', grade: { color: '#e8f0ff', alpha: 0.5, op: 'screen' }, weather: 'snow' },
  volcano: { layers: true, from: 'sunsetCanyon', grade: { color: '#5a1408', alpha: 0.5, op: 'multiply' }, weather: 'ash' },
  graveyard: { layers: true, from: 'twilightHighland', grade: { color: '#2a5a48', alpha: 0.45, op: 'multiply' }, weather: 'mist' },
  desertRuins: { layers: true, from: 'sunsetCanyon', grade: { color: '#ffd890', alpha: 0.4, op: 'screen' } },
};

/** 地面の絵：借りた背景なら、借りた先の地面を使う（DECISIONS 479） */
export function groundOf(id: BackgroundThemeId): { src: BackgroundThemeId; grassTop: number } | null {
  const a = BG_ART[id];
  const src = a?.ground ? id : (a?.from ?? id);
  const g = BG_ART[src]?.ground;
  return g ? { src, grassTop: g.grassTop } : null;
}

/** 地面のタイルの一辺（ゲームのドット） */
export const GROUND_TILE = 64;

export const bgLayerUrl = (id: BackgroundThemeId, layer: 'far' | 'mid') => `backgrounds/${id}_${layer}.png`;
export const groundUrl = (id: BackgroundThemeId) => `terrain/${id}.png`;
