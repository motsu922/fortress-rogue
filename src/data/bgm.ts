/**
 * BGM（音源ファイル。public/audio/bgm_{id}.mp3。元の音源は art/source/audio）。戦闘はステージごと、タイトルなどは3曲を順番に。
 * ステージの雰囲気ごとに曲を割り当てる。読み込めない・BGMを切っているときは今までの合成BGM。
 *
 * MP3 は先頭に少し無音が足されるので、ループの位置は「元の WAV の長さ（samples）」と
 * 「元の WAV で音が始まる位置（lead）」から合わせる（デコード後に最初に音が出る所を探す）。
 */
export type BgmId = 'grass' | 'forest' | 'desert' | 'castle' | 'arena' | 'adventure' | 'kingdom' | 'heroes';

export interface BgmDef {
  id: BgmId;
  name: string;
  /** 元の WAV のサンプル数・サンプリング周波数（ループの長さ） */
  samples: number;
  rate: number;
  /** 元の WAV で、振幅が 300/32768 を超える最初のサンプル（ループの頭合わせ） */
  lead: number;
  /** 音量（音源ごとの大きさの違いをそろえる。既定 1.5） */
  vol?: number;
}

export const BGM: Record<BgmId, BgmDef> = {
  grass: { id: 'grass', name: '草原', samples: 1094897, rate: 22050, lead: 5 },
  forest: { id: 'forest', name: '森', samples: 1221231, rate: 22050, lead: 5 },
  desert: { id: 'desert', name: '荒野', samples: 1058400, rate: 22050, lead: 7 },
  castle: { id: 'castle', name: '城', samples: 1154618, rate: 22050, lead: 5 },
  arena: { id: 'arena', name: '闘技場', samples: 992250, rate: 22050, lead: 5 },
  // タイトル用（元は MP3。samples・lead は ffmpeg でデコードした長さ・位置。戦闘の曲より大きく録られているので音量を下げる）
  adventure: { id: 'adventure', name: '冒険の始まり', samples: 846720, rate: 44100, lead: 26, vol: 0.8 },
  kingdom: { id: 'kingdom', name: '失われた王国', samples: 1085538, rate: 44100, lead: 38, vol: 0.85 },
  heroes: { id: 'heroes', name: '英雄たち', samples: 756000, rate: 44100, lead: 43, vol: 0.8 },
};

/** タイトル・地図・結果の曲（戦闘から戻るたびに次の曲へ。鳴っている間は画面が替わっても続ける） */
export const TITLE_BGM: BgmId[] = ['adventure', 'kingdom', 'heroes'];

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
