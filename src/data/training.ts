/** 訓練の仮設定（DECISIONS 559）。時刻と乱数は呼び出し側から受け取る。 */
export const TRAINING = {
  unlock: ['', '1-6', '3-6'],
  toLevel30Ms: 72 * 3600_000,
  intervalMs: 3600_000,
  chance: 0.01,
  optionLevel: 3,
} as const;
