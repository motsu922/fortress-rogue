/**
 * 装備品の個体差の表（DECISIONS 308：装備の作り直し）。
 * 1つの装備 ＝ 基礎性能（部位と装備レベルで決まる）＋ 主効果（種類で決まる。数値は個体差）＋ ランダムオプション 1〜3個。
 * レアリティは保存せず、「各効果の値 × 係数」の合計（強さの点数）から決める。数値はすべてこの表で調整できる。
 */
import type { GearSlot, PilotId } from './pilots';
import type { Rarity } from './tanks';

/** 効果の種類（ボーナスの量で持つ。PilotMods への変換は meta/gear.ts） */
export type GearKey =
  | 'hp' | 'atk' | 'def' | 'spd' | 'move' | 'critRate' | 'healthy' | 'weak' | 'critDmg' | 'basicDmg' | 'skillDmg' | 'support'
  // 条件付き・追加の仕組み（DECISIONS 308）
  | 'boss' | 'status' | 'lowAtk' | 'lowDef' | 'chainDmg' | 'chainPow' | 'blast' | 'area' | 'dot' | 'healRecv' | 'killHeal' | 'far' | 'near'
  // 職業のシナジー（その職業の仕組みを持つキャラにだけ効く）
  | 'c_guard' | 'c_archer' | 'c_mage' | 'c_alch' | 'c_gun' | 'c_thief' | 'c_cleric'
  // 伝説の装備の固有効果（その種類だけが持つ。数値は固定。DECISIONS 316）
  | 'u_speed' | 'u_resist' | 'u_killCd' | 'u_headCd' | 'u_crit';

export const GEAR_HEALTHY_HP = 0.8;

/** 効果の表示（量の書き方） */
export const GEAR_KEY: Record<GearKey, { label: string; unit: '%' | 'abs' | 'cs' | 'sec' | 'def'; sign: '+' | '-'; cls?: string; note?: string }> = {
  hp: { label: '最大HP', unit: '%', sign: '+' },
  atk: { label: '攻撃力', unit: '%', sign: '+' },
  def: { label: '防御力', unit: 'def', sign: '+', note: '受けるダメージを減らす（防御力 500 で半分）' },
  spd: { label: '素早さ', unit: '%', sign: '+' },
  move: { label: '移動速度', unit: '%', sign: '+' },
  critRate: { label: '会心率', unit: '%', sign: '+' },
  healthy: { label: 'HP' + GEAR_HEALTHY_HP * 100 + '%以上で威力', unit: '%', sign: '+', note: '自分の残りHPで判定' },
  weak: { label: 'ヘッドショット威力', unit: 'abs', sign: '+', note: '頭に当てたときの倍率に足す' },
  critDmg: { label: '会心ダメージ', unit: '%', sign: '+', note: '会心の倍率に加算' },
  basicDmg: { label: '通常攻撃ダメージ', unit: '%', sign: '+' },
  skillDmg: { label: '技ダメージ', unit: '%', sign: '+', note: '通常攻撃を除く技の直撃ダメージ' },
  support: { label: '回復量', unit: '%', sign: '+' },
  boss: { label: 'ボス特攻', unit: '%', sign: '+', note: 'ボスに与えるダメージ' },
  status: { label: '状態異常特攻', unit: '%', sign: '+', note: '毒や鈍足などの弱体効果がある相手に' },
  lowAtk: { label: '瀕死時の攻撃力', unit: '%', sign: '+', note: '自分のHPが30%以下のとき' },
  lowDef: { label: '瀕死時の被ダメージ軽減', unit: '%', sign: '+', note: '自分のHPが30%以下のとき' },
  chainDmg: { label: 'コンボ時ダメージ', unit: '%', sign: '+', note: 'コンボが乗った攻撃の威力' },
  chainPow: { label: 'コンボ効果の増幅', unit: '%', sign: '+', note: '仲間に乗せるコンボの強さ' },
  blast: { label: '爆発範囲', unit: '%', sign: '+' },
  area: { label: 'スキル範囲', unit: '%', sign: '+', note: '場・引き寄せの広さ' },
  dot: { label: '継続ダメージ', unit: '%', sign: '+', note: '毒・燃焼の1回のダメージ' },
  healRecv: { label: '受ける回復量', unit: '%', sign: '+' },
  killHeal: { label: '撃破時の回復', unit: '%', sign: '+', note: '敵を倒すたびに最大HPの割合で回復' },
  far: { label: '遠距離ダメージ', unit: '%', sign: '+', note: '相手との距離が300を超えるとき' },
  near: { label: '近距離ダメージ', unit: '%', sign: '+', note: '相手との距離が135未満のとき' },
  c_guard: { label: '盾の肩代わり範囲', unit: '%', sign: '+', cls: '騎士' },
  c_archer: { label: 'ヘッドショット時の威力', unit: 'abs', sign: '+', cls: '弓使い', note: '頭の倍率に足す（ボスに効く）' },
  c_mage: { label: '追尾の範囲', unit: '%', sign: '+', cls: '魔法使い' },
  c_alch: { label: '弱点の印の倍率', unit: '%', sign: '+', cls: '錬金術師' },
  c_gun: { label: '素早さ', unit: '%', sign: '+', cls: '銃士' },
  c_thief: { label: '刺突時の回避待ち', unit: 'cs', sign: '-', cls: '盗賊' },
  c_cleric: { label: '回復相手の待ち時間', unit: 'cs', sign: '-', note: '回復時に共有エネルギーも回復', cls: '聖職者' },
  u_speed: { label: '永劫・素早さ', unit: '%', sign: '+' },
  u_resist: { label: '被ダメージ', unit: '%', sign: '-' },
  u_killCd: { label: '撃破時の待ち時間', unit: 'sec', sign: '-', note: '敵を倒すたびに攻撃を早め、共有エネルギーも回復' },
  u_headCd: { label: '頭に命中時の待ち時間', unit: 'sec', sign: '-', note: '頭に当てるたびに攻撃を早め、共有エネルギーも回復' },
  u_crit: { label: '鷹の目・会心率', unit: '%', sign: '+' },
};

