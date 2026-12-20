/**
 * 発射ボタンをなぞる狙いの「精密狙い」（DECISIONS 502・511）。Phaser に依存しない純粋な計算（Vitest で確かめる）。
 *
 * - ふつう（大まか）：ボタンの中心から指の向き＝狙う向き（今まで通り）。中心のすぐ近くは向きがぶれるので使わない。
 * - 発射ボタンをなぞって指を少し止めるか、もう一方の指で左のエイムボタンを押すと精密狙いに入る。
 *   精密狙いの間は、発射ボタンを押した所から指を動かした長さに比例して角度が少しずつ変わる（標準は10px で 1°）。指をどこへ動かしても、
 *   照準が回る向き（角度が上がる向き）に沿った分だけ効くので、ボタンの中心からの距離に関係なく同じ細かさ。
 */
import { ANGLE_MAX, ANGLE_MIN } from '../data/balance';

export type AimSensitivity = 'slow' | 'normal' | 'fast';
export type AimFeedback = 'off' | 'major' | 'all';

export const FINE_HOLD_MS = { normal: 400, slow: 700, off: 0 } as const;
export type FineHold = keyof typeof FINE_HOLD_MS;

export const AIM_FINE = {
  /** なぞった後の指ぶれを許す半径。移動を続ければ、ゆっくりでも計り直す。 */
  holdRadius: 6,
  /** 自動移行直後は、照準を回す方向にこれだけ動かすまで離しても撃たない。 */
  confirmPx: 8,
  /** 「遠見」等を含めて通常見える弾道に対する、精密狙い時の表示距離。 */
  guideScale: 1.5,
  /** 精密狙いの間、押した所からこれ以上動いたら「なぞった」（離すと撃つ）。これより短ければタップ（px） */
  fineTapPx: 6,
  /** 微調整の細かさ：指 1px あたりの角度（°） */
  degPerPx: 0.1,
  /** 2px ごとに一段。戦闘の 0.1° 単位で記録できる値にする。 */
  step: 0.2,
  /** 大まかな狙い：ボタンの中心からこれより近い指は向きがぶれるので使わない（px） */
  coarseDeadPx: 20,
} as const;

type Point = { x: number; y: number };

/** 通常の範囲は従来のまま。速度の変化に左右されないよう、精密時は曲線に沿った長さで延ばす。 */
export function aimGuidePath(path: readonly Point[], guideMult: number, fine: boolean): readonly Point[] {
  const n = Math.max(8, Math.floor(path.length * Math.min(1, 0.3 * guideMult)));
  if (n >= path.length) return path;
  if (!fine) return path.slice(0, n);
  const distance = (i: number) => Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  let length = 0;
  for (let i = 1; i < n; i++) length += distance(i);
  let left = (AIM_FINE.guideScale - 1) * length;
  for (let i = n; i < path.length; i++) {
    const step = distance(i);
    if (step > left) {
      const points = path.slice(0, i);
      if (left > 0) {
        const a = path[i - 1], b = path[i], t = left / step;
        points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
      return points;
    }
    left -= step;
  }
  return path; // 着弾点まで
}

/**
 * 微調整の角度：指を置いた所（微調整に入った所）から dx, dy（画面の向き。dy は下が正）動かしたときの角度。
 * 角度が上がる向き（照準が回る向き）に沿った成分だけを使う。
 */
export function fineAngle(anchorAngle: number, facing: 1 | -1, dx: number, dy: number, degPerPx: number = AIM_FINE.degPerPx, step: number = AIM_FINE.step): number {
  const along = aimProjection(anchorAngle, facing, dx, dy);
  // 指を置いただけで角度が丸め直されないよう、開始角からの差を刻む。
  const raw = anchorAngle + Math.round((along * degPerPx) / step) * step;
  return Math.round(Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, raw)) * 10) / 10;
}

function aimProjection(angle: number, facing: 1 | -1, dx: number, dy: number): number {
  const t = angle * Math.PI / 180;
  return dx * -Math.sin(t) * facing + dy * -Math.cos(t);
}

