import type { TankDef } from './tanks';
import { WEAPONS } from './weapons';

/**
 * 秘宝（遠征。DECISIONS 463）：仲間の1人に持たせると、遠征の間その仲間の戦い方が変わる。
 * 祝福（全員の数値をすこし上げる）と違い、ほかの英雄の特性や反応の強化など「仕組み」を足す。
 * 強敵・宝箱で3つから1つ選び、持たせる仲間を選ぶ。商人も1つ売る。1人 RELIC.perMember 個まで。
 * データ駆動：効果は TankDef の特性の欄を足すだけ（戦闘の本体は特性をそのまま読む）。数値はここだけで変える。
 */
export type RelicId =
  | 'hunter_mark'
  | 'vampire_fang'
  | 'gale_boots'
  | 'seeker_feather'
  | 'oath_last'
  | 'berserk_band'
  | 'rock_hammer'
  | 'sky_greaves'
  | 'guide_ring'
  | 'alchemy_tome'
  | 'glass_sword'
  | 'star_hourglass';

export const RELIC = {
  /** 1人が持てる数 */
  perMember: 2,
  /** 商人の値段（± 10） */
  shopPrice: 140,
  /** 数値（仮。2026-12-17） */
  markBonus: 0.3,
  killHeal: 0.25,
  /** 倒すと次の手番が早まる量（1手番の間は 250） */
  killHaste: 125,
  homing: { range: 90, turnDeg: 110 },
  lastStand: { attack: 0.3, speed: 0.3 },
  berserk: 1.3,
  rockCrater: 1.2,
  landShock: { radius: 44, damage: 80 },
  skyJump: 1.2,
  /** 味方の弾がこの仲間の体を通ったとみなす幅（px。もとは 4） */
  linkPad: 14,
  /** 反応（引火・溶解・感電）の上乗せ：溶解・感電は ×1.5 → ×(1.5+この値)、引火は ×(1+この値) */
  reactBoost: 0.5,
  glass: { firepower: 1.35, taken: 1.2 },
  hourglass: { speed: 0.85, hp: 0.85 },
  /** 見下ろし戦闘での置き換え（DECISIONS 716。仮） */
  /** 疾風の靴：倒すと技・攻撃の待ち時間がこの秒数縮む */
  killHasteSec: 0.9,
  /** 岩砕きの鎚：ボス・大きな敵へのダメージ */
  giant: 1.25,
  /** 錬金の秘伝：状態異常の敵へのダメージに足す */
  afflicted: 0.3,
};

export interface RelicDef {
  id: RelicId;
  name: string;
  text: string;
  apply: (d: TankDef) => TankDef;
  /** この仲間にはもう同じ仕組みがある・使えない（持たせられない） */
  useless?: (d: TankDef) => boolean;
}

/** 飛び道具を持っているか（追尾・連鎖の受け手の判定） */
function shoots(d: TankDef): boolean {
  return d.weapons.some((w) => {
    const x = WEAPONS[w];
    return x && !(x.melee || x.leap || x.guard || x.instant || x.revive);
  });
}

const R = (id: RelicId, name: string, text: string, apply: (d: TankDef) => TankDef, useless?: (d: TankDef) => boolean): RelicDef => ({ id, name, text, apply, useless });

export const RELICS: Record<RelicId, RelicDef> = {
  hunter_mark: R('hunter_mark', '狩人の印', `当てた敵に弱点の印：仲間の次の一撃 ×${1 + RELIC.markBonus}`, (d) => ({ ...d, markOnHit: { bonus: RELIC.markBonus } }), (d) => !!d.markOnHit || !shoots(d)),
  vampire_fang: R('vampire_fang', '吸血の牙', `敵を倒すとHPが最大の${RELIC.killHeal * 100}%戻る`, (d) => ({ ...d, killHeal: (d.killHeal ?? 0) + RELIC.killHeal }), (d) => !!d.killHeal),
  gale_boots: R('gale_boots', '疾風の靴', `敵を倒すと技と攻撃の待ち時間が${RELIC.killHasteSec}秒縮む`, (d) => ({ ...d, killHaste: (d.killHaste ?? 0) + RELIC.killHaste }), (d) => !!d.killHaste),
  seeker_feather: R('seeker_feather', '追尾の羽根', '自分の弾が近くの敵へ少し曲がる', (d) => ({ ...d, homing: { ...RELIC.homing } }), (d) => !!d.homing || !shoots(d)),
  oath_last: R('oath_last', '背水の誓い', '1戦に1回、倒れる一撃をHP1で耐える・減ったHPほど攻撃が上がり待ち時間が縮む', (d) => ({ ...d, lastStand: { ...RELIC.lastStand } }), (d) => !!d.lastStand),
  berserk_band: R('berserk_band', '狂戦士の腕輪', `HPが半分以下のとき攻撃 ×${RELIC.berserk}`, (d) => ({ ...d, berserk: RELIC.berserk }), (d) => !!d.berserk),
  rock_hammer: R('rock_hammer', '岩砕きの鎚', `ボスや大きな敵へのダメージ ×${RELIC.giant}`, (d) => ({ ...d, rockBreaker: true, craterMult: d.craterMult * RELIC.rockCrater, giantSlayer: RELIC.giant }), (d) => !!d.giantSlayer),
  sky_greaves: R('sky_greaves', '天駆けの脚甲', 'ジャンプで着地すると周りの敵に衝撃', (d) => ({ ...d, landShock: { ...RELIC.landShock }, jumpMult: (d.jumpMult ?? 1) * RELIC.skyJump }), (d) => !!d.landShock),
  guide_ring: R('guide_ring', '導きの指輪', '仲間の攻撃がこの仲間を通りやすくなる（連鎖が乗りやすい）', (d) => ({ ...d, linkPadAdd: (d.linkPadAdd ?? 0) + RELIC.linkPad })),
  alchemy_tome: R('alchemy_tome', '錬金の秘伝', `毒・凍結・眠りなどの状態異常の敵へのダメージ ×${1 + RELIC.afflicted}`, (d) => ({ ...d, reactBoost: (d.reactBoost ?? 0) + RELIC.reactBoost, afflictedBonus: (d.afflictedBonus ?? 0) + RELIC.afflicted })),
  glass_sword: R('glass_sword', 'ガラスの剣', `攻撃 ×${RELIC.glass.firepower}・ただし受けるダメージ ×${RELIC.glass.taken}`, (d) => ({ ...d, firepower: d.firepower * RELIC.glass.firepower, armor: d.armor * RELIC.glass.taken })),
  star_hourglass: R('star_hourglass', '星の砂時計', `攻撃と技の待ち時間 ×${RELIC.hourglass.speed}・ただし最大HP ×${RELIC.hourglass.hp}`, (d) => ({ ...d, delayMult: d.delayMult * RELIC.hourglass.speed, maxHp: Math.round(d.maxHp * RELIC.hourglass.hp) })),
};
export const RELIC_LIST: RelicDef[] = Object.values(RELICS);
export const isRelicId = (v: unknown): v is RelicId => typeof v === 'string' && v in RELICS;

/** 秘宝を順に重ねる */
export function applyRelics(def: TankDef, ids: readonly RelicId[] | undefined): TankDef {
  let d = def;
  for (const id of ids ?? []) if (RELICS[id]) d = RELICS[id].apply(d);
  return d;
}

/** その仲間に持たせられるか（同じ秘宝・もうある仕組み） */
export function relicFits(def: TankDef, id: RelicId, held: readonly RelicId[]): boolean {
  if (held.includes(id)) return false;
  return !RELICS[id].useless?.(def);
}
