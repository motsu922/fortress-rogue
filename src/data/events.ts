/**
 * 週替わりイベント：毎週月曜（端末の 0 時）に入れ替わる。3段の難しさ（初級・中級・上級）があり、
 * それぞれ「その週の初めてのクリア」で報酬。3段とも勝つとさらにボーナス。DECISIONS 193。
 */
import type { Difficulty } from '../core/types';
import type { ShopBag } from './shop';
import type { StoryArt } from './story';
import type { TankId } from './tanks';

export interface EventEnemy {
  id: TankId;
  /** 英雄（ライバル）のときのレベルと星 */
  level?: number;
  stars?: number;
}
export interface EventTier {
  enemies: EventEnemy[];
}
export interface EventDef {
  id: string;
  name: string;
  /** ひとこと（画面の上） */
  sub: string;
  /** 戦場 */
  stageId: string;
  /** 背景の一枚絵 */
  art: StoryArt;
  /** 初級・中級・上級 */
  tiers: [EventTier, EventTier, EventTier];
}

/** 3段の名前・難しさ・目安のレベル・その週の初クリアの報酬 */
export const EVENT_TIERS: readonly { label: string; difficulty: Difficulty; level: number; reward: ShopBag }[] = [
  { label: '初級', difficulty: 'easy', level: 1, reward: { gems: 180, coins: 3000 } },
  { label: '中級', difficulty: 'normal', level: 15, reward: { gems: 360, stone: 15, book_m: 3 } },
  { label: '上級', difficulty: 'hard', level: 30, reward: { gems: 750, gem: 5, book_l: 1 } },
];
/** 3段とも勝った週のボーナス */
export const EVENT_ALL_BONUS: ShopBag = { gems: 300, book_l: 1 };

export const EVENTS: readonly EventDef[] = [
  {
    id: 'goblin_march',
    name: 'ゴブリン大行進',
    sub: '草原を埋めつくすゴブリンの群れを追い返せ',
    stageId: 'meadow',
    art: 'ch1',
    tiers: [
      { enemies: [{ id: 'goblin_archer' }, { id: 'goblin_bomber' }, { id: 'goblin_shield' }] },
      { enemies: [{ id: 'goblin_archer' }, { id: 'goblin_archer' }, { id: 'goblin_shaman' }, { id: 'goblin_bomber' }] },
      { enemies: [{ id: 'orc_chief' }, { id: 'goblin_shield' }, { id: 'goblin_shaman' }, { id: 'goblin_bomber' }] },
    ],
  },
  {
    id: 'undead_night',
    name: '骸骨の夜',
    sub: '倒しても起き上がる骸骨と、死霊を操る者',
    stageId: 'terraces',
    art: 'ev_hydra',
    tiers: [
      { enemies: [{ id: 'skeleton_warrior' }, { id: 'wisp' }] },
      { enemies: [{ id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'wisp' }] },
      { enemies: [{ id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'wisp' }] },
    ],
  },
  {
    id: 'alchemists',
    name: '錬金術師の腕比べ',
    sub: '錬金の都の腕利きたちが、旅の英雄に勝負を挑む',
    stageId: 'canyon',
    art: 'ch5',
    tiers: [
      { enemies: [{ id: 'powder_alchemist', level: 8, stars: 4 }, { id: 'smoke_alchemist', level: 8, stars: 4 }] },
      { enemies: [{ id: 'vulcan_titan', level: 22, stars: 4 }, { id: 'powder_alchemist', level: 22, stars: 4 }, { id: 'smoke_alchemist', level: 22, stars: 4 }] },
      { enemies: [{ id: 'time_alchemist', level: 38, stars: 5 }, { id: 'gold_alchemist', level: 38, stars: 5 }, { id: 'powder_alchemist', level: 38, stars: 5 }] },
    ],
  },
  {
    id: 'giants',
    name: '巨人の谷',
    sub: '大地をゆらす巨体たち。足場ごと崩される前に',
    stageId: 'bridge',
    art: 'ev_starspring',
    tiers: [
      { enemies: [{ id: 'orc_warrior' }, { id: 'troll' }] },
      { enemies: [{ id: 'troll' }, { id: 'troll' }, { id: 'orc_chief' }] },
      { enemies: [{ id: 'cyclops' }, { id: 'troll' }, { id: 'orc_warrior' }] },
    ],
  },
  {
    id: 'starry_trial',
    name: '星降る夜の試練',
    sub: '星と月の英雄たちが、腕を試しにやってきた',
    stageId: 'sky',
    art: 'ch4',
    tiers: [
      { enemies: [{ id: 'elf_archer', level: 10, stars: 4 }, { id: 'dusk_mage', level: 10, stars: 4 }] },
      { enemies: [{ id: 'frost_witch', level: 24, stars: 4 }, { id: 'elf_archer', level: 24, stars: 4 }, { id: 'dusk_mage', level: 24, stars: 4 }] },
      { enemies: [{ id: 'star_princess', level: 38, stars: 5 }, { id: 'moon_witch', level: 38, stars: 5 }, { id: 'moon_huntress', level: 38, stars: 5 }] },
    ],
  },
  {
    id: 'dragon_lair',
    name: '紫晶竜の巣',
    sub: '巣の奥で眠る竜。手下を倒し、竜を討て',
    stageId: 'lair',
    art: 'ev_shadowdragon',
    tiers: [
      { enemies: [{ id: 'harpy' }, { id: 'harpy' }, { id: 'wisp' }] },
      { enemies: [{ id: 'troll' }, { id: 'harpy' }, { id: 'dark_elf_sniper' }] },
      { enemies: [{ id: 'dragon' }, { id: 'wisp' }, { id: 'dark_elf_sniper' }] },
    ],
  },
];