/**
 * 発射ボタンを押している指の状態（時刻は外から渡す）。
 * 精密狙いの最中に押したら fine=true で始め、押した所からの動きを細かく効かせる。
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
    private readonly sensitivity: AimSensitivity = 'normal',
  ) {
    this.fine = !!fine;
    this.anchor = fine ? { x: sx, y: sy, angle: fine.angle, facing: fine.facing } : null;
  }

  private prev?: { dx: number; dy: number; ms: number; raw: number; angle: number; facing: 1 | -1 };

  private still?: Point & { since: number };

  resetHold() {
    this.still = undefined;
  }

  /** 発射ボタン中心からの相対座標で計る。静止中も毎フレーム呼び出す。 */
  holdProgress(dx: number, dy: number, now: number, mode: FineHold = 'normal'): number {
    const duration = FINE_HOLD_MS[mode];
    if (!duration || !this.dragged || this.fine || !this.prev || Math.hypot(dx, dy) < AIM_FINE.coarseDeadPx) {
      this.resetHold();
      return 0;
    }
    if (!this.still || Math.hypot(dx - this.still.x, dy - this.still.y) > AIM_FINE.holdRadius) {
      this.still = { x: dx, y: dy, since: now };
    }
    return Math.min(1, (now - this.still.since) / duration);
  }

  /** 半径方向の移動や角度上限での空振りは微調整とみなさない。 */
  confirmedFine(x: number, y: number): boolean {
    const a = this.anchor;
    return !!a && Math.abs(aimProjection(a.angle, a.facing, x - a.x, y - a.y)) >= AIM_FINE.confirmPx &&
      this.fineAngleAt(x, y) !== a.angle;
  }

  /** 最初の方向・大きな切り返しは直接合わせる。低速時は差分だけを弱め、止めた後の追従はしない。 */
  coarseAt(dx: number, dy: number, ms: number, facing: 1 | -1) {
    if (Math.hypot(dx, dy) < AIM_FINE.coarseDeadPx) {
      this.resetHold();
      this.prev = undefined;
      return null;
    }
    const dir = Math.abs(dx) < 4 ? facing : dx > 0 ? 1 : -1;
    const raw = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI));
    const p = this.prev;
    let angle = raw;
    if (p && dir === p.facing) {
      const dist = Math.hypot(dx - p.dx, dy - p.dy);
      if (dist < 1.5) return null;
      const speed = dist / Math.max(1, ms - p.ms);
      const fast = Math.min(1, Math.max(0, (speed - 0.12) / 0.68));
      if (dist < 18 && Math.abs(raw - p.raw) < 16) {
        const gain = this.sensitivity === 'slow' ? 0.2 : this.sensitivity === 'fast' ? 0.75 : 0.36;
        const adjusted = p.angle + (raw - p.raw) * (gain + (1 - gain) * fast);
        const limit = 4 * (1 - fast);
        angle = Math.max(raw - limit, Math.min(raw + limit, adjusted));
      }
    }
    this.prev = { dx, dy, ms, raw, angle, facing: dir };
    return { angle: Math.round(angle * 2) / 2, facing: dir };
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
    const scale = this.sensitivity === 'slow' ? 0.6 : this.sensitivity === 'fast' ? 1.6 : 1;
    return fineAngle(a.angle, a.facing, x - a.x, y - a.y, AIM_FINE.degPerPx * scale);
  }

  /** 離したときにタップとして扱うか（ほとんど動かさなかった） */
  get isTap(): boolean {
    return !this.dragged;
  }
}

/** 目盛りをまたいだときの強さ。速く動かして途中の目盛りを飛ばしても一回だけ鳴らす。 */
export function aimTick(from: number, to: number): 'tap' | 'light' | null {
  if (Math.floor(from / 5) !== Math.floor(to / 5)) return 'light';
  return Math.floor(from) !== Math.floor(to) ? 'tap' : null;
}

/** 5°の節目は強い目盛り。音・振動それぞれで間引ける。 */
export function tickEnabled(mode: AimFeedback | undefined, tick: 'tap' | 'light'): boolean {
  return mode !== 'off' && (mode !== 'major' || tick === 'light');
}

/** 充電中に前回値へ到達・通過した瞬間だけ反応する。 */
export function crossedPower(from: number, to: number, mark: number | undefined): boolean {
  return mark !== undefined && ((from < mark && to >= mark) || (from > mark && to <= mark));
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
