import type { TankDef, TankId } from './tanks';

/**
 * 群れ（ストーリーの雑魚。DECISIONS 337）。
 * 雑魚は戦闘のユニット（TankState）だが手番を持たない。ATB の時計が進んでいる間（ゲージが溜まっている間）に
 * 近い味方へ歩いて行き、届いたら一定の間隔で殴る。わざの爆風・直撃・連鎖などは英雄と同じ仕組みで当たる。
 * 釣り合いの数値はここだけで変える。
 */
export type MobKind = 'goblin' | 'skeleton' | 'bomber' | 'orc';

export interface MobDef {
  kind: MobKind;
  /** 見た目に使う魔物（絵・当たり判定の大きさ） */
  look: TankId;
  name: string;
  maxHp: number;
  /** 1回の殴りのダメージ */
  attack: number;
  /** 殴る間隔（戦闘の時計が進んでいる秒） */
  every: number;
  /** 歩く速さ（px/秒） */
  speed: number;
  /** 不死：1回だけ起き上がる（最大HPに対する割合） */
  reviveOnce?: number;
  /** 爆弾：届いたら自爆する（ダメージ・爆風の半径） */
  bomb?: { damage: number; radius: number };
}

export const MOBS: Record<MobKind, MobDef> = {
  goblin: { kind: 'goblin', look: 'goblin_shield', name: 'ゴブリン', maxHp: 140, attack: 30, every: 1.2, speed: 90 },
  skeleton: { kind: 'skeleton', look: 'skeleton_warrior', name: '骸骨兵', maxHp: 120, attack: 34, every: 1.4, speed: 75, reviveOnce: 0.5 },
  bomber: { kind: 'bomber', look: 'goblin_bomber', name: '爆弾ゴブリン', maxHp: 90, attack: 0, every: 1, speed: 120, bomb: { damage: 110, radius: 44 } },
  orc: { kind: 'orc', look: 'orc_warrior', name: 'オーク', maxHp: 420, attack: 70, every: 1.6, speed: 60 },
};

export const SWARM = {
  /** 殴りが届く距離（体の幅の半分どうしに足す px） */
  REACH: 6,
  /** 群れの出てくる所：敵側の端からこの割合の幅に散らばる */
  SPAWN_SPREAD: 0.3,
  /** 手番制（ATBでない）：1回の行動のあとに群れが動く時間（秒） */
  TURN_MARCH_SECONDS: 1.2,
  /** 段差で止まったら跳ぶ（上向きの速さ px/秒）。歩けない時間がこれだけ続いたら */
  HOP_VY: 230,
  STUCK_SECONDS: 0.6,
};

/**
 * 雑魚の TankDef：見た目の魔物から、絵と体の大きさだけを借りる。
 * 魔物の固有の仕組み（かばう・守りの輪・号令など）は持たせない（雑魚が強くなりすぎない・画面が散らからない）。
 */
export function mobTankDef(look: TankDef, m: MobDef): TankDef {
  return {
    id: look.id,
    chassis: look.chassis,
    rarity: 'R',
    palette: look.palette,
    trait: { name: '雑魚', text: '手番を持たず、近くの味方へ歩いて殴る' },
    barrelStyle: look.barrelStyle,
    projectile: look.projectile,
    roleClass: look.roleClass,
    monster: true,
    name: m.name,
    nameEn: look.nameEn,
    role: '雑魚',
    description: look.description,
    maxHp: m.maxHp,
    firepower: 1,
    armor: 1,
    craterMult: 1,
    moveRange: 0,
    moveSpeed: m.speed,
    climbMaxDeg: 55,
    delayMult: 1,
    initiative: 0,
    weapons: look.weapons.slice(0, 1),
    hitbox: look.hitbox,
    weakPoints: look.weakPoints,
    barrel: look.barrel,
    ratings: look.ratings,
    delayTrait: look.delayTrait,
    reviveOnce: m.reviveOnce,
    selfDestruct: m.bomb ? { damage: m.bomb.damage, blastRadius: m.bomb.radius, craterRadius: 10, craterShape: 'circle', rockPower: 0.3 } : undefined,
  };
}
