/** 物理・戦闘の基本定数。未確定値はここで一元管理し、後から調整できるようにする。 */
export const FIXED_DT = 1 / 120; // 固定タイムステップ（秒）
export const GRAVITY = 300; // px/s^2（下向き正）
export const WIND_ACCEL_PER_UNIT = 4; // 風速1あたりの横加速度 px/s^2（質量1・風影響1の弾）
export const WIND_MAX = 10;
export const WIND_MAX_CHANGE = 4; // 1行動あたりの風の最大変化量
export const TANK_FALL_GRAVITY = 420;
export const TANK_FALL_MAX_SPEED = 360;
export const OUT_OF_STAGE_MARGIN = 24; // ワールド下端からこの距離を超えたら落下撃破
export const PROJECTILE_SIDE_MARGIN = 260; // 左右にこの距離を超えた弾は消滅
export const PROJECTILE_MAX_TIME = 14; // 秒
export const SELF_HIT_ARM_TIME = 0.12; // 発射直後に自機へ当たらない猶予（秒）
export const COLLISION_SUBSTEP = 0.75; // 連続衝突判定の最大サンプリング間隔(px)
/** 下向きは斜め下（-45°）まで撃てる */
export const ANGLE_MIN = -45;
export const ANGLE_MAX = 90;
export const POWER_MIN = 5;
export const POWER_MAX = 100;
export const SNAP_DOWN_PX = 5; // 移動時に吸着する下り段差
export const SLOPE_PROBE_PX = 6; // 登坂判定の水平サンプル距離
export const JUMP_VY = 175; // ジャンプの初速（上向き） px/s
export const JUMP_VX = 62; // ジャンプの水平速度 px/s
export const JUMP_COST_PX = 30; // ジャンプ1回で消費する移動力(px)
export const STEP_UP_PX = 2; // 傾斜に関係なく乗り越えられる小さな段差（ドットのギザギザ対策）

/**
 * 距離ボーナス（DECISIONS 215）：撃った位置から当たった所までの距離が NEAR 以下なら ×1、
 * FAR 以上で ×MAX（1.5）。間はまっすぐ上がる。遠くから当てるほど強い。
 */
/**
 * 真っ直ぐな弾（銃など）の届く距離（DECISIONS 503）：弾道はまっすぐのまま、強さで届く距離が決まる。
 * 強さ POWER_MIN で MIN、強さが上がるほど長く、強さ 100 なら今まで通りどこまでも届く。届かなかった弾はその場で消える。数値は仮。
 */
export const STRAIGHT_RANGE = { MIN: 150, MAX: 1250 };

export const RANGE_BONUS = { NEAR: 180, FAR: 780, MAX: 1.5 };
export function rangeBonusFor(dist: number): number {
  const k = Math.max(0, Math.min(1, (dist - RANGE_BONUS.NEAR) / (RANGE_BONUS.FAR - RANGE_BONUS.NEAR)));
  return Math.round((1 + (RANGE_BONUS.MAX - 1) * k) * 100) / 100;
}

/** 防御力（DECISIONS 386）：受けるダメージ ×DEF_K÷(DEF_K+防御力)。防御力 500 で半分 */
export const DEF_K = 500;
export function defenseMult(defense: number): number {
  return DEF_K / (DEF_K + Math.max(-DEF_K / 2, defense));
}
/** 被ダメージ倍率 → 同じ硬さの防御力（魔物など、倍率で決めてあるものを防御力で表す） */
export function defenseFromMult(mult: number): number {
  return Math.round(DEF_K / Math.max(0.05, mult) - DEF_K);
}
