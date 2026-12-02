/**
 * 戦闘のBGM（音源ファイル。public/audio/bgm_{id}.mp3。元の WAV は art/source/audio）。
 * ステージの雰囲気ごとに曲を割り当てる。読み込めない・BGMを切っているときは今までの合成BGM。
 *
 * MP3 は先頭に少し無音が足されるので、ループの位置は「元の WAV の長さ（samples）」と
 * 「元の WAV で音が始まる位置（lead）」から合わせる（デコード後に最初に音が出る所を探す）。
 */
export type BgmId = 'grass' | 'forest' | 'desert' | 'castle' | 'arena';

export interface BgmDef {
  id: BgmId;
  name: string;
  /** 元の WAV のサンプル数・サンプリング周波数（ループの長さ） */
  samples: number;
  rate: number;
  /** 元の WAV で、振幅が 300/32768 を超える最初のサンプル（ループの頭合わせ） */
  lead: number;
}

export const BGM: Record<BgmId, BgmDef> = {
  grass: { id: 'grass', name: '草原', samples: 1094897, rate: 22050, lead: 5 },
  forest: { id: 'forest', name: '森', samples: 1221231, rate: 22050, lead: 5 },
  desert: { id: 'desert', name: '荒野', samples: 1058400, rate: 22050, lead: 7 },
  castle: { id: 'castle', name: '城', samples: 1154618, rate: 22050, lead: 5 },
  arena: { id: 'arena', name: '闘技場', samples: 992250, rate: 22050, lead: 5 },
};

/** ステージ → 曲 */
const BY_STAGE: Record<string, BgmId> = {
  meadow: 'grass',
  hills: 'grass',
  riverside: 'forest',
  highland: 'forest',
  canyon: 'desert',
  bridge: 'desert',
  sky: 'arena',
  fortress: 'castle',
  terraces: 'castle',
  lair: 'arena',
};

/** その戦闘の曲（ボス戦は闘技場） */
export function bgmForStage(stageId: string, boss = false): BgmId {
  if (boss) return 'arena';
  return BY_STAGE[stageId] ?? 'grass';
}

export const bgmUrl = (id: BgmId) => `audio/bgm_${id}.mp3`;
