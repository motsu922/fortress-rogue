/**
 * BGM（音源ファイル。public/audio/bgm_{id}.mp3。元の音源は art/source/audio）。戦闘はステージごと、タイトルなどは3曲を順番に。
 * ステージの雰囲気ごとに曲を割り当てる。読み込めない・BGMを切っているときは今までの合成BGM。
 *
 * MP3 は先頭に少し無音が足されるので、ループの位置は「元の WAV の長さ（samples）」と
 * 「元の WAV で音が始まる位置（lead）」から合わせる（デコード後に最初に音が出る所を探す）。
 */
export type BgmId = 'grass' | 'forest' | 'sky' | 'lair' | 'desert' | 'castle' | 'arena' | 'adventure' | 'kingdom' | 'heroes' | 'summon' | 'win' | 'lose';

export interface BgmDef {
  id: BgmId;
  name: string;
  /** 元の WAV のサンプル数・サンプリング周波数（ループの長さ） */
  samples: number;
  /** ループの頭（元の WAV のサンプル位置。前奏のある曲は、初めだけ前奏から鳴らしてここへ戻る。既定 0） */
  start?: number;
  /** 1回だけ鳴らす短い曲（勝利・敗北） */
  once?: boolean;
  rate: number;
  /** 元の WAV で、振幅が 300/32768 を超える最初のサンプル（ループの頭合わせ） */
  lead: number;
  /** 音量（音源ごとの大きさの違いをそろえる。既定 1.5） */
  vol?: number;
}

export const BGM: Record<BgmId, BgmDef> = {
  // 第2版（DECISIONS 204）：生成した曲から tools/audio/loop_bgm.py でループを探して切り出したもの。音量はおよそ -17 LUFS にそろえる
  grass: { id: 'grass', name: '昼の草原', start: 3676160, samples: 3332746, rate: 44100, lead: 3, vol: 0.88 },
  desert: { id: 'desert', name: '夕焼けの渓谷', start: 1077248, samples: 6393290, rate: 44100, lead: 8784, vol: 0.95 },
  castle: { id: 'castle', name: '砦の攻防', start: 3249152, samples: 4356138, rate: 44100, lead: 2, vol: 0.95 },
  arena: { id: 'arena', name: 'ボス戦', start: 3057664, samples: 2985050, rate: 44100, lead: 1, vol: 0.9 },
  adventure: { id: 'adventure', name: '冒険の始まり', start: 965632, samples: 5303866, rate: 44100, lead: 17807, vol: 0.91 },
  kingdom: { id: 'kingdom', name: '失われた王国', start: 3422208, samples: 4011130, rate: 44100, lead: 15, vol: 0.84 },
  heroes: { id: 'heroes', name: '英雄たち', start: 651264, samples: 4769946, rate: 44100, lead: 7000, vol: 0.91 },
  summon: { id: 'summon', name: '召喚', start: 1588224, samples: 3384442, rate: 44100, lead: 126, vol: 0.78 },
  win: { id: 'win', name: '勝利', samples: 308700, rate: 44100, lead: 1, vol: 1.3, once: true },
  lose: { id: 'lose', name: '敗北', samples: 286650, rate: 44100, lead: 0, vol: 1.6, once: true },
  // 第3版（DECISIONS 222）：黄昏の高原・浮遊島の遺跡・魔物の巣
  forest: { id: 'forest', name: '黄昏の高原', start: 3353600, samples: 2838330, rate: 44100, lead: 10, vol: 0.86 },
  sky: { id: 'sky', name: '浮遊島の遺跡', start: 703488, samples: 6166810, rate: 44100, lead: 8785, vol: 0.81 },
  lair: { id: 'lair', name: '魔物の巣', start: 568320, samples: 3041690, rate: 44100, lead: 5, vol: 0.86 },
};

/** タイトル・地図・結果の曲（戦闘から戻るたびに次の曲へ。鳴っている間は画面が替わっても続ける） */
export const TITLE_BGM: BgmId[] = ['adventure', 'kingdom', 'heroes'];

/** ステージ → 曲 */
const BY_STAGE: Record<string, BgmId> = {
  meadow: 'grass',
  hills: 'grass',
  riverside: 'grass',
  highland: 'forest',
  canyon: 'desert',
  bridge: 'desert',
  sky: 'sky',
  fortress: 'castle',
  terraces: 'castle',
  lair: 'lair',
};

/** その戦闘の曲（ボス戦は闘技場） */
export function bgmForStage(stageId: string, boss = false): BgmId {
  if (boss) return 'arena';
  return BY_STAGE[stageId] ?? 'grass';
}

export const bgmUrl = (id: BgmId) => `audio/bgm_${id}.mp3`;
