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
  | 'striker'
  | MonsterId;
/** 敵専用のモンスター（ガチャ・編成には出ない） */
export type MonsterId = 'goblin_archer' | 'goblin_bomber' | 'goblin_shaman' | 'orc_warrior' | 'orc_chief' | 'troll' | 'griffin' | 'dragon';
/** 役割の分類（HANGARの表示・敵編成の組み立てに使う） */
export type RoleClass = 'attacker' | 'tank' | 'support' | 'air'
export type Rarity = 'R' | 'SR' | 'SSR';
export type BarrelStyle = 'bow' | 'firebow' | 'crossbow' | 'staff' | 'holy' | 'dagger' | 'sword' | 'lance' | 'lute' | 'axe' | 'club' | 'totem' | 'bomb' | 'talon';
export type ProjectileStyle = 'arrow' | 'blade' | 'orb' | 'axe' | 'rock' | 'bomb' | 'feather';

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
  /** 余波・かすりで受けるダメージ倍率 */
  blastTakenMult?: number;
  /** 直撃・弱点で受けるダメージ倍率 */
  directTakenMult?: number;
  /** 移動による待ち時間の倍率 */
  moveDelayMult?: number;
  /** 攻撃の待ち時間倍率（移動分は含まない） */
  weaponDelayMult?: number;
  /** HPが半分以下のときの火力倍率 */
  berserk?: number;
  /** すべての弾で岩も削れる */
  rockBreaker?: boolean;
  /** 手に持つ武器の見た目（弓・杖・短剣など。照準に合わせて回転する） */
  barrelStyle: BarrelStyle;
  /** 投射物の見た目 */
  projectile?: ProjectileStyle;
  /** 職業ごとの技の名前（未指定は武器の既定名） */
  weaponNames?: Partial<Record<WeaponId, string>>;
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
  /** 号令：自分の手番開始時、radius 内の味方に攻撃 attack 倍（1回の攻撃） */
  rallyAura?: { radius: number; attack: number };
  /** 敵専用のモンスター */
  monster?: boolean;
  /** ボス（巨大・その場から動かない） */
  boss?: boolean;
  name: string;
  nameEn: string;
  role: string;
  description: string;
  maxHp: number;
  firepower: number; // 与ダメージ倍率
  armor: number; // 被ダメージ倍率（1未満で軽減）
  craterMult: number; // 破壊力半径倍率
  moveRange: number; // 1行動あたりの移動可能距離(px)
  moveSpeed: number; // px/s
  climbMaxDeg: number; // 登坂可能角度
  delayMult: number; // 待ち時間倍率
  initiative: number; // 初期待ち時間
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
    name: '弓使い',
    nameEn: 'ARCHER',
    role: 'バランス型',
    description: '弓の名手。3種の矢を使い分ける扱いやすい万能型。初心者向け。',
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
    trait: { name: '万能', text: '攻撃の待ち時間 -8%・自弾が受ける風の影響 -15%' },
    windScale: 0.85,
    weaponDelayMult: 0.92,
    barrelStyle: 'bow',
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 3, power: 3, mobility: 3, delay: 3 },
    delayTrait: '標準 ×1.00',
    projectile: 'arrow',
    weaponNames: { normal: '矢', split: '拡散矢', terrain: '爆裂矢' }
  },
  vulcan: {
    id: 'vulcan',
    chassis: 'vulcan',
    rarity: 'R',
    name: '魔法使い',
    nameEn: 'WIZARD',
    role: '大魔法型',
    description: '大きな火球を操る魔法使い。高威力・高耐久だが、詠唱が長く足も遅い。',
    maxHp: 1000,
    firepower: 1.12,
    armor: 1,
    craterMult: 1.3,
    moveRange: 60,
    moveSpeed: 26,
    climbMaxDeg: 40,
    delayMult: 1.3,
    initiative: 45,
    weapons: ['normal', 'howitzer', 'terrain'],
    jumpMult: 0.75,
    trait: { name: '魔力障壁', text: '余波・かすりで受けるダメージ -12%' },
    blastTakenMult: 0.88,
    barrelStyle: 'staff',
    hitbox: { w: 14, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.30',
    projectile: 'orb',
    weaponNames: { normal: '魔弾', howitzer: '火球', terrain: '地裂' }
  },
  phantom: {
    id: 'phantom',
    chassis: 'phantom',
    rarity: 'R',
    name: '忍者',
    nameEn: 'NINJA',
    role: '軽量型',
    description: '身軽な忍者。打たれ弱いが、素早い移動と短い手番で翻弄する。',
    maxHp: 800,
    firepower: 1,
    armor: 1,
    craterMult: 0.9,
    moveRange: 230,
    moveSpeed: 84,
    climbMaxDeg: 62,
    delayMult: 0.68,
    initiative: 0,
    weapons: ['normal', 'piercer', 'split'],
    jumpMult: 1.35,
    trait: { name: '疾風', text: '歩いたときの待ち時間が半分' },
    moveDelayMult: 0.5,
    barrelStyle: 'dagger',
    hitbox: { w: 10, h: 22 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 9 },
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '俊敏 ×0.68',
    projectile: 'blade',
    weaponNames: { normal: '手裏剣', piercer: '貫通クナイ', split: '散り手裏剣' }
  },

  guardian: {
    id: 'guardian',
    chassis: 'guardian',
    rarity: 'R',
    roleClass: 'tank',
    name: '盾騎士',
    nameEn: 'KNIGHT',
    role: '壁役',
    description: '大盾の騎士。聖なる障壁で味方を守り、そばの仲間への攻撃を和らげる。攻撃力は低い。',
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
    trait: { name: '守護', text: '近く（90以内）の味方（自分以外）が受けるダメージ -25%' },
    auraGuard: { radius: 90, mult: 0.75 },
    jumpMult: 0.8,
    barrelStyle: 'lance',
    hitbox: { w: 16, h: 24 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 5, pivotY: -12, length: 16 },
    ratings: { hp: 5, power: 1, mobility: 1, delay: 2 },
    delayTrait: '重い ×1.15',
    projectile: 'arrow',
    weaponNames: { normal: '投げ槍', bulwark: '聖なる障壁', terrain: '大地割り' }
  },
  medic: {
    id: 'medic',
    chassis: 'medic',
    rarity: 'R',
    roleClass: 'support',
    name: '僧侶',
    nameEn: 'CLERIC',
    role: '回復役',
    description: '癒しの光で仲間を回復する僧侶。足が速く、前線と後方を行き来できる。',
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
    trait: { name: '祈り', text: '自分の手番開始時、自分のHPを5%回復' },
    regen: 0.05,
    jumpMult: 1.1,
    barrelStyle: 'holy',
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 13 },
    ratings: { hp: 2, power: 1, mobility: 4, delay: 4 },
    delayTrait: '軽快 ×0.90',
    projectile: 'orb',
    weaponNames: { normal: '光弾', repair: '癒しの光', split: '光の雨' }
  },
  commander: {
    id: 'commander',
    chassis: 'commander',
    rarity: 'SR',
    roleClass: 'support',
    name: '吟遊詩人',
    nameEn: 'BARD',
    role: 'バフ役',
    description: '鼓舞の歌で仲間の力を引き出す吟遊詩人。',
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
    trait: { name: '号令', text: '自分の手番開始時、近く（100以内）の味方の攻撃力を次の攻撃まで1.1倍' },
    rallyAura: { radius: 100, attack: 1.1 },
    barrelStyle: 'lute',
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 3, power: 2, mobility: 3, delay: 4 },
    delayTrait: '指揮 ×0.85',
    projectile: 'orb',
    weaponNames: { normal: '音撃', rally: '鼓舞の歌', split: '和音' }
  },
  striker: {
    id: 'striker',
    chassis: 'striker',
    rarity: 'SSR',
    roleClass: 'air',
    name: '竜騎士',
    nameEn: 'DRAGON KNIGHT',
    role: '飛行',
    description: '飛竜を駆る騎士。奈落の上も飛び、竜の群れを呼んで急襲する。打たれ弱い。',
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
    trait: { name: '飛竜', text: '飛竜に乗って地表から浮いて移動し、奈落にも落ちない（ジャンプ不可）' },
    flying: true,
    hoverHeight: 64,
    barrelStyle: 'lance',
    hitbox: { w: 28, h: 30 },
    weakPoints: [{ x: -3, y: -30, w: 6, h: 6, label: '騎士の頭' }],
    barrel: { pivotX: 4, pivotY: -21, length: 16 },
    ratings: { hp: 1, power: 3, mobility: 5, delay: 4 },
    delayTrait: '高速 ×0.80',
    projectile: 'orb',
    weaponNames: { normal: '竜の息', airstrike: '竜群の急襲', double: '二連ブレス' }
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
    name: '炎の射手',
    nameEn: 'FLAME ARCHER',
    rarity: 'SR',
    role: '攻撃型',
    description: '炎をまとった矢を放つ射手。跳ね火矢で物陰の敵を狙う。',
    firepower: 1.05,
    maxHp: 980,
    ratings: { hp: 3, power: 4, mobility: 3, delay: 3 },
    weapons: ['normal', 'bouncer', 'split'],
    trait: { name: '闘志', text: 'HPが半分以下になると攻撃力 +15%' },
    berserk: 1.15,
    windScale: 1,
    weaponDelayMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    barrelStyle: 'firebow',
    palette: { dark: '#7a2a10', mid: '#c4501f', light: '#f08a3a', hi: '#ffd0a0', accent: '#ffe14d', neon: 0xff9a3d },
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'arrow',
    weaponNames: { normal: '火矢', bouncer: '跳ね火矢', split: '拡散火矢' }
  }),
  variant('vulcan', {
    id: 'vulcan_titan',
    name: '大地の魔導士',
    nameEn: 'EARTH MAGE',
    rarity: 'SR',
    role: '要塞型',
    description: '大地を操る魔導士。大地震で地面ごと敵の足場を崩す。',
    maxHp: 1110,
    delayMult: 1.25,
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.25',
    weapons: ['normal', 'quake', 'terrain'],
    trait: { name: '鉄壁', text: '直撃・弱点で受けるダメージ -20%（余波 -15%）' },
    directTakenMult: 0.8,
    blastTakenMult: 0.85,
    barrel: { pivotX: 5, pivotY: -12, length: 15 },
    barrelStyle: 'staff',
    palette: { dark: '#2a3a2a', mid: '#4a6a3a', light: '#7a9a4a', hi: '#c8e08a', accent: '#ffd24d', neon: 0xb8f060 },
    hitbox: { w: 15, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'orb',
    weaponNames: { normal: '岩弾', quake: '大地震', terrain: '地裂' }
  }),
  variant('phantom', {
    id: 'phantom_mirage',
    name: '狙撃手',
    nameEn: 'SNIPER',
    rarity: 'SR',
    role: '狙撃型',
    description: '遠距離狙撃の名手。風を貫く狙撃矢で頭を射抜く。',
    moveRange: 220,
    moveSpeed: 80,
    maxHp: 870,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    weapons: ['normal', 'rail', 'split'],
    trait: { name: '鷹の目', text: '弱点（頭）への精密命中の倍率 +0.25' },
    weakPointBonus: 0.25,
    moveDelayMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 16 },
    barrelStyle: 'crossbow',
    palette: { dark: '#14505a', mid: '#1f8a8a', light: '#3ac8c0', hi: '#b0fff0', accent: '#ffffff', neon: 0x5affe0 },
    hitbox: { w: 11, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'arrow',
    weaponNames: { normal: '矢', rail: '狙撃矢', split: '拡散矢' }
  }),
  variant('storm', {
    id: 'storm_zenith',
    name: '雷の勇者',
    nameEn: 'BRAVE',
    rarity: 'SSR',
    role: '勇者',
    description: '雷の加護を受けた勇者。雷鳴剣は近くの敵へ雷が連鎖する。',
    maxHp: 1040,
    firepower: 1.03,
    delayMult: 0.97,
    moveRange: 130,
    ratings: { hp: 4, power: 4, mobility: 3, delay: 4 },
    delayTrait: '軽快 ×0.97',
    weapons: ['normal', 'thunder', 'split'],
    trait: { name: '指揮官', text: '攻撃の待ち時間 -10%' },
    weaponDelayMult: 0.9,
    windScale: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    barrelStyle: 'sword',
    palette: { dark: '#6a4a10', mid: '#b88a20', light: '#f0c840', hi: '#fff4b0', accent: '#ffffff', neon: 0xffd84d },
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'orb',
    weaponNames: { normal: '剣閃', thunder: '雷鳴剣', split: '光刃' }
  }),
  variant('vulcan', {
    id: 'vulcan_meteor',
    name: '星の大魔導士',
    nameEn: 'ARCHMAGE',
    rarity: 'SSR',
    role: '殲滅型',
    description: '星を呼ぶ大魔導士。流星で屋根も大地もまとめて砕く。',
    craterMult: 1.55,
    firepower: 1.12,
    maxHp: 1000,
    ratings: { hp: 4, power: 5, mobility: 1, delay: 1 },
    weapons: ['normal', 'meteor', 'terrain'],
    trait: { name: '地殻破砕', text: 'すべての弾で岩盤も削れる' },
    rockBreaker: true,
    blastTakenMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 15 },
    barrelStyle: 'staff',
    palette: { dark: '#2a1040', mid: '#5a2080', light: '#9a40c0', hi: '#e0a0ff', accent: '#ff5a3d', neon: 0xd060ff },
    hitbox: { w: 14, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'orb',
    weaponNames: { normal: '魔弾', meteor: '流星', terrain: '地裂' }
  }),
  variant('phantom', {
    id: 'phantom_nocturne',
    name: '影の暗殺者',
    nameEn: 'ASSASSIN',
    rarity: 'SSR',
    role: '強襲型',
    description: '影に潜む暗殺者。二連投げで畳みかける。',
    delayMult: 0.72,
    maxHp: 800,
    moveRange: 200,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '迅速 ×0.72',
    weapons: ['normal', 'double', 'piercer'],
    trait: { name: '残像', text: '余波・かすりで受けるダメージ -25%（歩きの待ち時間半減は失う）' },
    blastTakenMult: 0.75,
    moveDelayMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 9 },
    barrelStyle: 'dagger',
    palette: { dark: '#101020', mid: '#24243a', light: '#3a3a5a', hi: '#8a8ab0', accent: '#ff3d6a', neon: 0xff4d8a },
    hitbox: { w: 10, h: 22 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'blade',
    weaponNames: { normal: '短剣', double: '二連投げ', piercer: '影貫き' }
  }),
];


