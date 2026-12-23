import type { TankDef, TankId } from './tanks';

/**
 * 群れ（ストーリーの雑魚。DECISIONS 337）。
 * 雑魚は戦闘のユニット（TankState）だが手番を持たない。ATB の時計が進んでいる間（ゲージが溜まっている間）に
 * 近い味方へ歩いて行き、届いたら一定の間隔で殴る。わざの爆風・直撃・連鎖などは英雄と同じ仕組みで当たる。
 * 釣り合いの数値はここだけで変える。
 */
export type MobKind = 'goblin' | 'skeleton' | 'bomber' | 'orc' | 'wolf' | 'harpy' | 'slime' | 'shield' | 'archer' | 'king_slime' | 'mimic' | 'gem_lizard' | 'azure_lizard' | 'crystal_king';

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
  /** 空を飛ぶ：地形の上をこの高さで飛び、段差に関係なく近づく。届いたら舞い降りてつつく（DECISIONS 341） */
  fly?: number;
  /** 跳ねて進む：この間隔（秒）で前へ跳ぶ。跳んでいない間は止まっている（DECISIONS 345） */
  hop?: number;
  /** 盾：正面（向いている側）の、頭より下への直撃をこの倍率に減らす。上からの弾・爆風は防げない（DECISIONS 349） */
  shield?: number;
  /** 弓：相手からこの横の距離まで近づいたら止まり、矢を射る（DECISIONS 349） */
  ranged?: number;
  /** 分かれる：HPで倒れると、この雑魚が count 体その場に出てくる（落ちたときは出ない。DECISIONS 349） */
  split?: { kind: MobKind; count: number };
  /** 宝箱（ミミック）：動かず攻撃もしない。倒すと必ず SR 以上の装備を落とす。波の全滅・勝ち負けには数えない（DECISIONS 349） */
  treasure?: boolean;
  /**
   * レア敵（DECISIONS 478）：段（1〜3）・殻（頭以外へのダメージの倍率）・味方の手番が flee 回たつと逃げる・
   * 逃げ足（味方から離れる）・子分を呼ぶ。倒したときのごほうびは data/rare.ts
   */
  rare?: { tier: 1 | 2 | 3; shell: number; flee: number; calls?: { kind: MobKind; count: number } };
}

