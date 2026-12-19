/**
 * 発射ボタンをなぞる狙いの「微調整」（DECISIONS 502）。Phaser に依存しない純粋な計算（Vitest で確かめる）。
 *
 * - ふつう（大まか）：ボタンの中心から指の向き＝狙う向き（今まで通り）。中心のすぐ近くは向きがぶれるので使わない。
 * - 指を止める（なぞった後に止める・押してから動かさずに待つ）と微調整に切り替わる。
 *   そこから先は、指を動かした長さに比例して角度が少しずつ変わる（10px で 1°）。指をどこへ動かしても、
 *   狙いの矢印が回る向き（角度が上がる向き）に沿った分だけ効くので、ボタンの中心からの距離に関係なく同じ細かさ。
 * - 指を離すまで微調整のまま（大きく変えたいときは、離してなぞり直す）。
 */
import { ANGLE_MAX, ANGLE_MIN } from '../data/balance';

export const AIM_FINE = {
  /** 指がこれだけの間ほぼ止まっていたら微調整に入る（ミリ秒） */
  holdMs: 220,
  /** 「止まっている」とみなす指の揺れ（px） */
  stillPx: 4,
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

/** 発射ボタンを押している指の状態（時刻は外から渡す） */
export class FineAimTracker {
  /** 押した所から FIRE_DRAG_PX 以上動いた（＝タップではない） */
  dragged = false;
  /** 微調整に入っている */
  fine = false;
  /** 微調整に入った所の指の位置と、そのときの角度・向き */
  anchor: { x: number; y: number; angle: number; facing: 1 | -1 } | null = null;
  /** 最後に指が動いた所と時刻（止まっているかを見る） */
  private still: { x: number; y: number; t: number };
  /** 指の今の位置（微調整はここから測り始める） */
  private last: { x: number; y: number };

  constructor(
    readonly sx: number,
    readonly sy: number,
    t: number,
    /** 押したとき、もうパワーが動いていた（そのときは押しただけでは微調整に入らない：止めるタップを邪魔しない） */
    readonly charging = false,
    readonly dragPx = 14,
  ) {
    this.still = { x: sx, y: sy, t };
    this.last = { x: sx, y: sy };
  }

  /** 指が動いた。大まかに狙うなら 'coarse'、微調整なら 'fine'、まだタップかもしれないなら 'none' */
  move(x: number, y: number, t: number): 'none' | 'coarse' | 'fine' {
    this.last = { x, y };
    if (Math.hypot(x - this.still.x, y - this.still.y) > AIM_FINE.stillPx) this.still = { x, y, t };
    if (this.fine) {
      this.dragged = true;
      return 'fine';
    }
    if (!this.dragged && Math.hypot(x - this.sx, y - this.sy) < this.dragPx) return 'none';
    this.dragged = true;
    return 'coarse';
  }

  /**
   * 毎コマ呼ぶ：指が止まって holdMs たったら微調整に入る（入った瞬間だけ true）。
   * angle / facing は今の狙い（微調整はそこから始める）。
   */
  tick(t: number, angle: number, facing: 1 | -1): boolean {
    if (this.fine) return false;
    // パワーが動いている間は、なぞってから止めたときだけ（押しただけ＝止めるタップかもしれない）
    if (this.charging && !this.dragged) return false;
    if (t - this.still.t < AIM_FINE.holdMs) return false;
    this.fine = true;
    this.anchor = { x: this.last.x, y: this.last.y, angle, facing };
    return true;
  }

  /** 微調整の角度（微調整に入っていなければ null） */
  fineAngleAt(x: number, y: number): number | null {
    const a = this.anchor;
    if (!this.fine || !a) return null;
    return fineAngle(a.angle, a.facing, x - a.x, y - a.y);
  }

  /** 離したときにタップとして扱うか（動かさず、微調整にも入っていない） */
  get isTap(): boolean {
    return !this.dragged && !this.fine;
  }
}