/** 伝説の装備の固有効果（主効果の代わり。数値は固定で、レベル・強化で伸びない） */
export const UNIQUE_KEYS = ['u_speed', 'u_resist', 'u_killCd', 'u_headCd', 'u_crit'] as const;
export type UniqueKey = (typeof UNIQUE_KEYS)[number];
export const isUniqueKey = (k: GearKey): k is UniqueKey => (UNIQUE_KEYS as readonly string[]).includes(k);

/**
 * 装備ごとの主効果と、その幅（Lv1・強化前の最低〜最高）。20種すべて別の効果（DECISIONS 312）。
 * 旧戦闘用の5効果は上下限を同じ比率で縮小。q と点数、レア度を保つ（DECISIONS 772）。
 * 幅の最高値は「Lv5・+10 まで育てきると 3部位の合計の上限（GEAR_CAP）の約8割」にそろえてある。
 */
export const GEAR_MAIN: Record<PilotId, { key: GearKey; min: number; max: number }> = {
  hal: { key: 'move', min: 0.12, max: 0.25 },
  mina: { key: 'lowDef', min: 0.06, max: 0.12 },
  gou: { key: 'near', min: 0.06, max: 0.12 },
  sora: { key: 'critRate', min: 0.03125, max: 0.05875 },
  kaze: { key: 'healthy', min: 0.055, max: 0.11 },
  rei: { key: 'weak', min: 0.2, max: 0.38 },
  kagura: { key: 'blast', min: 0.06, max: 0.12 },
  jin: { key: 'basicDmg', min: 0.0275, max: 0.055 },
  artemis: { key: 'boss', min: 0.06, max: 0.12 },
  crow: { key: 'skillDmg', min: 0.04, max: 0.0775 },
  elena: { key: 'support', min: 0.13, max: 0.25 },
  // 武器・防具（DECISIONS 306）
  w_sword: { key: 'atk', min: 0.04, max: 0.09 },
  w_dagger: { key: 'spd', min: 0.05, max: 0.09 },
  w_axe: { key: 'critDmg', min: 0.1, max: 0.19 },
  w_bow: { key: 'far', min: 0.12, max: 0.25 },
  w_staff: { key: 'chainPow', min: 0.08, max: 0.16 },
  a_leather: { key: 'healRecv', min: 0.08, max: 0.16 },
  a_plate: { key: 'def', min: 0.04, max: 0.09 },
  a_robe: { key: 'area', min: 0.06, max: 0.12 },
  a_dragon: { key: 'hp', min: 0.06, max: 0.12 },
  // 伝説の装備（固有効果。数値は固定。DECISIONS 316）
  l_scythe: { key: 'u_killCd', min: 1, max: 1 },
  l_musket: { key: 'u_headCd', min: 1, max: 1 },
  l_holy: { key: 'u_resist', min: 0.1, max: 0.1 },
  l_monocle: { key: 'u_speed', min: 0.07, max: 0.07 },
  l_mask: { key: 'u_crit', min: 0.1, max: 0.1 },
};

