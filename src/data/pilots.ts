import type { Rarity } from './tanks';

export type PilotId = 'hal' | 'mina' | 'gou' | 'sora' | 'kaze' | 'rei' | 'kagura' | 'jin' | 'artemis' | 'crow' | 'elena';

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
}

/** 装備品アイコン（ドット絵）の生成パラメータ */
export interface ItemIconDef {
  kind: 'boots' | 'ring' | 'bracelet' | 'feather' | 'circlet' | 'orb' | 'cloak' | 'necklace' | 'amulet';
  main: string; // 本体の色
  gem: string; // 宝石・差し色
}

/**
 * 装備品。キャラクター1人に1つ装備でき、基礎ステータス（HP・攻撃力・防御力・素早さ）を1種類以上上げ、性能を補正する。
 * ※ 旧「パイロット」から置き換え。保存データ互換のため内部IDと型名（PilotId 等）は据え置き。
 */
export interface PilotDef {
  id: PilotId;
  /** 装備品の名前 */
  name: string;
  /** 種類（例：靴・指輪） */
  title: string;
  rarity: Rarity;
  skillName: string;
  skillText: string;
  /** フレーバーテキスト */
  quote: string;
  mods: PilotMods;
  icon: ItemIconDef;
}

export type EquipDef = PilotDef;

export const PILOTS: Record<PilotId, PilotDef> = {
  hal: {
    id: 'hal',
    name: '旅人のブーツ',
    title: '靴',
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
    rarity: 'R',
    skillName: '小さな守護',
    skillText: '最大HP +10%',
    quote: '母の形見の銀の指輪。小さな加護が宿る。',
    mods: { hpMult: 1.1 },
    icon: { kind: 'ring', main: '#c8ccd8', gem: '#4dfcff' },
  },
  gou: {
    id: 'gou',
    name: '力の腕輪',
    title: '腕輪',
    rarity: 'R',
    skillName: '剛力',
    skillText: '攻撃力 +8%',
    quote: '巨人族の鍛冶が打った鉄の腕輪。',
    mods: { firepowerMult: 1.08 },
    icon: { kind: 'bracelet', main: '#8a8a9a', gem: '#ff5a3d' },
  },
  sora: {
    id: 'sora',
    name: '遠見の羽根',
    title: '髪飾り',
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
    rarity: 'SR',
    skillName: '大地砕き',
    skillText: '地形を壊す力 +35%',
    quote: '火山の奥で生まれた宝珠。触れた大地が弾け飛ぶ。',
    mods: { craterMult: 1.35 },
    icon: { kind: 'orb', main: '#ff6a2a', gem: '#ffe14d' },
  },
  jin: {
    id: 'jin',
    name: '軽業の手袋',
    title: '手袋',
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
    rarity: 'SSR',
    skillName: '必中の加護',
    skillText: '照準の自動補正：放つ時、±4°の範囲で敵に当たる向きへ寄せる',
    quote: '月の女神が狩人に授けたと伝わる首飾り。矢は自ら獲物を探す。',
    mods: { aimAssistDeg: 4 },
    icon: { kind: 'necklace', main: '#f0d060', gem: '#c8e8ff' },
  },
  crow: {
    id: 'crow',
    name: '影渡りの外套',
    title: '外套',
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
    rarity: 'SSR',
    skillName: '癒しの智慧',
    skillText: '回復・強化（バフ）の量 +30%',
    quote: '大賢者が晩年に刻んだ護符。祈りの力を強める。',
    mods: { supportMult: 1.3 },
    icon: { kind: 'amulet', main: '#7a40d0', gem: '#40f0a0' },
  },
};

export const PILOT_LIST: PilotDef[] = Object.values(PILOTS);
