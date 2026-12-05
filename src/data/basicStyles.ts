import type { WeaponDef, WeaponId } from './weapons';

/**
 * 通常攻撃の型（キャラの特徴に合わせて、同じ「通常攻撃」でも飛び方・当たり方を変える。DECISIONS 238）
 * - rapid：連射。少し間をあけて3発（1発は軽い）。全部当たれば通常より強い
 * - scatter：散弾。扇に5粒。近いほど多く当たる
 * - heavy：重弾。遅く重い大きな爆発。地形も深く削る
 * - spear：投げ槍。速くまっすぐ、風に強く、敵を1体貫く
 * - arrow：狙撃の矢。速く平らに飛び、爆発は小さいが直撃が重い
 * - flask：薬瓶。高く山なりに投げ、広く浅く飛び散る
 * - bounce：跳ねる石。地面で1回跳ねてから爆ぜる
 */
export type BasicStyle = 'rapid' | 'scatter' | 'heavy' | 'spear' | 'arrow' | 'flask' | 'bounce';

export const BASIC_STYLE_INFO: Record<BasicStyle, { label: string; text: string }> = {
  rapid: { label: '連射', text: '少し間をあけて3発続けて撃つ（1発は軽い）。全部当たれば通常より強い。' },
  scatter: { label: '散弾', text: '扇に5粒ばらまく。近い敵ほど多く当たる。' },
  heavy: { label: '重弾', text: '遅く重い弾。爆発が大きく、地面を深く削る。' },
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
  switch (s) {
    case 'rapid':
      return { ...w, description: desc, volley: { count: 3, angleStep: 0.8, powerStep: -1.5, gap: 0.12, centered: true }, warhead: { ...h, damage: r(h.damage * 0.42), blastRadius: r(h.blastRadius * 0.7), craterRadius: r(h.craterRadius * 0.6) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 0.6, shake: Math.max(2, w.fx.shake - 3) } };
    case 'scatter':
      return { ...w, description: desc, muzzleSpeed: w.muzzleSpeed * 1.04, volley: { count: 5, angleStep: 3.2, powerStep: 0, centered: true, powerJitter: 4 }, warhead: { ...h, damage: r(h.damage * 0.3), blastRadius: r(h.blastRadius * 0.6), craterRadius: r(h.craterRadius * 0.5) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 0.5, shake: Math.max(2, w.fx.shake - 2) } };
    case 'heavy':
      return { ...w, description: desc, muzzleSpeed: w.muzzleSpeed * 0.93, mass: w.mass * 1.4, gravityScale: w.gravityScale * 1.08, warhead: { ...h, damage: r(h.damage * 1.18), blastRadius: r(h.blastRadius * 1.35), craterRadius: r(h.craterRadius * 1.5), rockPower: Math.min(1, h.rockPower * 1.3) }, fx: { ...w.fx, explosionScale: w.fx.explosionScale * 1.35, shake: w.fx.shake + 3 } };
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
  anemone: 'rapid',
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
  commander: 'heavy',
  moon_witch: 'heavy',
  // 散らばる弾：氷の欠片・星・光・花びら・音符・竜の息・大砲姫の散弾銃
  frost_witch: 'scatter',
  star_princess: 'scatter',
  medic: 'scatter',
  saint: 'scatter',
  sakura_miko: 'scatter',
  flower_fairy: 'scatter',
  harmonia: 'scatter',
  striker: 'scatter',
  cannon_princess: 'scatter',
  // 槍・剣閃：貫く
  storm_dragoon: 'spear',
  shadow_guard: 'spear',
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

/** キャラの、型を付けたわざの一覧（進化後のわざ evo の上に重ねる） */
export function styledWeapons(id: string, weapons: readonly WeaponId[], evo: Partial<Record<WeaponId, WeaponDef>>, base: Record<WeaponId, WeaponDef>): Partial<Record<WeaponId, WeaponDef>> {
  const s = basicStyleOf(id);
  if (!s) return evo;
  const out = { ...evo };
  for (const wid of BASIC_WEAPON_IDS) if (weapons.includes(wid)) out[wid] = styleWeapon(evo[wid] ?? base[wid], s);
  return out;
}
