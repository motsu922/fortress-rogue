/**
 * わざの進化（赤星の節目。DECISIONS 170）：数値が上がるだけでなく、わざそのものに新しい効果が付く。
 *  - 赤★2：1つ目のわざが「改」に進化
 *  - 赤★4：2つ目のわざが「改」に進化（わざが2つのキャラは固有スキルが「改」）
 *  - 赤★6：固有スキルが「真」に進化（「改」の効果も持つ）
 * 進化はわざの定義（WeaponDef）を書き換える関数で表す。戦闘側は Battle.weaponFor で個体ごとの進化後のわざを使う。
 */
import type { TankDef } from './tanks';
import { WEAPONS } from './weapons';
import type { WarheadDef, WeaponDef, WeaponId } from './weapons';

export type EvoTier = 'kai' | 'shin';
export interface EvoStep {
  /** 進化で付く効果の説明（短く） */
  text: string;
  apply: (w: WeaponDef) => WeaponDef;
}
export interface Evolution {
  kai: EvoStep;
  shin?: EvoStep;
}

type WhPatch = (h: WarheadDef) => Partial<WarheadDef>;
/** 弾頭に効果を足す（分裂する弾は子弾にも） */
const wh = (patch: WhPatch) => (w: WeaponDef): WeaponDef => ({
  ...w,
  warhead: { ...w.warhead, ...patch(w.warhead) },
  ...(w.split ? { split: { ...w.split, child: { ...w.split.child, ...patch(w.split.child) } } } : {}),
});
const both = (...fs: ((w: WeaponDef) => WeaponDef)[]) => (w: WeaponDef) => fs.reduce((a, f) => f(a), w);
const fire = (radius: number, amount: number, turns = 2): WhPatch => () => ({ zone: { kind: 'fire', radius, turns, amount } });
const snare = (delay: number): WhPatch => (h) => ({ snare: { delay: Math.max(delay, h.snare?.delay ?? 0) } });
const vuln = (v: number): WhPatch => (h) => ({ vuln: Math.max(v, h.vuln ?? 0) });
const poison = (turns: number, damage: number): WhPatch => () => ({ poison: { turns, damage } });
const chainAdd = (range: number, damage: number, count: number): WhPatch => (h) => ({ chain: h.chain ? { ...h.chain, count: (h.chain.count ?? 1) + count } : { range, damage, count } });
const shield = (radius: number, amount: number): WhPatch => () => ({ shield: { radius, amount } });
const heal = (radius: number, amount: number): WhPatch => (h) => ({ heal: { radius: Math.max(radius, h.heal?.radius ?? 0), amount: (h.heal?.amount ?? 0) + amount } });
const blast = (k: number): WhPatch => (h) => ({ blastRadius: Math.round(h.blastRadius * k) });
const volley = (count: number) => (w: WeaponDef): WeaponDef => ({ ...w, volley: { count: (w.volley?.count ?? 1) + count, angleStep: w.volley?.angleStep ?? 1.5, powerStep: w.volley?.powerStep ?? -1.5 } });
/** 使い魔（からくり）の強さを書き換える */
const turretPatch = (f: (t: NonNullable<WarheadDef['turret']>) => Partial<NonNullable<WarheadDef['turret']>>) => (w: WeaponDef): WeaponDef =>
  w.warhead.turret ? { ...w, warhead: { ...w.warhead, turret: { ...w.warhead.turret, ...f(w.warhead.turret) } } } : w;
const cdDown = (w: WeaponDef): WeaponDef => ({ ...w, cooldownTurns: Math.max(1, (w.cooldownTurns ?? 3) - 1) });
const bounceAdd = (n: number) => (w: WeaponDef): WeaponDef => ({ ...w, bounce: { count: (w.bounce?.count ?? 0) + n, restitution: w.bounce?.restitution ?? 0.8 } });
const pierceUnits = (max: number, damageMult = 0.85) => (w: WeaponDef): WeaponDef => ({ ...w, pierceUnits: { max: (w.pierceUnits?.max ?? 0) + max, damageMult: w.pierceUnits?.damageMult ?? damageMult } });
const instantTurns = (w: WeaponDef): WeaponDef => (w.instant ? { ...w, instant: { ...w.instant, turns: w.instant.turns + 1 } } : w);
const leapPatch = (p: Partial<NonNullable<WeaponDef['leap']>>) => (w: WeaponDef): WeaponDef => (w.leap ? { ...w, leap: { ...w.leap, ...p } } : w);
const guardPatch = (f: (g: NonNullable<WeaponDef['guard']>) => Partial<NonNullable<WeaponDef['guard']>>) => (w: WeaponDef): WeaponDef => (w.guard ? { ...w, guard: { ...w.guard, ...f(w.guard) } } : w);