export const MOBS: Record<MobKind, MobDef> = {
  // DECISIONS 349：盾の絵は盾ゴブリンに回し、ふつうのゴブリンは呪術師の絵にした
  goblin: { kind: 'goblin', look: 'goblin_shaman', name: 'ゴブリン', maxHp: 140, attack: 30, every: 1.2, speed: 90 },
  skeleton: { kind: 'skeleton', look: 'skeleton_warrior', name: '骸骨兵', maxHp: 120, attack: 34, every: 1.4, speed: 75 }, // 起き上がりはやめた（有輝さん「起き上がりは基本廃止で」。DECISIONS 670）
  bomber: { kind: 'bomber', look: 'goblin_bomber', name: '爆弾ゴブリン', maxHp: 90, attack: 0, every: 1, speed: 120, bomb: { damage: 110, radius: 44 } },
  orc: { kind: 'orc', look: 'orc_warrior', name: 'オーク', maxHp: 420, attack: 70, every: 1.6, speed: 60 },
  // DECISIONS 341：速い狼（体力は低いが、すぐ届いて小刻みに噛む）・空を飛ぶハーピー（段差も穴も越えてくる）
  wolf: { kind: 'wolf', look: 'wolf', name: '灰色狼', maxHp: 90, attack: 18, every: 0.7, speed: 210 },
  // DECISIONS 345：序盤のスライム。いちばん弱い。跳ねて進む（平均するとゴブリンより遅い）
  slime: { kind: 'slime', look: 'slime', name: 'スライム', maxHp: 70, attack: 14, every: 1.1, speed: 120, hop: 0.9 },
  harpy: { kind: 'harpy', look: 'harpy', name: 'ハーピー', maxHp: 110, attack: 26, every: 1.2, speed: 130, fly: 34 },
  // DECISIONS 349：倒し方を変えないといけない雑魚
  shield: { kind: 'shield', look: 'goblin_shield', name: '盾ゴブリン', maxHp: 150, attack: 26, every: 1.3, speed: 70, shield: 0.2 },
  archer: { kind: 'archer', look: 'goblin_archer', name: 'ゴブリン弓兵', maxHp: 80, attack: 18, every: 2, speed: 85, ranged: 190 },
  king_slime: { kind: 'king_slime', look: 'king_slime', name: 'キングスライム', maxHp: 300, attack: 30, every: 1.3, speed: 110, hop: 1.3, split: { kind: 'slime', count: 2 } },
  mimic: { kind: 'mimic', look: 'mimic', name: 'ミミック', maxHp: 220, attack: 0, every: 1, speed: 0, treasure: true },
  // レア敵（DECISIONS 478。数値は仮）：殴らない。硬い殻で頭以外はほとんど効かず、しばらくすると逃げる
  gem_lizard: { kind: 'gem_lizard', look: 'gem_lizard', name: '宝晶トカゲ', maxHp: 160, attack: 0, every: 1, speed: 70, treasure: true, rare: { tier: 1, shell: 0.06, flee: 3 } },
  azure_lizard: { kind: 'azure_lizard', look: 'azure_lizard', name: '蒼晶トカゲ', maxHp: 220, attack: 0, every: 1, speed: 110, hop: 0.8, treasure: true, rare: { tier: 2, shell: 0.04, flee: 2 } },
  crystal_king: { kind: 'crystal_king', look: 'crystal_king', name: '晶王竜', maxHp: 700, attack: 0, every: 1, speed: 55, treasure: true, rare: { tier: 3, shell: 0.03, flee: 4, calls: { kind: 'gem_lizard', count: 2 } } },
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
  /** 空を飛ぶ雑魚が殴るときの高さ（地面からの px。DECISIONS 341） */
  SWOOP_HOVER: 8,
  /** スライムが跳ぶときの上向きの速さ（px/秒。DECISIONS 345） */
  SLIME_HOP_VY: 150,
  /** 弓兵の矢が届くまでの秒（矢が飛ぶ見た目の時間。ダメージは射た時に入る） */
  ARROW_SECONDS: 0.45,
  /** 宝箱（ミミック）を置くステージ：(章 + ステージ番号) をこの数で割った余りが 0 の所に1体（DECISIONS 349） */
  MIMIC_EVERY: 3,
  /** 群れのステージで始めから出る元の敵が、最初に動くまでに待つ手番の数（DECISIONS 351） */
  ELITE_START_DELAY: 2,
  /** 次の波が来たとき、生きている味方の体力が最大のこの割合だけ戻る（DECISIONS 342） */
  WAVE_HEAL: 0.3,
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
    reviveTurns: m.reviveTurns,
    flying: m.fly !== undefined ? true : undefined,
    hoverHeight: m.fly,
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
  /** 分かれて出てくる子（親はこの並びの i + splitFrom 番目。DECISIONS 349） */
  splitFrom?: number;
}

/**
 * ステージごとの雑魚の顔ぶれ（並びの順にくり返す。DECISIONS 341）。
 * 場所と話に合わせる：序盤（第1章）はスライム中心（山場にキングスライム）、ゴブリンの多い所に盾ゴブリン・弓兵（DECISIONS 349）、月夜・丘は狼、空はハーピー、墓・砦は骸骨。ここに無いステージは章の顔ぶれ
 */
