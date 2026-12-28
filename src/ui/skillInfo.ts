/** わざの効果の数値（戦闘中の長押し・編成画面のスキル詳細で共通） */
import { ACTION_SEC } from '../data/valleyKit';
import type { ValleyHero } from '../data/scroll';
import { energyOf, modPower, QUIRK, tossPower } from '../data/valleyEnergy';
import { TEAM_PLAY } from '../data/synergies';
import { CONTROL } from '../data/control';
import { coverHeal, revivalRate } from '../data/skillLevels';
import { GATE, NIGHT, THROW_BUFF, TUNE_BOOST, TURRET, WRATH_BURST_MULT, lvBonus } from '../data/skillNumbers';
import { SKILL_STEP } from '../data/skillLevels';
import { ABYSS_ARMY, FIELD_PULSE, HAIL } from '../data/weapons';
import { GATE_METEOR } from '../physics/projectile';
import type { WeaponDef, WeaponId } from '../data/weapons';
import type { StatSkill } from '../data/tanks';
import { slowRate } from '../data/turns';

/** ステータスで効くわざ（DECISIONS 439）の説明。そのわざがキャラの statSkill でなければ空 */
export function statSkillText(s: StatSkill | undefined, wid: WeaponId): string {
  if (!s || s.weapon !== wid) return '';
  const p = (m: number) => `${Math.round(m * 100)}%`;
  switch (s.kind) {
    case 'missingHp': return `◆減ったHPの${p(s.mult)}を威力に足す`;
    case 'maxHp': return `◆影の爆発に、最大HPの${p(s.mult)}を足す`;
    case 'defense': return `◆防御力×${s.mult}を突撃の威力に足す`;
    case 'targetHp': return `◆敵の今のHPの${p(s.mult*.22)}を威力に足す`;
    case 'speed': return `◆相手より素早いと威力×${s.mult}`;
    case 'moveSpeed': return `◆移動の速さ×${s.mult}を威力に足す`;
    case 'targetMaxHp': return `◆回復する仲間の最大HPの${p(s.mult)}を回復に足す`;
    case 'allyShield': return `◆${s.weapon === 'ally_throw' ? '投げた' : '鼓舞した'}仲間に、最大HPの${p(s.mult)}の盾`;
    case 'summonHp': return `◆使い魔のHPに、最大HPの${p(s.mult)}を足す`;
  }
}

/** 攻撃力の表示値（DECISIONS 356）：内部の倍率 ×100。100 で基本の強さ、わざの威力＝基本の威力×攻撃力÷100 */
export function atkValue(firepower: number): number {
  return Math.round(firepower * 100);
}

export interface SkillStatOpts {
  /** 攻撃力（実効の倍率） */
  firepower: number;
  /** スキルレベル */
  lv: number;
  /** 赤星ボーナスの倍率（省略時 1） */
  starMult?: number;
  /** ターン制のクールダウン（自分の手番の回数。無ければ出さない） */
  turnCd?: number;
  /** 防御力（誓いの盾の厚さを出す。DECISIONS 438） */
  defense?: number;
  /** レベルの伸び（回復・盾などの固定値に掛ける。DECISIONS 746） */
  swell?: number;
  /** リアルタイムのクールタイム（秒） */
  cooldown?: number;
}