/** わざごとの進化。無いわざは既定（DEFAULT_EVO） */
export const EVOLUTIONS: Partial<Record<WeaponId, Evolution>> = {
  // ---- 基本のわざ ----
  normal: { kai: { text: '2発同時に撃つ', apply: volley(1) }, shin: { text: '3発同時・着弾が燃える', apply: both(volley(1), wh(fire(40, 60))) } },
  bouncer: { kai: { text: '跳ねる回数 +2', apply: bounceAdd(2) }, shin: { text: '当たるとスロウ', apply: wh(snare(70)) } },
  split: { kai: { text: '7本に分かれる', apply: (w) => (w.split ? { ...w, split: { ...w.split, count: w.split.count + 2 } } : w) }, shin: { text: '千本矢：9本・当たった敵が弱る', apply: both((w) => (w.split ? { ...w, split: { ...w.split, count: w.split.count + 2 } } : w), wh(vuln(0.15))) } },
  thunder: { kai: { text: '雷が2体多く跳ぶ', apply: wh(chainAdd(110, 100, 2)) }, shin: { text: '痺れてスロウ', apply: wh(snare(60)) } },
  meteor: { kai: { text: '落ちた跡が燃え続ける', apply: wh(fire(56, 80)) }, shin: { text: '天墜：爆発が広がりスロウ', apply: wh((h) => ({ ...blast(1.4)(h), ...snare(90)(h) })) } },
  rally: { kai: { text: '強化が1回多く続く', apply: wh((h) => (h.buff ? { buff: { ...h.buff, actions: h.buff.actions + 1 } } : {})) }, shin: { text: '味方に盾と回復', apply: wh((h) => ({ ...shield(90, 150)(h), ...heal(90, 100)(h) })) } },
  island: { kai: { text: '浮島が大きくなる', apply: wh((h) => (h.island ? { island: { w: Math.round(h.island.w * 1.5), h: h.island.h } } : {})) }, shin: { text: '天空の泉：周りの味方を回復', apply: wh(heal(70, 150)) } },
  bullet: { kai: { text: '撃たれた敵が弱る', apply: wh(vuln(0.2)) } },
  rail: { kai: { text: '撃たれた敵が弱る', apply: wh(vuln(0.25)) }, shin: { text: '魔弾：敵を3体まで貫く', apply: pierceUnits(3, 0.9) } },
  flash_bomb: { kai: { text: '目がくらみ守りが下がる', apply: wh(vuln(0.2)) }, shin: { text: '敵を眠らせる', apply: wh(() => ({ sleep: true })) } },
  iai: { kai: { text: '斬り抜ける威力 +25%', apply: (w) => w.melee ? { ...w, melee: { ...w.melee, damage: Math.round(w.melee.damage * 1.25) } } : w } },
  smoke_step: { kai: { text: '次の斬撃の威力が1.75倍', apply: (w) => ({ ...w, smoke: { boost: 1.75 } }) } },
  smoke_flash: { kai: { text: '一閃の届く範囲 +30%', apply: (w) => w.smoke && 'radius' in w.smoke ? { ...w, smoke: { ...w.smoke, radius: Math.round(w.smoke.radius * 1.3) } } : w },
    shin: { text: '一閃の威力 +25%', apply: (w) => w.smoke && 'damage' in w.smoke ? { ...w, smoke: { ...w.smoke, damage: Math.round(w.smoke.damage * 1.25) } } : w } },
  stab: { kai: { text: '背中からの一撃が鋭く（+0.5倍）', apply: (w) => (w.leap ? { ...w, leap: { ...w.leap, backstab: (w.leap.backstab ?? 1) + 0.5, damage: Math.round((w.leap.damage ?? 0) * 1.1) } } : w) } },
  snare: { kai: { text: '毒の罠になる', apply: wh(poison(2, 60)) }, shin: { text: '縛りつけ（動けない）・範囲が広い', apply: wh((h) => ({ root: true, ...blast(1.4)(h) })) } },
  ambush: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '隠れると歩ける距離が全部戻る', apply: (w) => ({ ...w, hideRefund: true }) } },
  repair: { kai: { text: '状態異常も治す', apply: wh(() => ({ cleanse: true })) }, shin: { text: '癒した味方に盾', apply: wh(shield(70, 150)) } },
  holy: { kai: { text: '周りの味方を回復', apply: wh(heal(60, 100)) }, shin: { text: '天の裁き：光が3体へ跳ぶ', apply: wh(chainAdd(130, 120, 3)) } },
  guard: { kai: { text: '構えている間、受けた攻撃に反撃', apply: guardPatch((g) => ({ counter: Math.max(0.4, g.counter ?? 0) })) }, shin: { text: '不落の盾：さらに固く、反撃も強く', apply: guardPatch((g) => ({ mult: g.mult * 0.6, counter: (g.counter ?? 0) + 0.3 })) } },
  leap: { kai: { text: '着地で地面を割る', apply: leapPatch({ landCrater: 30 }) }, shin: { text: '飛び越えた味方に守りの羽', apply: leapPatch({ ward: 0.6 }) } },
  terrain: { kai: { text: '裂け目が溶岩になる（燃える）', apply: wh(fire(50, 80)) }, shin: { text: '大きく抉り、スロウ', apply: wh((h) => ({ craterRadius: Math.round(h.craterRadius * 1.5), ...snare(80)(h) })) } },
  poison: { kai: { text: 'しびれ毒（スロウ）', apply: wh(snare(70)) } },
  // ---- キャラの固有のわざ ----
  counter_stance: { kai: { text: '反撃が強くなる', apply: guardPatch((g) => ({ counter: (g.counter ?? 0) + 0.3 })) } },
  flame_wave: { kai: { text: '薙いだ跡が燃える', apply: wh(fire(60, 90)) }, shin: { text: '焦土：広く焼き、守りを下げる', apply: wh((h) => ({ ...blast(1.4)(h), ...vuln(0.2)(h) })) } },
  dragon_leap: { kai: { text: '飛び越えた味方に守りの鱗', apply: leapPatch({ ward: 0.6 }) } },
  bulwark: { kai: { text: '壁を立てると周りの味方に盾', apply: wh(shield(80, 150)) }, shin: { text: '壁が高く、味方を回復', apply: wh((h) => ({ ...(h.wall ? { wall: { w: h.wall.w, h: Math.round(h.wall.h * 1.5) } } : {}), ...heal(80, 120)(h) })) } },
  quake: { kai: { text: '揺れでスロウ', apply: wh(snare(80)) }, shin: { text: '地割れ：広く、縛りつける', apply: wh((h) => ({ ...blast(1.4)(h), root: true })) } },
  seraph_leap: { kai: { text: '守りの羽がより厚く', apply: (w) => (w.leap ? { ...w, leap: { ...w.leap, ward: Math.min(w.leap.ward ?? 1, 0.35) } } : w) } },
  sanctuary: { kai: { text: '聖域が1ターン長く続く', apply: instantTurns }, shin: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  puppet_turret: { kai: { text: '使い魔が固く、1ターン長く動く', apply: (w) => (w.warhead.turret ? { ...w, warhead: { ...w.warhead, turret: { ...w.warhead.turret, hp: w.warhead.turret.hp + 150, turns: w.warhead.turret.turns + 1 } } } : w) }, shin: { text: '使い魔の弾が強く、遠くまで届く', apply: (w) => (w.warhead.turret ? { ...w, warhead: { ...w.warhead, turret: { ...w.warhead.turret, damage: Math.round(w.warhead.turret.damage * 1.4), range: w.warhead.turret.range + 140 } } } : w) } },
  // からくり系（DECISIONS 264）
  tin_soldier: { kai: { text: 'ぜんまい兵が固く、1ターン長く動く', apply: turretPatch((t) => ({ hp: t.hp + 120, turns: t.turns + 1 })) }, shin: { text: 'ぜんまい兵の弾が強く、遠くまで届く', apply: turretPatch((t) => ({ damage: Math.round(t.damage * 1.4), range: t.range + 140 })) } },
  tune_up: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  puppet_knight: { kai: { text: 'からくり騎士が固く、1ターン長く動く', apply: turretPatch((t) => ({ hp: t.hp + 200, turns: t.turns + 1 })) } },
  grand_finale: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '号令で使い魔の攻撃が1.7倍に', apply: (w) => (w.familiarBoost ? { ...w, familiarBoost: { ...w.familiarBoost, mult: 1.7 } } : w) } },
  puppet_guard: { kai: { text: '糸の盾が厚くなる（+150）', apply: (w) => ({ ...w, selfShield: (w.selfShield ?? 0) + 150 }) } },
  puppet_volley: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  encore: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '歌声がさらに響き、もう一度動く仲間の次の一撃が1.5倍', apply: (w) => ({ ...w, encoreBuff: 1.5 }) } },
  storm_cloud: { kai: { text: '雷雲が1ターン長く続く', apply: instantTurns } },
  moon_night: { kai: { text: '月夜が1ターン長く続く', apply: instantTurns }, shin: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  vine_wall: { kai: { text: '蔓の壁がもっと高く伸びる', apply: (w) => (w.warhead.vineWall ? { ...w, warhead: { ...w.warhead, vineWall: { ...w.warhead.vineWall, h: Math.round(w.warhead.vineWall.h * 1.35) } } } : w) }, shin: { text: '当たった敵を蔓が絡める（次の手番に歩けない）', apply: wh(() => ({ root: true })) } },
  vine_bridge: { kai: { text: '蔓の橋がもっと長くなる', apply: (w) => (w.warhead.vineBridge ? { ...w, warhead: { ...w.warhead, vineBridge: { ...w.warhead.vineBridge, len: Math.round(w.warhead.vineBridge.len * 1.4) } } } : w) } },
  leaf_arrow: { kai: { text: '威力が上がる', apply: (w) => ({ ...w, warhead: { ...w.warhead, damage: Math.round(w.warhead.damage * 1.15) } }) }, shin: { text: '貫く数が2体増える', apply: (w) => (w.pierceUnits ? { ...w, pierceUnits: { ...w.pierceUnits, max: w.pierceUnits.max + 2 } } : w) } },
  vine_bind: { kai: { text: '蔓が広く伸びる', apply: wh(blast(1.25)) }, shin: { text: '縛った敵が鈍足になる', apply: wh(snare(60)) } },
  mod_scatter: { kai: { text: '改造薬が広く届く（半径 +40）', apply: (w) => (w.warhead.ammoMod ? { ...w, warhead: { ...w.warhead, ammoMod: { ...w.warhead.ammoMod, radius: w.warhead.ammoMod.radius + 40 } } } : w) }, shin: { text: '弾が4つに分かれる', apply: (w) => (w.warhead.ammoMod ? { ...w, warhead: { ...w.warhead, ammoMod: { ...w.warhead.ammoMod, parts: w.warhead.ammoMod.parts.map((q) => (q.kind === 'scatter' ? { ...q, value: 4 } : q)) } } } : w) } },
  mod_homing: { kai: { text: '改造薬が広く届く（半径 +40）', apply: (w) => (w.warhead.ammoMod ? { ...w, warhead: { ...w.warhead, ammoMod: { ...w.warhead.ammoMod, radius: w.warhead.ammoMod.radius + 40 } } } : w) }, shin: { text: '追尾弾が敵を1体貫く', apply: (w) => (w.warhead.ammoMod ? { ...w, warhead: { ...w.warhead, ammoMod: { ...w.warhead.ammoMod, parts: [...w.warhead.ammoMod.parts, { kind: 'pierce', value: 1 }] } } } : w) } },
  duel_shot: { kai: { text: '決闘の相手への一撃が2.3倍に', apply: (w) => (w.warhead.duel ? { ...w, warhead: { ...w.warhead, duel: { ...w.warhead.duel, mult: 2.3 } } } : w) }, shin: { text: '決闘が1手番長く続く', apply: (w) => (w.warhead.duel ? { ...w, warhead: { ...w.warhead, duel: { ...w.warhead.duel, turns: w.warhead.duel.turns + 1 } } } : w) } },
  wind_arrow: { kai: { text: '吹き飛ばした敵が弱る', apply: wh(vuln(0.2)) } },
  shadow_step: { kai: { text: '当たった敵をスロウに', apply: wh(snare(80)) } },
  root_arrow: { kai: { text: '影に毒が乗る', apply: wh(poison(3, 60)) }, shin: { text: '影が隣の敵へ伸びる（2体）', apply: wh(chainAdd(120, 100, 2)) } },
  thunder_spear: { kai: { text: '雷が2体多く跳ぶ', apply: wh(chainAdd(120, 110, 2)) }, shin: { text: '貫いた敵をスロウにして吹き飛ばす', apply: wh((h) => ({ ...snare(80)(h), knockback: 120 })) } },
  dark_vortex: { kai: { text: '吸い寄せた敵が弱る', apply: wh(vuln(0.3)) }, shin: { text: '渦が広がり、毒に蝕む', apply: wh((h) => ({ ...(h.pull ? { pull: { ...h.pull, radius: Math.round(h.pull.radius * 1.4) } } : {}), ...poison(3, 70)(h) })) } },
  frost_bolt: { kai: { text: '当たった所が凍りつく（冷気の場）', apply: wh(() => ({ zone: { kind: 'frost', radius: 50, turns: 2, amount: 50 } })) } },
  blizzard: { kai: { text: '凍りつかせて縛る', apply: wh(() => ({ root: true })) }, shin: { text: '吹雪が広く長く、守りを下げる', apply: wh((h) => ({ ...(h.zone ? { zone: { ...h.zone, radius: Math.round(h.zone.radius * 1.3), turns: h.zone.turns + 1 } } : {}), ...vuln(0.2)(h) })) } },
  moon_thunder: { kai: { text: '雷が2体多く跳ぶ', apply: wh(chainAdd(120, 110, 2)) } },
  airstrike: { kai: { text: '落とす数 +2', apply: (w) => (w.airstrike ? { ...w, airstrike: { ...w.airstrike, bombs: w.airstrike.bombs + 2 } } : w) }, shin: { text: '爆撃でスロウ', apply: (w) => (w.airstrike ? { ...w, airstrike: { ...w.airstrike, bomb: { ...w.airstrike.bomb, ...snare(50)(w.airstrike.bomb) } } } : w) } },
  bullet_pierce: { kai: { text: '貫ける敵 +2', apply: pierceUnits(2) } },
  swap_blade: { kai: { text: '入れ替えた敵をスロウに', apply: wh(snare(80)) }, shin: { text: '毒の刃・守りを大きく下げる', apply: wh((h) => ({ ...vuln(0.4)(h), ...poison(3, 60)(h) })) } },
  decoy: { kai: { text: '分身が反撃する', apply: guardPatch((g) => ({ counter: Math.max(0.5, g.counter ?? 0) })) }, shin: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  crimson_dash: { kai: { text: '着地で地面を割る', apply: leapPatch({ landCrater: 28 }) } },
  sakura_bless: { kai: { text: '癒した味方に盾', apply: wh(shield(70, 150)) } },
  sakura_field: { kai: { text: '張ると周りの味方に盾', apply: wh(shield(100, 120)) }, shin: { text: '結界が長く続き、状態異常も治す', apply: wh((h) => ({ ...(h.zone ? { zone: { ...h.zone, turns: h.zone.turns + 1 } } : {}), cleanse: true, ...heal(100, 60)(h) })) } },
  life_drain: { kai: { text: '吸命が隣の敵へ跳ぶ（2体）', apply: wh(chainAdd(110, 90, 2)) } },
  purge_return: { kai: { text: '祓った仲間を少し癒す', apply: (w) => ({ ...w, warhead: { ...w.warhead, purgeReturn: { ...w.warhead.purgeReturn!, heal: 80 } } }) }, shin: { text: '広く祓う', apply: (w) => ({ ...w, warhead: { ...w.warhead, purgeReturn: { radius: Math.round(w.warhead.purgeReturn!.radius * 1.4) } } }) } },
  miasma_cloud: { kai: { text: '雲が広がる', apply: wh((h) => (h.zone ? { zone: { ...h.zone, radius: Math.round(h.zone.radius * 1.25) } } : {})) }, shin: { text: '毒が濃く、1手番長く残る', apply: wh((h) => (h.zone ? { zone: { ...h.zone, amount: Math.round(h.zone.amount * 1.4), turns: h.zone.turns + 1 } } : {})) } },
  // 構えの代わり（DECISIONS 378）
  oath_shield: { kai: { text: '盾の厚さ＋30%', apply: (w) => (w.teamShield ? { ...w, teamShield: { mult: w.teamShield.mult * 1.3 } } : w) } },
  knock_strike: { kai: { text: '強く当たる（威力 +25%）', apply: (w) => (w.melee ? { ...w, melee: { ...w.melee, damage: Math.round(w.melee.damage * 1.25) } } : w) }, shin: { text: 'もっと遠くへ突き飛ばす', apply: (w) => (w.melee ? { ...w, melee: { ...w.melee, knock: Math.round((w.melee.knock ?? 0) * 1.35) } } : w) } },
  wrath_burst: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '衝撃波が広い', apply: (w) => ({ ...w, warhead: { ...w.warhead, blastRadius: Math.round(w.warhead.blastRadius * 1.3) } }) } },
  soul_chain: { kai: { text: '鎖が遠くまで届く', apply: (w) => ({ ...w, warhead: { ...w.warhead, blastRadius: Math.round(w.warhead.blastRadius * 1.3) } }) }, shin: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  wing_rescue: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '着地の衝撃が強い', apply: (w) => ({ ...w, warhead: { ...w.warhead, damage: Math.round(w.warhead.damage * 1.6), knockback: Math.round((w.warhead.knockback ?? 0) * 1.3) } }) } },
  crimson_slash: { kai: { text: '炎が長く残る（+1手番）', apply: (w) => (w.leap?.fireTrail ? { ...w, leap: { ...w.leap, fireTrail: { ...w.leap.fireTrail, turns: w.leap.fireTrail.turns + 1 } } } : w) }, shin: { text: '斬撃も炎も強い', apply: (w) => (w.leap?.fireTrail ? { ...w, leap: { ...w.leap, damage: Math.round((w.leap.damage ?? 0) * 1.3), fireTrail: { ...w.leap.fireTrail, amount: Math.round(w.leap.fireTrail.amount * 1.4) } } } : w) } },
  puppet_thread: { kai: { text: '騎士の追撃が強い（×2.5）', apply: wh((h) => ({ puppetChase: (h.puppetChase ?? 2) + 0.5 })) }, shin: { text: '糸の一撃も強い（威力 +30%）', apply: wh((h) => ({ damage: Math.round(h.damage * 1.3) })) } },
  star_gate: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '門を通った流星がさらに強い', apply: (w) => ({ ...w, gateBoost: (w.gateBoost ?? 0) + 0.3 }) } },
  abyss_call: { kai: { text: '早く使える（クールダウン -1）', apply: cdDown }, shin: { text: '影の爆発が大きく強い', apply: (w) => ({ ...w, warhead: { ...w.warhead, damage: Math.round(w.warhead.damage * 1.4), blastRadius: Math.round(w.warhead.blastRadius * 1.25) } }) } },
  drill_shot: { kai: { text: '威力が上がる', apply: (w) => ({ ...w, warhead: { ...w.warhead, damage: Math.round(w.warhead.damage * 1.15) } }) }, shin: { text: '威力が大きく上がる', apply: (w) => ({ ...w, warhead: { ...w.warhead, damage: Math.round(w.warhead.damage * 1.3) } }) } },
  frozen_ground: { kai: { text: '凍る所が広がる', apply: wh((h) => (h.zone ? { zone: { ...h.zone, radius: Math.round(h.zone.radius * 1.25) } } : {})) }, shin: { text: 'さらに広く、1手番長く凍る', apply: wh((h) => (h.zone ? { zone: { ...h.zone, radius: Math.round(h.zone.radius * 1.4), turns: h.zone.turns + 1 } } : {})) } },
  bloom: {
    kai: { text: '弱体1つあたりの加算が222に', apply: wh((h) => h.bloom ? { bloom: { ...h.bloom, perDebuff: 222 } } : {}) },
    shin: { text: '開花の基礎威力が96に', apply: wh(h => h.bloom ? { bloom: { ...h.bloom, damage: 96 } } : {}) },
  },
  sleep_pollen: { kai: { text: '毒の花粉', apply: wh(poison(2, 60)) }, shin: { text: '広く舞い、守りを下げる', apply: wh((h) => ({ ...blast(1.4)(h), ...vuln(0.3)(h) })) } },
  moon_triple: { kai: { text: '5本同時に放つ', apply: volley(2) } },
  fire_field: { kai: { text: '炎でスロウ', apply: wh(snare(60)) } },
  powder_keg: { kai: { text: '爆発の跡が燃える', apply: wh((h) => (h.keg ? { keg: { ...h.keg, ...fire(60, 90)(h.keg) } } : {})) }, shin: { text: '大爆発で吹き飛ばす', apply: wh((h) => (h.keg ? { keg: { ...h.keg, blastRadius: Math.round(h.keg.blastRadius * 1.4), knockback: 150 } } : {})) } },
  time_sand: { kai: { text: '味方に時の盾', apply: wh(shield(120, 150)) }, shin: { text: '時の砂が広く、強く', apply: wh((h) => (h.timeWarp ? { timeWarp: { radius: Math.round(h.timeWarp.radius * 1.4), haste: Math.round(h.timeWarp.haste * 1.5), slow: Math.round(h.timeWarp.slow * 1.5) } } : {})) } },
  gold_shield: { kai: { text: '盾と一緒に回復', apply: wh(heal(110, 120)) } },
  gold_flask: { kai: { text: '黄金が隣の敵へ跳ぶ（2体）', apply: wh(chainAdd(120, 90, 2)) }, shin: { text: '味方に黄金の盾', apply: wh(shield(110, 200)) } },
  triple_shot: { kai: { text: '5発同時に撃つ', apply: volley(2) } },
  hex_bullet: { kai: { text: '呪いの毒', apply: wh(poison(3, 60)) } },
  ricochet: { kai: { text: '跳ねる回数 +2', apply: bounceAdd(2) } },
  cannon: { kai: { text: '撃たれた敵を吹き飛ばす', apply: wh(() => ({ knockback: 160 })) } },
  howitzer: { kai: { text: '落ちた跡が燃え続ける', apply: wh(fire(60, 90)) }, shin: { text: '大火球：広く、吹き飛ばす', apply: wh((h) => ({ ...blast(1.3)(h), knockback: 160 })) } },
  revive: { kai: { text: '多めのHPで起こす', apply: (w) => (w.revive ? { ...w, revive: Math.min(1, w.revive * 1.5) } : w) }, shin: { text: '早く使える（クールダウン -1）', apply: cdDown } },
  dice_shot: { kai: { text: '当たると隣の敵へ跳ぶ（2体）', apply: wh(chainAdd(110, 90, 2)) } },
  ally_throw: { kai: { text: '投げた仲間に盾', apply: wh(shield(50, 150)) }, shin: { text: '仲間が敵陣へ衝撃の着地', apply: wh((h) => ({ damage: Math.max(h.damage, 200), blastRadius: Math.max(h.blastRadius, 44), craterRadius: Math.max(h.craterRadius, 16) })) } },
  // 組み合わせで活きる新しい4人（DECISIONS 480）：赤★2＝1つ目のわざの改・赤★4＝固有スキルの改・赤★6＝固有スキルの真
  flame_bolt: { kai: { text: '当てたダメージの12%で回復', apply: wh(() => ({ drain: 0.12 })) } },
  life_flame: {
    kai: { text: '燃やすHPが7%に・強化 1.7倍', apply: (w) => (w.lifeFlame ? { ...w, lifeFlame: { ...w.lifeFlame, self: 0.07, attack: 1.7 } } : w) },
    shin: { text: '燃えている間、与えたダメージの25%で回復', apply: (w) => (w.lifeFlame ? { ...w, lifeFlame: { ...w.lifeFlame, drain: 0.25 } } : w) },
  },
  rekindle: { kai: { text: '減ったHPでの上がり方が ×1.5 → ×2 に', apply: wh(() => ({ rekindle: 2 })) } },
  magnet_shot: { kai: { text: '磁力の印が2手番続く', apply: wh(() => ({ magnetize: 2 })) } },
  big_magnet: {
    kai: { text: '磁石の範囲 +25%', apply: wh((h) => ({ ...(h.pull ? { pull: { ...h.pull, radius: Math.round(h.pull.radius * 1.25) } } : {}), ...(h.zone ? { zone: { ...h.zone, radius: Math.round(h.zone.radius * 1.25) } } : {}) })) },
    shin: { text: '引き寄せた敵を移動封じにする', apply: wh(() => ({ pullRoot: true })) },
  },
  firework: { kai: { text: '爆発が20%広い', apply: wh(blast(1.2)) } },
  night_fireworks: {
    kai: { text: '両端に火の星が増えて9発に', apply: (w) => w.airstrike ? { ...w, airstrike: { ...w.airstrike, bombs: w.airstrike.bombs + 2 } } : w },
  },
  starmine: {
    kai: { text: '小花火が2発多い', apply: wh((h) => (h.cluster ? { cluster: { ...h.cluster, count: h.cluster.count + 2 } } : {})) },
    shin: { text: '敵を4体以上巻き込むと、次の手番が早く来る', apply: wh(() => ({ crowdHaste: 100 })) },
  },
  magnet_crush: { kai: { text: '印の敵1体ごとの上乗せが +60%に', apply: wh((h) => (h.magnetCrush ? { magnetCrush: { ...h.magnetCrush, perMark: 0.6 } } : {})) } },
  sun_banner: { kai: { text: '盾が最大HPの20%に', apply: wh((h) => (h.buff ? { buff: { ...h.buff, shield: 0.2 } } : {})) } },
  flag_throw: { kai: { text: '当たった敵が弱る（次の一撃 1.15倍）', apply: wh(vuln(0.15)) } },
  banner_call: {
    kai: { text: '早く使える（クールダウン -1）', apply: cdDown },
    shin: { text: '号令が3人に届き、攻撃 1.3倍', apply: (w) => (w.bannerCall ? { ...w, bannerCall: { count: 3, attack: 1.3 } } : w) },
  },
};
/** 進化の決まりが無いわざ（敵用など）：当たった敵が弱る */
const DEFAULT_EVO: Evolution = { kai: { text: '当たった敵が弱る', apply: wh(vuln(0.15)) } };
/** 「真」の決まりが無いわざ：早く使える */
const DEFAULT_SHIN: EvoStep = { text: '早く使える（クールダウン -1）', apply: cdDown };

