/**
 * 対戦（プレイヤーどうしの3対3・非同期）の釣り合いの表。ストーリーや遠征とは別に、対戦の戦闘だけに効く。DECISIONS 352。
 * 相手のチームは、その人が登録した「守りの編成」をAIが動かす。
 */
import type { TankId } from './tanks';

export interface PvpTune {
  /** 与えるダメージの倍率 */
  dmg?: number;
  /** 最大HPの倍率 */
  hp?: number;
}

export const PVP = {
  /** 全員の最大HPの倍率（対戦は英雄どうしなので、すぐ決着しないように長め） */
  hpMult: 1.3,
  /** 全員の与えるダメージの倍率 */
  dmgMult: 1,
  /** 頭に当てても一撃必殺にしない（育った相手が1発で消えないように） */
  noExecute: true,
  /** 守りのAIの強さ */
  defenseAi: 'hard' as const,
  /** キャラごとの手直し（対戦のシミュで強すぎ・弱すぎたもの） */
  tune: {
    // 対戦のシミュ（育て切り・ランダムな3対3・91戦）で勝率 2割以下／8割以上だったものだけ、控えめに（DECISIONS 352）
    apprentice_mage: { dmg: 1.1, hp: 1.1 },
    gold_alchemist: { dmg: 1.1, hp: 1.1 },
    magic_marksman: { dmg: 1.1, hp: 1.1 },
    vulcan_titan: { dmg: 1.1, hp: 1.1 },
    crimson_sword: { dmg: 0.92 },
    // DECISIONS 699。対戦専用。初動の遅い支援・守護は耐久にも配分する。
    abyss_knight: { dmg: 1.76, hp: 1.26 },
    seraph_knight: { dmg: 1.94, hp: 1.42 },
    storm_dragoon: { dmg: 1.95, hp: 1.34 },
    star_princess: { dmg: 1.45, hp: 1.24 },
    flower_fairy: { dmg: 2.12, hp: 1.64 },
    harmonia: { dmg: 2.10, hp: 1.38 },
    marionetta: { dmg: 1.65, hp: 1.52 },
    life_mage: { dmg: 1.43, hp: 1.21 },
    firework_maker: { dmg: 1.44, hp: 1.30 },
    flag_captain: { dmg: 2.00, hp: 1.38 },
    zakar: { dmg: 1.52, hp: 1.35 },
    olga: { dmg: 2.02, hp: 1.42 },
    shino: { dmg: 1.65, hp: 1.46 },
    glen: { dmg: 2.08, hp: 1.72 },
    setsuna: { dmg: 2.12, hp: 1.38 },
  } as Partial<Record<TankId, PvpTune>>,
  /** 守りの結果：守り切ったら +、破られたら −（そのぶんだけ、相手が攻めたときに反映） */
  defendWin: 5,
  defendLose: -3,
  /** 相手さがし：自分のポイントから下・上にこれだけの幅で探す */
  searchBelow: 200,
  searchAbove: 250,
  /** 同じ相手を1日1回だけ数えるための覚え書きの数 */
  countedKeep: 200,
  /** 守りの記録の保存数（画面に出す数） */
  logKeep: 20,
  /** 初期候補と旧セーブ用の名前 */
  nameA: ['蒼き', '紅の', '黄金の', '白銀の', '漆黒の', '翠の', '月夜の', '朝焼けの', '嵐の', '星降る', '鋼の', '灯火の'],
  nameB: ['旅団', '騎士団', '傭兵団', '魔女団', '狩人', '探検隊', '守り手', '剣士団', '楽団', '流れ星', '狼', '盾'],
};

/** そのキャラの対戦での倍率（全体 × キャラごと） */
export function pvpTune(id: TankId): { dmg: number; hp: number } {
  const t = PVP.tune[id];
  return { dmg: PVP.dmgMult * (t?.dmg ?? 1), hp: PVP.hpMult * (t?.hp ?? 1) };
}