/** ランダムオプションの種類（主効果だけの物：会心率・通常攻撃ダメージは入らない） */
export type GearOptKey = Exclude<GearKey, 'critRate' | 'basicDmg' | UniqueKey>;

/**
 * ランダムオプションの表：Lv1・強化前の幅と、部位ごとの出やすさ（武器・防具・装飾品。1＝出やすい、0.5＝出る、0＝出ない）。
 * 数値の幅はレアリティで変わらない（R でも狙った効果が最高値なら役に立つ）。
 * 主効果にもある種類は、主効果の幅のちょうど半分（DECISIONS 332）。主効果に無い種類（状態異常特攻・職業のシナジーなど）は今までどおり。
 */
export const GEAR_OPT: Record<GearOptKey, { min: number; max: number; w: [number, number, number] }> = {
  atk: { min: 0.02, max: 0.045, w: [1, 0, 0.5] },
  hp: { min: 0.03, max: 0.06, w: [0, 1, 0.5] },
  def: { min: 0.02, max: 0.045, w: [0, 1, 0] },
  spd: { min: 0.025, max: 0.045, w: [0.5, 0, 1] },
  weak: { min: 0.1, max: 0.19, w: [1, 0, 0.5] },
  far: { min: 0.06, max: 0.125, w: [1, 0, 0] },
  near: { min: 0.03, max: 0.06, w: [1, 0, 0] },
  boss: { min: 0.03, max: 0.06, w: [1, 0, 0.5] },
  status: { min: 0.05, max: 0.12, w: [1, 0, 0.5] },
  lowAtk: { min: 0.06, max: 0.15, w: [0, 0.5, 1] },
  lowDef: { min: 0.03, max: 0.06, w: [0, 1, 0] },
  chainDmg: { min: 0.05, max: 0.15, w: [1, 0, 0.5] },
  chainPow: { min: 0.04, max: 0.08, w: [0, 0, 1] },
  blast: { min: 0.03, max: 0.06, w: [1, 0, 0] },
  area: { min: 0.03, max: 0.06, w: [0, 0, 1] },
  dot: { min: 0.1, max: 0.25, w: [1, 0, 0.5] },
  support: { min: 0.065, max: 0.125, w: [0, 0, 1] },
  healRecv: { min: 0.04, max: 0.08, w: [0, 1, 0] },
  killHeal: { min: 0.015, max: 0.03, w: [0.5, 0.5, 1] },
  move: { min: 0.06, max: 0.125, w: [0, 1, 0.5] },
  healthy: { min: 0.0275, max: 0.055, w: [0, 0.5, 1] },
  critDmg: { min: 0.05, max: 0.095, w: [1, 0, 0.5] },
  skillDmg: { min: 0.02, max: 0.03875, w: [0, 0.5, 1] },
  // 職業のシナジー：その職業にだけ効く分、汎用の効果より大きめ。どの部位にも出る
  c_guard: { min: 0.2, max: 0.5, w: [0.5, 0.5, 0.5] },
  c_archer: { min: 0.1, max: 0.3, w: [0.5, 0.5, 0.5] },
  c_mage: { min: 0.15, max: 0.4, w: [0.5, 0.5, 0.5] },
  c_alch: { min: 0.08, max: 0.2, w: [0.5, 0.5, 0.5] },
  c_gun: { min: 0.03, max: 0.08, w: [0.5, 0.5, 0.5] },
  c_thief: { min: 15, max: 40, w: [0.5, 0.5, 0.5] },
  c_cleric: { min: 15, max: 40, w: [0.5, 0.5, 0.5] },
};
/** 部位 → 出やすさの列 */
export const GEAR_SLOT_INDEX: Record<GearSlot, 0 | 1 | 2> = { weapon: 0, armor: 1, accessory: 2 };

