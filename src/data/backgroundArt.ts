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
};

/** 地面のタイルの一辺（ゲームのドット） */
export const GROUND_TILE = 64;

export const bgLayerUrl = (id: BackgroundThemeId, layer: 'far' | 'mid') => `backgrounds/${id}_${layer}.png`;
export const groundUrl = (id: BackgroundThemeId) => `terrain/${id}.png`;