const head = (x: number, y: number, label = '頭'): LocalRect[] => [{ x, y, w: 8, h: 7, label }];

/** 敵として現れるモンスター（性能は対応する職業を下敷きに、見た目と技を変えたもの） */
const MONSTERS: TankDef[] = [
  {
    id: 'dragon',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: '紫晶竜',
    nameEn: 'AMETHYST DRAGON',
    role: 'ボス',
    description: '紫水晶の鱗をまとう巨竜。動かずに巣を守り、炎の息と竜星で一行を焼き払う。頭が弱点。',
    maxHp: 5200,
    firepower: 1.25,
    armor: 0.9,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'split', 'meteor'],
    trait: { name: '竜鱗', text: '余波・かすりで受けるダメージ -30%。動かない' },
    blastTakenMult: 0.7,
    jumpMult: 0,
    barrelStyle: 'talon',
    hitbox: { w: 100, h: 48 },
    weakPoints: [{ x: 37, y: -31, w: 16, h: 12, label: '竜の頭' }],
    barrel: { pivotX: 54, pivotY: -21, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'orb',
    weaponNames: { normal: '炎の息', split: '火の雨', meteor: '竜星落とし' },
  },
  variant('storm', {
    id: 'goblin_archer',
    monster: true,
    name: 'ゴブリン弓兵',
    nameEn: 'GOBLIN ARCHER',
    rarity: 'R',
    role: '射手',
    description: '小柄ですばしこいゴブリンの射手。粗末な矢をばら撒く。',
    maxHp: 1000,
    moveRange: 140,
    trait: { name: 'ずる賢い', text: '攻撃の待ち時間 -8%' },
    windScale: 1,
    barrelStyle: 'bow',
    hitbox: { w: 11, h: 18 },
    weakPoints: head(-3, -18),
    barrel: { pivotX: 4, pivotY: -9, length: 11 },
    projectile: 'arrow',
    weaponNames: { normal: '粗末な矢', split: '矢の雨', terrain: '爆薬矢' },
  }),
  variant('vulcan', {
    id: 'goblin_bomber',
    monster: true,
    name: 'ゴブリン爆弾兵',
    nameEn: 'GOBLIN BOMBER',
    rarity: 'R',
    role: '投てき',
    description: '火薬が大好きなゴブリン。大樽爆弾で地形ごと吹き飛ばす。',
    maxHp: 980,
    craterMult: 1.25,
    trait: { name: '火薬狂い', text: '破壊力 +25%・余波で受けるダメージ -12%' },
    barrelStyle: 'bomb',
    hitbox: { w: 12, h: 18 },
    weakPoints: head(-3, -18),
    barrel: { pivotX: 4, pivotY: -9, length: 10 },
    projectile: 'bomb',
    weaponNames: { normal: '火薬玉', howitzer: '大樽爆弾', terrain: '発破' },
  }),
  variant('vulcan', {
    id: 'orc_warrior',
    monster: true,
    name: 'オーク戦士',
    nameEn: 'ORC WARRIOR',
    rarity: 'R',
    role: '重戦士',
    description: '筋骨隆々のオーク。重い斧を投げつけ、大地を割る。打たれ強い。',
    maxHp: 1250,
    firepower: 1.05,
    blastTakenMult: 1,
    directTakenMult: 0.9,
    moveRange: 80,
    weapons: ['normal', 'quake', 'double'],
    trait: { name: 'タフネス', text: '直撃・弱点で受けるダメージ -10%' },
    barrelStyle: 'axe',
    hitbox: { w: 18, h: 27 },
    weakPoints: head(-2, -28),
    barrel: { pivotX: 6, pivotY: -14, length: 14 },
    projectile: 'axe',
    weaponNames: { normal: '投げ斧', quake: '大地割り', double: '二連斧' },
  }),
  variant('medic', {
    id: 'goblin_shaman',
    monster: true,
    name: 'ゴブリン呪術師',
    nameEn: 'GOBLIN SHAMAN',
    rarity: 'R',
    description: '骨の杖を振るう呪術師。怪しい呪文で仲間の傷を癒す。',
    barrelStyle: 'totem',
    hitbox: { w: 11, h: 18 },
    weakPoints: head(-3, -18),
    barrel: { pivotX: 4, pivotY: -9, length: 12 },
    projectile: 'orb',
    weaponNames: { normal: '呪いの火', repair: '癒しの呪文', split: '呪弾' },
  }),
  variant('commander', {
    id: 'orc_chief',
    monster: true,
    name: 'オーク族長',
    nameEn: 'ORC CHIEF',
    rarity: 'SR',
    description: '角兜をかぶったオークの族長。雄叫びで群れを奮い立たせる。',
    maxHp: 1200,
    trait: { name: '族長の威厳', text: '手番開始時、周囲の仲間の攻撃 ×1.1' },
    barrelStyle: 'axe',
    hitbox: { w: 18, h: 28 },
    weakPoints: head(-2, -29),
    barrel: { pivotX: 6, pivotY: -14, length: 13 },
    projectile: 'axe',
    weaponNames: { normal: '投げ斧', rally: '雄叫び', split: '斧の雨' },
  }),
  variant('guardian', {
    id: 'troll',
    monster: true,
    name: 'トロール',
    nameEn: 'TROLL',
    rarity: 'SR',
    description: '岩のような巨体のトロール。岩壁を築き、その巨体で仲間をかばう。',
    trait: { name: '巨体の盾', text: '近く（90以内）の仲間（自分以外）が受けるダメージ -25%' },
    barrelStyle: 'club',
    hitbox: { w: 22, h: 29 },
    weakPoints: head(4, -27),
    barrel: { pivotX: 7, pivotY: -13, length: 12 },
    projectile: 'rock',
    weaponNames: { normal: '岩投げ', bulwark: '岩壁', terrain: '大岩落とし' },
  }),
  variant('striker', {
    id: 'griffin',
    monster: true,
    name: 'グリフィン',
    nameEn: 'GRIFFIN',
    rarity: 'SSR',
    description: '鷲の頭と獅子の体を持つ魔獣。空から群れで急襲する。',
    trait: { name: '飛翔', text: '空を飛んで移動し、奈落にも落ちない（ジャンプ不可）' },
    barrelStyle: 'talon',
    hitbox: { w: 28, h: 26 },
    weakPoints: head(6, -24),
    barrel: { pivotX: 9, pivotY: -16, length: 8 },
    projectile: 'feather',
    weaponNames: { normal: '羽根飛ばし', airstrike: '群れの急襲', double: '二連羽根' },
  }),
];

