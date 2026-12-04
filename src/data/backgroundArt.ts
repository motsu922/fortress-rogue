import type { BackgroundThemeId } from './stages';

/**
 * 生成した絵の背景と地面（docs/ART_PROMPTS_BACKGROUND.md・DECISIONS 197）。届いて変換した物だけ書く。
 * 書いていないテーマは、プログラムで描く今までの背景・地面のまま。
 * - layers：public/backgrounds/{ID}_far.png（遠景・塗りつぶし）と {ID}_mid.png（中景・透明）
 * - ground：public/terrain/{ID}.png（土・岩・木の板・草の帯を横に並べた1枚）。grassTop は草の帯の上の、葉先だけの行数
 */
export interface BackgroundArt {
  layers?: boolean;
  ground?: { grassTop: number };
}

export const BG_ART: Partial<Record<BackgroundThemeId, BackgroundArt>> = {
  dayMeadow: { layers: true, ground: { grassTop: 20 } },
  sunsetCanyon: { layers: true, ground: { grassTop: 18 } },
  twilightHighland: { layers: true, ground: { grassTop: 15 } },
  skyRuins: { layers: true, ground: { grassTop: 10 } },
  monsterLair: { layers: true, ground: { grassTop: 13 } },
};

/** 地面のタイルの一辺（ゲームのドット） */
export const GROUND_TILE = 64;

export const bgLayerUrl = (id: BackgroundThemeId, layer: 'far' | 'mid') => `backgrounds/${id}_${layer}.png`;
export const groundUrl = (id: BackgroundThemeId) => `terrain/${id}.png`;
