import type { Rarity } from './tanks';

export type PilotId = 'hal' | 'mina' | 'gou' | 'sora' | 'rei' | 'kagura' | 'jin' | 'artemis' | 'crow' | 'elena';

/** 装備品による能力補正（いずれも控えめな値。腕前を上回らない範囲） */
export interface PilotMods {
  hpMult?: number;
  firepowerMult?: number;
  delayMult?: number;
  moveRangeMult?: number;
  craterMult?: number;
  windScale?: number; // 自弾が受ける風の影響（1未満で軽減）
  weakPointBonus?: number; // 弱点精密命中の倍率加算
}

/** 装備品アイコン（ドット絵）の生成パラメータ */
export interface ItemIconDef {
  kind: 'boots' | 'ring' | 'bracelet' | 'feather' | 'circlet' | 'orb' | 'cloak' | 'necklace' | 'amulet';
  main: string; // 本体の色
  gem: string; // 宝石・差し色
}

/**
 * 装備品（アクセサリー）。キャラクター1人に1つ装備でき、能力を少しだけ補正する。
 * ※ 旧「パイロット」から置き換え。保存データ互換のため内部IDと型名（PilotId 等）は据え置き。
 */
export interface PilotDef {
  id: PilotId;
  /** 装備品の名前 */
  name: string;
  /** 種類（例：アクセサリー・靴） */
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
    skillText: '移動力 +6%',
    quote: '幾千の街道を歩いた革靴。足取りが軽くなる。',
    mods: { moveRangeMult: 1.06 },
    icon: { kind: 'boots', main: '#8a5a32', gem: '#e0b060' },
  },
  mina: {
    id: 'mina',
    name: '守りの指輪',
    title: '指輪',
    rarity: 'R',
    skillName: '小さな守護',
    skillText: 'HP +6%',
    quote: '母の形見の銀の指輪。小さな加護が宿る。',
    mods: { hpMult: 1.06 },
    icon: { kind: 'ring', main: '#c8ccd8', gem: '#4dfcff' },
  },
  gou: {
    id: 'gou',
    name: '力の腕輪',
    title: '腕輪',
    rarity: 'R',
    skillName: '剛力',
    skillText: '攻撃力 +4%',
    quote: '巨人族の鍛冶が打った鉄の腕輪。',
    mods: { firepowerMult: 1.04 },
    icon: { kind: 'bracelet', main: '#8a8a9a', gem: '#ff5a3d' },
  },
  sora: {
    id: 'sora',
    name: '風読みの羽根',
    title: '髪飾り',
    rarity: 'R',
    skillName: '風読み',
    skillText: '自分の攻撃が受ける風の影響 -15%',
    quote: '風の精が落とした白い羽根。風の流れが見える。',
    mods: { windScale: 0.85 },
    icon: { kind: 'feather', main: '#eaf4ff', gem: '#7ad8ff' },
  },
  rei: {
    id: 'rei',
    name: '鷹眼のサークレット',
    title: '額冠',
    rarity: 'SR',
    skillName: '急所射抜き',
    skillText: '弱点（頭）への精密命中の倍率 +0.2',
    quote: '鷹匠の一族に伝わる額冠。遠くの急所が浮かび上がる。',
    mods: { weakPointBonus: 0.2 },
    icon: { kind: 'circlet', main: '#e0b040', gem: '#ff4d6a' },
  },
  kagura: {
    id: 'kagura',
    name: '爆炎の宝珠',
    title: '宝珠',
    rarity: 'SR',
    skillName: '爆炎',
    skillText: '地形破壊範囲 +20%',
    quote: '火山の奥で生まれた宝珠。触れた大地が弾け飛ぶ。',
    mods: { craterMult: 1.2 },
    icon: { kind: 'orb', main: '#ff6a2a', gem: '#ffe14d' },
  },
  jin: {
    id: 'jin',
    name: '疾風のマント',
    title: '外套',
    rarity: 'SR',
    skillName: '電光石火',
    skillText: 'ディレイ -5%',
    quote: '風を織り込んだ緑のマント。次の一手が早くなる。',
    mods: { delayMult: 0.95 },
    icon: { kind: 'cloak', main: '#3a9a5a', gem: '#b0ffc0' },
  },
  artemis: {
    id: 'artemis',
    name: '月女神の首飾り',
    title: '首飾り',
    rarity: 'SSR',
    skillName: '必中の加護',
    skillText: '攻撃力 +5% / 弱点倍率 +0.15',
    quote: '月の女神が狩人に授けたと伝わる首飾り。',
    mods: { firepowerMult: 1.05, weakPointBonus: 0.15 },
    icon: { kind: 'necklace', main: '#f0d060', gem: '#c8e8ff' },
  },
  crow: {
    id: 'crow',
    name: '影渡りの外套',
    title: '外套',
    rarity: 'SSR',
    skillName: '影渡り',
    skillText: 'ディレイ -6% / 移動力 +12%',
    quote: '夜を縫い合わせた漆黒の外套。影から影へ渡る。',
    mods: { delayMult: 0.94, moveRangeMult: 1.12 },
    icon: { kind: 'cloak', main: '#24243a', gem: '#ff4d8a' },
  },
  elena: {
    id: 'elena',
    name: '賢者の護符',
    title: '護符',
    rarity: 'SSR',
    skillName: '賢者の知恵',
    skillText: 'HP +7% / 地形破壊 +12% / 風 -10%',
    quote: '大賢者が晩年に刻んだ護符。三つの加護を宿す。',
    mods: { hpMult: 1.07, craterMult: 1.12, windScale: 0.9 },
    icon: { kind: 'amulet', main: '#7a40d0', gem: '#40f0a0' },
  },
};

export const PILOT_LIST: PilotDef[] = Object.values(PILOTS);
