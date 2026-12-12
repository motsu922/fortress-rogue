/**
 * 手番の速さとわざのクールダウン（ターン制）。「待ち時間」の代わり（DECISIONS 146）。
 *  - 素早さ（speed）：高いほど手番が早く回ってくる。1回の行動で次の手番までの間が ACTION_COST × 100 / 素早さ だけ空く
 *    （どのわざを使っても、撃たずに手番を終えても同じ。DECISIONS 399）。
 *  - クールダウン：強いわざは、使ったあと自分の手番 N 回のあいだ使えない（基本の攻撃は 0＝毎回使える）。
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
 * 無ければ、わざの重さ（delays.json の値）から：200以下＝0、280以下＝1、340以下＝2、それより重い＝3。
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
 * スタミナ（DECISIONS 407）：全キャラ共通。手番の始めに満タン（max）になり、歩く・跳ぶ・フック・攻撃・スキルで減る。
 *  - 歩く：歩ける距離（moveRange）を歩き切ると walkFull 減る。歩くだけなら moveRange × max / walkFull まで歩ける。
 *  - 跳ぶ・フック：これまでの移動力の消費（px）を、歩く量と同じ割合でスタミナに直す。
 *  - 通常攻撃（クールダウン0のわざ）：遠距離は attack、近接（斬る・跳び掛かり）は melee 減る。スタミナが足りる間は同じ手番に何度でも使える。
 *  - スキル（クールダウンのあるわざ・押すだけのわざ）：skill 減る。クールダウンがあるので1手番に1回。
 *  - 攻撃したあとも、スタミナが残っていれば手番は続く（歩く・もう一度攻撃する・待機で終える）。minLeft 未満になったら手番を終える。
 *  - 構え・隠れ身・影分身（guard のわざ）：guard 減る（攻撃のあとに身を守れるよう軽め）。
 *  わざごとに WeaponDef.stamina で上書きできる。
 *  遠距離 50：動かなければ2回撃てるが、少しでも歩くと1回。近接 30：歩き切っても1回斬れ、敵の隣なら3回（DECISIONS 414）。
 */
export const STAMINA = {
  max: 100,
  walkFull: 60,
  /** 近接職（斬る・跳び掛かりのわざを持つ）の歩き切り。近づく手番でも2回斬れるように（DECISIONS 417） */
  walkFullMelee: 30,
  attack: 50,
  melee: 30,
  skill: 40,
  guard: 20,
  minLeft: 10,
};
