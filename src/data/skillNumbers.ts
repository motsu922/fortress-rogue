import { TEAM_PLAY } from './synergies';

/** 英雄の技・使い魔・上乗せの基本の数値。説明の画面と見下ろしの戦闘が使う（元は横視点の `core/battle.ts`。DECISIONS 752） */

/** からくりの使い魔：スキルLv 1段ごとの伸び（攻撃・HP）と、置ける数（覚醒すると2体） */
export const TURRET = { allyShot: .5, lvDamage: 0.18, lvHp: 0.23, max: 1, maxAwakened: 2 };
/** 逆鱗解放の倍率 */
export const WRATH_BURST_MULT = 1.5;
/** 星門（DECISIONS 380）：続く手番 */
export const GATE = { turns: 3 };
/** 月夜の威力の倍率（仲間の弾すべて・連鎖が乗った弾） */
export const NIGHT = { all: 1.15, linked: 1.4 };
/** 上乗せの割合がスキルLv 1段ごとに伸びる割合（DECISIONS 355） */
export const BONUS_STEP = 0.18;
/** スキルLvで伸びる上乗せ：1 + (base - 1) × (1 + BONUS_STEP × (Lv - 1)) × 赤星の倍率 */
export function lvBonus(base: number, lv: number, starMult = 1): number {
  return 1 + (base - 1) * (1 + BONUS_STEP * (lv - 1)) * starMult;
}
/** 仲間投げ：投げた仲間の次の1回の攻撃（スキルLvで伸びる） */
export const THROW_BUFF = 1.1;
/** からくり整備：使い魔の攻撃の上乗せ（スキルLvで伸びる） */
export const TUNE_BOOST = TEAM_PLAY.tuneBoost;
