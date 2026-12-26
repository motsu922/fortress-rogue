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
  /** 全員の最大HPの倍率（決着の長さは data/duel.ts の hit で決める） */
  hpMult: 1,
  /** 全員の与えるダメージの倍率 */
  dmgMult: 1,
  /** 頭に当てても一撃必殺にしない（横視点の戦闘用。片付けと一緒に消す） */
  noExecute: true,
  /** 守りの編成と戦ったときの、報酬の難しさ */
  defenseAi: 'hard' as const,
  /** キャラごとの手直し（対戦のシミュで強すぎ・弱すぎたもの） */
  tune: {
    // 見下ろしの対戦で測り直した（DECISIONS 751。tools/balance/duel.sh）。Lv20・★3どうしのランダムな3対3で全員の勝率が5割に近づく値に、
    // レアリティの差（SSR ×1.05、R ×0.96）を掛けたもの。攻撃とHPに同じだけ配る
    guardian: { dmg: 0.75, hp: 0.75 }, // アルト（R）
    storm: { dmg: 1.55, hp: 1.55 }, // ミント（R）
    vulcan: { dmg: 1.47, hp: 1.47 }, // ルミナ（R）
    vulcan_titan: { dmg: 1.78, hp: 1.78 }, // テオ（SR）
    phantom_mirage: { dmg: 0.5, hp: 0.5 }, // ロッテ（SR）
    phantom: { dmg: 1.24, hp: 1.24 }, // レン（R）
    medic: { dmg: 1.15, hp: 1.15 }, // ノエル（R）
    crimson_sword: { dmg: 0.62, hp: 0.62 }, // カイエン（SR）
    dragonblood: { dmg: 0.44, hp: 0.44 }, // ガルド（SR）
    abyss_knight: { dmg: 0.8, hp: 0.8 }, // ヴァルゼス（SSR）
    seraph_knight: { dmg: 0.63, hp: 0.63 }, // セラフィナ（SSR）
    elf_archer: { dmg: 1.38, hp: 1.38 }, // リーフェ（SR）
    shadow_hunter: { dmg: 1.1, hp: 1.1 }, // ノクト（SR）
    storm_dragoon: { dmg: 1.26, hp: 1.26 }, // ジーク（SSR）
    frost_witch: { dmg: 1.18, hp: 1.18 }, // フリージア（SR）
    star_princess: { dmg: 1.13, hp: 1.13 }, // アストレア（SSR）
    smoke_alchemist: { dmg: 1.35, hp: 1.35 }, // ミアズマ（SR）
    anemone: { dmg: 0.49, hp: 0.49 }, // アネモネ（SR）
    iron_gunner: { dmg: 1.07, hp: 1.07 }, // グレイヴ（SR）
    cat_blades: { dmg: 1.25, hp: 1.25 }, // ミャオ（SR）
    sakura_miko: { dmg: 1.16, hp: 1.16 }, // サクヤ（SR）
    twilight_priest: { dmg: 0.85, hp: 0.85 }, // エルド（SR）
    flower_fairy: { dmg: 0.48, hp: 0.48 }, // フローラ（SSR）
    powder_alchemist: { dmg: 1.29, hp: 1.29 }, // ボルカ（SR）
    quick_gunner: { dmg: 1.28, hp: 1.28 }, // リリィ（SR）
    harmonia: { dmg: 1.03, hp: 1.03 }, // ハルモニア（SSR）
    marionetta: { dmg: 0.9, hp: 0.9 }, // マリオネッタ（SSR）
    life_mage: { dmg: 1.32, hp: 1.32 }, // イグニス（SSR）
    firework_maker: { dmg: 1.23, hp: 1.23 }, // ヒバナ（SSR）
    flag_captain: { dmg: 0.71, hp: 0.71 }, // レオナ（SSR）
    gambler: { dmg: 1.11, hp: 1.11 }, // ラッキ（R）
    porter: { dmg: 1.18, hp: 1.18 }, // ゴンザ（R）
    zakar: { dmg: 1.24, hp: 1.24 }, // ザカール（SSR）
    drax_hunter: { dmg: 1.2, hp: 1.2 }, // ドラクス（SR）
    baldo: { dmg: 1.21, hp: 1.21 }, // バルド（SR）
    olga: { dmg: 1.23, hp: 1.23 }, // オルガ（SSR）
    shino: { dmg: 0.76, hp: 0.76 }, // シノ（SSR）
    glen: { dmg: 0.7, hp: 0.7 }, // グレン（SSR）
    setsuna: { dmg: 0.99, hp: 0.99 }, // セツナ（SSR）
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
