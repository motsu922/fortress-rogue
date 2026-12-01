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
  | LimitedId
  | MonsterId;
/** ガチャ限定キャラ（SSR・SR） */
export type LimitedId =
  | 'seraph_knight'
  | 'moon_witch'
  | 'flower_fairy'
  | 'star_princess'
  | 'abyss_knight'
  | 'storm_dragoon'
  | 'crimson_sword'
  | 'cat_blades'
  | 'frost_witch'
  | 'elf_archer'
  | 'sakura_miko'
  | 'dragonblood'
  | 'hood_sword'
  | 'shadow_guard'
  | 'shadow_hunter'
  | 'dusk_mage'
  | 'smoke_alchemist'
  | 'iron_gunner'
  | 'twilight_priest'
  | 'abyss_summoner'
  | 'shadow_assassin';
/** 敵専用のモンスター（ガチャ・編成には出ない） */
export type MonsterId = 'goblin_archer' | 'goblin_bomber' | 'goblin_shaman' | 'orc_warrior' | 'orc_chief' | 'necromancer' | 'dragon' | 'cyclops' | 'golem' | 'hydra';
/** 役割の分類（HANGARの表示・敵編成の組み立てに使う） */
export type RoleClass = 'attacker' | 'tank' | 'support' | 'air'
export type Rarity = 'R' | 'SR' | 'SSR';
export type BarrelStyle = 'bow' | 'firebow' | 'crossbow' | 'staff' | 'holy' | 'dagger' | 'sword' | 'lance' | 'lute' | 'axe' | 'club' | 'totem' | 'bomb' | 'talon' | 'musket' | 'flask' | 'darkstaff';
export type ProjectileStyle = 'arrow' | 'blade' | 'orb' | 'axe' | 'rock' | 'bomb' | 'feather' | 'bullet' | 'potion';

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
  /** 頭（弱点）に当てると一撃必殺（ボスは除く）。弓使い */
  headshotKill?: boolean;
  /** 自分の弾の当たり判定を太くする（px）。頭の判定も上と左右に同じだけ広がる */
  shotHitPad?: number;
  /** 跳ぶのに移動力を使わない（盗賊） */
  freeJump?: boolean;
  /** 近接（刺突）が当たると移動力がこれだけ戻る（盗賊の刺して離れる） */
  hitRefundMove?: number;
  /** 自分の飛び道具が当たった敵に「弱点の印」：自分以外の味方の次の一撃が (1+bonus) 倍（錬金術師） */
  markOnHit?: { bonus: number };
  /** 貫通弾で貫いた敵へのダメージ倍率に足す（装備のシナジー） */
  pierceBonus?: number;
  /** 回復した仲間の次の手番をこれだけ早める（ターン制。装備のシナジー） */
  healHaste?: number;
  /** 弾が敵へ曲がる（ホーミング）：敵の体の中心まで range px 以内に入ると、毎秒 turnDeg 度まで向きを変える（隕石は除く） */
  homing?: { range: number; turnDeg: number };
  /** ガチャ限定キャラのもとの職業（アイコンなど） */
  base?: TankId;
  rarity: Rarity;
  palette?: TankPaletteDef;
  /** 自弾への風の影響倍率（パイロット補正用、既定1） */
  windScale?: number;
  /** 弱点精密命中の倍率加算（パイロット補正用、既定0） */
  weakPointBonus?: number;
  // ---- 装備品で付く、操作・性能の効果 ----
  /** フックの届く距離の倍率 */
  hookRangeMult?: number;
  /** フックの消費（ターン制は使う移動力、リアルタイムはクールタイム）の倍率。小さいほど多く使える */
  hookCostMult?: number;
  /** 狙っている間に見える予測の矢印の長さの倍率 */
  guideMult?: number;
  /** 照準の自動補正：放つ時、この角度（度）の範囲で敵に当たる向きへ寄せる */
  aimAssistDeg?: number;
  /** 回復・強化（バフ）の量の倍率 */
  supportMult?: number;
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
  /** 肩代わり：盾を構えている間、radius 内の味方（自分以外）への攻撃を代わりに受ける */
  intercept?: number;
  /** 固有スキル（わざID。既定は最後のわざ） */
  signature?: WeaponId;
  /** 守護：radius 内の味方（自分以外）が受けるダメージを mult 倍 */
  auraGuard?: { radius: number; mult: number };
  /** 自分の手番開始時にHPを最大HPの割合で回復 */
  regen?: number;
  /** 号令：自分の手番開始時、radius 内の味方に攻撃 attack 倍（1回の攻撃） */
  rallyAura?: { radius: number; attack: number };
  /** スタミナの最大値（剣士：特攻・刺突で使い、自分の手番の始めに満タンに戻る） */
  stamina?: number;
  /** ガチャ限定キャラ */
  limited?: boolean;
  /** 敵専用のモンスター */
  monster?: boolean;
  /** 旧職業（保存データ互換のため残すが、ガチャ・編成には出さない） */
  retired?: boolean;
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


