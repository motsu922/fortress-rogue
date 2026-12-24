import { signatureOf } from './evolutions';
import { HERO_SKILLS, applyPlan } from './heroSkills';
import { TEAM_PLAY } from './synergies';
import { BOSS_KITS } from './storyBosses';
import type { TankDef } from './tanks';
import { HAIL, type WeaponDef, type WeaponId } from './weapons';

/**
 * 通常攻撃の型（キャラの特徴に合わせて、同じ「通常攻撃」でも飛び方・当たり方を変える。DECISIONS 238）
 * - rapid：連射。少し間をあけて3発（1発は軽い）。全部当たれば通常より強い
 * - scatter：散弾。扇に5粒。近いほど多く当たる
 * - heavy：重弾。遅く重い弾が2発続けて同じ所に落ち、広い範囲に2回当たる（多段ヒット×2）
 * - spear：投げ槍。速くまっすぐ、風に強く、敵を1体貫く
 * - arrow：狙撃の矢。速く平らに飛び、爆発は小さいが直撃が重い
 * - flask：薬瓶。高く山なりに投げ、広く浅く飛び散る
 * - bounce：跳ねる石。地面で1回跳ねてから爆ぜる
 */
export type BasicStyle = 'rapid' | 'scatter' | 'heavy' | 'spear' | 'arrow' | 'flask' | 'bounce';

export const BASIC_STYLE_INFO: Record<BasicStyle, { label: string; text: string }> = {
  rapid: { label: '連射', text: '少し間をあけて3発続けて撃つ（1発は軽い）。全部当たれば通常より強い。' },
  scatter: { label: '散弾', text: '扇に5粒ばらまく。近い敵ほど多く当たる。' },
  heavy: { label: '重弾', text: '遅く重い弾が2発続けて同じ所に落ち、広い範囲に2回当たる。地面を深く削る。' },
  spear: { label: '投げ槍', text: '速くまっすぐ飛び、風に強い。敵を1体貫いて、後ろの敵にも当たる。' },
  arrow: { label: '狙撃', text: '速く平らに飛ぶ。爆発は小さいが、直撃は重い。' },
  flask: { label: '薬瓶', text: '高く山なりに投げる。広く飛び散るが、地面はあまり削らない。' },
  bounce: { label: '跳弾', text: '地面で1回跳ねてから爆ぜる。物陰の敵にも届く。' },
};

/** 通常攻撃として型を変えるわざ */
export const BASIC_WEAPON_IDS: WeaponId[] = ['normal', 'bullet'];

const r = Math.round;

/** 型を付けた通常攻撃（id はそのまま。描画・連鎖・AI は同じわざとして扱う） */
export function styleWeapon(w: WeaponDef, s: BasicStyle): WeaponDef {
  const h = w.warhead;
  const desc = `${w.description}\n【${BASIC_STYLE_INFO[s].label}】${BASIC_STYLE_INFO[s].text}`;
  // 赤星の進化で増えた発の数は、型の発の数に足す（例：連射＋改＝4発）
  const extra = (w.volley?.count ?? 1) - 1;
  switch (s) {
    case 'rapid':
      return { ...w, description: desc, volley: { count: 3 + extra, angleStep: 0.8, powerStep: -1.5, gap: 0.12, centered: true }, warhead: { ...h, damage: r(h.damage * 0.42), blastRadius: r(h.blastRadius * 0.7), craterRadius: r(h.craterRadius * 0.6) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 0.6, shake: Math.max(2, w.fx.shake - 3) } };
    case 'scatter':
      return { ...w, description: desc, muzzleSpeed: w.muzzleSpeed * 1.04, volley: { count: 5 + extra, angleStep: 3.2, powerStep: 0, centered: true, powerJitter: 4 }, warhead: { ...h, damage: r(h.damage * 0.3), blastRadius: r(h.blastRadius * 0.6), craterRadius: r(h.craterRadius * 0.5) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 0.5, shake: Math.max(2, w.fx.shake - 2) } };
    case 'heavy':
      // 同じ角度・強さで 0.2 秒あけて2発（同じ所に落ちて、広い爆発が2回）
      return { ...w, description: desc, muzzleSpeed: w.muzzleSpeed * 0.93, mass: w.mass * 1.4, gravityScale: w.gravityScale * 1.08, volley: { count: 2 + extra, angleStep: 0, powerStep: 0, gap: 0.2 }, warhead: { ...h, damage: r(h.damage * 0.62), blastRadius: r(h.blastRadius * 1.6), craterRadius: r(h.craterRadius * 1.05), rockPower: Math.min(1, h.rockPower * 1.2) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 1.5, shake: w.fx.shake + 2 } };
    case 'spear':
      return { ...w, description: desc, muzzleSpeed: w.muzzleSpeed * 1.15, gravityScale: w.gravityScale * 0.8, windFactor: w.windFactor * 0.45, pierceUnits: { max: 1, damageMult: 0.8 }, warhead: { ...h, damage: r(h.damage * 0.95), blastRadius: r(h.blastRadius * 0.7), craterRadius: r(h.craterRadius * 0.7) } };
    case 'arrow':
      return { ...w, description: desc, muzzleSpeed: w.muzzleSpeed * 1.15, gravityScale: w.gravityScale * 0.85, windFactor: w.windFactor * 0.7, warhead: { ...h, damage: r(h.damage * 1.12), blastRadius: r(h.blastRadius * 0.6), craterRadius: r(h.craterRadius * 0.6) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 0.7 } };
    case 'flask':
      return { ...w, description: desc, gravityScale: w.gravityScale * 1.12, warhead: { ...h, damage: r(h.damage * 0.88), blastRadius: r(h.blastRadius * 1.6), craterRadius: r(h.craterRadius * 0.7) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 1.3 } };
    case 'bounce':
      return { ...w, description: desc, bounce: { count: 1, restitution: 0.55 }, warhead: { ...h, damage: r(h.damage * 1.02) } };
  }
}

