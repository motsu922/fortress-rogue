import type { WeaponId } from './weapons';

export type ChassisId = 'storm' | 'vulcan' | 'phantom' | 'guardian' | 'medic' | 'commander' | 'striker';
export type TankId =
  | ChassisId
  | 'storm_blaze'
  | 'vulcan_titan'
  | 'phantom_mirage'
  | 'storm_zenith'
  | 'vulcan_meteor'
  | 'phantom_nocturne'
  | 'guardian'
  | 'medic'
  | 'commander'
  | 'striker';
/** 役割の分類（HANGARの表示・敵編成の組み立てに使う） */
export type RoleClass = 'attacker' | 'tank' | 'support' | 'air'
export type Rarity = 'R' | 'SR' | 'SSR';
export type BarrelStyle = 'single' | 'thick' | 'long' | 'twin' | 'rail' | 'mortar' | 'brake';

/** 機体固有の配色（プレイヤー機に適用）。未指定ならチーム色 */
export interface TankPaletteDef {
  dark: string;
  mid: string;
  light: string;
  hi: string;
  accent: string;
  neon: number;
}

export interface LocalRect {
  /** 機体ローカル座標。x: 前方が正（向きで反転）, y: 接地点を0とし上が負 */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface TankDef {
  id: TankId;
  /** 車体形状（ドット絵の元になる基本機体） */
  chassis: ChassisId;
  rarity: Rarity;
  palette?: TankPaletteDef;
  /** 自弾への風の影響倍率（パイロット補正用、既定1） */
  windScale?: number;
  /** 弱点精密命中の倍率加算（パイロット補正用、既定0） */
  weakPointBonus?: number;
  /** 機体固有の特性（性能の個性） */
  trait: { name: string; text: string };
  /** 爆風・至近弾で受けるダメージ倍率 */
  blastTakenMult?: number;
  /** 直撃・弱点で受けるダメージ倍率 */
  directTakenMult?: number;
  /** 移動によるディレイの倍率 */
  moveDelayMult?: number;
  /** 射撃のディレイ倍率（移動分は含まない） */
  weaponDelayMult?: number;
  /** HPが半分以下のときの火力倍率 */
  berserk?: number;
  /** すべての弾で岩も削れる */
  rockBreaker?: boolean;
  /** 砲身の見た目 */
  barrelStyle: BarrelStyle;
  /** ジャンプ力の倍率（既定1） */
  jumpMult?: number;
  /** 役割の分類（既定 attacker） */
  roleClass?: RoleClass;
  /** 飛行ユニット：地形から hoverHeight 上を浮遊し、落下しない */
  flying?: boolean;
  hoverHeight?: number;
  /** 守護：radius 内の味方（自分以外）が受けるダメージを mult 倍 */
  auraGuard?: { radius: number; mult: number };
  /** 自分の手番開始時にHPを最大HPの割合で回復 */
  regen?: number;
  /** 号令：自分の手番開始時、radius 内の味方に攻撃 attack 倍（1回の射撃） */
  rallyAura?: { radius: number; attack: number };
  name: string;
  nameEn: string;
  role: string;
  description: string;
  maxHp: number;
  firepower: number; // 与ダメージ倍率
  armor: number; // 被ダメージ倍率（1未満で軽減）
  craterMult: number; // 地形破壊半径倍率
  moveRange: number; // 1行動あたりの移動可能距離(px)
  moveSpeed: number; // px/s
  climbMaxDeg: number; // 登坂可能角度
  delayMult: number; // ディレイ倍率
  initiative: number; // 初期ディレイ
  weapons: WeaponId[];
  hitbox: { w: number; h: number };
  weakPoints: LocalRect[];
  barrel: { pivotX: number; pivotY: number; length: number };
  /** UI表示用の評価値(1〜5) */
  ratings: { hp: number; power: number; mobility: number; delay: number };
  delayTrait: string;
}

const BASE: Record<ChassisId, TankDef> = {
  storm: {
    id: 'storm',
    chassis: 'storm',
    rarity: 'R',
    name: 'ストームタンク',
    nameEn: 'STORM',
    role: 'バランス型',
    description: '標準的な火力と移動力を備えた扱いやすい主力戦車。初心者向け。',
    maxHp: 1160,
    firepower: 1.1,
    armor: 1,
    craterMult: 1,
    moveRange: 120,
    moveSpeed: 48,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 20,
    weapons: ['normal', 'split', 'terrain'],
    trait: { name: '万能', text: '射撃のディレイ -8%・自弾が受ける風の影響 -15%' },
    windScale: 0.85,
    weaponDelayMult: 0.92,
    barrelStyle: 'single',
    hitbox: { w: 26, h: 16 },
    weakPoints: [{ x: -5, y: -17, w: 11, h: 4, label: '砲塔ハッチ' }],
    barrel: { pivotX: 2, pivotY: -14, length: 13 },
    ratings: { hp: 3, power: 3, mobility: 3, delay: 3 },
    delayTrait: '標準 ×1.00',
  },
  vulcan: {
    id: 'vulcan',
    chassis: 'vulcan',
    rarity: 'R',
    name: 'バルカンキャノン',
    nameEn: 'VULCAN',
    role: '重砲撃型',
    description: '高火力・高耐久の重戦車。動きは鈍く行動間隔も長いが、地形を大きく抉る。',
    maxHp: 1150,
    firepower: 1.2,
    armor: 1,
    craterMult: 1.3,
    moveRange: 60,
    moveSpeed: 26,
    climbMaxDeg: 40,
    delayMult: 1.3,
    initiative: 45,
    weapons: ['normal', 'howitzer', 'terrain'],
    jumpMult: 0.75,
    trait: { name: '重装甲', text: '爆風・至近弾で受けるダメージ -20%' },
    blastTakenMult: 0.8,
    barrelStyle: 'thick',
    hitbox: { w: 32, h: 19 },
    weakPoints: [{ x: -16, y: -19, w: 7, h: 6, label: '後部機関' }],
    barrel: { pivotX: 4, pivotY: -16, length: 16 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.30',
  },
  phantom: {
    id: 'phantom',
    chassis: 'phantom',
    rarity: 'R',
    name: 'ファントム',
    nameEn: 'PHANTOM',
    role: '軽戦車型',
    description: '高機動・低ディレイの軽戦車。耐久は低いが、位置取りと連続行動で翻弄する。',
    maxHp: 720,
    firepower: 0.9,
    armor: 1,
    craterMult: 0.9,
    moveRange: 230,
    moveSpeed: 84,
    climbMaxDeg: 62,
    delayMult: 0.68,
    initiative: 0,
    weapons: ['normal', 'piercer', 'split'],
    jumpMult: 1.35,
    trait: { name: '疾風', text: '移動によるディレイ増加が半分' },
    moveDelayMult: 0.5,
    barrelStyle: 'long',
    hitbox: { w: 24, h: 13 },
    weakPoints: [{ x: -2, y: -14, w: 7, h: 4, label: 'センサー' }],
    barrel: { pivotX: 2, pivotY: -11, length: 15 },
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '俊敏 ×0.68',
  },

  guardian: {
    id: 'guardian',
    chassis: 'guardian',
    rarity: 'R',
    roleClass: 'tank',
    name: 'ガーディアン',
    nameEn: 'GUARDIAN',
    role: '壁役',
    description: '分厚い装甲の盾役。防壁弾で遮蔽物を建て、そばの味方を守る。火力は低い。',
    maxHp: 1700,
    firepower: 0.75,
    armor: 0.85,
    craterMult: 0.9,
    moveRange: 70,
    moveSpeed: 30,
    climbMaxDeg: 42,
    delayMult: 1.15,
    initiative: 40,
    weapons: ['normal', 'bulwark', 'terrain'],
    trait: { name: '守護', text: '周囲90pxの味方（自分以外）が受けるダメージ -25%' },
    auraGuard: { radius: 90, mult: 0.75 },
    jumpMult: 0.8,
    barrelStyle: 'thick',
    hitbox: { w: 30, h: 18 },
    weakPoints: [{ x: 6, y: -19, w: 7, h: 5, label: 'センサー' }],
    barrel: { pivotX: 4, pivotY: -15, length: 13 },
    ratings: { hp: 5, power: 1, mobility: 1, delay: 2 },
    delayTrait: '重い ×1.15',
  },
  medic: {
    id: 'medic',
    chassis: 'medic',
    rarity: 'R',
    roleClass: 'support',
    name: 'メディック',
    nameEn: 'MEDIC',
    role: '回復役',
    description: '修理弾で味方を回復する支援機。足が速く、前線と後方を行き来できる。',
    maxHp: 900,
    firepower: 0.75,
    armor: 1,
    craterMult: 0.9,
    moveRange: 160,
    moveSpeed: 60,
    climbMaxDeg: 55,
    delayMult: 0.9,
    initiative: 15,
    weapons: ['normal', 'repair', 'split'],
    trait: { name: '応急修理', text: '自分の手番開始時、自分のHPを5%回復' },
    regen: 0.05,
    jumpMult: 1.1,
    barrelStyle: 'single',
    hitbox: { w: 26, h: 15 },
    weakPoints: [{ x: -4, y: -16, w: 9, h: 4, label: '医療ユニット' }],
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 2, power: 1, mobility: 4, delay: 4 },
    delayTrait: '軽快 ×0.90',
  },
  commander: {
    id: 'commander',
    chassis: 'commander',
    rarity: 'SR',
    roleClass: 'support',
    name: 'コマンダー',
    nameEn: 'COMMANDER',
    role: 'バフ役',
    description: '指揮通信車。鼓舞弾と号令で味方の攻撃力を引き上げる。',
    maxHp: 1000,
    firepower: 0.85,
    armor: 1,
    craterMult: 1,
    moveRange: 130,
    moveSpeed: 50,
    climbMaxDeg: 50,
    delayMult: 0.85,
    initiative: 10,
    weapons: ['normal', 'rally', 'split'],
    trait: { name: '号令', text: '自分の手番開始時、周囲100pxの味方の攻撃力を次の射撃まで1.1倍' },
    rallyAura: { radius: 100, attack: 1.1 },
    barrelStyle: 'brake',
    hitbox: { w: 28, h: 16 },
    weakPoints: [{ x: -12, y: -22, w: 5, h: 6, label: 'アンテナ基部' }],
    barrel: { pivotX: 4, pivotY: -13, length: 13 },
    ratings: { hp: 3, power: 2, mobility: 3, delay: 4 },
    delayTrait: '指揮 ×0.85',
  },
  striker: {
    id: 'striker',
    chassis: 'striker',
    rarity: 'SSR',
    roleClass: 'air',
    name: 'ストライカー',
    nameEn: 'STRIKER',
    role: '戦闘機',
    description: '地表から浮いて飛ぶ戦闘機。奈落の上も飛べ、空爆で屋根のない敵をまとめて叩く。装甲は薄い。',
    maxHp: 680,
    firepower: 1,
    armor: 1.05,
    craterMult: 0.9,
    moveRange: 260,
    moveSpeed: 92,
    climbMaxDeg: 90,
    delayMult: 0.8,
    initiative: 5,
    weapons: ['normal', 'airstrike', 'double'],
    trait: { name: '飛行', text: '地表から浮いて移動し、奈落にも落ちない（ジャンプ不可）' },
    flying: true,
    hoverHeight: 64,
    barrelStyle: 'long',
    hitbox: { w: 28, h: 12 },
    weakPoints: [{ x: 4, y: -11, w: 7, h: 4, label: 'コクピット' }],
    barrel: { pivotX: 6, pivotY: -6, length: 12 },
    ratings: { hp: 1, power: 3, mobility: 5, delay: 4 },
    delayTrait: '高速 ×0.80',
  },
};

function variant(base: ChassisId, d: Partial<TankDef> & Pick<TankDef, 'id' | 'name' | 'nameEn' | 'rarity' | 'description'>): TankDef {
  const b = BASE[base];
  return { ...b, ...d, chassis: base, ratings: { ...b.ratings, ...d.ratings } };
}

/** ガチャで入手できる派生機体（性能差は控えめ。腕前で覆せる範囲に留める） */
const VARIANTS: TankDef[] = [
  variant('storm', {
    id: 'storm_blaze',
    name: 'ストーム・ブレイズ',
    nameEn: 'STORM BLAZE',
    rarity: 'SR',
    role: '攻撃型',
    description: '砲身を強化したストームの攻撃仕様。火力がわずかに高い。',
    firepower: 1.05,
    maxHp: 980,
    ratings: { hp: 3, power: 4, mobility: 3, delay: 3 },
    weapons: ['normal', 'bouncer', 'split'],
    trait: { name: '闘志', text: 'HPが半分以下になると火力 +15%' },
    berserk: 1.15,
    windScale: 1,
    weaponDelayMult: 1,
    barrel: { pivotX: 2, pivotY: -14, length: 13 },
    barrelStyle: 'twin',
    palette: { dark: '#7a2a10', mid: '#c4501f', light: '#f08a3a', hi: '#ffd0a0', accent: '#ffe14d', neon: 0xff9a3d },
  }),
  variant('vulcan', {
    id: 'vulcan_titan',
    name: 'バルカン・タイタン',
    nameEn: 'VULCAN TITAN',
    rarity: 'SR',
    role: '要塞型',
    description: '追加装甲を施したバルカン。さらに打たれ強いが、さらに鈍重。',
    maxHp: 1110,
    delayMult: 1.25,
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.25',
    weapons: ['normal', 'quake', 'terrain'],
    trait: { name: '鉄壁', text: '直撃・弱点で受けるダメージ -20%（爆風 -15%）' },
    directTakenMult: 0.8,
    blastTakenMult: 0.85,
    barrel: { pivotX: 4, pivotY: -17, length: 17 },
    barrelStyle: 'brake',
    palette: { dark: '#2a3a2a', mid: '#4a6a3a', light: '#7a9a4a', hi: '#c8e08a', accent: '#ffd24d', neon: 0xb8f060 },
  }),
  variant('phantom', {
    id: 'phantom_mirage',
    name: 'ファントム・ミラージュ',
    nameEn: 'PHANTOM MIRAGE',
    rarity: 'SR',
    role: '偵察型',
    description: '軽量化で移動力を伸ばしたファントム。戦場を縦横に駆ける。',
    moveRange: 220,
    moveSpeed: 80,
    maxHp: 870,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    weapons: ['normal', 'rail', 'split'],
    trait: { name: '精密照準', text: '弱点精密命中の倍率 +0.25' },
    weakPointBonus: 0.25,
    moveDelayMult: 1,
    barrel: { pivotX: 2, pivotY: -11, length: 20 },
    barrelStyle: 'rail',
    palette: { dark: '#14505a', mid: '#1f8a8a', light: '#3ac8c0', hi: '#b0fff0', accent: '#ffffff', neon: 0x5affe0 },
  }),
  variant('storm', {
    id: 'storm_zenith',
    name: 'ストーム・ゼニス',
    nameEn: 'STORM ZENITH',
    rarity: 'SSR',
    role: '万能型',
    description: '全性能を一段引き上げた黄金のストーム。癖がなく誰でも強い。',
    maxHp: 1040,
    firepower: 1.03,
    delayMult: 0.97,
    moveRange: 130,
    ratings: { hp: 4, power: 4, mobility: 3, delay: 4 },
    delayTrait: '軽快 ×0.97',
    weapons: ['normal', 'thunder', 'split'],
    trait: { name: '指揮官', text: '射撃のディレイ -10%' },
    weaponDelayMult: 0.9,
    windScale: 1,
    barrel: { pivotX: 2, pivotY: -14, length: 14 },
    barrelStyle: 'brake',
    palette: { dark: '#6a4a10', mid: '#b88a20', light: '#f0c840', hi: '#fff4b0', accent: '#ffffff', neon: 0xffd84d },
  }),
  variant('vulcan', {
    id: 'vulcan_meteor',
    name: 'バルカン・メテオ',
    nameEn: 'VULCAN METEOR',
    rarity: 'SSR',
    role: '殲滅型',
    description: '地殻破砕砲を積んだバルカン。着弾地点を大きく消し飛ばし、敵を奈落へ落とす。',
    craterMult: 1.55,
    firepower: 1.12,
    maxHp: 1000,
    ratings: { hp: 4, power: 5, mobility: 1, delay: 1 },
    weapons: ['normal', 'meteor', 'terrain'],
    trait: { name: '地殻破砕', text: 'すべての弾で岩盤も削れる' },
    rockBreaker: true,
    blastTakenMult: 1,
    barrel: { pivotX: 4, pivotY: -16, length: 12 },
    barrelStyle: 'mortar',
    palette: { dark: '#2a1040', mid: '#5a2080', light: '#9a40c0', hi: '#e0a0ff', accent: '#ff5a3d', neon: 0xd060ff },
  }),
  variant('phantom', {
    id: 'phantom_nocturne',
    name: 'ファントム・ノクターン',
    nameEn: 'PHANTOM NOCTURNE',
    rarity: 'SSR',
    role: '強襲型',
    description: '夜間強襲用のファントム。行動間隔がさらに短く、連続行動で畳みかける。',
    delayMult: 0.72,
    maxHp: 800,
    moveRange: 200,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '迅速 ×0.72',
    weapons: ['normal', 'double', 'piercer'],
    trait: { name: '残像', text: '爆風・至近弾で受けるダメージ -25%（移動ディレイ半減は失う）' },
    blastTakenMult: 0.75,
    moveDelayMult: 1,
    barrel: { pivotX: 2, pivotY: -11, length: 15 },
    barrelStyle: 'twin',
    palette: { dark: '#101020', mid: '#24243a', light: '#3a3a5a', hi: '#8a8ab0', accent: '#ff3d6a', neon: 0xff4d8a },
  }),
];

// 並び順：基本3機体 → 派生機体 → 支援・特殊機（HANGAR・ガチャの表示順）
export const TANKS: Record<TankId, TankDef> = {
  storm: BASE.storm,
  vulcan: BASE.vulcan,
  phantom: BASE.phantom,
  ...Object.fromEntries(VARIANTS.map((v) => [v.id, v])),
  guardian: BASE.guardian,
  medic: BASE.medic,
  commander: BASE.commander,
  striker: BASE.striker,
} as Record<TankId, TankDef>;

export const TANK_LIST: TankDef[] = Object.values(TANKS);
/** 基本3機体（敵機・タイトル表示用） */
export const BASE_TANKS: TankDef[] = [BASE.storm, BASE.vulcan, BASE.phantom];
/** 支援・特殊機（敵チームにも混ざる） */
export const SUPPORT_TANKS: TankDef[] = [BASE.guardian, BASE.medic, BASE.commander, BASE.striker];
