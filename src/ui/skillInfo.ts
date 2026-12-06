/** わざの効果の数値（戦闘中の長押し・編成画面のスキル詳細で共通） */
import { SKILL_STEP } from '../core/battle';
import type { WeaponDef } from '../data/weapons';
import { slowRate } from '../data/turns';

export interface SkillStatOpts {
  /** 攻撃力（実効の倍率） */
  firepower: number;
  /** スキルレベル */
  lv: number;
  /** 赤星ボーナスの倍率（省略時 1） */
  starMult?: number;
  /** ターン制のクールダウン（自分の手番の回数。無ければ出さない） */
  turnCd?: number;
  /** リアルタイムのクールタイム（秒） */
  cooldown?: number;
}

export function skillStats(w: WeaponDef, o: SkillStatOpts): string[] {
  const sp = (1 + SKILL_STEP * (o.lv - 1)) * (o.starMult ?? 1);
  const fp = o.firepower;
  const out: string[] = [];
  const wh = w.warhead;
  if (w.melee) {
    out.push(`威力 ${Math.round(w.melee.damage * fp * sp)}`, `届く距離 ${w.melee.reach}`, `スタミナ ${w.melee.stamina}`);
    if (w.melee.backstab) out.push(`背後 ×${w.melee.backstab}`);
  } else if (w.leap) {
    if (w.leap.damage) out.push(`体当たり ${Math.round(w.leap.damage * fp * sp)}`);
    out.push(`スタミナ ${w.leap.stamina}`);
    if (w.leap.hide) out.push('着地で隠れる');
  } else if (w.guard) {
    // 戦闘側（Battle.guardingFactor）と同じ式
    out.push(`受けるダメージ ×${Math.max(0.3, w.guard.mult - 0.05 * (o.lv - 1)).toFixed(2)}`, '手番は終わらない');
  } else {
    // 何発も撃つわざ（連射・散弾）は、1発ずつの威力を発の数だけ並べる（例：威力 109 109 109）
    if (wh.damage > 0) out.push(`威力 ${Array(w.volley?.count ?? 1).fill(Math.round(wh.damage * fp * sp)).join(' ')}`);
    if (wh.blastRadius > 0) out.push(`範囲 ${wh.blastRadius}`);
    if (wh.heal) out.push(`回復 ${Math.round(wh.heal.amount * sp)}`);
    if (wh.buff) out.push(`攻撃 ×${(1 + (wh.buff.attack - 1) * sp).toFixed(2)}（${wh.buff.actions}回）`);
    if (wh.poison) out.push(`毒 ${wh.poison.damage}×${wh.poison.turns}`);
    if (wh.chain) out.push(`連鎖 ${Math.round(wh.chain.damage * fp)}`);
    if (wh.island) out.push(`浮島の幅 ${Math.round(wh.island.w * sp)}`);
    if (wh.snare) out.push(`スロウ ${Math.round(slowRate(wh.snare.delay) * 100)}%（しばらく動きが遅くなる）`);
  }
  if (o.cooldown !== undefined) out.push(`クールタイム ${o.cooldown.toFixed(1)}秒`);
  else if (o.turnCd !== undefined && !w.melee && !w.leap && !w.guard) out.push(o.turnCd === 0 ? 'クールダウン無し（毎回使える）' : `クールダウン ${o.turnCd}（使ったあと自分の手番${o.turnCd}回は使えない）`);
  return out;
}
