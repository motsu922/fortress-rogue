import raw from './json/hit.json';

export interface HitTable {
  blastMax: number;
  nearMiss: number;
  direct: number;
  weakPoint: number;
  nearMissRange: number;
  weakPointPadding: number;
  /** 弱点の下側だけの余白（無ければ weakPointPadding と同じ）。上と左右だけ広げたい時に使う */
  weakPadBelow?: number;
  /**
   * 頭の判定の奥行き（DECISIONS 508）：直撃の点（体の箱の縁）から、弾の進む向きにこの長さまで先を見て、頭を通るなら頭に当たったとする。
   * 頭は体の箱の内側にあるので、縁の点だけで見ると上や横から顔に当てても頭にならなかった
   */
  headReach?: number;
}

export const DEFAULT_HIT: HitTable = {
  blastMax: raw.blastMax,
  nearMiss: raw.nearMiss,
  direct: raw.direct,
  weakPoint: raw.weakPoint,
  nearMissRange: raw.nearMissRange,
  weakPointPadding: raw.weakPointPadding,
  headReach: raw.headReach,
};