/** 強化画面と召喚の数値。戦闘で組み立てた技を読み、条件つきの割引は含めない。 */
export function valleyStats(hero:ValleyHero, index:number):string[] {
  const m=hero.kit!.moves[index], w=m.w, a=w.warhead;
  const energy=energyOf(hero.id,m), stats:string[]=[];
  const times=(v:number)=>Number(v.toFixed(2));
  const scale=m.scale, power=m.power*(index ? energy.power : 1);
  if(w.hideSelf) stats.push('回復 '+Math.round(coverHeal(m.level)*100)+'％');
  else if(w.carry) stats.push('着地威力 '+Math.round(tossPower(hero.power,m,energy.power)));
  else if(w.cast==='wrathBurst') stats.push('逆鱗 ×'+times(1.5*scale));
  else if(w.bannerCall) stats.push('軍旗の攻撃 ×'+times(1+(w.bannerCall.attack-1)*scale));
  else if(w.lifeFlame) stats.push('次の2回 ×'+times(1+(QUIRK.life.boost+Math.max(0,w.lifeFlame.attack-1.6))*scale),'消費HP '+Math.round(w.lifeFlame.self*100)+'％');
  else if(w.teamShield) stats.push('盾 '+Math.round((hero.kit!.unit.defense??0)*w.teamShield.mult*m.flat*.54));
  else if(a.heal) stats.push('基本回復 '+Math.round(a.heal.amount*m.flat*.62*energy.power));
  else if(a.buff) stats.push('攻撃 ×'+times(1+(a.buff.attack-1)*scale+(hero.id==='twilight_priest'?QUIRK.bell:0)));
  else if(a.gate) stats.push('門の追加威力 '+Math.round(78*scale));
  else if(a.zone?.kind==='heal') stats.push('回復 '+Math.round(a.zone.amount*m.flat*energy.power));
  else if(a.turret) stats.push('使い魔の威力 ×'+times(scale*(w.petPower??1)));
  else if(w.instant?.kind==='sanctuary') stats.push('回復 '+Math.round(FIELD_PULSE.sanctuaryHeal*m.flat));
  else if(w.instant?.kind==='storm') stats.push('雷の威力 '+Math.round(FIELD_PULSE.stormDamage*m.flat/1.5));
  else if(a.ammoMod) {
    const bonus=(a.ammoMod.parts.find(p=>p.kind==='power')?.value??0)*scale;
    const split=a.ammoMod.parts.find(p=>p.kind==='scatter');
    stats.push('直進弾 ×'+times(QUIRK.mod.shot*(1+bonus)), 'ほかの攻撃 ×'+times(modPower(!!split,bonus)));
    if(split) stats.push('甲殻 ×'+split.value);
  }
  else if(a.bloom) stats.push('弱体加算 '+Math.round(a.bloom.perDebuff*scale));
  else if(w.encoreBuff) stats.push('再行動後 ×'+times(1+(w.encoreBuff-1)*scale));
  else if(w.selfShield) stats.push('盾 '+Math.round(w.selfShield*m.flat));
  else if(power>0) stats.push('基礎威力 '+Math.round(power));
  else stats.push('技の補正 ×'+times(scale));
  if(a.shield) stats.push('盾 '+Math.round(a.shield.amount*m.flat));
  if(a.duel) stats.push('決闘 ×'+a.duel.mult+'・'+times(a.duel.turns*ACTION_SEC)+'秒');
  if(w.bounce) stats.push('跳ね返り '+w.bounce.count+'回');
  if(w.instant) stats.push(times(w.instant.turns*ACTION_SEC*(w.instant.kind==='storm'?1.5:1))+'秒');
  if(w.split || w.volley || w.airstrike) stats.push((w.split?.count??w.volley?.count??w.airstrike?.bombs)+'発');
  if(a.zone) stats.push('半径 '+Math.round(a.zone.radius)+'・'+times(a.zone.turns*ACTION_SEC)+'秒');
  if(index) stats.push(hero.id==='gambler' && w.id==='rail' ? '消費 1〜9' : '消費 '+energy.cost);
  return stats;
}

