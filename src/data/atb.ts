import { TURN } from './turns';

/**
 * セミリアルタイム（ATB・行動ゲージ）の数値（DECISIONS 228・230）。釣り合いの数値はここだけで変える。
 *
 * 戦闘の時計（clock）はターン制の「時刻」（nextTime と同じ単位）。行動のあと、次の手番までの間（ディレイ）は
 * ターン制と同じく素早さで決まる（TURN.actionCost × 100 / 素早さ）。ATB はその時計を実時間で進めて見せる。
 */
export const ATB = {
  /** 素早さ 100 のキャラが攻撃してから次に動けるまでの実時間（秒・1倍速）。時計の進む速さはここから決まる */
  SECONDS_PER_ACTION: 1.3,
  /** 戦闘速度の切り替え（倍率）。結果は変わらない（同じ固定ステップを多く回すだけ） */
  SPEEDS: [1, 2, 3] as const,
  /** 落ちてから戻ってくるまで：落ちたキャラ自身の手番の数（そのキャラのゲージが溜まる時間 × この数。DECISIONS 381） */
  FALL_RESPAWN_TURNS: 2,
};

/** 1 秒（1倍速）あたりに時計が進む量 */
export const ATB_RATE = TURN.actionCost / ATB.SECONDS_PER_ACTION;