/**
 * 仲間にできる8職業。内部IDは保存データ互換のため旧名を使う
 * （guardian=騎士, storm=弓使い, vulcan=魔法使い, vulcan_titan=錬金術師, phantom_mirage=銃士, phantom=盗賊, medic=聖職者, commander=召喚士）。
 */
const HUMAN_HITBOX = { w: 12, h: 23 };
const HEAD: LocalRect[] = [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }];
const HEROES: TankDef[] = [
  {
    id: 'guardian',
    chassis: 'guardian',
    rarity: 'R',
    roleClass: 'tank',
    name: '騎士',
    nameEn: 'KNIGHT',
    role: '盾・突撃',
    description: '鎧と盾の騎士。盾を構えて味方の前に立ち、近くの仲間への攻撃を肩代わりする。特攻で敵陣に切り込む機動力もある。受けるダメージは常に半分。',
    maxHp: 1300,
    firepower: 1,
    armor: 0.5,
    craterMult: 1,
    moveRange: 130,
    moveSpeed: 52,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 25,
    weapons: ['guard', 'leap'],
    trait: { name: '守護騎士', text: '受けるダメージが常に半分・盾を構えている間は近く（100以内）の仲間への攻撃を肩代わり' },
    stamina: 100,
    barrelStyle: 'sword',
    palette: { dark: '#4a1218', mid: '#8a2028', light: '#c43a3a', hi: '#ffb0a0', accent: '#f0c040', neon: 0xe05a4a },
    intercept: 100,
    signature: 'guard',
    hitbox: { w: 16, h: 24 },
    weakPoints: HEAD,
    barrel: { pivotX: 5, pivotY: -12, length: 14 },
    ratings: { hp: 4, power: 4, mobility: 4, delay: 3 },
    delayTrait: '標準 ×1.00',
    projectile: 'blade',
    weaponNames: { guard: '盾を構える', leap: '特攻' },
  },
  {
    id: 'storm',
    chassis: 'storm',
    rarity: 'R',
    name: '弓使い',
    nameEn: 'ARCHER',
    role: '放物線・多段ヒット',
    description: '森の射手。放物線を描く矢で障害物の向こうを狙う。頭を射抜けば一撃で倒す。拡散矢は何本も当たり、大きなボスに特に効く。身軽。',
    maxHp: 1100,
    firepower: 1.08,
    armor: 1,
    craterMult: 1,
    moveRange: 160,
    moveSpeed: 56,
    climbMaxDeg: 52,
    delayMult: 1,
    initiative: 20,
    weapons: ['normal', 'double', 'split'],
    trait: { name: '狩人', text: '頭に当てると一撃必殺（ボス以外）・予測線が長い・矢の当たり判定が太い・歩ける距離が長い・矢が受ける風 -15%' },
    windScale: 0.85,
    headshotKill: true,
    shotHitPad: 3,
    guideMult: 1.8,
    barrelStyle: 'bow',
    palette: { dark: '#1a3018', mid: '#345a28', light: '#56883a', hi: '#b8e08a', accent: '#e0b850', neon: 0x8ad860 },
    jumpMult: 1.2,
    signature: 'split',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 3, power: 3, mobility: 3, delay: 3 },
    delayTrait: '標準 ×1.00',
    projectile: 'arrow',
    weaponNames: { normal: '矢', double: '二連射', split: '拡散矢' },
  },
  {
    id: 'vulcan',
    chassis: 'vulcan',
    rarity: 'R',
    name: '魔法使い',
    nameEn: 'MAGE',
    role: '地形破壊・高火力の範囲攻撃',
    description: '炎と星の魔法使い。魔法の弾は敵を追いかけて曲がるので当てやすい。敵の頭上へ放った隕石は、その敵めがけて一直線に落ちる。足は遅い。',
    maxHp: 1000,
    firepower: 1.1,
    armor: 1,
    craterMult: 1.45,
    moveRange: 60,
    moveSpeed: 34,
    climbMaxDeg: 40,
    delayMult: 1.25,
    initiative: 45,
    weapons: ['normal', 'howitzer', 'meteor'],
    trait: { name: '追尾魔法', text: '魔弾・火球は敵の近くで敵へ曲がる（頭への一撃必殺は無い）・隕石は頭上の敵へまっすぐ落ちる・攻撃 ×1.1・地形を壊す力 ×1.45。歩ける距離が短い' },
    homing: { range: 90, turnDeg: 110 },
    jumpMult: 0.7,
    barrelStyle: 'staff',
    palette: { dark: '#24103a', mid: '#4a2270', light: '#7a40a8', hi: '#e0b0ff', accent: '#c060ff', neon: 0xb070ff },
    signature: 'meteor',
    hitbox: { w: 13, h: 23 },
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    ratings: { hp: 3, power: 5, mobility: 1, delay: 1 },
    delayTrait: '詠唱 ×1.25',
    projectile: 'orb',
    weaponNames: { normal: '魔弾', howitzer: '大火球', meteor: '隕石' },
  },
  {
    id: 'vulcan_titan',
    chassis: 'vulcan',
    rarity: 'SR',
    name: '錬金術師',
    nameEn: 'ALCHEMIST',
    role: '支援・浮島生成',
    description: '仲間を活かす錬金術師。薬瓶を当てた敵には「弱点の印」が付き、仲間の次の一撃が1.3倍に。強化薬は仲間の攻撃を高め、次の手番も早める。浮島で足場や壁を作る。',
    maxHp: 1050,
    firepower: 1,
    armor: 1,
    craterMult: 1.25,
    moveRange: 100,
    moveSpeed: 40,
    climbMaxDeg: 48,
    delayMult: 1.05,
    initiative: 30,
    weapons: ['normal', 'rally', 'island'],
    trait: { name: '調合', text: '薬瓶を当てた敵に「弱点の印」（仲間の次の一撃 ×1.3）・強化薬で周りの仲間の攻撃 ×1.3＋次の手番が早まる・浮島で足場を作る' },
    markOnHit: { bonus: 0.3 },
    barrelStyle: 'flask',
    palette: { dark: '#3a2414', mid: '#6a4424', light: '#9a6a3a', hi: '#e0c090', accent: '#8aff5a', neon: 0x8aff5a },
    signature: 'island',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 8 },
    ratings: { hp: 3, power: 4, mobility: 3, delay: 3 },
    delayTrait: '×1.05',
    projectile: 'potion',
    weaponNames: { normal: '薬瓶', rally: '強化薬', island: '浮島生成' },
  },
  {
    id: 'phantom_mirage',
    chassis: 'phantom',
    rarity: 'SR',
    name: '銃士',
    nameEn: 'MUSKETEER',
    role: '直線射撃',
    description: '長銃の名手。銃弾は相手に向かってほぼ真っ直ぐ飛び、風の影響を受けない。見晴らしの良い場所で強い。',
    maxHp: 1000,
    firepower: 1.05,
    armor: 1,
    craterMult: 0.9,
    moveRange: 120,
    moveSpeed: 46,
    climbMaxDeg: 52,
    delayMult: 0.95,
    initiative: 25,
    weapons: ['bullet', 'bullet_pierce', 'rail'],
    trait: { name: '直進弾', text: '銃弾は真っ直ぐ飛び、風を受けない・攻撃の待ち時間 -10%' },
    weaponDelayMult: 0.9,
    barrelStyle: 'musket',
    palette: { dark: '#3a1a14', mid: '#6a2a20', light: '#9a4a30', hi: '#e0a080', accent: '#e8c060', neon: 0xffb040 },
    signature: 'rail',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 17 },
    ratings: { hp: 2, power: 4, mobility: 3, delay: 4 },
    delayTrait: '×0.95',
    projectile: 'bullet',
    weaponNames: { bullet: '銃撃', bullet_pierce: '貫通弾', rail: '狙撃' },
  },
  {
    id: 'phantom',
    chassis: 'phantom',
    rarity: 'R',
    name: '盗賊',
    nameEn: 'THIEF',
    role: '闇討ち',
    description: '影に紛れる盗賊。打たれ弱いが身軽で、跳ぶのに移動力を使わず、刺突が当たると移動力が戻るので「刺して離れる」が得意。足止めの罠で敵の手番を大きく遅らせ、闇討ちの後は身を隠す。背後から刺すと1.6倍。',
    maxHp: 760,
    firepower: 1,
    armor: 1,
    craterMult: 0.9,
    moveRange: 230,
    moveSpeed: 84,
    climbMaxDeg: 62,
    delayMult: 0.8,
    initiative: 0,
    weapons: ['stab', 'snare', 'ambush'],
    trait: { name: '影走り', text: '跳ぶのに移動力を使わない・フックの消費が半分・刺突が当たると移動力が40戻る（刺して離れる）・闇討ちの後は次の手番まで攻撃を受けない・背後から刺すと1.6倍' },
    freeJump: true,
    hookCostMult: 0.5,
    hitRefundMove: 40,
    stamina: 100,
    moveDelayMult: 0.5,
    jumpMult: 1.35,
    barrelStyle: 'dagger',
    palette: { dark: '#121220', mid: '#262636', light: '#404058', hi: '#9a9ab0', accent: '#d03040', neon: 0xd03040 },
    signature: 'ambush',
    hitbox: { w: 10, h: 22 },
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 9 },
    ratings: { hp: 1, power: 3, mobility: 5, delay: 5 },
    delayTrait: '俊敏 ×0.80',
    projectile: 'blade',
    weaponNames: { stab: '刺突', snare: '足止めの罠', ambush: '闇討ち' },
  },
  {
    id: 'medic',
    chassis: 'medic',
    rarity: 'R',
    roleClass: 'support',
    name: '聖職者',
    nameEn: 'CLERIC',
    role: '回復・範囲攻撃',
    description: '祈りを捧げる聖職者。仲間を癒し、聖なる光で広い範囲を焼く。',
    maxHp: 950,
    firepower: 1,
    armor: 1,
    craterMult: 0.9,
    moveRange: 150,
    moveSpeed: 56,
    climbMaxDeg: 55,
    delayMult: 0.9,
    initiative: 15,
    weapons: ['normal', 'repair', 'holy'],
    trait: { name: '癒し手', text: '癒しの光で仲間を回復・聖光は広い範囲を焼く（自分は自然回復しない）' },
    jumpMult: 1.1,
    barrelStyle: 'holy',
    palette: { dark: '#8a7a5a', mid: '#e0d8c8', light: '#fff8ea', hi: '#ffffff', accent: '#f0c040', neon: 0xffe080 },
    signature: 'holy',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 13 },
    ratings: { hp: 2, power: 1, mobility: 4, delay: 4 },
    delayTrait: '軽快 ×0.90',
    projectile: 'orb',
    weaponNames: { normal: '光弾', repair: '癒しの光', holy: '聖光' },
  },
  {
    id: 'commander',
    chassis: 'commander',
    rarity: 'SSR',
    name: '召喚士',
    nameEn: 'SUMMONER',
    role: '召喚・持続戦',
    description: '角飾りの召喚士。契約した幻竜の群れを呼び出して空から焼き払う。契約の加護で少しずつ傷が癒える。',
    maxHp: 980,
    firepower: 1.05,
    armor: 1,
    craterMult: 1,
    moveRange: 110,
    moveSpeed: 44,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 25,
    weapons: ['normal', 'airstrike', 'split'],
    trait: { name: '契約の加護', text: '自分の手番の開始時にHP +6%' },
    regen: 0.06,
    barrelStyle: 'darkstaff',
    palette: { dark: '#1e0a28', mid: '#441a56', light: '#702a86', hi: '#e090ff', accent: '#b040ff', neon: 0xb040ff },
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    ratings: { hp: 2, power: 4, mobility: 3, delay: 3 },
    delayTrait: '×1.00',
    projectile: 'orb',
    weaponNames: { normal: '闇の弾', airstrike: '幻竜の群れ', split: '魔の雨' },
  },
];