/** キャラごとの通常攻撃の型（無いキャラは今までどおり） */
export const BASIC_STYLE_OF: Record<string, BasicStyle> = {
  // 弓：多段ヒットの弓使い・火矢・糸は連射、精密な射手は狙撃の矢
  storm: 'rapid',
  storm_blaze: 'rapid',
  phantom_nocturne: 'rapid',
  quick_gunner: 'rapid',
  elf_archer: 'arrow',
  shadow_hunter: 'arrow',
  moon_huntress: 'arrow',
  // 魔法：重い魔弾
  vulcan: 'heavy',
  dusk_mage: 'heavy',
  apprentice_mage: 'heavy',
  vulcan_meteor: 'heavy',
  abyss_summoner: 'heavy',
  zakar: 'heavy',
  olga: 'heavy',
  commander: 'heavy',
  moon_witch: 'heavy',
  // 散らばる弾：氷の欠片・星・光・花びら・音符・竜の息・大砲姫の散弾銃
  frost_witch: 'scatter',
  star_princess: 'scatter',
  medic: 'scatter',
  saint: 'scatter',
  sakura_miko: 'scatter',
  harmonia: 'scatter',
  striker: 'scatter',
  cannon_princess: 'scatter',
  // 槍・剣閃：貫く
  storm_dragoon: 'spear',
  shadow_guard: 'spear',
  drax: 'spear',
  drax_hunter: 'spear',
  baldo: 'spear',
  storm_zenith: 'spear',
  // 錬金術師：薬瓶
  vulcan_titan: 'flask',
  smoke_alchemist: 'flask',
  powder_alchemist: 'flask',
  time_alchemist: 'flask',
  gold_alchemist: 'flask',
  // 石ころ：跳ねる
  porter: 'bounce',
};

/** そのキャラの通常攻撃の型 */
export function basicStyleOf(id: string): BasicStyle | undefined {
  return BASIC_STYLE_OF[id];
}

/**
 * わざを1回使ったときの、ふつうに当たる威力の目安。固有スキルと他のわざを比べるのに使う。
 * 散弾の粒は半分、連射・一斉射の2発目からは 85%、分裂の子弾・空爆の爆弾は 40% だけ当たるとみる。近接・跳躍はその威力
 */
export function totalDamage(w: WeaponDef): number {
  const n = w.volley?.count ?? 1;
  const k = w.volley?.centered ? 0.5 : 0.85;
  let d = w.warhead.damage * (1 + (n - 1) * k);
  if (w.split) d += w.split.child.damage * w.split.count * 0.4 * (1 + (n - 1) * k);
  if (w.airstrike) d += w.airstrike.bomb.damage * w.airstrike.bombs * 0.4;
  if (w.melee) d += w.melee.damage;
  if (w.smoke && 'damage' in w.smoke) d += w.smoke.damage;
  if (w.leap?.damage) d += w.leap.damage;
  return d;
}

/** 威力を f 倍にしたわざ（直撃・子弾・空爆・近接・跳躍） */
function scaleDamage(w: WeaponDef, f: number): WeaponDef {
  const out: WeaponDef = { ...w, warhead: { ...w.warhead, damage: Math.ceil(w.warhead.damage * f) } };
  if (w.split) out.split = { ...w.split, child: { ...w.split.child, damage: Math.ceil(w.split.child.damage * f) } };
  if (w.airstrike) out.airstrike = { ...w.airstrike, bomb: { ...w.airstrike.bomb, damage: Math.ceil(w.airstrike.bomb.damage * f) } };
  if (w.smoke && 'damage' in w.smoke) out.smoke = { ...w.smoke, damage: Math.ceil(w.smoke.damage * f) };
  if (w.melee) out.melee = { ...w.melee, damage: Math.ceil(w.melee.damage * f) };
  if (w.leap?.damage) out.leap = { ...w.leap, damage: Math.ceil(w.leap.damage * f) };
  return out;
}

/**
 * 進化・型に本人の技の設計を重ねる。敵専用など旧データだけ従来の威力下限を使う。
 */