const STAGE_MOBS: Record<string, MobKind[]> = {
  '1-2': ['slime', 'slime', 'slime', 'slime'],
  '1-3': ['slime', 'slime', 'goblin', 'slime'],
  '1-4': ['slime', 'wolf', 'slime', 'king_slime', 'goblin'],
  '1-5': ['slime', 'goblin', 'slime', 'harpy', 'slime'],
  '1-6': ['slime', 'goblin', 'slime', 'bomber', 'slime', 'king_slime'],
  '2-1': ['wolf', 'wolf', 'shield', 'wolf'],
  '2-2': ['skeleton', 'skeleton', 'skeleton', 'orc'],
  '2-3': ['skeleton', 'harpy', 'skeleton', 'bomber'],
  '2-4': ['skeleton', 'skeleton', 'bomber', 'orc', 'skeleton'],
  '2-5': ['harpy', 'shield', 'archer', 'bomber', 'skeleton'],
  '2-6': ['skeleton', 'wolf', 'skeleton', 'orc', 'wolf'],
  '3-1': ['harpy', 'harpy', 'harpy', 'bomber'],
  '3-2': ['harpy', 'wolf', 'harpy', 'wolf'],
  '3-3': ['skeleton', 'shield', 'bomber', 'skeleton', 'archer'],
  '3-4': ['skeleton', 'skeleton', 'orc', 'skeleton', 'bomber'],
  '3-5': ['wolf', 'harpy', 'orc', 'wolf', 'skeleton'],
  '3-6': ['harpy', 'skeleton', 'orc', 'harpy', 'bomber'],
  '4-1': ['wolf', 'shield', 'wolf', 'archer'],
  '4-2': ['harpy', 'harpy', 'wolf', 'harpy'],
  '4-3': ['wolf', 'wolf', 'wolf', 'orc'],
  '4-4': ['skeleton', 'wolf', 'skeleton', 'bomber', 'skeleton'],
  '4-5': ['wolf', 'skeleton', 'harpy', 'orc', 'bomber'],
  '4-6': ['harpy', 'wolf', 'orc', 'harpy', 'skeleton'],
  '5-1': ['shield', 'bomber', 'archer', 'goblin', 'shield'],
  '5-2': ['goblin', 'harpy', 'archer', 'bomber', 'orc'],
  '5-3': ['wolf', 'harpy', 'wolf', 'orc'],
  '5-4': ['orc', 'archer', 'shield', 'orc', 'bomber'],
  '5-5': ['skeleton', 'wolf', 'harpy', 'skeleton', 'orc'],
  '5-6': ['orc', 'wolf', 'bomber', 'orc', 'harpy'],
  '6-1': ['wolf', 'skeleton', 'harpy', 'orc'],
  '6-2': ['harpy', 'harpy', 'harpy', 'wolf', 'harpy'],
  '6-3': ['skeleton', 'skeleton', 'orc', 'bomber', 'skeleton'],
  '6-4': ['orc', 'archer', 'harpy', 'shield', 'orc'],
  '6-5': ['harpy', 'wolf', 'harpy', 'skeleton', 'wolf'],
  '6-6': ['harpy', 'skeleton', 'orc', 'wolf', 'bomber', 'orc'],
};

/** ステージに出る雑魚の顔ぶれ */
export function stageMobs(id: string): MobKind[] {
  const { ch } = chapterOf(id);
  return STAGE_MOBS[id] ?? CHAPTER_MOBS[Math.min(CHAPTER_MOBS.length, ch) - 1];
}

/** 章ごとに出てくる雑魚の顔ぶれ（並びの順にくり返す。STAGE_MOBS に無いステージ用） */
const CHAPTER_MOBS: MobKind[][] = [
  ['slime', 'slime', 'goblin', 'slime', 'bomber'],
  ['skeleton', 'skeleton', 'goblin', 'bomber', 'skeleton', 'orc'],
  ['shield', 'skeleton', 'bomber', 'orc', 'archer', 'skeleton'],
  ['skeleton', 'bomber', 'orc', 'skeleton', 'goblin', 'orc'],
  ['orc', 'shield', 'bomber', 'archer', 'orc', 'skeleton'],
  ['orc', 'skeleton', 'bomber', 'orc', 'skeleton', 'bomber'],
  // 第三部：冥府（骸骨が中心。DECISIONS 413）
  ['skeleton', 'skeleton', 'wolf', 'skeleton', 'bomber', 'orc'],
  ['skeleton', 'harpy', 'skeleton', 'shield', 'skeleton', 'bomber'],
  ['skeleton', 'orc', 'skeleton', 'shield', 'bomber', 'skeleton'],
];