export function skillStats(w: WeaponDef, o: SkillStatOpts): string[] {
  const sp = (1 + SKILL_STEP * (o.lv - 1)) * (o.starMult ?? 1);
  const fp = o.firepower;
  const sw = o.swell ?? 1;
  /** 上乗せ（攻撃 ×1.2 など）のスキルLvでの伸び */
  const bonus = (base: number) => lvBonus(base, o.lv, o.starMult ?? 1);
  const pct = (base: number) => Math.round((bonus(base) - 1) * 100);
  const out: string[] = [];
  const wh = w.warhead;
  if (w.flagHaste && o.turnCd !== undefined) out.push(`仲間1人を早める ${w.flagHaste}`);
  if (w.nextDelayMult && o.turnCd !== undefined) out.push(`次の手番までの待ち時間を${Math.round((1 - w.nextDelayMult) * 100)}%短縮`);
  if (w.entryShield && o.turnCd !== undefined) out.push(`自分に最大HP${Math.round(w.entryShield * 100)}%の盾`);
  if (w.smoke) {
    if ('boost' in w.smoke) out.push(`次の斬撃 +${pct(w.smoke.boost)}%`);
    else out.push(`威力 ${Math.round(w.smoke.damage * fp * sp)}`, `半径 ${w.smoke.radius}・敵1体`);
  } else if (w.melee) {
    out.push(`威力 ${Math.round(w.melee.damage * fp * sp)}`, w.iaiBodies ? `距離 ${w.iaiBodies}体分` : `届く距離 ${w.melee.reach}`);
    if (w.melee.backstab) out.push(`背後 ×${w.melee.backstab}`);
    if (w.melee.knock) out.push('突き飛ばす');
  } else if (w.leap) {
    if (w.leap.damage) out.push(`${w.iaiBodies || w.leap.passThrough ? '威力' : '体当たり'} ${Math.round(w.leap.damage * fp * sp)}`);
    if (w.iaiBodies) out.push(`距離 ${w.iaiBodies}体分`);
    if (w.leap.fireTrail) out.push(`通った地面が燃える ${Math.round(w.leap.fireTrail.amount * sp * sw)}×${w.leap.fireTrail.turns}手番`);
    if (w.leap.hide) out.push('着地で隠れる');
  } else if (w.revive) {
    out.push(`HP${Math.round((o.turnCd === undefined || w.mastery ? w.revive : revivalRate(w.revive, o.lv)) * 100)}%で復活`, '1戦に1回');
  } else if (w.decoy || w.hideSelf) {
    out.push(w.decoy ? '攻撃を1回防ぐ' : '隠れ身', '手番は終わらない');
    if (o.turnCd !== undefined && o.lv > 1) out.push(`初回にHP${Math.round(coverHeal(o.lv) * 100)}%回復`);
  } else if (w.guard) {
    // 戦闘側（Battle.guardingFactor）と同じ式
    out.push(`受けるダメージ ×${Math.max(0.3, w.guard.mult - 0.05 * (o.lv - 1)).toFixed(2)}`, '手番は終わらない');
  } else if (w.instant) {
    // 場のわざ（月夜・雷雲・聖域）。スキルLvで効き目が伸びる（DECISIONS 355）
    if (w.instant.kind === 'night') out.push(`仲間の弾 +${pct(NIGHT.all)}%`, `コンボの弾 +${pct(NIGHT.linked)}%`);
    else if (w.instant.kind === 'storm') out.push(`雷 ${Math.round(FIELD_PULSE.stormDamage * fp * sp)} ×${FIELD_PULSE.stormTargets}体`);
    else out.push(`回復 ${Math.round(FIELD_PULSE.sanctuaryHeal * sp * sw)}`, `光 ${Math.round(FIELD_PULSE.sanctuarySmite * fp * sp)}`);
    out.push(`${w.instant.turns}ターン`);
  } else if (w.cast === 'bloom' && w.warhead.bloom) {
    out.push(`敵全員　威力 ${Math.round(w.warhead.bloom.damage * fp * sp)} ＋ 弱体1つにつき ${Math.round(w.warhead.bloom.perDebuff * fp * sp)}`,
      `2個目・3個目はそれぞれさらに ＋${Math.round(CONTROL.bloomExtra * fp * sp)}`);
  } else if (w.cast === 'selfShield') {
    out.push(`盾 ${Math.round((w.selfShield ?? 0) * sp * sw)}`);
  } else if (w.cast === 'teamShield' && w.teamShield) {
    const k = w.teamShield.mult * sp;
    out.push(o.defense !== undefined ? `味方全員に盾 ${Math.round(o.defense * k)}（防御力×${k.toFixed(2)}）` : `味方全員に盾 防御力×${k.toFixed(2)}`);
  } else if (w.cast === 'lifeFlame' && w.lifeFlame) {
    out.push(`HP -${Math.round(w.lifeFlame.self * 100)}%`, `攻撃 ×${bonus(w.lifeFlame.attack).toFixed(2)} 2回`);
    if (w.lifeFlame.drain) out.push(`吸命 ${Math.round(w.lifeFlame.drain * 100)}%`);
    out.push('わざの1回に数えない');
  } else if (w.cast === 'banner' && w.bannerCall) {
    out.push(`もう1回 ${w.bannerCall.count}人`, `攻撃 ×${bonus(w.bannerCall.attack).toFixed(2)} 1回`, 'わざの1回に数えない');
  } else if (w.cast === 'encore') {
    if (w.encoreBuff) out.push(`攻撃 ×${bonus(w.encoreBuff).toFixed(2)}`);
  } else if (w.cast === 'familiarBoost' && w.familiarBoost) {
    out.push(`使い魔の攻撃 ×${bonus(w.familiarBoost.mult).toFixed(2)} ${w.familiarBoost.turns}回`);
    out.push(`初撃は1体で×${TEAM_PLAY.shadow.volley}、2体で×${w.volleyMult}、3体以上は上乗せを分配`);
  } else if (w.cast === 'wrathBurst') {
    out.push(`溜めた逆鱗 ×${(WRATH_BURST_MULT * sp).toFixed(2)}`, `範囲 ${wh.blastRadius}`);
  } else if (w.cast === 'soulChain') {
    out.push(`魂の刻印・鎖の傷 ${Math.round(wh.damage * fp * sp)}`, `範囲 ${wh.blastRadius}`);
  } else if (w.cast === 'rescue') {
    out.push(`着地 ${Math.round(wh.damage * fp * sp)}`, `範囲 ${wh.blastRadius}`, '押し返す');
  } else if (w.cast === 'abyss') {
    out.push(`影の爆発 ${Math.round(wh.damage * fp * sp)}`, `範囲 ${wh.blastRadius}`, `影がいない時は影の騎士を${ABYSS_ARMY.count}体呼ぶ`);
  } else if (wh.puppetChase) {
    out.push(`威力 ${Math.round(wh.damage * fp * sp)}`, `騎士の追撃 ×${wh.puppetChase.toFixed(1)}`);
  } else if (wh.gate) {
    out.push(`門を通った流星 ×${(bonus(GATE_METEOR.damage) + (w.gateBoost ?? 0)).toFixed(2)}`, `${GATE.turns}手番`);
  } else if (w.cast === 'tune') {
    out.push('全修理・1手番延長', '盾 HP' + Math.round(TEAM_PLAY.tuneShield * 100) + '%', `使い魔の攻撃 ×${bonus(TUNE_BOOST).toFixed(2)}`);
  } else if (w.carry) {
    out.push(`投げた仲間の攻撃 ×${bonus(THROW_BUFF).toFixed(2)} 1回`);
  } else if (wh.turret) {
    const k = o.lv - 1;
    out.push(`使い魔 HP ${Math.round(wh.turret.hp * (1 + TURRET.lvHp * k))}`, `攻撃 ${Math.round(wh.turret.damage * (1 + TURRET.lvDamage * k) * fp * (o.starMult ?? 1))}`);
    if (o.turnCd !== undefined) out.push(wh.turret.kind === 'shadow'
      ? '自分の手番終了時に射撃' : `他の仲間の手番終了時は威力${TURRET.allyShot * 100}%`);
    if (wh.turret.kind === 'soldier') out.push('射程 ' + wh.turret.range);
  } else if (w.airstrike) {
    out.push(`威力 ${Array(w.airstrike.bombs).fill(Math.round(w.airstrike.bomb.damage * fp * sp)).join(' ')}`);
  } else {
    // 何発も撃つわざ（連射・散弾）は、1発ずつの威力を発の数だけ並べる（例：威力 109 109 109）
    if (w.cast === 'hail') out.push(`威力 ${Math.round(wh.damage * fp * sp / HAIL.waves)} × ${HAIL.waves}回`, `半径 ${wh.zone!.radius}`);
    else if (wh.damage > 0) out.push(`威力 ${Array(w.volley?.count ?? 1).fill(Math.round(wh.damage * fp * sp)).join(' ')}`);
    if (w.breath) out.push(`扇の角度 ${Math.round(w.breath.halfDeg * 2)}°`, `射程 ${w.breath.minRange}〜${w.breath.maxRange}`);
    if (wh.blastRadius > 0) out.push(`範囲 ${wh.blastRadius}`);
    if (wh.heal) out.push(`回復 ${Math.round(wh.heal.amount * sp * sw)}`);
    if (wh.ammoMod) out.push(`次の一発を改造 範囲 ${Math.round(wh.ammoMod.radius * sp)}`);
    if (wh.buff) out.push((w.id === 'sun_banner' ? '旗の範囲で攻撃 ×' : '攻撃 ×') + (1 + (wh.buff.attack - 1) * sp).toFixed(2) + (w.id === 'sun_banner' ? ` ${QUIRK.flag.sec}秒` : ` ${wh.buff.actions}回`));
    if (wh.buff?.shield) out.push(`盾 最大HPの${Math.round(wh.buff.shield * sp * 100)}%`);
    if (wh.rekindle) out.push(`減ったHPが多いほど威力アップ・最大 ×${(1 + wh.rekindle).toFixed(1)}`);
    if (wh.magnetCrush) out.push(`磁力の印1体ごとに +${Math.round(wh.magnetCrush.perMark * 100)}%・${wh.magnetCrush.max}体まで、2体以上でさらに +${CONTROL.magnetExtra * 100}%`);
    if (wh.poison) out.push(`毒 ${wh.poison.damage}×${wh.poison.turns}`);
    if (wh.chain) out.push(`連鎖 ${Math.round(wh.chain.damage * fp)}`);
    if (wh.island) out.push(`浮島の幅 ${Math.round(wh.island.w * sp)}`);
    if (wh.keg) out.push(`樽の爆発 ${Math.round(wh.keg.damage * fp * sp)}・味方の起爆で×${CONTROL.kegMult}`);
    if (wh.zone?.kind === 'ice') out.push(`凍る範囲 ${Math.round(wh.zone.radius * sp)} ${wh.zone.turns}ターン`);
    else if (wh.zone?.kind === 'miasma') out.push(`雲の毒 ${Math.round(wh.zone.amount * sp * sw)}×2 ${wh.zone.turns}ターン`);
    else if (wh.zone) out.push(`${wh.zone.kind === 'heal' ? '場の回復' : '場のダメージ'} ${Math.round(wh.zone.amount * sp * sw)} ${wh.zone.turns}ターン`);
    if (w.drill) out.push(`掘る深さ ${w.pierce ?? 0}`);
    if (wh.shield) out.push(`盾 ${Math.round(wh.shield.amount * sp * sw)}`);
    if (wh.timeWarp) out.push(`仲間を早める ${Math.round(wh.timeWarp.haste * sp)}`);
    if (wh.vuln) out.push(`次の被ダメージ＋${Math.round(wh.vuln*100)}%`);
    if (wh.snare) out.push(`スロウ ${Math.round(slowRate(wh.snare.delay) * 100)}%`);
    if (wh.purgeReturn) out.push(`祓う範囲 ${Math.round(wh.purgeReturn.radius * sp)}`);
  }
  if ((w.cast === 'selfShield' || w.cast === 'tune') && w.volleyMult) out.push(`自分の使い魔が即射撃 ×${w.volleyMult}`);
  if (o.cooldown !== undefined) out.push(`クールタイム ${o.cooldown.toFixed(1)}秒`);
  else if (o.turnCd !== undefined) {
    // クールダウン（「使うと手番が終わる」の説明は出さない。DECISIONS 430）
    if (o.turnCd > 0) out.push(`クールダウン ${o.turnCd}`);
  }
  return out;
}
