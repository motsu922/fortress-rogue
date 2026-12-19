/**
 * 発射ボタンをなぞる狙いの「精密狙い」（DECISIONS 502・511）。Phaser に依存しない純粋な計算（Vitest で確かめる）。
 *
 * - ふつう（大まか）：ボタンの中心から指の向き＝狙う向き（今まで通り）。中心のすぐ近くは向きがぶれるので使わない。
 * - 左のエイムボタンを押すと精密狙いに入る（511。前は指を止めると入った）。
 *   精密狙いの間は、発射ボタンを押した所から指を動かした長さに比例して角度が少しずつ変わる（10px で 1°）。指をどこへ動かしても、
 *   狙いの矢印が回る向き（角度が上がる向き）に沿った分だけ効くので、ボタンの中心からの距離に関係なく同じ細かさ。
 */
import { ANGLE_MAX, ANGLE_MIN } from '../data/balance';

export const AIM_FINE = {
  /** 精密狙いの間、押した所からこれ以上動いたら「なぞった」（離すと撃つ）。これより短ければタップ（px） */
  fineTapPx: 6,
  /** 微調整の細かさ：指 1px あたりの角度（°） */
  degPerPx: 0.1,
  /** 微調整の角度の刻み（°）。戦闘は 0.1° まで持てるが、表示とリプレイが読みやすいよう 0.5° 刻み */
  step: 0.5,
  /** 大まかな狙い：ボタンの中心からこれより近い指は向きがぶれるので使わない（px） */
  coarseDeadPx: 20,
} as const;

/**
 * 微調整の角度：指を置いた所（微調整に入った所）から dx, dy（画面の向き。dy は下が正）動かしたときの角度。
 * 角度が上がる向き（矢印の先が回る向き）に沿った成分だけを使う。
 */
export function fineAngle(anchorAngle: number, facing: 1 | -1, dx: number, dy: number, degPerPx: number = AIM_FINE.degPerPx, step: number = AIM_FINE.step): number {
  const t = (anchorAngle * Math.PI) / 180;
  // 角度が増えると矢印の先は (−sin t·向き, −cos t) の方へ動く（画面座標）
  const along = dx * -Math.sin(t) * facing + dy * -Math.cos(t);
  const raw = anchorAngle + along * degPerPx;
  const clamped = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, raw));
  return Math.round(clamped / step) * step;
}

/**
 * 発射ボタンを押している指の状態（時刻は外から渡す）。
 * 精密狙い（左のエイムボタンで入る。DECISIONS 511）の最中に押したら fine=true で始め、押した所からの動きを細かく効かせる。
 */
export class FineAimTracker {
  /** 押した所から dragPx 以上動いた（＝タップではない） */
  dragged = false;
  /** 精密狙い：押した所から測る */
  readonly fine: boolean;
  readonly anchor: { x: number; y: number; angle: number; facing: 1 | -1 } | null;

  constructor(
    readonly sx: number,
    readonly sy: number,
    /** 精密狙いなら、押したときの角度と向き */
    fine: { angle: number; facing: 1 | -1 } | null = null,
    readonly dragPx = 14,
  ) {
    this.fine = !!fine;
    this.anchor = fine ? { x: sx, y: sy, angle: fine.angle, facing: fine.facing } : null;
  }

  /** 指が動いた。大まかに狙うなら 'coarse'、精密なら 'fine'、まだタップかもしれないなら 'none' */
  move(x: number, y: number): 'none' | 'coarse' | 'fine' {
    const far = Math.hypot(x - this.sx, y - this.sy) >= (this.fine ? AIM_FINE.fineTapPx : this.dragPx);
    if (far) this.dragged = true;
    // 精密は小さな動きもすぐ効かせる（タップかどうかは離したときに dragged で見る）
    if (this.fine) return 'fine';
    return this.dragged ? 'coarse' : 'none';
  }

  /** 精密狙いの角度（精密でなければ null） */
  fineAngleAt(x: number, y: number): number | null {
    const a = this.anchor;
    if (!a) return null;
    return fineAngle(a.angle, a.facing, x - a.x, y - a.y);
  }

  /** 離したときにタップとして扱うか（ほとんど動かさなかった） */
  get isTap(): boolean {
    return !this.dragged;
  }
}

/**
 * 発射ボタンを離したときにすること（DECISIONS 516）。
 * 「離したら発射」と出ている間（精密狙い・設定が「発射する」・撃てる）は、タップでもなぞりでも必ず撃つ
 * （取り消しボタンの上で離したときだけ取り消し）。表示と動きをいつもそろえる。
 */
export function fireReleaseAction(o: {
  /** 「離したら発射」と出ている（精密狙いの最中・設定が「発射する」・自分の番で撃てる） */
  releaseFires: boolean;
  /** 取り消しボタンの上で離した */
  overCancel: boolean;
  /** なぞった（ほとんど動かさなかったら false） */
  dragged: boolean;
  /** 精密狙いの最中 */
  fineOn: boolean;
}): 'fire' | 'cancel' | 'tap' | 'none' {
  if (o.fineOn && o.overCancel && o.dragged) return 'cancel';
  if (o.releaseFires) return 'fire';
  return o.dragged ? 'none' : 'tap';
}