export function styledWeapons(def: Pick<TankDef, 'id' | 'weapons' | 'signature' | 'buffTweak' | 'kit'>, evo: Partial<Record<WeaponId, WeaponDef>>, base: Record<WeaponId, WeaponDef>): Partial<Record<WeaponId, WeaponDef>> {
  const s = basicStyleOf(def.id);
  const out = { ...evo };
  // カイエンと技の育成枠は共通。グレンだけは狙った角度へ広がる火竜のブレス。
  if (def.id === 'glen') {
    const w = out.flame_wave ?? base.flame_wave;
    const spread = w.warhead.blastRadius / base.flame_wave.warhead.blastRadius;
    out.flame_wave = {
      ...w, gravityScale: 0, windFactor: 0,
      breath: { minRange: 110, maxRange: 450, halfDeg: 15 * spread, duration: .52 },
      warhead: { ...w.warhead, directOnly: true, blastRadius: 0, craterRadius: 0 },
    };
  }
  if (def.id === 'setsuna') {
    const w = out.blizzard ?? base.blizzard;
    const zone = w.warhead.zone!;
    const radius = Math.round(HAIL.radius * zone.radius / base.blizzard.warhead.zone!.radius);
    out.blizzard = {
      ...w, cast: 'hail', muzzleSpeed: 0,
      warhead: { ...w.warhead, directOnly: true, damage: HAIL.damage, blastRadius: 0, craterRadius: 0, zone: { ...zone, radius } },
    };
  }
  // ハルモニアと共有する花粉をフローラだけ強化する。
  if (def.id === 'flower_fairy') {
    const w = out.sleep_pollen ?? base.sleep_pollen;
    const f = TEAM_PLAY.flower;
    out.sleep_pollen = { ...w, warhead: { ...w.warhead, damage: w.warhead.damage + 60, poison: w.warhead.poison ?? f.pollenPoison, blastRadius: Math.round(w.warhead.blastRadius * f.pollenRadiusMult) },
      description: `範囲に毒と眠りを与え、次の手番を飛ばす。眠らないボスにも種を最低${f.pollenSeeds}個残す。攻撃でも目覚め、起きると種が1個弾ける。残りは開花で使える。` };
  }
  if (s) for (const wid of BASIC_WEAPON_IDS) if (def.weapons.includes(wid)) out[wid] = styleWeapon(evo[wid] ?? base[wid], s);
  // 跳び掛かりの育成・装備は共通。斬り抜け方だけ本人のものに変える。
  if (def.weapons.includes('stab')) {
    const w = out.stab ?? base.stab;
    if (def.id === 'phantom') out.stab = {
      ...w, iaiBodies: 6,
      description: '狙った方向に6体分瞬間移動し、通り道の敵全員を斬る。背後からなら2倍。使い魔や召喚兵も斬れる。',
      fx: { ...w.fx, color: 0x9e66ff },
    };
    if (def.id === 'cat_blades' && w.leap) out.stab = {
      ...w, leap: { ...w.leap, passThrough: true },
      description: '角度と強さを決めて放物線を描いて跳び、通り道の敵全員を一度ずつ斬ってスロウにする。高い場所から飛び込むほど強い。',
      fx: { ...w.fx, color: 0xff9bcf },
    };
  }
  // 強化わざのキャラごとの調整（例：エルドの祈りの鐘は攻撃 1.2倍・早める量 20。DECISIONS 293）
  const bt = def.buffTweak;
  if (bt) for (const wid of def.weapons) {
    const w = out[wid] ?? base[wid];
    const b = w.warhead.buff;
    if (b) out[wid] = { ...w, warhead: { ...w.warhead, buff: { ...b, attack: bt.attack ?? b.attack, haste: bt.haste ?? b.haste } } };
  }
  // わざの組を持つキャラ（ストーリーの専用キャラ。DECISIONS 479）：作り変えたわざをいつも使う
  if (def.kit) for (const [wid, make] of Object.entries(BOSS_KITS[def.kit].weapons) as [WeaponId, (w: WeaponDef) => WeaponDef][]) {
    if (def.weapons.includes(wid)) out[wid] = make(out[wid] ?? base[wid]);
  }
  // 仲間のザカール・オルガは召喚や支援の専用効果に個別の調整を重ねる。敵の技には適用しない。
  const kit = (!def.kit || def.kit === 'hero_zakar' || def.kit === 'hero_olga') && HERO_SKILLS[def.id];
  if (kit) {
    for (const id of def.weapons) {
      const plan = kit.skills[id];
      if (!plan) continue;
      const w = applyPlan(out[id] ?? base[id], plan, base[id], evo[id]);
      if (w !== base[id]) out[id] = w;
    }
    return out;
  }
  const sig = signatureOf(def);
  const sw = out[sig] ?? base[sig];
  const mine = totalDamage(sw);
  if (mine <= 0) return out;
  const best = Math.max(0, ...def.weapons.filter((w) => w !== sig).map((w) => totalDamage(out[w] ?? base[w])));
  if (best > mine) out[sig] = scaleDamage(sw, best / mine);
  return out;
}
