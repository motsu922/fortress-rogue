import type { DelayKey } from './delays';

export type WeaponId = 'normal' | 'split' | 'terrain' | 'howitzer' | 'piercer' | 'bouncer' | 'quake' | 'rail' | 'thunder' | 'meteor' | 'double' | 'bulwark' | 'repair' | 'rally' | 'airstrike';
/** 地形破壊形状。新しい形状は terrain/terrain.ts の carve に追加する。 */
export type CraterShape = 'circle' | 'drill' | 'wide';
/** 弾の振る舞い。新武器（貫通・跳弾・重力弾など）は combat/weaponBehaviors.ts に登録して追加する。 */
export type BehaviorId = 'standard' | 'split' | 'bounce' | 'pierce' | 'meteor' | 'airstrike';

export interface WarheadDef {
  damage: number;
  blastRadius: number; // ダメージ半径
  craterRadius: number; // 地形破壊半径
  craterShape: CraterShape;
  /** 岩盤を掘る力（0〜1）。1で岩も土と同様に削る */
  rockPower: number;
  /** 雷撃：着弾点から range 内で最も近い敵へ連鎖ダメージ */
  chain?: { range: number; damage: number };
  /** 修理：着弾点から radius 内の味方のHPを回復 */
  heal?: { radius: number; amount: number };
  /** 鼓舞：着弾点から radius 内の味方の攻撃力を actions 回の射撃の間 attack 倍 */
  buff?: { radius: number; attack: number; actions: number };
  /** 防壁：着弾点に幅 w・高さ h の壁を建てる */
  wall?: { w: number; h: number };
}

export interface SplitDef {
  count: number;
  spreadDeg: number; // 全体の拡散角
  /** 'apex' = 最高点で分裂, 'time' = 発射からtriggerTime秒後に分裂 */
  trigger: 'apex' | 'time';
  triggerTime: number;
  speedScale: number;
  child: WarheadDef;
}

export interface WeaponFx {
  color: number; // 弾の発光色
  trailColor: number;
  explosionScale: number;
  shake: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  short: string;
  description: string;
  delayKey: DelayKey;
  behavior: BehaviorId;
  muzzleSpeed: number; // パワー100時の初速 px/s
  mass: number; // 風の影響を質量で割る
  gravityScale: number;
  windFactor: number;
  warhead: WarheadDef;
  split?: SplitDef;
  /** 跳弾：地形で跳ね返る回数と反発係数 */
  bounce?: { count: number; restitution: number };
  /** 貫通：地形を貫いて進める距離(px) */
  pierce?: number;
  /** メテオ：最高点で真下へ急降下 */
  meteor?: { dropSpeed: number };
  /** 空爆：着弾点（信号弾）の上空から爆弾を投下する */
  airstrike?: { bombs: number; spacing: number; bomb: WarheadDef };
  /** 一斉射：同時に撃つ弾数と、2発目以降の角度・パワーのずれ */
  volley?: { count: number; angleStep: number; powerStep: number };
  fx: WeaponFx;
}

const CORE: Record<'normal' | 'split' | 'terrain', WeaponDef> = {
  normal: {
    id: 'normal',
    name: '通常弾',
    short: 'NORMAL',
    description: '標準的な放物線弾。安定した火力と地形破壊。',
    delayKey: 'normalShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 260, blastRadius: 34, craterRadius: 22, craterShape: 'circle', rockPower: 0.55 },
    fx: { color: 0xffd36b, trailColor: 0xffa040, explosionScale: 1, shake: 6 },
  },
  split: {
    id: 'split',
    name: '分裂弾',
    short: 'SPLIT',
    description: '最高点で5発に分裂し広範囲を制圧。風の影響を受けやすい。',
    delayKey: 'splitShot',
    behavior: 'split',
    muzzleSpeed: 520,
    mass: 0.8,
    gravityScale: 1,
    windFactor: 1.15,
    warhead: { damage: 90, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.4 },
    split: {
      count: 5,
      spreadDeg: 34,
      trigger: 'apex',
      triggerTime: 1.2,
      speedScale: 1,
      child: { damage: 105, blastRadius: 24, craterRadius: 13, craterShape: 'circle', rockPower: 0.4 },
    },
    fx: { color: 0x7dfcff, trailColor: 0x40c8ff, explosionScale: 0.7, shake: 4 },
  },
  terrain: {
    id: 'terrain',
    name: '地形破壊弾',
    short: 'DRILL',
    description: '大きく深く地形を抉る。敵の足場を崩して落下させる戦術向け。',
    delayKey: 'terrainShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1.4,
    gravityScale: 1.05,
    windFactor: 0.7,
    warhead: { damage: 110, blastRadius: 30, craterRadius: 40, craterShape: 'drill', rockPower: 1 },
    fx: { color: 0xff5cf0, trailColor: 0xb04dff, explosionScale: 1.35, shake: 9 },
  },
};

