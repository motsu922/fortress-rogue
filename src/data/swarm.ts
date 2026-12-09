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
  /** 不死：1回だけ起き上がる（最大HPに対する割合）。倒れてから reviveTurns ターンたってから（DECISIONS 340） */
  reviveOnce?: number;
  reviveTurns?: number;
  /** 爆弾：届いたら自爆する（ダメージ・爆風の半径） */
  bomb?: { damage: number; radius: number };
}

export const MOBS: Record<MobKind, MobDef> = {
  goblin: { kind: 'goblin', look: 'goblin_shield', name: 'ゴブリン', maxHp: 140, attack: 30, every: 1.2, speed: 90 },
  skeleton: { kind: 'skeleton', look: 'skeleton_warrior', name: '骸骨兵', maxHp: 120, attack: 34, every: 1.4, speed: 75, reviveOnce: 0.5, reviveTurns: 3 },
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
export function mobTankDef(look: TankDef, m: MobDef, scale = 1): TankDef {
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
    maxHp: Math.round(m.maxHp * scale),
    firepower: scale,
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

/** ストーリーのステージに出す群れ（DECISIONS 339）。元の敵は最後の波に入る */
export interface SwarmEnemy {
  tankId: TankId;
  level?: number;
  stars?: number;
  mob?: MobKind;
  wave?: number;
  /** 雑魚の強さ（HP・攻撃の倍率） */
  mobScale?: number;
}

/** 章ごとに出てくる雑魚の顔ぶれ（並びの順にくり返す） */
const CHAPTER_MOBS: MobKind[][] = [
  ['goblin', 'goblin', 'bomber', 'goblin', 'orc'],
  ['skeleton', 'skeleton', 'goblin', 'bomber', 'skeleton', 'orc'],
  ['goblin', 'skeleton', 'bomber', 'orc', 'goblin', 'skeleton'],
  ['skeleton', 'bomber', 'orc', 'skeleton', 'goblin', 'orc'],
  ['orc', 'goblin', 'bomber', 'skeleton', 'orc', 'bomber'],
  ['orc', 'skeleton', 'bomber', 'orc', 'skeleton', 'bomber'],
];

export const STORY_SWARM = {
  /** 群れにしないステージ（はじめての戦闘の案内があるので、今までどおり） */
  skip: ['1-1'] as string[],
  /** 雑魚だけの波の数：第1章は2、その後は3 */
  wavesCh1: 2,
  waves: 3,
  /** 1つの波の雑魚の数：基本 + ステージ番号の半分 + 章。上限 */
  perWaveBase: 5,
  perWaveMax: 15,
  /** 最後の波（元の敵）に混ぜる雑魚の割合 */
  lastWaveMix: 0.5,
  /** 章が1つ進むごとの雑魚の強さ */
  scalePerChapter: 0.3,
  /** ★3 のターン数：元の目標に足す（雑魚の波1つごと・雑魚何体ごとに1） */
  goalPerWave: 2,
  goalMobsPerTurn: 4,
};

/** ステージID（'3-4'）から章とステージ番号 */
function chapterOf(id: string): { ch: number; no: number } {
  const [c, n] = id.split('-').map((v) => parseInt(v, 10));
  return { ch: Math.max(1, c || 1), no: Math.max(1, n || 1) };
}

/** ストーリーのステージを群れにするか */
export function isSwarmStage(id: string): boolean {
  return !STORY_SWARM.skip.includes(id);
}

/** ストーリーのステージの敵の並び（群れ）。群れにしないステージは元の敵だけ */
export function storySwarmEnemies(id: string, enemies: { id: TankId; level?: number; stars?: number }[]): SwarmEnemy[] {
  const base = enemies.map((e) => ({ tankId: e.id, level: e.level, stars: e.stars }));
  if (!isSwarmStage(id)) return base;
  const { ch, no } = chapterOf(id);
  const pool = CHAPTER_MOBS[Math.min(CHAPTER_MOBS.length, ch) - 1];
  const waves = ch <= 1 ? STORY_SWARM.wavesCh1 : STORY_SWARM.waves;
  const per = Math.min(STORY_SWARM.perWaveMax, STORY_SWARM.perWaveBase + Math.floor(no / 2) + ch);
  const scale = Math.round((1 + STORY_SWARM.scalePerChapter * (ch - 1)) * 100) / 100;
  const out: SwarmEnemy[] = [];
  let k = no;
  const mob = (wave: number): SwarmEnemy => ({ tankId: MOBS_LOOK[pool[k++ % pool.length]], mob: pool[(k - 1) % pool.length], wave, mobScale: scale });
  for (let w = 0; w < waves; w++) for (let i = 0; i < per; i++) out.push(mob(w));
  // 最後の波：元の敵と、雑魚を少し
  for (const e of base) out.push({ ...e, wave: waves });
  for (let i = 0; i < Math.round(per * STORY_SWARM.lastWaveMix); i++) out.push(mob(waves));
  return out;
}

/** ★3 の目標ターン数（群れのステージは長くなる分を足す） */
export function storyTurnGoal(id: string, turnGoal: number, enemies: { id: TankId }[]): number {
  if (!isSwarmStage(id)) return turnGoal;
  const list = storySwarmEnemies(id, enemies);
  const mobs = list.filter((e) => e.mob).length;
  const waves = Math.max(...list.map((e) => e.wave ?? 0));
  return turnGoal + waves * STORY_SWARM.goalPerWave + Math.ceil(mobs / STORY_SWARM.goalMobsPerTurn);
}

/** 雑魚の見た目（UnitSetup.tankId に入れておく。戦闘では MOBS の look が使われる） */
const MOBS_LOOK: Record<MobKind, TankId> = { goblin: 'goblin_shield', skeleton: 'skeleton_warrior', bomber: 'goblin_bomber', orc: 'orc_warrior' };
