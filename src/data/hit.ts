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
}

export const DEFAULT_HIT: HitTable = {
  blastMax: raw.blastMax,
  nearMiss: raw.nearMiss,
  direct: raw.direct,
  weakPoint: raw.weakPoint,
  nearMissRange: raw.nearMissRange,
  weakPointPadding: raw.weakPointPadding,
};