/** キャラクターの表示・当たり判定の拡大率（ドット絵の情報量を増やすため 1.5 倍） */
export const UNIT_SIZE = 1.5;
function sized(d: TankDef): TankDef {
  const k = UNIT_SIZE;
  const r = (v: number) => Math.round(v * k);
  return {
    ...d,
    hitbox: { w: r(d.hitbox.w), h: r(d.hitbox.h) },
    weakPoints: d.weakPoints.map((w) => ({ ...w, x: r(w.x), y: r(w.y), w: r(w.w), h: r(w.h) })),
    barrel: { pivotX: r(d.barrel.pivotX), pivotY: r(d.barrel.pivotY), length: r(d.barrel.length) },
    hoverHeight: d.hoverHeight !== undefined ? Math.round(d.hoverHeight * 1.2) : undefined,
  };
}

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
  ...Object.fromEntries(MONSTERS.map((m) => [m.id, m])),
} as Record<TankId, TankDef>;
for (const id of Object.keys(TANKS) as TankId[]) TANKS[id] = sized(TANKS[id]);

/** 仲間にできる冒険者（ガチャ・編成） */
export const TANK_LIST: TankDef[] = Object.values(TANKS).filter((t) => !t.monster);
/** 敵専用のモンスター */
export const MONSTER_LIST: TankDef[] = MONSTERS.map((m) => TANKS[m.id]);
/** すべてのユニット（テクスチャ生成用） */
export const UNIT_LIST: TankDef[] = Object.values(TANKS);
/** 敵の主力（攻撃役）・支援役・飛行 */
export const ENEMY_ATTACKERS: TankDef[] = MONSTER_LIST.filter((m) => !m.boss && (m.roleClass ?? 'attacker') === 'attacker');
export const ENEMY_SUPPORTS: TankDef[] = MONSTER_LIST.filter((m) => !m.boss && (m.roleClass === 'support' || m.roleClass === 'tank'));
/** ボス */
export const BOSS: TankDef = MONSTER_LIST.find((m) => m.boss)!;
export const ENEMY_FLYER: TankDef = MONSTER_LIST.find((m) => m.flying)!;
/** 基本3機体（敵機・タイトル表示用） */
export const BASE_TANKS: TankDef[] = [TANKS.storm, TANKS.vulcan, TANKS.phantom];
/** 支援・特殊機（敵チームにも混ざる） */
export const SUPPORT_TANKS: TankDef[] = [TANKS.guardian, TANKS.medic, TANKS.commander, TANKS.striker];

/** 職業ごとの技の名前 */
export function weaponLabel(def: TankDef, id: WeaponId, fallback: string): string {
  return def.weaponNames?.[id] ?? fallback;
}
