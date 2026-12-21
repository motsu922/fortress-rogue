/**
 * 手番の速さとわざのクールダウン（ターン制）。「待ち時間」の代わり（DECISIONS 146）。
 *  - 素早さ（speed）：高いほど手番が早く回ってくる。1回の行動で次の手番までの間が ACTION_COST × 100 / 素早さ だけ空く
 *    （どのわざを使っても、撃たずに手番を終えても同じ。DECISIONS 399）。
 *  - クールダウン：強いわざは、開幕時と使ったあとに自分の手番 N 回のあいだ使えない（基本の攻撃は 0＝毎回使える）。
 */
import type { TankDef } from './tanks';
import type { WeaponDef } from './weapons';
import type { DelayTable } from './delays';

/**
 * 1回の手番で動ける量の倍率（DECISIONS 158）：敵も味方も、歩ける距離（＝跳ぶ・フックにも使う移動力）を 1.4 倍。
 * 味方の後ろへ回り込んで連鎖を組む・敵へ寄るなど、1ターンでできることを増やす
 */
export const MOVE_RANGE_SCALE = 1.4;

export const TURN = {
  /** 1回の行動（撃つ・わざ）のあとの間（素早さ100のとき） */
  actionCost: 250,
  /** 撃たずに手番を終えたときの間（素早さ100のとき）。撃ったときと同じ（DECISIONS 399） */
  restCost: 250,
};

/** 素早さ（もとの「待ち時間の倍率」から。1/倍率 × 100） */
export function speedOf(def: Pick<TankDef, 'delayMult' | 'weaponDelayMult'>): number {
  return Math.round(100 / Math.max(0.2, def.delayMult * (def.weaponDelayMult ?? 1)));
}

/**
 * わざのクールダウン（自分の手番の回数）。weapon.cooldownTurns があればそれ。
 * 無ければ、わざの重さ（delays.json の値）から：210以下＝0、280以下＝1、340以下＝2、それより重い＝3。
 * 剣のわざ（斬る・跳び込む・構える）は1手番に1回なので 0（DECISIONS 400）。
 */
export function cooldownTurns(w: WeaponDef, delays: DelayTable): number {
  if (w.cooldownTurns !== undefined) return w.cooldownTurns;
  if (w.melee || w.leap || w.guard) return 0;
  const d = delays[w.delayKey];
  return d <= 210 ? 0 : d <= 280 ? 1 : d <= 340 ? 2 : 3;
}

/**
 * スロウ（DECISIONS 261）：足止め（次の手番を一度だけ遅らせる）に代えて、しばらく行動ゲージの溜まりを遅くする。
 * 続くのは「今溜めているゲージの残り＋次の1回」。強さ（わざの snare.delay）は、足止めのときと合わせて遅れる量がほぼ同じになる割合に直す：
 * 残り（平均およそ半手番）＋1手番 ≒ 375 の待ちが 1/(1-r) 倍になる → r = delay / (375 + delay)。10〜40%。
 */
export const SLOW = { base: 375, min: 0.1, max: 0.4, turns: 1 };
export function slowRate(delay: number): number {
  return Math.min(SLOW.max, Math.max(SLOW.min, delay / (SLOW.base + delay)));
}

/**
 * 手番の決まり（DECISIONS 427。スタミナ制〔407〕の数え方をそのまま使う）：
 *  - 1手番に「移動＋わざ1回」。手番の始めに満タン（max）になり、歩く・跳ぶ・フックで減る。歩ける距離（moveRange）を歩き切ると walkFull 減る。
 *  - わざ（通常攻撃・スキル・押すだけのわざ）は、歩いたあとでも使える（使うスタミナは 0）。使うと残りが無くなり、弾が落ち着いたら手番を終える。
 *  - 構え・隠れ身・影分身・復活の祈り（guard のわざ）は、わざの1回に数えない（わざの前でもあとでも使える）。
 *  - 近接職は歩き切っても walkFullMelee しか減らない（歩ける距離の2倍まで歩ける）。
 *  - 二度撃ち（リリィ）・星門の2発目は、これまでどおり同じ手番の追加の1発。
 *  わざごとに WeaponDef.stamina で使う量を上書きできる（今は使っていない）。
 */
export const STAMINA = {
  max: 100,
  walkFull: 100,
  /** 近接職の歩き切り（DECISIONS 417・427）。歩ける距離の2倍まで歩いて斬れる（これまでの「2倍歩いて1回斬る」と同じ届き方） */
  walkFullMelee: 50,
  attack: 0,
  melee: 0,
  skill: 0,
  guard: 0,
  minLeft: 10,
};
