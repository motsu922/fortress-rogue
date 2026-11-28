import type { Difficulty } from '../core/types';

/**
 * 難易度ごとの敵の手加減：与えるダメージの倍率。
 * 狙いの正確さ（照準の誤差）は ai/ai.ts の AI_PROFILES（aimErrorAngle / aimErrorPower）で決める。
 */
export const ENEMY_DAMAGE: Record<Difficulty, number> = { easy: 0.7, normal: 0.85, hard: 1 };