export function evolutionOf(id: WeaponId): Evolution {
  return EVOLUTIONS[id] ?? DEFAULT_EVO;
}

/** 固有スキル（キャラの定義の signature がわざ一覧にあればそれ、無ければ最後のわざ） */
export function signatureOf(def: Pick<TankDef, 'weapons' | 'signature'>): WeaponId {
  return def.signature && def.weapons.includes(def.signature) ? def.signature : def.weapons[def.weapons.length - 1];
}

/** 赤星の節目と、進化するわざ・段階（赤★2・赤★4・赤★6） */
export function evolutionPlan(def: Pick<TankDef, 'weapons' | 'signature'>): { red: number; weapon: WeaponId; tier: EvoTier }[] {
  const sig = signatureOf(def);
  const order = [...def.weapons.filter((w) => w !== sig), sig];
  return [
    { red: 2, weapon: order[0], tier: 'kai' },
    { red: 4, weapon: order[1] ?? sig, tier: 'kai' },
    { red: 6, weapon: sig, tier: 'shin' },
  ];
}

/** 星の数（1〜12）で、どのわざがどの段階まで進化しているか */
export function evolvedTiers(def: Pick<TankDef, 'weapons' | 'signature'>, stars: number): Partial<Record<WeaponId, EvoTier>> {
  const red = stars - 6;
  const out: Partial<Record<WeaponId, EvoTier>> = {};
  for (const p of evolutionPlan(def)) if (red >= p.red && out[p.weapon] !== 'shin') out[p.weapon] = p.tier;
  return out;
}