/**
 * ガチャ限定キャラ（召喚でだけ手に入る）。性能は下敷きの職業を少しだけ強めたもの（腕前で覆せる範囲）。
 * chassis は下敷きの職業（コード描画の絵・手持ち武器の形に使う）。絵は public/sprites の一覧シート（gacha_sheet.png）から。
 */
function limited(baseId: TankId, d: Partial<TankDef> & Pick<TankDef, 'id' | 'name' | 'nameEn' | 'rarity' | 'description' | 'weapons'>): TankDef {
  const b = HEROES.find((h) => h.id === baseId)!;
  return { ...b, ...d, chassis: b.chassis, base: baseId, limited: true, ratings: { ...b.ratings, ...d.ratings } };
}
const LIMITED: TankDef[] = [
  // ── SSR ──
  limited('guardian', { id: 'seraph_knight', rarity: 'SSR', name: '天翼の聖騎士', nameEn: 'SERAPH KNIGHT', role: '近接・鼓舞',
    description: '光の翼を持つ聖騎士。跳び込んで斬り、聖なる号令で仲間の攻撃を高める。受けるダメージは常に半分。',
    maxHp: 1450, firepower: 1.1, weapons: ['guard', 'leap', 'rally'], trait: { name: '天翼', text: '受けるダメージが常に半分・特攻が高く飛ぶ（×1.2）' }, jumpMult: 1.2,
    weaponNames: { guard: '聖盾', leap: '天翔', rally: '天使の号令' } }),
  limited('vulcan', { id: 'moon_witch', rarity: 'SSR', name: '月影の魔女', nameEn: 'MOON WITCH', role: '広範囲・属性魔法',
    description: '月の魔力を操る魔女。雷は近くの敵へ連鎖し、月の隕石で地形ごと吹き飛ばす。',
    firepower: 1.2, weapons: ['normal', 'thunder', 'meteor'], weaponNames: { normal: '月光弾', thunder: '月雷', meteor: '月堕とし' } }),
  limited('medic', { id: 'flower_fairy', rarity: 'SSR', name: '花舞の妖精姫', nameEn: 'FLOWER FAIRY', role: '回復・毒',
    description: '花びらを舞わせる妖精の姫。仲間を大きく癒し、毒の花粉で敵を蝕む。',
    maxHp: 1100, weapons: ['normal', 'repair', 'poison'], regen: 0.05, trait: { name: '花の加護', text: '自分の手番の始めにHPを5%回復' },
    weaponNames: { normal: '花弾', repair: '癒しの花', poison: '眠りの花粉' } }),
  limited('commander', { id: 'star_princess', rarity: 'SSR', name: '星詠みの皇女', nameEn: 'STAR PRINCESS', role: '天体魔法',
    description: '星を詠む皇女。流星を呼び、星の雨を空から降らせる。',
    firepower: 1.15, weapons: ['normal', 'meteor', 'airstrike'], weaponNames: { normal: '星弾', meteor: '流星', airstrike: '星の雨' } }),
  limited('guardian', { id: 'abyss_knight', rarity: 'SSR', name: '深淵の黒騎士', nameEn: 'ABYSS KNIGHT', role: '近接・重撃',
    description: '紅い魔剣を振るう黒騎士。一太刀が重く、大地を割って足場ごと崩す。受けるダメージは常に半分。',
    maxHp: 1400, firepower: 1.3, weapons: ['guard', 'leap', 'quake'], trait: { name: '魔剣', text: '受けるダメージが常に半分・攻撃 ×1.3' },
    weaponNames: { guard: '魔剣の構え', leap: '魔剣突撃', quake: '深淵割り' } }),
  limited('commander', { id: 'storm_dragoon', rarity: 'SSR', name: '蒼雷の竜騎士', nameEn: 'STORM DRAGOON', role: '雷・召喚',
    description: '蒼い雷竜を従える竜騎士。連鎖する雷と、空から襲う雷竜の群れで戦う。',
    maxHp: 1300, firepower: 1.15, weapons: ['normal', 'thunder', 'airstrike'], weaponNames: { normal: '雷槍', thunder: '蒼雷', airstrike: '雷竜の群れ' } }),
  // ── SR ──
  limited('guardian', { id: 'crimson_sword', rarity: 'SR', name: '紅蓮の剣士', nameEn: 'CRIMSON BLADE', role: '近接・突撃',
    description: '炎の剣を振るう剣士。軽い身のこなしで何度も斬り込む。受けるダメージは常に半分。',
    maxHp: 1250, firepower: 1.1, moveRange: 130, weapons: ['guard', 'leap'], weaponNames: { guard: '受け流し', leap: '紅蓮突撃' } }),
  limited('phantom', { id: 'cat_blades', rarity: 'SR', name: '猫耳の双剣士', nameEn: 'CAT BLADES', role: '近接・奇襲',
    description: '猫耳の双剣使い。すばやく刺し、背後から刺すと2倍。二刀を投げる技も持つ。',
    maxHp: 900, weapons: ['stab', 'leap', 'double'], weaponNames: { stab: '双剣', leap: '猫跳び', double: '二刀投げ' } }),
  limited('vulcan', { id: 'frost_witch', rarity: 'SR', name: '氷雪の魔女', nameEn: 'FROST WITCH', role: '氷・足止め',
    description: '雪の結晶を操る魔女。凍てつく魔法で敵の手番を遅らせる。',
    weapons: ['normal', 'snare', 'split'], weaponNames: { normal: '氷弾', snare: '氷結', split: '吹雪' } }),
  limited('storm', { id: 'elf_archer', rarity: 'SR', name: '森のエルフ弓兵', nameEn: 'ELF ARCHER', role: '精密射撃',
    description: '森のエルフの射手。風を読み、遠くの敵の頭を射抜く。',
    windScale: 0.7, weapons: ['normal', 'rail', 'split'], trait: { name: '風読み', text: '頭への会心の倍率 +0.2・自分の矢が受ける風 -30%' },
    weaponNames: { normal: '矢', rail: '狙撃矢', split: '木の葉の矢雨' } }),
  limited('medic', { id: 'sakura_miko', rarity: 'SR', name: '桜花の巫女', nameEn: 'SAKURA MIKO', role: '回復・鼓舞',
    description: '桜の舞を奉じる巫女。仲間を癒し、舞で攻撃を高める。',
    weapons: ['normal', 'repair', 'rally'], weaponNames: { normal: '桜弾', repair: '癒しの舞', rally: '桜吹雪' } }),
  limited('guardian', { id: 'dragonblood', rarity: 'SR', name: '竜血の戦士', nameEn: 'DRAGONBLOOD', role: '近接・破壊',
    description: '竜の血を引く戦士。大鎌で斬り、地面を深く抉る技も持つ。受けるダメージは常に半分。',
    maxHp: 1350, weapons: ['guard', 'leap', 'terrain'], weaponNames: { guard: '竜鱗の構え', leap: '竜血突撃', terrain: '竜爪' } }),
  // ── 影の一族（フードで顔が影になった絵柄のシリーズ。前の一覧シート party_sheet_v2.png と盗賊の専用シート thief_v2.png の絵） ──
  limited('guardian', { id: 'hood_sword', rarity: 'SSR', name: '紅頭巾の剣士', nameEn: 'CRIMSON HOOD', role: '近接・突撃',
    description: '赤い頭巾の剣士。目にも止まらぬ跳び込みで斬る。受けるダメージは常に半分。',
    maxHp: 1350, firepower: 1.2, moveRange: 130, weapons: ['guard', 'leap'], trait: { name: '紅の剣', text: '受けるダメージが常に半分・攻撃 ×1.2' },
    weaponNames: { guard: '受け流し', leap: '紅閃突き' } }),
  limited('guardian', { id: 'shadow_guard', rarity: 'SR', name: '影盾の騎士', nameEn: 'SHADOW GUARD', role: '防御・壁役',
    description: '影の大盾を構える騎士。守りの壁を築き、そばの仲間への攻撃を和らげる。',
    maxHp: 1700, firepower: 0.85, armor: 0.85, moveRange: 80, stamina: undefined, weapons: ['normal', 'bulwark', 'terrain'],
    trait: { name: '守護', text: '近く（90以内）の仲間（自分以外）が受けるダメージ -25%' }, auraGuard: { radius: 90, mult: 0.75 }, barrelStyle: 'lance', projectile: 'arrow',
    weaponNames: { normal: '投げ槍', bulwark: '影の壁', terrain: '大地割り' } }),
  limited('storm', { id: 'shadow_hunter', rarity: 'SR', name: '影弓の狩人', nameEn: 'SHADOW HUNTER', role: '精密射撃',
    description: '夜の森に潜む狩人。音もなく遠くの頭を射抜く。',
    firepower: 1.12, weapons: ['normal', 'rail', 'split'], weaponNames: { normal: '影矢', rail: '必中矢', split: '夜の矢雨' } }),
  limited('vulcan', { id: 'dusk_mage', rarity: 'SR', name: '宵闇の魔導士', nameEn: 'DUSK MAGE', role: '広範囲・属性魔法',
    description: '宵闇の魔力を操る魔導士。大きな火球と連鎖する雷を使い分ける。',
    weapons: ['normal', 'howitzer', 'thunder'], weaponNames: { normal: '闇弾', howitzer: '宵の大火球', thunder: '黒雷' } }),
  limited('vulcan_titan', { id: 'smoke_alchemist', rarity: 'SR', name: '毒煙の錬金術師', nameEn: 'SMOKE ALCHEMIST', role: '毒・破壊',
    description: '毒の煙を操る錬金術師。毒の瓶で敵を蝕み、爆薬で足場を崩す。',
    weapons: ['normal', 'poison', 'terrain'], weaponNames: { normal: '薬瓶', poison: '毒煙の瓶', terrain: '大爆薬' } }),
  limited('phantom_mirage', { id: 'iron_gunner', rarity: 'SR', name: '黒鉄の銃士', nameEn: 'IRON GUNNER', role: '直線攻撃・狙撃',
    description: '黒鉄の長銃を携えた銃士。壁ごと撃ち抜き、頭を撃てば一撃必殺。',
    weapons: ['normal', 'piercer', 'rail'], weaponNames: { normal: '銃撃', piercer: '徹甲弾', rail: '狙撃弾' } }),
  limited('medic', { id: 'twilight_priest', rarity: 'SR', name: '黄昏の司祭', nameEn: 'TWILIGHT PRIEST', role: '回復・鼓舞',
    description: '黄昏の祈りを捧げる司祭。仲間を癒し、祈りで攻撃を高める。',
    weapons: ['normal', 'repair', 'rally'], weaponNames: { normal: '光弾', repair: '黄昏の癒し', rally: '祈りの鐘' } }),
  limited('commander', { id: 'abyss_summoner', rarity: 'SSR', name: '冥府の召喚士', nameEn: 'ABYSS SUMMONER', role: '召喚・天体',
    description: '冥府の竜を呼ぶ召喚士。竜の群れで空から襲い、星を落とす。',
    firepower: 1.15, weapons: ['normal', 'airstrike', 'meteor'], weaponNames: { normal: '冥弾', airstrike: '冥竜の群れ', meteor: '冥星落とし' } }),
  limited('phantom', { id: 'shadow_assassin', rarity: 'SSR', name: '影走りの暗殺者', nameEn: 'SHADOW ASSASSIN', role: '近接・奇襲',
    description: '影のように駆ける暗殺者。紫の残像とともに背後へ回り込み、急所を刺す。',
    maxHp: 950, firepower: 1.15, weapons: ['stab', 'leap', 'snare'], weaponNames: { stab: '影刺し', leap: '影走り', snare: '影縫い' } }),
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
    description: '紫水晶の鱗をまとう巨竜。動かずに巣を守り、紫の炎の息と竜星で一行を焼き払う。頭が弱点。',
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
    hitbox: { w: 113, h: 99 },
    weakPoints: [{ x: 20, y: -97, w: 37, h: 30, label: '竜の頭' }],
    barrel: { pivotX: 54, pivotY: -21, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'orb',
    weaponNames: { normal: '炎の息', split: '火の雨', meteor: '竜星落とし' },
  },
  {
    id: 'cyclops',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: '単眼の巨人',
    nameEn: 'CYCLOPS',
    role: 'ボス',
    description: '棘の棍棒を振るう一つ目の巨人。大岩を投げ、地面を叩き割り、雄叫びで手下を奮い立たせる。目が弱点。',
    maxHp: 5800,
    firepower: 1.3,
    armor: 0.9,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'quake', 'rally'],
    trait: { name: '剛腕', text: '直撃で受けるダメージ -15%。動かない' },
    directTakenMult: 0.85,
    jumpMult: 0,
    barrelStyle: 'club',
    hitbox: { w: 50, h: 70 },
    weakPoints: [{ x: 0, y: -59, w: 12, h: 11, label: '目' }],
    barrel: { pivotX: 20, pivotY: -45, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'rock',
    weaponNames: { normal: '大岩投げ', quake: '大地叩き', rally: '雄叫び' },
  },
  {
    id: 'golem',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: '水晶ゴーレム',
    nameEn: 'CRYSTAL GOLEM',
    role: 'ボス',
    description: '水晶が生えた岩の巨人。とても硬く、水晶の槍で地形ごと貫き、水晶の壁で身を守る。頭が弱点。',
    maxHp: 6200,
    firepower: 1.15,
    armor: 0.75,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'piercer', 'bulwark'],
    trait: { name: '岩の体', text: '受けるダメージ -25%・余波 -30%。動かない' },
    blastTakenMult: 0.7,
    jumpMult: 0,
    barrelStyle: 'club',
    hitbox: { w: 60, h: 62 },
    weakPoints: [{ x: -3, y: -53, w: 18, h: 13, label: '頭' }],
    barrel: { pivotX: 22, pivotY: -40, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'rock',
    weaponNames: { normal: '水晶弾', piercer: '水晶の槍', bulwark: '水晶の壁' },
  },
  {
    id: 'hydra',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: 'ヒュドラ',
    nameEn: 'HYDRA',
    role: 'ボス',
    description: '三つ首の毒竜。毒の息と三方向に吐く毒液で一行を蝕み、傷はみるみる塞がる。首が弱点。',
    maxHp: 5000,
    firepower: 1.15,
    armor: 0.9,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'poison', 'split'],
    trait: { name: '再生', text: '自分の手番の始めに最大HPの4%回復。動かない' },
    regen: 0.04,
    
    jumpMult: 0,
    barrelStyle: 'talon',
    hitbox: { w: 130, h: 118 },
    weakPoints: [
      { x: 13, y: -117, w: 27, h: 23, label: '首' },
      { x: 27, y: -93, w: 37, h: 20, label: '首' },
      { x: 23, y: -70, w: 37, h: 20, label: '首' },
    ],
    barrel: { pivotX: 55, pivotY: -70, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'orb',
    weaponNames: { normal: '毒牙', poison: '毒の息', split: '三首の毒液' },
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
  variant('vulcan', {
    id: 'necromancer',
    monster: true,
    name: 'ネクロマンサー',
    nameEn: 'NECROMANCER',
    rarity: 'SR',
    role: '呪術・魔法',
    description: '髑髏の杖を携えたフードの死霊術師。呪いの髑髏を飛ばし、死霊の雷で近くの者を次々に打つ。瘴気は毒になる。',
    maxHp: 1050,
    firepower: 1.05,
    moveRange: 90,
    weapons: ['normal', 'thunder', 'poison'],
    trait: { name: '死霊術', text: '雷が近くの敵へ連鎖・瘴気で毒' },
    barrelStyle: 'darkstaff',
    hitbox: { w: 12, h: 24 },
    weakPoints: head(-3, -24),
    barrel: { pivotX: 5, pivotY: -13, length: 13 },
    projectile: 'orb',
    weaponNames: { normal: '呪いの髑髏', thunder: '死霊の雷', poison: '瘴気' },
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
  // 7職業（騎士・弓使い・魔法使い・錬金術師・銃士・盗賊・聖職者。召喚士は廃止）
  ...Object.fromEntries(HEROES.map((h) => [h.id, h])),
  // ガチャ限定キャラ
  ...Object.fromEntries(LIMITED.map((h) => [h.id, h])),
  // 旧職業（互換のため残す）
  ...Object.fromEntries(
    [...VARIANTS.filter((v) => !HEROES.some((h) => h.id === v.id)), BASE.striker].map((v) => [v.id, { ...v, retired: true }]),
  ),
  ...Object.fromEntries(MONSTERS.map((m) => [m.id, m])),
} as Record<TankId, TankDef>;
// 廃止した職業（2026-11-29：召喚士。冥府の召喚士も同じ職業なので一緒に外す）。戦闘データ・絵は残す
for (const id of ['commander', 'abyss_summoner'] as TankId[]) TANKS[id] = { ...TANKS[id], retired: true };
for (const id of Object.keys(TANKS) as TankId[]) TANKS[id] = sized(TANKS[id]);

/** 仲間にできる冒険者（ガチャ・編成） */
export const TANK_LIST: TankDef[] = Object.values(TANKS).filter((t) => !t.monster && !t.retired);
/** 敵専用のモンスター */
export const MONSTER_LIST: TankDef[] = MONSTERS.map((m) => TANKS[m.id]);
/** すべてのユニット（テクスチャ生成用） */
export const UNIT_LIST: TankDef[] = Object.values(TANKS);
/** 敵の主力（攻撃役）・支援役・飛行 */
export const ENEMY_ATTACKERS: TankDef[] = MONSTER_LIST.filter((m) => !m.boss && (m.roleClass ?? 'attacker') === 'attacker');
export const ENEMY_SUPPORTS: TankDef[] = MONSTER_LIST.filter((m) => !m.boss && (m.roleClass === 'support' || m.roleClass === 'tank'));
/** ボス（1体目が既定）。ボス戦ではこの中から1体 */
export const BOSSES: TankDef[] = MONSTER_LIST.filter((m) => m.boss);
export const BOSS: TankDef = BOSSES[0];
/** 基本3機体（敵機・タイトル表示用） */
export const BASE_TANKS: TankDef[] = [TANKS.storm, TANKS.vulcan, TANKS.phantom];
/** 旧職業を引き継ぐ先（保存データの移行用） */
export const RETIRED_TO: Partial<Record<TankId, TankId>> = { storm_blaze: 'storm', storm_zenith: 'guardian', vulcan_meteor: 'vulcan', phantom_nocturne: 'phantom', striker: 'vulcan', commander: 'vulcan', abyss_summoner: 'vulcan' };
/** 支援・特殊機（敵チームにも混ざる） */
export const SUPPORT_TANKS: TankDef[] = [TANKS.guardian, TANKS.medic, TANKS.commander, TANKS.striker];

/** 職業ごとの技の名前 */
export function weaponLabel(def: TankDef, id: WeaponId, fallback: string): string {
  return def.weaponNames?.[id] ?? fallback;
}