/** ランダムオプションの数（くじで 最小〜最大。同じ種類は2回出ない・主効果と同じ種類も出ない） */
export const GEAR_OPT_COUNT: [number, number] = [1, 3];

/**
 * 強さの点数の係数（レアリティを決める）。強さ ＝ 主効果の値 × 主効果の係数 ＋ Σ オプションの値 × そのオプションの係数。
 * Lv1・強化前の値で数えるので、レベルや強化でレアリティは変わらない。
 * - 主効果：その種類の最高値で 20 点になる係数（種類ごとに幅が違っても公平に）
 * - オプション：最高値で 10 点 × 価値（職業専用は効く相手が限られるので 0.8）
 */
export const GEAR_MAIN_POINTS = 20;
export const GEAR_OPT_POINTS = 10;
export const GEAR_OPT_WORTH: Partial<Record<GearOptKey, number>> = { c_guard: 0.8, c_archer: 0.8, c_mage: 0.8, c_alch: 0.8, c_gun: 0.8, c_thief: 0.8, c_cleric: 0.8 };
/** 主効果の係数（値1あたりの点） */
export function mainCoef(id: PilotId): number {
  return GEAR_MAIN_POINTS / GEAR_MAIN[id].max;
}
/** オプションの係数（値1あたりの点） */
export function optCoef(k: GearOptKey): number {
  return (GEAR_OPT_POINTS * (GEAR_OPT_WORTH[k] ?? 1)) / GEAR_OPT[k].max;
}
/** レアリティの境目（強さの点数）：この点以上で SR・SSR */
export const GEAR_RARITY_MIN = { SR: 32, SSR: 38 } as const;

/** 装備レベル（1〜5）ごとの数値の倍率：基礎性能・主効果・オプションのすべてに掛ける */
export const GEAR_LV_MULT = [1, 1.15, 1.3, 1.45, 1.6] as const;
export const GEAR_MAX_LV = GEAR_LV_MULT.length;

/** 装備の防御力：内部の値（0.03 など）× これ ＝ 防御力の数値（+15 など）。DECISIONS 386 */
export const GEAR_DEF_POINTS = 500;

/** 部位の基礎性能（Lv1。Lv の倍率と強化の倍率を掛ける）：武器は攻撃力、防具は防御力、装飾品はなし */
export const GEAR_BASE: Record<GearSlot, { key: GearKey; value: number } | null> = {
  weapon: { key: 'atk', value: 0.03 },
  armor: { key: 'def', value: 0.03 },
  accessory: null,
};

/**
 * 3部位の合計の上限（DECISIONS 308・312）。上限のある効果は、主効果を1つ育てきって（Lv5・+10）上限の約8割、
 * 2つ重ねると上限に届く。強化を絶対値で足すようにしたので、上限もおおむね 1.4 倍に上げた（DECISIONS 331）。
 * 会心率は通常の値に加算する。
 */
export const GEAR_CAP = {
  /** 攻撃力の合計 */
  atk: 0.6,
  /** 防御力＋瀕死時の軽減（受けるダメージ −60% まで） */
  def: 0.6,
  /** 条件の上乗せ（ボス・状態異常・瀕死時の攻撃力・連鎖時・近距離）の合計。いくつもの種類で分け合うので大きめ（DECISIONS 333） */
  cond: 1.0,
  hp: 0.6,
  spd: 0.45,
  move: 1.1,
  critRate: 0.25,
  weak: 1.7,
  critDmg: 0.88,
  skillDmg: 0.35,
  support: 1.1,
  far: 1.1,
  chainPow: 0.7,
  healRecv: 0.7,
  killHeal: 0.11,
  blast: 0.55,
  area: 0.55,
  healthy: 0.47,
  basicDmg: 0.24,
} as const;

/** 「瀕死」の境目（HP がこの割合以下） */
export const GEAR_LOW_HP = 0.3;
export const BASE_CRIT_RATE = 0.13;

/** 売った時の金貨（レアリティ × 装備レベルの倍率） */
export const GEAR_SELL: Record<Rarity, number> = { R: 10, SR: 30, SSR: 80 };