export const EVO_MARK: Record<EvoTier, string> = { kai: '改', shin: '真' };
/** 進化したわざの名前（キャラ固有の名前にも付ける） */
export function evoName(name: string, tier: EvoTier | null | undefined, sep = '・'): string {
  return tier ? `${name}${sep}${EVO_MARK[tier]}` : name;
}

/** 進化したわざの定義（名前に「改」「真」を付ける）。「真」は「改」の効果も持つ */
export function evolveWeapon(w: WeaponDef, tier: EvoTier): WeaponDef {
  const e = evolutionOf(w.id);
  let out = e.kai.apply(w);
  if (tier === 'shin') out = (e.shin ?? DEFAULT_SHIN).apply(out);
  return { ...out, name: evoName(w.name, tier) };
}

/** 進化の説明（「改」・「真」の段階ごと） */
export function evolutionText(id: WeaponId, tier: EvoTier, onlyNew = false): string {
  const e = evolutionOf(id);
  const shin = (e.shin ?? DEFAULT_SHIN).text;
  return tier === 'kai' ? e.kai.text : onlyNew ? shin : `${e.kai.text}／${shin}`;
}

/** 個体の進化したわざの一覧（戦闘の準備で使う） */
export function evolvedWeapons(def: Pick<TankDef, 'weapons' | 'signature'>, stars: number): Partial<Record<WeaponId, WeaponDef>> {
  const out: Partial<Record<WeaponId, WeaponDef>> = {};
  for (const [id, tier] of Object.entries(evolvedTiers(def, stars)) as [WeaponId, EvoTier][]) out[id] = evolveWeapon(WEAPONS[id], tier);
  return out;
}