export const STORY_SWARM = {
  /** 群れをストーリーで使うか。やめた（DECISIONS 426：敵は最大6体、ステージごとの攻略のかぎ） */
  enabled: false,
  /** 群れにしないステージ（はじめての戦闘の案内があるので、今までどおり） */
  skip: ['1-1'] as string[],
  /** 波の数（雑魚は各波に入り、元の敵は最後の波に入る）。1つの波で全部が始めから出る（DECISIONS 351） */
  wavesCh1: 1,
  waves: 1,
  /** 1つの波の雑魚の数：基本 + ステージ番号の半分 + 章。上限 */
  perWaveBase: 5,
  perWaveMax: 10,
  /** 最後の波（元の敵）に混ぜる雑魚の割合 */
  lastWaveMix: 0,
  /** 章が1つ進むごとの雑魚の強さ */
  scalePerChapter: 0.3,
  /** ★3 のターン数：元の目標に足す（雑魚の波1つごと・雑魚何体ごとに1） */
  goalPerWave: 4,
  goalMobsPerTurn: 2.5,
  /** 群れのステージの元の敵（最後の波）のダメージの倍率（DECISIONS 344） */
  eliteDamage: 0.5,
};

/** ステージID（'3-4'）から章とステージ番号 */
function chapterOf(id: string): { ch: number; no: number } {
  const [c, n] = id.split('-').map((v) => parseInt(v, 10));
  return { ch: Math.max(1, c || 1), no: Math.max(1, n || 1) };
}

/** ストーリーのステージを群れにするか */
export function isSwarmStage(id: string): boolean {
  return STORY_SWARM.enabled && !STORY_SWARM.skip.includes(id);
}

/** ストーリーのステージの敵の並び（群れ）。群れにしないステージは元の敵だけ */
export function storySwarmEnemies(id: string, enemies: { id: TankId; level?: number; stars?: number }[]): SwarmEnemy[] {
  const base = enemies.map((e) => ({ tankId: e.id, level: e.level, stars: e.stars }));
  if (!isSwarmStage(id)) return base;
  const { ch, no } = chapterOf(id);
  const pool = stageMobs(id);
  const waves = ch <= 1 ? STORY_SWARM.wavesCh1 : STORY_SWARM.waves;
  const per = Math.min(STORY_SWARM.perWaveMax, STORY_SWARM.perWaveBase + Math.floor(no / 2) + ch);
  const scale = Math.round((1 + STORY_SWARM.scalePerChapter * (ch - 1)) * 100) / 100;
  const out: SwarmEnemy[] = [];
  let k = no;
  const push = (kind: MobKind, wave: number): void => {
    out.push({ tankId: MOBS_LOOK[kind], mob: kind, wave, mobScale: scale });
    // 分かれる雑魚（キングスライム）：子を親のすぐ後ろに並べておく（親が倒れるまで出てこない）
    const sp = MOBS[kind].split;
    if (sp) for (let j = 1; j <= sp.count; j++) out.push({ tankId: MOBS_LOOK[sp.kind], mob: sp.kind, wave, mobScale: scale, splitFrom: -j });
  };
  const mob = (wave: number): void => push(pool[k++ % pool.length], wave);
  for (let w = 0; w < waves; w++) for (let i = 0; i < per; i++) mob(w);
  // 宝箱（ミミック）：いくつかのステージに1体、始めから置いておく（DECISIONS 349）
  if ((ch + no) % SWARM.MIMIC_EVERY === 0) push('mimic', 0);
  // 元の敵は最後の波に入る（波が1つなら、始めから雑魚と一緒に出る。DECISIONS 351）
  const last = Math.max(0, waves - 1);
  for (const e of base) out.push({ ...e, ...(last > 0 ? { wave: last } : {}) });
  for (let i = 0; i < Math.round(per * STORY_SWARM.lastWaveMix); i++) mob(last);
  return out;
}

/** ★3 の目標ターン数（群れのステージは長くなる分を足す） */
export function storyTurnGoal(id: string, turnGoal: number, enemies: { id: TankId }[]): number {
  if (!isSwarmStage(id)) return turnGoal;
  const list = storySwarmEnemies(id, enemies);
  const mobs = list.filter((e) => e.mob && !MOBS[e.mob].treasure).length;
  const waves = Math.max(...list.map((e) => e.wave ?? 0));
  return turnGoal + waves * STORY_SWARM.goalPerWave + Math.ceil(mobs / STORY_SWARM.goalMobsPerTurn);
}

/** 雑魚の見た目（UnitSetup.tankId に入れておく。戦闘では MOBS の look が使われる） */
const MOBS_LOOK = Object.fromEntries(Object.values(MOBS).map((m) => [m.kind, m.look])) as Record<MobKind, TankId>;
