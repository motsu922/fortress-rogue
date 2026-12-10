import type { Rarity } from './tanks';

export type PilotId =
  // 装飾品（もとからの11種）
  | 'hal' | 'mina' | 'gou' | 'sora' | 'kaze' | 'rei' | 'kagura' | 'jin' | 'artemis' | 'crow' | 'elena'
  // 武器・防具（DECISIONS 306）
  | 'w_sword' | 'w_dagger' | 'w_axe' | 'w_bow' | 'w_staff'
  | 'a_leather' | 'a_plate' | 'a_robe' | 'a_dragon'
  // 伝説の装備（固有効果。普通のくじには出ない。DECISIONS 316）
  | 'l_scythe' | 'l_musket' | 'l_holy' | 'l_monocle' | 'l_mask';

/** 装備の部位：1人に武器・防具・装飾品を1つずつ（DECISIONS 306） */
export type GearSlot = 'weapon' | 'armor' | 'accessory';
export const GEAR_SLOTS: GearSlot[] = ['weapon', 'armor', 'accessory'];
export const GEAR_SLOT_LABEL: Record<GearSlot, string> = { weapon: '武器', armor: '防具', accessory: '装飾品' };

/** 装備品の効果：能力の補正は控えめに、主に操作や性能（フック・予測線・照準補正・回復量など）に効く */
export interface PilotMods {
  hpMult?: number;
  firepowerMult?: number;
  delayMult?: number;
  moveRangeMult?: number;
  craterMult?: number;
  windScale?: number; // 自弾が受ける風の影響（1未満で軽減）
  weakPointBonus?: number; // 弱点精密命中の倍率加算
  hookRangeMult?: number;
  hookCostMult?: number;
  guideMult?: number;
  aimAssistDeg?: number;
  supportMult?: number;
  // 職業のシナジー（その仕組みを持つキャラにだけ効く。effectiveTankDef が判定）
  interceptMult?: number;
  shotPadAdd?: number;
  homingRangeMult?: number;
  markBonusAdd?: number;
  pierceBonusAdd?: number;
  /** 銃士の素早さを上げる割合（手番の間を減らす。装備の職業シナジー） */
  gunDelayCut?: number;
  refundMoveAdd?: number;
  healHaste?: number;
  /** 受けるダメージの倍率（装備品の防御力。DECISIONS 258） */
  armorMult?: number;
  /** 防御力に足す量（装備品の防御力。DECISIONS 386） */
  defenseAdd?: number;
  /** 【弓使い】ヘッドショット時の威力（頭の倍率に足す。headshotKill のキャラだけ。DECISIONS 308） */
  archerHeadAdd?: number;
  /** 条件付き・追加の仕組みの効果（DECISIONS 308。戦闘本体が読む） */
  fx?: GearFx;
}

/** 装備の条件付き・追加の効果（合計済み・上限済みの量） */
export interface GearFx {
  boss?: number;
  status?: number;
  lowAtk?: number;
  /** 瀕死時の被ダメージ軽減（防御力と合わせた上限の残り分まで） */
  lowDef?: number;
  chainDmg?: number;
  chainPow?: number;
  blast?: number;
  area?: number;
  dot?: number;
  healRecv?: number;
  killHeal?: number;
  far?: number;
  near?: number;
  /** 固有効果（伝説の装備。DECISIONS 316）：自分がかける効果の持続 +N手番 */
  uDuration?: number;
  /** 自分にかかる状態異常の持続 −N手番（最低1） */
  uCleanse?: number;
  /** 撃破で待ち中のわざ −N手番（1回の行動で1回） */
  uKillCd?: number;
  /** ヘッドショットで待ち中のわざ −N手番（1回の行動で1回） */
  uHeadCd?: number;
  /** 連続ヘッドショット：続けて頭に当てるたびの上乗せ */
  uHeadStreak?: number;
}

/** 装備品アイコン（ドット絵）の生成パラメータ */
export interface ItemIconDef {
  kind: 'boots' | 'ring' | 'bracelet' | 'feather' | 'circlet' | 'orb' | 'cloak' | 'necklace' | 'amulet'
    | 'sword' | 'dagger' | 'axe' | 'bow' | 'staff' | 'leather' | 'plate' | 'robe' | 'scale';
  main: string; // 本体の色
  gem: string; // 宝石・差し色
}

/**
 * 装備品。キャラクター1人に部位（武器・防具・装飾品）ごとに1つずつ装備でき、基礎ステータス（HP・攻撃力・防御力・素早さ）を1種類以上上げ、性能を補正する。
 * ※ 旧「パイロット」から置き換え。保存データ互換のため内部IDと型名（PilotId 等）は据え置き。
 */
