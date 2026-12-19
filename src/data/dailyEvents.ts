/**
 * 日替わりの収集イベント（DECISIONS 470）：曜日ごとに「金貨・強化石・書・装備・輝石」のどれかを集める戦い。土日は5つ全部から選べる。
 * 群れ（data/swarm.ts の雑魚）が3つの波で来る。全部倒すと報酬が満額、負けても倒した割合だけ持ち帰る。
 * 1日 perDay 回（難しさ・種類で共通）、広告1回で +1 回（1日 adPerDay 回まで）。日の区切りは端末の0時（ログインボーナス・ショップと同じ）。
 * 報酬の量・強さは**仮**（有輝さんの OK 待ち）。値を変えるだけで調整できる。
 */
import type { Difficulty } from '../core/types';
import type { ShopBag } from './shop';
import type { MobKind } from './swarm';

// rare（宝晶の大発生。DECISIONS 478）は土日だけ開く
export type DailyEventKind = 'gold' | 'stone' | 'book' | 'gear' | 'gem' | 'rare';
export const DAILY_EVENT_KINDS: readonly DailyEventKind[] = ['gold', 'stone', 'book', 'gear', 'gem', 'rare'];

export const DAILY_EVENT = {
  /** 1日に入れる回数 */
  perDay: 2,
  /** 広告で足せる回数（1回見るごとに +1） */
  adPerDay: 2,
  /** 波の数 */
  waves: 3,
  /** 曜日（0 日〜6 土）ごとの種類。null は全部から選べる（土日） */
  week: [null, 'gold', 'stone', 'book', 'gear', 'gem', null] as (DailyEventKind | null)[],
};

export interface DailyEventTier {
  label: string;
  difficulty: Difficulty;
  /** 目安のレベル */
  level: number;
  /** 雑魚の強さ（HP・攻撃の倍率） */
  mobScale: number;
  /** 1つの波の雑魚の数 */
  perWave: number;
}
/** 初級・中級・上級 */
export const DAILY_EVENT_TIERS: readonly DailyEventTier[] = [
  { label: '初級', difficulty: 'easy', level: 1, mobScale: 1, perWave: 4 },
  { label: '中級', difficulty: 'normal', level: 15, mobScale: 1.8, perWave: 5 },
  { label: '上級', difficulty: 'hard', level: 30, mobScale: 3, perWave: 6 },
];

export interface DailyEventDef {
  kind: DailyEventKind;
  name: string;
  /** ひとこと */
  sub: string;
  /** 何が集まるか（ポスターの札） */
  loot: string;
  /** ポスター（public/events/<poster>.webp） */
  poster: string;
  /** 札の色 */
  color: number;
  /** 戦場 */
  stageId: string;
  /** 雑魚の顔ぶれ（並びの順にくり返す） */
  mobs: MobKind[];
  /** 段ごとの宝箱（ミミック）の数。波に分けて置く（倒すと必ず SR 以上の装備） */
  mimics?: [number, number, number];
  /** 段ごとの、全部倒したときの報酬 */
  reward: [ShopBag, ShopBag, ShopBag];
  /** この段以上なら、最後の波に晶王竜が出る（宝晶の大発生。DECISIONS 478） */
  kingFrom?: number;
}

export const DAILY_EVENTS: Record<DailyEventKind, DailyEventDef> = {
  gold: {
    kind: 'gold',
    name: '黄金の洞窟',
    sub: '金貨をため込んだスライムたちを倒して、金貨の山を持ち帰れ',
    loot: '金貨',
    poster: 'daily_gold',
    color: 0xffc838,
    stageId: 'lair',
    mobs: ['slime', 'slime', 'goblin', 'slime', 'king_slime', 'bomber'],
    reward: [{ coins: 3000 }, { coins: 6000 }, { coins: 10000 }],
  },
  stone: {
    kind: 'stone',
    name: '強化石の鉱山',
    sub: '鉱山に住みついた硬い魔物を砕いて、強化石を掘り出せ',
    loot: '強化石',
    poster: 'daily_stone',
    color: 0x9fd0e0,
    stageId: 'fortress',
    mobs: ['shield', 'goblin', 'orc', 'shield', 'archer'],
    reward: [{ stone: 10 }, { stone: 18 }, { stone: 28, gem: 3 }],
  },
  book: {
    kind: 'book',
    name: '知恵の書庫',
    sub: '書庫を荒らす魔物を追い払い、冒険の書を集めよう',
    loot: '経験の書',
    poster: 'daily_book',
    color: 0xb070ff,
    stageId: 'terraces',
    mobs: ['skeleton', 'harpy', 'skeleton', 'archer', 'bomber'],
    reward: [{ book_m: 4 }, { book_m: 6, book_l: 1 }, { book_m: 4, book_l: 2 }],
  },
  gear: {
    kind: 'gear',
    name: '宝物庫のミミック',
    sub: '宝箱にまぎれたミミックを倒すと SR 以上の装備が必ず出る。最後の魔物より先に倒そう',
    loot: '装備',
    poster: 'daily_gear',
    color: 0xff8a50,
    stageId: 'bridge',
    mobs: ['goblin', 'wolf', 'shield', 'bomber', 'goblin'],
    mimics: [2, 3, 4],
    reward: [{ coins: 1000 }, { coins: 2000 }, { coins: 3000 }],
  },
  gem: {
    kind: 'gem',
    name: '輝石の泉',
    sub: '泉に集まる素早い魔物を倒して、輝石を手に入れろ',
    loot: '輝石',
    poster: 'daily_gem',
    color: 0xff6fb0,
    stageId: 'riverside',
    mobs: ['wolf', 'harpy', 'wolf', 'slime', 'harpy'],
    reward: [{ gem: 3, stone: 5 }, { gem: 5, stone: 10 }, { gem: 8, stone: 15 }],
  },
  // 宝晶の大発生（DECISIONS 478。土日だけ）：レア敵のトカゲが群れで押し寄せる。逃げる前に頭を狙って倒そう。
  // トカゲ1体ごとのごほうびは data/rare.ts（倒した分だけ）。ポスターは専用の絵（daily_rare）
  rare: {
    kind: 'rare',
    name: '宝晶の大発生',
    sub: '宝晶トカゲの群れが現れた！逃げられる前に頭を狙って倒し、経験の書をどっさり持ち帰れ',
    loot: '経験の書（たくさん）',
    poster: 'daily_rare',
    color: 0xffe060,
    stageId: 'hills',
    mobs: ['gem_lizard', 'slime', 'gem_lizard', 'goblin', 'azure_lizard', 'slime', 'gem_lizard'],
    kingFrom: 2,
    reward: [{ book_m: 2 }, { book_m: 4 }, { book_m: 4, book_l: 1 }],
  },
};

/** 土日のポスター（5つの扉） */
export const DAILY_WEEKEND_POSTER = 'daily_weekend';