// ---------- 機体ごとの専用武器 ----------
const SIGNATURE: Record<Exclude<WeaponId, 'normal' | 'split' | 'terrain'>, WeaponDef> = {
  howitzer: {
    id: 'howitzer',
    name: '榴弾砲',
    short: 'HOWITZER',
    description: '重く山なりに飛ぶ大口径弾。爆風が広く、風の影響をほとんど受けない。',
    delayKey: 'howitzerShot',
    behavior: 'standard',
    muzzleSpeed: 570,
    mass: 2.4,
    gravityScale: 1.1,
    windFactor: 0.8,
    warhead: { damage: 280, blastRadius: 50, craterRadius: 26, craterShape: 'circle', rockPower: 0.7 },
    fx: { color: 0xff8a3d, trailColor: 0xff5a20, explosionScale: 1.5, shake: 11 },
  },
  piercer: {
    id: 'piercer',
    name: '貫通弾',
    short: 'PIERCER',
    description: '地形を最大45px貫いて進む高速弾。遮蔽物の向こうの敵を直撃できる。',
    delayKey: 'pierceShot',
    behavior: 'pierce',
    muzzleSpeed: 600,
    mass: 0.9,
    gravityScale: 0.9,
    windFactor: 0.6,
    pierce: 45,
    warhead: { damage: 200, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.8 },
    fx: { color: 0x9affea, trailColor: 0x40e0c0, explosionScale: 0.8, shake: 5 },
  },
  bouncer: {
    id: 'bouncer',
    name: '跳弾',
    short: 'BOUNCER',
    description: '地形で1回跳ね返ってから爆発。壁や屋根の裏を狙える。',
    delayKey: 'bounceShot',
    behavior: 'bounce',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    bounce: { count: 1, restitution: 0.72 },
    warhead: { damage: 250, blastRadius: 32, craterRadius: 18, craterShape: 'circle', rockPower: 0.5 },
    fx: { color: 0xffe14d, trailColor: 0xffb020, explosionScale: 1, shake: 6 },
  },
  quake: {
    id: 'quake',
    name: '震撃弾',
    short: 'QUAKE',
    description: '着弾点の地面を横に広く平らに削る。敵の足場を下げ、斜面を崩す。',
    delayKey: 'quakeShot',
    behavior: 'standard',
    muzzleSpeed: 540,
    mass: 1.6,
    gravityScale: 1,
    windFactor: 0.8,
    warhead: { damage: 210, blastRadius: 50, craterRadius: 30, craterShape: 'wide', rockPower: 0.9 },
    fx: { color: 0xc8a060, trailColor: 0xa07a40, explosionScale: 1.4, shake: 14 },
  },
  rail: {
    id: 'rail',
    name: 'レールガン',
    short: 'RAIL',
    description: '超高速でほぼ一直線に飛ぶ。風の影響を受けない精密狙撃用。爆風は小さい。',
    delayKey: 'railShot',
    behavior: 'standard',
    muzzleSpeed: 980,
    mass: 1,
    gravityScale: 0.32,
    windFactor: 0,
    warhead: { damage: 325, blastRadius: 18, craterRadius: 9, craterShape: 'circle', rockPower: 0.6 },
    fx: { color: 0x7ad8ff, trailColor: 0xffffff, explosionScale: 0.7, shake: 6 },
  },
  thunder: {
    id: 'thunder',
    name: '雷撃弾',
    short: 'THUNDER',
    description: '着弾点から110px以内で最も近い敵に雷が連鎖する。遮蔽物の陰にも届く。',
    delayKey: 'thunderShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 170, blastRadius: 28, craterRadius: 14, craterShape: 'circle', rockPower: 0.5, chain: { range: 110, damage: 120 } },
    fx: { color: 0xb0a0ff, trailColor: 0x7a6aff, explosionScale: 1, shake: 7 },
  },
  meteor: {
    id: 'meteor',
    name: 'メテオ弾',
    short: 'METEOR',
    description: '最高点で真下へ急降下する巨大弾。屋根も地面もまとめて叩き割る。',
    delayKey: 'meteorShot',
    behavior: 'meteor',
    muzzleSpeed: 720,
    mass: 2,
    gravityScale: 1,
    windFactor: 0.9,
    meteor: { dropSpeed: 520 },
    warhead: { damage: 320, blastRadius: 44, craterRadius: 24, craterShape: 'drill', rockPower: 1 },
    fx: { color: 0xff6a2a, trailColor: 0xff3000, explosionScale: 1.7, shake: 16 },
  },
  double: {
    id: 'double',
    name: '二連射',
    short: 'DOUBLE',
    description: '少しずつ角度とパワーを変えた2発を同時に撃つ（ダブルショット）。',
    delayKey: 'doubleShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    volley: { count: 2, angleStep: 1.5, powerStep: -2 },
    warhead: { damage: 230, blastRadius: 28, craterRadius: 16, craterShape: 'circle', rockPower: 0.5 },
    fx: { color: 0xff4d8a, trailColor: 0xff2a6a, explosionScale: 0.9, shake: 6 },
  },
  bulwark: {
    id: 'bulwark',
    name: '防壁弾',
    short: 'BULWARK',
    description: '着弾点に高さ44pxの防壁を建てる。味方の盾にも、敵の射線封じにも使える。',
    delayKey: 'wallShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1.4,
    gravityScale: 1,
    windFactor: 0.7,
    warhead: { damage: 70, blastRadius: 18, craterRadius: 0, craterShape: 'circle', rockPower: 0, wall: { w: 9, h: 44 } },
    fx: { color: 0x7af0ff, trailColor: 0x40c0ff, explosionScale: 0.6, shake: 4 },
  },
  repair: {
    id: 'repair',
    name: '修理弾',
    short: 'REPAIR',
    description: '着弾点から60px以内の味方のHPを200回復する（敵には効かない）。',
    delayKey: 'supportShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.9,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, heal: { radius: 60, amount: 200 } },
    fx: { color: 0x6dff8a, trailColor: 0x30d060, explosionScale: 0.5, shake: 0 },
  },
  rally: {
    id: 'rally',
    name: '鼓舞弾',
    short: 'RALLY',
    description: '着弾点から80px以内の味方の攻撃力を、次の2回の射撃まで1.3倍にする。',
    delayKey: 'supportShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.9,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, buff: { radius: 80, attack: 1.3, actions: 2 } },
    fx: { color: 0xffb030, trailColor: 0xff8a20, explosionScale: 0.5, shake: 0 },
  },
  airstrike: {
    id: 'airstrike',
    name: '空爆',
    short: 'AIRSTRIKE',
    description: '信号弾の着弾点に爆撃機を呼び、上空から爆弾5発を一列に投下する。屋根の下には届きにくい。',
    delayKey: 'airstrikeShot',
    behavior: 'airstrike',
    muzzleSpeed: 520,
    mass: 0.8,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0 },
    airstrike: { bombs: 5, spacing: 24, bomb: { damage: 150, blastRadius: 30, craterRadius: 17, craterShape: 'circle', rockPower: 0.6 } },
    fx: { color: 0xff5a3d, trailColor: 0xffffff, explosionScale: 1.1, shake: 9 },
  },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = { ...CORE, ...SIGNATURE };

export const WEAPON_LIST: WeaponDef[] = Object.values(WEAPONS);