export interface PilotDef {
  id: PilotId;
  /** 装備品の名前 */
  name: string;
  /** 種類（例：靴・指輪） */
  title: string;
  /** 部位（武器・防具・装飾品） */
  slot: GearSlot;
  rarity: Rarity;
  skillName: string;
  skillText: string;
  /** フレーバーテキスト */
  quote: string;
  mods: PilotMods;
  icon: ItemIconDef;
  /** 伝説の装備（固有効果を持つ。強い所のボスだけが落とす。いつも SSR） */
  legend?: boolean;
}

export type EquipDef = PilotDef;

export const PILOTS: Record<PilotId, PilotDef> = {
  hal: {
    id: 'hal',
    name: '旅人のブーツ',
    title: '靴',
    slot: 'accessory',
    rarity: 'R',
    skillName: '健脚',
    skillText: '移動エネルギー +25%（歩ける距離が伸びる）',
    quote: '幾千の街道を歩いた革靴。どこまでも歩いて行ける。',
    mods: { moveRangeMult: 1.25 },
    icon: { kind: 'boots', main: '#8a5a32', gem: '#e0b060' },
  },
  mina: {
    id: 'mina',
    name: '守りの指輪',
    title: '指輪',
    slot: 'accessory',
    rarity: 'R',
    skillName: '小さな守護',
    skillText: 'HPが少ない（30%以下）とき、受けるダメージが減る',
    quote: '母の形見の銀の指輪。小さな加護が宿る。',
    mods: { fx: { lowDef: 0.09 } },
    icon: { kind: 'ring', main: '#c8ccd8', gem: '#4dfcff' },
  },
  gou: {
    id: 'gou',
    name: '力の腕輪',
    title: '腕輪',
    slot: 'accessory',
    rarity: 'R',
    skillName: '剛力',
    skillText: '近くの相手（撃った所から180以内）に与えるダメージが上がる',
    quote: '巨人族の鍛冶が打った鉄の腕輪。',
    mods: { fx: { near: 0.09 } },
    icon: { kind: 'bracelet', main: '#8a8a9a', gem: '#ff5a3d' },
  },
  sora: {
    id: 'sora',
    name: '遠見の羽根',
    title: '髪飾り',
    slot: 'accessory',
    rarity: 'R',
    skillName: '遠見',
    skillText: '狙う時の予測の矢印が2倍の長さで見える',
    quote: '風の精が落とした白い羽根。弾の行く先が少し先まで見える。',
    mods: { guideMult: 2 },
    icon: { kind: 'feather', main: '#eaf4ff', gem: '#7ad8ff' },
  },
  kaze: {
    id: 'kaze',
    name: '風読みの羽根',
    title: '髪飾り',
    slot: 'accessory',
    rarity: 'R',
    skillName: '風読み',
    skillText: '自分の攻撃が受ける風の影響 -40%',
    quote: '風の精の若草色の羽根。風の流れが見え、矢がまっすぐ飛ぶ。',
    mods: { windScale: 0.6 },
    icon: { kind: 'feather', main: '#c8f0b0', gem: '#5ad870' },
  },
  rei: {
    id: 'rei',
    name: '鷹眼のサークレット',
    title: '額冠',
    slot: 'accessory',
    rarity: 'SR',
    skillName: '弱点特効',
    skillText: '弱点（頭）に当てた時の倍率 +0.4',
    quote: '鷹匠の一族に伝わる額冠。遠くの急所が浮かび上がる。',
    mods: { weakPointBonus: 0.4 },
    icon: { kind: 'circlet', main: '#e0b040', gem: '#ff4d6a' },
  },
  kagura: {
    id: 'kagura',
    name: '爆炎の宝珠',
    title: '宝珠',
    slot: 'accessory',
    rarity: 'SR',
    skillName: '爆炎',
    skillText: '爆発の範囲が広がる',
    quote: '火山の奥で生まれた宝珠。炎はひと回り大きく弾ける。',
    mods: { fx: { blast: 0.09 } },
    icon: { kind: 'orb', main: '#ff6a2a', gem: '#ffe14d' },
  },
  jin: {
    id: 'jin',
    name: '軽業の手袋',
    title: '手袋',
    slot: 'accessory',
    rarity: 'SR',
    skillName: '軽業',
    skillText: 'フックの消費が半分（ターン制は2倍の回数、リアルタイムは早く撃てる）',
    quote: '曲芸師の手袋。ロープを何度でも投げられる。',
    mods: { hookCostMult: 0.5 },
    icon: { kind: 'cloak', main: '#3a9a5a', gem: '#b0ffc0' },
  },
  artemis: {
    id: 'artemis',
    name: '月女神の首飾り',
    title: '首飾り',
    slot: 'accessory',
    rarity: 'SSR',
    skillName: '大物狩り',
    skillText: 'ボスに与えるダメージが上がる',
    quote: '月の女神が狩人に授けたと伝わる首飾り。大きな獲物ほど深く射抜く。',
    mods: { fx: { boss: 0.09 } },
    icon: { kind: 'necklace', main: '#f0d060', gem: '#c8e8ff' },
  },
  crow: {
    id: 'crow',
    name: '影渡りの外套',
    title: '外套',
    slot: 'accessory',
    rarity: 'SSR',
    skillName: '影渡り',
    skillText: 'フックの届く距離 +60%',
    quote: '夜を縫い合わせた漆黒の外套。遠くの影へ一息に渡る。',
    mods: { hookRangeMult: 1.6 },
    icon: { kind: 'cloak', main: '#24243a', gem: '#ff4d8a' },
  },
  elena: {
    id: 'elena',
    name: '賢者の護符',
    title: '護符',
    slot: 'accessory',
    rarity: 'SSR',
    skillName: '癒しの智慧',
    skillText: '回復・強化（バフ）の量 +30%',
    quote: '大賢者が晩年に刻んだ護符。祈りの力を強める。',
    mods: { supportMult: 1.3 },
    icon: { kind: 'amulet', main: '#7a40d0', gem: '#40f0a0' },
  },

  // ---------- 武器（基礎ステータスに必ず攻撃力が付く） ----------
  w_sword: {
    id: 'w_sword',
    name: '鋼の剣',
    title: '剣',
    slot: 'weapon',
    rarity: 'R',
    skillName: '鋭刃',
    skillText: '攻撃力 +6%',
    quote: '城下の鍛冶屋が鍛えた、まっすぐな鋼の剣。',
    mods: { firepowerMult: 1.06 },
    icon: { kind: 'sword', main: '#c8d0e0', gem: '#4d8aff' },
  },
  w_dagger: {
    id: 'w_dagger',
    name: '疾風の短剣',
    title: '短剣',
    slot: 'weapon',
    rarity: 'R',
    skillName: '早業',
    skillText: '素早さ +6%（手番が早く回る）',
    quote: '風の加護を受けた細身の短剣。抜くより早く、次の構えに移れる。',
    mods: { delayMult: 0.94 },
    icon: { kind: 'dagger', main: '#b8f0e0', gem: '#3ad8a0' },
  },
  w_axe: {
    id: 'w_axe',
    name: '破砕の斧',
    title: '斧',
    slot: 'weapon',
    rarity: 'SR',
    skillName: '岩砕き',
    skillText: '地形を壊す力 +40%',
    quote: 'ドワーフの坑道で岩盤を割ってきた大斧。',
    mods: { craterMult: 1.4 },
    icon: { kind: 'axe', main: '#9aa0b0', gem: '#ff7a3a' },
  },
  w_bow: {
    id: 'w_bow',
    name: '鷹撃ちの弓',
    title: '弓',
    slot: 'weapon',
    rarity: 'SR',
    skillName: '遠射',
    skillText: '遠くの相手ほど伸びるダメージ（距離ボーナス）がさらに伸びる',
    quote: '空の鷹を射落とすための強弓。遠い的ほど矢は鋭くなる。',
    mods: { fx: { far: 0.18 } },
    icon: { kind: 'bow', main: '#a06a3a', gem: '#ffd84d' },
  },
  w_staff: {
    id: 'w_staff',
    name: '星詠みの杖',
    title: '杖',
    slot: 'weapon',
    rarity: 'SSR',
    skillName: '星の導き',
    skillText: '自分を通った仲間の弾に乗せる連鎖の効果が強くなる',
    quote: '星の巡りを読む賢者の杖。仲間の放つ力を星の光が導く。',
    mods: { fx: { chainPow: 0.12 } },
    icon: { kind: 'staff', main: '#6a4a8a', gem: '#8ae0ff' },
  },
  // ---------- 防具（基礎ステータスに必ず防御力が付く） ----------
  a_leather: {
    id: 'a_leather',
    name: '旅人の革鎧',
    title: '軽鎧',
    slot: 'armor',
    rarity: 'R',
    skillName: '旅慣れ',
    skillText: '回復を受けたときの量が増える',
    quote: '長旅のために作られた革の鎧。傷の手当てを受けやすい作り。',
    mods: { fx: { healRecv: 0.12 } },
    icon: { kind: 'leather', main: '#9a6a3a', gem: '#e0c080' },
  },
  a_plate: {
    id: 'a_plate',
    name: '鋼の鎧',
    title: '重鎧',
    slot: 'armor',
    rarity: 'R',
    skillName: '鉄壁',
    skillText: '防御力 +6%（受けるダメージが減る）',
    quote: '王国の騎士団に支給される鋼の鎧。重いが頼もしい。',
    mods: { armorMult: 0.94 },
    icon: { kind: 'plate', main: '#b0b8c8', gem: '#ff4d4d' },
  },
  a_robe: {
    id: 'a_robe',
    name: '風織りの法衣',
    title: '法衣',
    slot: 'armor',
    rarity: 'SR',
    skillName: '風の結界',
    skillText: '場を作る技・引き寄せの範囲が広がる',
    quote: '風の精の糸で織った法衣。まとう者の術を風が遠くまで運ぶ。',
    mods: { fx: { area: 0.09 } },
    icon: { kind: 'robe', main: '#4a8ac0', gem: '#e0f4ff' },
  },
  a_dragon: {
    id: 'a_dragon',
    name: '竜鱗の鎧',
    title: '重鎧',
    slot: 'armor',
    rarity: 'SSR',
    skillName: '竜の守り',
    skillText: '最大HP +9%',
    quote: '古竜の鱗を一枚ずつ編み上げた鎧。炎も刃も通さない。',
    mods: { hpMult: 1.09 },
    icon: { kind: 'scale', main: '#3a9a7a', gem: '#ffd84d' },
  },
  // ── 伝説の装備（DECISIONS 316） ──
  l_scythe: {
    id: 'l_scythe',
    name: '死神の大鎌',
    title: '大鎌',
    slot: 'weapon',
    rarity: 'SSR',
    skillName: '魂刈り',
    skillText: '敵を倒すと、待ち中のわざ全部の待ちが −1手番（1回の行動で1回まで）',
    quote: '刈った魂の数だけ刃が軽くなるという、黒い大鎌。',
    mods: {},
    icon: { kind: 'axe', main: '#3a3048', gem: '#c070ff' },
    legend: true,
  },
  l_musket: {
    id: 'l_musket',
    name: '狩人の長銃',
    title: '長銃',
    slot: 'weapon',
    rarity: 'SSR',
    skillName: '狩人の呼吸',
    skillText: '頭に当てると、待ち中のわざ全部の待ちが −1手番（1回の行動で1回まで）',
    quote: '百歩先の獲物の目を射抜いたという、伝説の狩人の銃。',
    mods: {},
    icon: { kind: 'bow', main: '#6a4a2a', gem: '#ffd84d' },
    legend: true,
  },
  l_holy: {
    id: 'l_holy',
    name: '清めの聖衣',
    title: '聖衣',
    slot: 'armor',
    rarity: 'SSR',
    skillName: '清め',
    skillText: '自分にかかる状態異常（毒・燃焼・鈍足・眠り など）の持続が −1手番（最低1）',
    quote: '聖堂の泉で清められた白い衣。穢れを寄せつけない。',
    mods: {},
    icon: { kind: 'robe', main: '#f0f0ff', gem: '#ffd84d' },
    legend: true,
  },
  l_monocle: {
    id: 'l_monocle',
    name: '永劫の片眼鏡',
    title: '片眼鏡',
    slot: 'accessory',
    rarity: 'SSR',
    skillName: '永劫',
    skillText: '自分がかける強化・場・状態異常の持続が +1手番',
    quote: '時の外を覗くという片眼鏡。映った物は少しだけ長く留まる。',
    mods: {},
    icon: { kind: 'circlet', main: '#c8a040', gem: '#80e0ff' },
    legend: true,
  },
  l_mask: {
    id: 'l_mask',
    name: '鷹の目の仮面',
    title: '仮面',
    slot: 'accessory',
    rarity: 'SSR',
    skillName: '鷹の目',
    skillText: '続けて頭に当てるたびに与ダメ +10%（最大 +30%）。頭以外に当てる・外すと 0 に戻る',
    quote: '一度狙った獲物は決して逃さない、鷹の名手の仮面。',
    mods: {},
    icon: { kind: 'circlet', main: '#8a6a4a', gem: '#ff4d4d' },
    legend: true,
  },
};

export const PILOT_LIST: PilotDef[] = Object.values(PILOTS);
/** その部位の装備の種類 */
export const gearKindsOf = (slot: GearSlot): PilotDef[] => PILOT_LIST.filter((p) => p.slot === slot && !p.legend);
/** 伝説の装備の種類（固有効果。DECISIONS 316） */
export const LEGEND_LIST: PilotDef[] = PILOT_LIST.filter((p) => p.legend);
