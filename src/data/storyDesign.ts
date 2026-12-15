/**
 * ストーリーのステージの作り：攻略のかぎ（DECISIONS 426）。
 * 雑魚の群れ（DECISIONS 337〜351）をやめ、ステージごとに「どのわざで解くか」を決める。
 * 敵は最大6体。屋根・砦・壁・浮島をステージに足し、こもる敵（その場から動かない）を置く。強い風を吹かせるステージもある。
 * 数値・配置はここだけで変える。
 */
import type { FieldPiece } from '../core/types';
import { getStage } from './stages';
import type { StageDef } from './stages';
import type { TankId } from './tanks';

/** 攻略のかぎ */
export type StoryKey = 'break' | 'straight' | 'pierce' | 'above' | 'bounce' | 'leap' | 'guard';

export const STORY_KEYS: Record<StoryKey, { name: string; text: string; heroes: TankId[] }> = {
  break: { name: '地形を壊す', text: '砦や足場を崩す', heroes: ['vulcan', 'powder_alchemist', 'frost_witch', 'star_princess'] },
  straight: { name: 'まっすぐ撃つ', text: '風に流されない直線の弾', heroes: ['gambler', 'phantom_mirage', 'quick_gunner', 'iron_gunner'] },
  pierce: { name: '貫く', text: '岩の壁の向こうへ届く', heroes: ['iron_gunner'] },
  above: { name: '上から落とす', text: '壁の内側へ高い弾・隕石', heroes: ['vulcan', 'storm', 'commander', 'star_princess'] },
  bounce: { name: '跳ね返す', text: '屋根の下へ跳ねて届く', heroes: ['storm', 'gambler'] },
  leap: { name: '跳んで近づく', text: '高い所の敵へ跳ぶ・飛ぶ', heroes: ['guardian', 'phantom', 'crimson_sword', 'seraph_knight', 'shadow_hunter', 'cat_blades'] },
  guard: { name: '守る・治す', text: '毒や大技に耐える', heroes: ['medic', 'dragonblood', 'elf_archer', 'twilight_priest', 'sakura_miko', 'flower_fairy'] },
};

/** ストーリーで仲間になる英雄（はじめの3人・1-2 のルミナ・5-2 のラッキ・10-3 のフリージア）。必須のかぎは、その時までにこの中の誰かで解ける */
export const STORY_HEROES: { id: TankId; after?: string }[] = [{ id: 'storm' }, { id: 'guardian' }, { id: 'medic' }, { id: 'vulcan', after: '1-2' }, { id: 'gambler', after: '5-2' }, { id: 'frost_witch', after: '10-3' }];

/** 地形の部品（x は左端、地面の高さから y を決める） */
type Part =
  /** 岩の屋根：地面から clear の高さ。奥（右）の端だけ柱で支える */
  | { t: 'roof'; x: number; w: number; clear?: number }
  /** 砦：屋根＋手前の壁。壁と屋根の間に slit の隙間（銃眼）。material が dirt なら壊しやすい */
  | { t: 'fort'; x: number; w: number; h?: number; slit?: number; thick?: number; material?: 'dirt' | 'rock' }
  /** 壁（岩）：地面から h の高さ。上は開いている */
  | { t: 'wall'; x: number; w?: number; h: number }
  /** 浮島：地面から h の高さ */
  | { t: 'perch'; x: number; w: number; h: number };

/** 敵：[キャラ, 出撃位置x（省略は自動）, こもる] */
type Foe = { id: TankId; x?: number; hold?: boolean; level?: number };

export interface StageDesign {
  keys: StoryKey[];
  /** かぎが無いとかなり厳しい（ステージを選ぶ画面に「必須」と出す） */
  must?: boolean;
  /** 戦う前のひとこと（ステージを選ぶ画面） */
  hint: string;
  /** ★3 のターン数に足す（かぎの仕掛けを解くのに手数がかかるステージ） */
  goalAdd?: number;
  /** 強い風（左向きが負。味方は左から撃つので、負は向かい風） */
  wind?: number;
  parts?: Part[];
  foes: Foe[];
}

/** ストーリーの敵のダメージ倍率（群れのころの元の敵 0.5 倍の代わり。敵が増えた分を和らげる） */
export const STORY_ENEMY_DAMAGE = 0.7;

/** 敵の数の上限 */
export const STORY_MAX_FOES = 6;

/**
 * ★3 の目標ターン数（Battle.turn＝敵も含めた全員の手番の数）。「移動＋わざ1回」（DECISIONS 427）で手番が増えたので、
 * 前の目標（足した敵の分を含む）を STORY_GOAL_MULT 倍にする。AI 同士の試合（tests/story_keys.sim.test.ts）で
 * かぎを持つ3人が勝つのにそれより多くかかったステージは、その数にする（STORY_GOALS）。
 */
export const STORY_GOAL_MULT = 3;
export const STORY_GOALS: Record<string, number> = {
  '1-2': 22, '1-4': 38, '1-6': 36, '2-1': 40, '2-2': 67, '2-3': 60, '2-4': 32, '2-6': 47, '5-3': 57,
};

/** 魔物（英雄でない敵）のレベル：章ごと（英雄の敵はステージに書いたレベル） */
export const STORY_MONSTER_LEVEL = [1, 1, 1, 4, 8, 12, 16, 18, 20, 22, 24, 26]; // 10〜12章は仮（DECISIONS 459）

const f = (id: TankId, x?: number, hold?: boolean, level?: number): Foe => ({ id, x, hold, level });
const H = true;

export const STAGE_DESIGN: Record<string, StageDesign> = {
  // ---- 第1章：かぎを1つずつ覚える ----
  '1-1': { keys: [], hint: '狙って撃つ練習。風を見て角度と力を決めよう', foes: [f('goblin_archer'), f('goblin_archer')] },
  '1-2': { keys: [], hint: '盾の正面は硬い。上から落とすか、盾のない所を狙おう', foes: [f('goblin_archer'), f('goblin_bomber'), f('goblin_shield')] },
  '1-3': {
    keys: ['break'], must: true, hint: '呪術師は土の砦の中。大きな爆発で砦を崩して引きずり出そう',
    parts: [{ t: 'fort', x: 872, w: 80, h: 40 }],
    foes: [f('goblin_shaman', 920, H), f('goblin_archer', 1030), f('goblin_bomber', 1090), f('goblin_shield', 790)],
  },
  '1-4': {
    keys: ['bounce'], must: true, goalAdd: 2, hint: 'オークは岩の屋根の下。上からの弾は屋根に止められる。跳ねる弾で屋根の下へ',
    parts: [{ t: 'roof', x: 1046, w: 120, clear: 58 }],
    foes: [f('orc_warrior', 1086, H), f('orc_warrior', 1128, H), f('goblin_shaman', 930), f('goblin_archer', 990)],
  },
  '1-5': {
    keys: ['break'], must: true, hint: '敵はつり橋の上。橋を壊せば谷底へまっさかさま',
    foes: [f('orc_warrior', 566, H), f('goblin_bomber', 634, H), f('harpy', 900), f('goblin_shield', 1000)],
  },
  '1-6': {
    keys: ['leap', 'above'], hint: '族長は崖の上の見張り台。跳んで近づくか、壁の内側へ上から落とそう',
    parts: [{ t: 'wall', x: 860, h: 54 }],
    foes: [f('orc_chief', 978, H), f('troll', 1090), f('orc_warrior', 800)],
  },
  // ---- 第2章 ----
  '2-1': { keys: ['straight'], hint: '強い向かい風。山なりの弾は大きく流される', wind: -7, foes: [f('crimson_sword', undefined, false, 8), f('elf_archer', undefined, false, 8)] },
  '2-2': {
    keys: ['break'], must: true, hint: '骸骨は上の段の土の砦にこもる。砦を崩してから叩こう',
    parts: [{ t: 'fort', x: 1030, w: 92, h: 44 }],
    foes: [f('skeleton_warrior', 1058, H), f('skeleton_warrior', 1094, H), f('wisp', 1150), f('skeleton_warrior', 820)],
  },
  '2-3': {
    keys: ['bounce'], must: true, hint: '狙撃手は高台の岩の屋根の下。跳ねる弾で屋根の下へ',
    parts: [{ t: 'roof', x: 1046, w: 120, clear: 48 }],
    foes: [f('dark_elf_sniper', 1090, H), f('goblin_archer', 1130, H), f('wisp', 900), f('skeleton_warrior', 980)],
  },
  '2-4': {
    keys: ['break'], must: true, hint: 'ネクロマンサーは土の砦の奥。砦を崩さないと手が出せない',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('necromancer', 1100, H), f('skeleton_warrior', 900), f('skeleton_warrior', 960)],
  },
  '2-5': {
    keys: ['break'], hint: 'トロルとオークはつり橋の上。橋ごと落とせば早い',
    foes: [f('troll', 568, H), f('orc_warrior', 632, H), f('dark_elf_sniper', 1000), f('goblin_shield', 900)],
  },
  '2-6': {
    keys: ['guard', 'above'], hint: 'ヒュドラの毒でじわじわ削られる。回復で耐え、手下は上から',
    foes: [f('hydra'), f('skeleton_warrior', 760), f('wisp', 700)],
  },
  // ---- 第3章 ----
  '3-1': {
    keys: ['leap'], must: true, hint: '狙撃手と弓兵は高い浮島の上。跳んで近づこう',
    foes: [f('harpy', 900), f('harpy', 1000), f('dark_elf_sniper', 1060, H), f('goblin_archer', 952, H)],
  },
  '3-2': { keys: ['guard'], hint: '刺客は物陰から一気に来る。壁と回復で受け止めよう', foes: [f('shadow_assassin', undefined, false, 20), f('shadow_hunter', undefined, false, 18), f('dusk_mage', undefined, false, 18), f('wisp', 1100)] },
  '3-3': {
    keys: ['pierce', 'break'], hint: '狙撃手は岩の砦の中。岩を貫くか、隕石で砦を割ろう',
    parts: [{ t: 'fort', x: 1010, w: 110, h: 44, thick: 14, material: 'rock' }],
    foes: [f('dark_elf_sniper', 1052, H), f('goblin_shield', 1090, H), f('troll', 860), f('wisp', 760), f('skeleton_warrior', 700)],
  },
  '3-4': {
    keys: ['above'], must: true, hint: '召喚士は高い岩の壁の内側。高い弾や隕石を内側へ落とそう',
    parts: [{ t: 'wall', x: 1000, w: 14, h: 72 }],
    foes: [f('abyss_summoner', 1060, H, 24), f('necromancer', 1120, H), f('skeleton_warrior', 880), f('skeleton_warrior', 940), f('goblin_archer', 800)],
  },
  '3-5': {
    keys: ['break'], must: true, hint: '狙撃手とネクロマンサーは土の砦の中。砦を崩そう',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('abyss_knight', undefined, false, 28), f('dark_elf_sniper', 1084, H), f('necromancer', 1122, H), f('skeleton_warrior', 960), f('goblin_shield', 1000)],
  },
  '3-6': {
    keys: ['break', 'above'], hint: '竜の前の土の砦に狙撃手がこもる。砦を崩してから竜へ',
    parts: [{ t: 'fort', x: 820, w: 92, h: 44 }],
    foes: [f('dragon'), f('wisp', 700), f('dark_elf_sniper', 848, H)], // 壁ステージをゆるめる（DECISIONS 457）
  },
  // ---- 第4章 ----
  '4-1': {
    keys: ['straight', 'bounce'], hint: '強い向かい風。屋根の下の敵には、まっすぐな弾か跳ねる弾',
    wind: -9, parts: [{ t: 'roof', x: 1040, w: 110, clear: 44 }],
    foes: [f('goblin_archer', 1076, H), f('goblin_shaman', 1116, H), f('wisp', 900), f('harpy', 960), f('goblin_bomber', 850), f('goblin_shield', 980)],
  },
  '4-2': {
    keys: ['leap'], must: true, hint: '星の姫と月の魔女は高い浮島の上。跳んで近づこう',
    foes: [f('star_princess', 1060, H, 30), f('moon_witch', 952, H, 28), f('harpy', 900), f('harpy', 1000), f('wisp', 1100)],
  },
  '4-3': {
    keys: ['bounce'], must: true, hint: '狩人は丘の上の岩の屋根の下。跳ねる弾で屋根の下へ',
    parts: [{ t: 'roof', x: 826, w: 76, clear: 46 }],
    foes: [f('moon_huntress', 862, H, 32), f('harpy', 950), f('harpy', 1040), f('goblin_archer', 1090)], // DECISIONS 457
  },
  '4-4': {
    keys: ['break'], must: true, hint: '骸骨とネクロマンサーは上の段の土の砦の中。砦を崩そう',
    parts: [{ t: 'fort', x: 1026, w: 112, h: 44 }],
    foes: [f('shadow_guard', 900, false, 32), f('skeleton_warrior', 1054, H), f('skeleton_warrior', 1086, H), f('necromancer', 1118, H), f('wisp', 1160), f('goblin_bomber', 800)],
  },
  '4-5': {
    keys: ['guard'], must: true, hint: '毒の霧と呪いが続く。毒を消す・回復できる仲間を連れて行こう',
    foes: [f('smoke_alchemist', undefined, false, 34), f('necromancer'), f('goblin_shaman'), f('wisp'), f('wisp')],
  },
  '4-6': {
    keys: ['pierce', 'above'], hint: '狙撃手はゴーレムの前の岩の壁の陰。壁を貫くか、上から落とそう',
    parts: [{ t: 'wall', x: 806, w: 14, h: 62 }],
    foes: [f('golem'), f('dark_elf_sniper', 850, H), f('troll', 760), f('goblin_shield', 880), f('wisp', 700)],
  },
  // ---- 第5章 ----
  '5-1': {
    keys: ['leap'], must: true, hint: '時の錬金術師は谷の上の高い浮島。手番が速いので、すぐ跳んで近づこう',
    foes: [f('time_alchemist', 685, H, 34), f('powder_alchemist', 1100, false, 32), f('goblin_bomber', 960), f('goblin_bomber', 1040), f('goblin_archer', 749, H)],
  },
  '5-2': {
    keys: ['break'], hint: '盾兵とオークはつり橋の上。橋を落とそう。勝つとラッキが仲間に',
    foes: [f('gold_alchemist', 950, false, 36), f('gambler', 1050, false, 34), f('goblin_shield', 562, H), f('orc_warrior', 600, H), f('goblin_shield', 640, H)],
  },
  '5-3': {
    keys: ['straight'], must: true, hint: '強い向かい風と岩の屋根。屋根の下の魔弾の射手には、まっすぐな弾しか届きにくい',
    wind: -10, parts: [{ t: 'roof', x: 1046, w: 110, clear: 46 }],
    foes: [f('magic_marksman', 1084, H, 36), f('dark_elf_sniper', 1122, H), f('dark_elf_sniper', 940), f('goblin_archer', 1000), f('harpy', 860)],
  },
  '5-4': {
    keys: ['straight', 'pierce'], must: true, hint: '砲手は岩の砦の銃眼の奥。まっすぐ撃ち込むか、岩ごと貫こう',
    parts: [{ t: 'fort', x: 1050, w: 110, h: 46, slit: 18, thick: 14, material: 'rock' }],
    foes: [f('cannon_princess', 1092, H, 38), f('iron_gunner', 1128, H, 36), f('goblin_shield', 900), f('goblin_bomber', 820), f('troll', 980)],
  },
  '5-5': { keys: ['guard'], must: true, hint: '刺客2人の奇襲が続く。壁と回復で耐えよう', foes: [f('shadow_assassin', undefined, false, 40), f('shadow_hunter', undefined, false, 38), f('wisp'), f('skeleton_warrior'), f('skeleton_warrior')] },
  '5-6': {
    keys: ['break', 'straight'], hint: '強い向かい風。族長と呪術師は土の砦の中。砦を崩し、巨人の頭はまっすぐ狙おう',
    wind: -9, parts: [{ t: 'fort', x: 820, w: 96, h: 50 }],
    foes: [f('cyclops'), f('orc_chief', 850, H), f('goblin_shaman', 888, H), f('troll', 760), f('goblin_archer', 700)],
  },
  // ---- 第6章 ----
  '6-1': {
    keys: ['above'], must: true, hint: '聖女と司祭は高い岩の壁の内側で回復し続ける。上から落とそう',
    parts: [{ t: 'wall', x: 1040, w: 14, h: 74 }],
    foes: [f('saint', 1090, H, 40), f('twilight_priest', 1130, H, 38), f('skeleton_warrior', 900), f('skeleton_warrior', 960), f('goblin_archer', 1010)],
  },
  '6-2': {
    keys: ['straight'], must: true, hint: '強い向かい風の空中戦。まっすぐな弾が頼り',
    wind: -10,
    foes: [f('storm_dragoon', 1060, H, 42), f('dark_elf_sniper', 952, H), f('skeleton_warrior', 900), f('harpy', 1000), f('harpy', 1100), f('harpy', 760)],
  },
  '6-3': {
    keys: ['break'], must: true, hint: '召喚士とネクロマンサーは土の砦の中。砦を崩そう',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('abyss_summoner', 1086, H, 42), f('necromancer', 1124, H), f('skeleton_warrior', 960)], // DECISIONS 457
  },
  '6-4': {
    keys: ['break'], must: true, hint: '門番たちはつり橋の上。橋を落とそう',
    foes: [f('dragonblood', 600, H, 44), f('shadow_guard', 644, H, 42), f('troll', 560, H), f('dark_elf_sniper', 1000), f('goblin_archer', 1100)],
  },
  '6-5': {
    keys: ['leap'], must: true, hint: '魔女と刺客は高い浮島の上。跳んで追いかけよう',
    foes: [f('hood_sword', undefined, false, 46), f('shadow_assassin', 952, H, 42), f('moon_witch', 1060, H, 42), f('harpy', 900), f('harpy', 1000)],
  },
  '6-6': {
    keys: ['straight', 'bounce'], must: true, hint: '向かい風。狙撃手たちは岩の屋根の下。まっすぐな弾か跳ねる弾で',
    wind: -6, parts: [{ t: 'roof', x: 800, w: 96, clear: 48 }], // 向かい風 -10→-6（DECISIONS 457）
    foes: [f('dragon'), f('necromancer', 830, H), f('dark_elf_sniper', 866, H)],
  },
  // ---- 第7章 ----
  '7-1': { keys: ['guard'], must: true, hint: '骸骨は何度も起き上がる。耐えながらネクロマンサーを先に', foes: [f('wisp'), f('skeleton_warrior'), f('skeleton_warrior'), f('necromancer'), f('skeleton_warrior'), f('skeleton_warrior')] },
  '7-2': {
    keys: ['above'], must: true, hint: '鐘楼の高い岩の壁の内側に術者がいる。上から落とそう',
    parts: [{ t: 'wall', x: 830, w: 14, h: 70 }],
    foes: [f('necromancer', 880, H), f('goblin_shaman', 916, H), f('wisp', 1000), f('skeleton_warrior', 1080), f('skeleton_warrior', 760)],
  },
  '7-3': {
    keys: ['straight'], must: true, hint: '強い向かい風。屋根の下の狙撃手へは、まっすぐな弾で',
    wind: -10, parts: [{ t: 'roof', x: 1046, w: 110, clear: 46 }],
    foes: [f('hood_sword', undefined, false, 47), f('shadow_assassin', undefined, false, 46), f('dark_elf_sniper', 1084, H), f('dark_elf_sniper', 1122, H), f('harpy', 900)],
  },
  '7-4': {
    keys: ['break'], must: true, hint: '死者の行列は上の段の土の砦にこもる。砦を崩そう',
    parts: [{ t: 'fort', x: 1026, w: 112, h: 44 }],
    foes: [f('shadow_guard', 900, false, 46), f('skeleton_warrior', 1054, H), f('skeleton_warrior', 1086, H), f('necromancer', 1118, H), f('wisp', 1160), f('goblin_bomber', 800)],
  },
  '7-5': {
    keys: ['break'], must: true, hint: '門へ続く橋の上に敵が並ぶ。橋を落とそう',
    foes: [f('dark_elf_sniper', 1000), f('shadow_hunter', 1060, false, 46), f('skeleton_warrior', 562, H), f('troll', 610, H), f('orc_warrior', 656, H)],
  },
  '7-6': {
    keys: ['bounce', 'guard'], hint: '術者たちは岩の屋根の下。跳ねる弾で屋根の下へ。番犬の毒は回復で',
    parts: [{ t: 'roof', x: 800, w: 96, clear: 48 }],
    foes: [f('hydra'), f('necromancer', 830, H), f('dark_elf_sniper', 866, H), f('wisp', 720), f('skeleton_warrior', 760)],
  },
  // ---- 第8章 ----
  '8-1': {
    keys: ['above'], must: true, hint: '術者たちは高台の岩の壁の内側。上から落とそう',
    parts: [{ t: 'wall', x: 1040, w: 14, h: 66 }],
    foes: [f('necromancer', 1090, H), f('goblin_shaman', 1126, H), f('goblin_archer', 1160, H), f('skeleton_warrior', 900), f('skeleton_warrior', 960), f('wisp', 820)],
  },
  '8-2': {
    keys: ['pierce', 'break'], hint: '宵闇の番人は岩の砦の中。岩を貫くか、隕石で砦を割ろう',
    parts: [{ t: 'fort', x: 1010, w: 110, h: 44, thick: 14, material: 'rock' }],
    foes: [f('dusk_mage', 1052, H, 47), f('goblin_shield', 1090, H), f('skeleton_warrior', 860), f('skeleton_warrior', 920), f('wisp', 1160)],
  },
  '8-3': {
    keys: ['straight'], must: true, hint: '強い向かい風。屋根の下の狙撃手へは、まっすぐな弾で',
    wind: -10, parts: [{ t: 'roof', x: 1000, w: 110, clear: 46 }],
    foes: [f('dark_elf_sniper', 1036, H), f('goblin_archer', 1076, H), f('wisp', 860), f('wisp', 940), f('harpy', 1150), f('skeleton_warrior', 900)],
  },
  '8-4': {
    keys: ['break'], must: true, hint: '牢獄の塔は土の砦。崩して師匠を助けよう',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('necromancer', 1084, H), f('goblin_shield', 1122, H), f('shadow_guard', 900, false, 47), f('skeleton_warrior', 960), f('skeleton_warrior', 860), f('goblin_bomber', 800)],
  },
  '8-5': {
    keys: ['leap'], must: true, hint: '狙撃手たちは浮島の上。跳んで近づこう',
    foes: [f('shadow_assassin', undefined, false, 48), f('shadow_hunter', 760, H, 48), f('dark_elf_sniper', 874, H), f('wisp', 1100), f('skeleton_warrior', 1000)],
  },
  '8-6': {
    keys: ['above', 'guard'], must: true, hint: '召喚士は高い岩の壁の内側。上から落とし、大技は回復で耐えよう',
    parts: [{ t: 'wall', x: 860, w: 14, h: 72 }],
    foes: [f('abyss_summoner', 920, H, 48), f('necromancer', 960, H), f('goblin_shaman', 1000, H), f('skeleton_warrior', 780), f('skeleton_warrior', 1060), f('wisp', 1110)],
  },
  // ---- 第9章 ----
  '9-1': {
    keys: ['pierce', 'break'], hint: '影盾の騎士の奥、岩の砦に狙撃手。岩を貫くか、隕石で割ろう',
    parts: [{ t: 'fort', x: 1060, w: 104, h: 44, thick: 14, material: 'rock' }],
    foes: [f('shadow_guard', 900, false, 48), f('shadow_guard', 980, false, 48), f('dark_elf_sniper', 1100, H), f('goblin_shield', 1136, H), f('wisp', 820)],
  },
  '9-2': {
    keys: ['bounce'], must: true, hint: '術者と狩人は丘の上の岩の屋根の下。跳ねる弾で',
    parts: [{ t: 'roof', x: 820, w: 84, clear: 46 }],
    foes: [f('necromancer', 846, H), f('shadow_hunter', 882, H, 49), f('skeleton_warrior', 950), f('skeleton_warrior', 1050), f('wisp', 1100)],
  },
  '9-3': {
    keys: ['leap', 'straight'], must: true, hint: '強い向かい風。狙撃手たちは高い浮島の上',
    wind: -9,
    foes: [f('harpy', 900), f('harpy', 1000), f('dark_elf_sniper', 1060, H), f('dark_elf_sniper', 952, H), f('goblin_archer', 602, H), f('wisp', 1120)],
  },
  '9-4': {
    keys: ['break'], must: true, hint: '冥府の大軍がつり橋をわたってくる。橋ごと落とそう',
    foes: [f('troll', 562, H), f('orc_warrior', 604, H), f('orc_chief', 646, H), f('skeleton_warrior', 900), f('skeleton_warrior', 960), f('goblin_archer', 1080)],
  },
  '9-5': {
    keys: ['break', 'above'], must: true, hint: '父の陣は土の砦。砦を崩し、上からも落とそう',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('shadow_guard', 900, false, 50), f('skeleton_warrior', 860), f('skeleton_warrior', 960), f('necromancer', 1084, H), f('dark_elf_sniper', 1122, H)],
  },
  '9-6': {
    keys: ['break', 'above', 'guard'], hint: 'ザカールは竜の前の土の砦の中。砦を崩し、竜の大技は回復で耐えよう',
    parts: [{ t: 'fort', x: 820, w: 96, h: 46 }],
    foes: [f('abyss_summoner', 852, H, 50), f('dragon'), f('necromancer', 890, H)], // DECISIONS 457
  },
  // ---- 第四部（10〜12章、主人公はカイエン。DECISIONS 459）：地形の作りは第一〜三部の同じ戦場のものを使い回し。
  // 「跳ね返す」「まっすぐ撃つ」は必須にしない（第四部の一行が持たないので）。数値はまだ仮（ユーザーの確認待ち）----
  // ---- 第10章 ----
  '10-1': { keys: ['guard'], hint: '竜の血を飲んだ魔物は打たれ強い。守りを固めて一体ずつ', foes: [f('dragonblood_soldier', 900), f('dragonblood_soldier', 980), f('goblin_archer', 1080), f('earth_drake', 1020), f('dragonblood_shaman', 1110)] },
  '10-2': {
    keys: ['bounce', 'leap'], hint: '呪術師と射手は川辺の岩の屋根の下。跳ねる弾か、跳んで近づこう',
    parts: [{ t: 'roof', x: 1000, w: 110, clear: 46 }],
    foes: [f('dragonblood_shaman', 1036, H), f('dragon_hunter_archer', 1076, H), f('goblin_bomber', 900), f('dragonblood_soldier', 940), f('earth_drake', 820)],
  },
  '10-3': { keys: ['straight'], hint: '強い向かい風の吹雪。山なりの弾は大きく流される。勝つとフリージアが仲間に', wind: -7, foes: [f('frost_witch', undefined, false, 50), f('thunder_wyvern', 900), f('thunder_wyvern', 1000), f('dragon_hunter_archer', 1080)] },
  '10-4': {
    keys: ['break'], must: true, hint: '竜血兵と盾兵は上の段の土の砦にこもる。砦を崩そう',
    parts: [{ t: 'fort', x: 1030, w: 92, h: 44 }],
    foes: [f('dragonblood_soldier', 1058, H), f('goblin_shield', 1094, H), f('earth_drake', 900), f('dragonblood_soldier', 880)],
  },
  '10-5': {
    keys: ['break'], must: true, hint: 'ガルドたちはつり橋の上。橋を落とそう',
    foes: [f('dragonblood', 600, H, 51), f('dragonblood_soldier', 644, H), f('earth_drake', 560, H), f('dragonblood_soldier', 900)],
  },
  '10-6': { keys: ['guard', 'leap'], hint: '竜血の巨人の一撃は重い。回復で耐えながら、近づいて叩こう', foes: [f('dragonblood_giant'), f('dragonblood_soldier', 760), f('goblin_bomber', 700), f('earth_drake', 820)] },
  // ---- 第11章 ----
  '11-1': {
    keys: ['above'], must: true, hint: '射手と弓兵は谷の上の岩の壁の内側。上から落とそう',
    parts: [{ t: 'wall', x: 1040, w: 14, h: 66 }],
    foes: [f('dragon_hunter_archer', 1090, H), f('goblin_archer', 1126, H), f('thunder_wyvern', 900), f('thunder_wyvern', 960), f('dragonblood_shaman', 1010)],
  },
  '11-2': {
    keys: ['leap', 'guard'], hint: '竜血の兵は倒れるまで止まらない。盾兵は高い浮島の上',
    foes: [f('earth_drake', 900), f('earth_drake', 1000), f('goblin_shield', 1060, H), f('dragonblood_soldier', 940), f('dragon_hunter_archer', 1110)],
  },
  '11-3': {
    keys: ['leap'], must: true, hint: 'ノクトと射手は浮島の上。跳んで近づこう',
    foes: [f('shadow_hunter', 760, H, 51), f('dragon_hunter_archer', 874, H), f('thunder_wyvern', 1000), f('dragonblood_soldier', 940), f('thunder_wyvern', 1100)],
  },
  '11-4': {
    keys: ['break'], must: true, hint: '族長と呪術師は丘の土の砦の中。砦を崩そう',
    parts: [{ t: 'fort', x: 872, w: 80, h: 40 }],
    foes: [f('dragonblood_chief', 896, H), f('dragonblood_shaman', 930, H), f('earth_drake', 1030), f('dragonblood_soldier', 1000), f('dragon_hunter_archer', 1100)],
  },
  '11-5': {
    keys: ['break', 'above'], must: true, hint: '竜狩りの砦は土の砦。砦を崩し、上からも落とそう',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('drax', 900, false, 52), f('dragonblood_soldier', 860), f('dragon_hunter_archer', 1084, H), f('dragonblood_soldier', 1122, H)],
  },
  '11-6': { keys: ['guard', 'above'], hint: '竜血のヒュドラの毒でじわじわ削られる。回復で耐え、手下は上から', foes: [f('dragonblood_hydra'), f('dragonblood_soldier', 760), f('goblin_bomber', 700), f('thunder_wyvern', 820)] },
  // ---- 第12章 ----
  '12-1': { keys: ['guard'], hint: '竜骨兵は何度も起き上がる。魂火と子竜から先に', foes: [f('dragonbone_warrior', 900), f('dragonbone_warrior', 960), f('dragon_soulfire', 1040), f('thunder_wyvern', 1100), f('earth_drake', 1000)] },
  '12-2': { keys: ['guard'], hint: '墓守の騎士はそばの仲間をかばう。魂火を先に落とそう', foes: [f('shadow_guard', 900, false, 52), f('dragon_soulfire', 1000), f('dragon_soulfire', 1100), f('dragonbone_warrior', 950)] },
  '12-3': {
    keys: ['break'], must: true, hint: '竜血兵の大軍がつり橋をわたってくる。橋ごと落とそう',
    foes: [f('earth_drake', 562, H), f('dragonblood_chief', 604, H), f('dragonbone_warrior', 646, H), f('dragonbone_warrior', 900), f('dragon_soulfire', 980)],
  },
  '12-4': { keys: ['guard', 'leap'], hint: 'ガルドの一撃は重い。受け止めて、近づいて止めよう', foes: [f('dragonblood', undefined, false, 53), f('dragonblood_soldier', 900), f('dragonblood_soldier', 1000), f('dragon_hunter_archer', 1060), f('earth_drake', 1120)] },
  '12-5': {
    keys: ['break', 'above'], must: true, hint: 'ドラクスの陣は土の砦。砦を崩し、上からも落とそう',
    parts: [{ t: 'fort', x: 1050, w: 100, h: 46 }],
    foes: [f('drax', 900, false, 53), f('earth_drake', 1084, H), f('earth_drake', 1122, H), f('dragonblood_soldier', 860)],
  },
  '12-6': {
    keys: ['break', 'guard'], hint: '竜の前の土の砦に竜血兵がこもる。砦を崩し、竜の大技は回復で耐えよう',
    parts: [{ t: 'fort', x: 820, w: 92, h: 44 }],
    foes: [f('dragon'), f('dragonblood_soldier', 848, H), f('earth_drake', 760), f('dragonbone_warrior', 700), f('dragon_soulfire', 800)],
  },
};

/** 地面の高さ（折れ線。ノイズは足さない） */
function groundY(st: StageDef, x: number): number {
  const p = st.profile;
  if (!p) return st.surfaceBase;
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const [x0, y0] = p[i - 1];
      const [x1, y1] = p[i];
      return y0 + ((y1 - y0) * (x - x0)) / Math.max(1, x1 - x0);
    }
  }
  return p[p.length - 1][1];
}
function span(st: StageDef, x: number, w: number): { top: number; bottom: number } {
  let top = Infinity;
  let bottom = -Infinity;
  for (let k = x; k <= x + w; k += 4) {
    const g = groundY(st, k);
    top = Math.min(top, g);
    bottom = Math.max(bottom, g);
  }
  return { top: Math.round(top), bottom: Math.round(bottom) };
}

/** 部品を地形の板・浮島にする。屋根の下に立つ所（x の範囲と、屋根の下端の y）も返す */
export function buildField(stageId: string, parts: Part[] = []): { pieces: FieldPiece[]; covers: { x: number; w: number; y: number }[] } {
  const st = getStage(stageId);
  const pieces: FieldPiece[] = [];
  const covers: { x: number; w: number; y: number }[] = [];
  // 地形のノイズで地面が少し上下するので、壁は地面より下まで埋める
  const BURY = 10;
  for (const p of parts) {
    const g = span(st, p.x, p.t === 'wall' ? (p.w ?? 12) : p.w);
    if (p.t === 'roof') {
      const clear = p.clear ?? 48;
      const y = g.top - clear - 8;
      pieces.push({ kind: 'slab', x: p.x, y, w: p.w, h: 8, material: 'rock' });
      pieces.push({ kind: 'slab', x: p.x + p.w - 6, y, w: 6, h: g.bottom - y + BURY, material: 'rock' });
      covers.push({ x: p.x, w: p.w, y: y + 8 });
    } else if (p.t === 'fort') {
      const h = p.h ?? 46;
      const slit = p.slit ?? 14;
      const thick = p.thick ?? 22;
      const material = p.material ?? 'dirt';
      const y = g.top - h - thick;
      pieces.push({ kind: 'slab', x: p.x, y, w: p.w, h: thick, material });
      const wy = y + thick + slit;
      pieces.push({ kind: 'slab', x: p.x, y: wy, w: thick, h: g.bottom - wy + BURY, material });
      covers.push({ x: p.x + thick, w: p.w - thick, y: y + thick });
    } else if (p.t === 'wall') {
      const w = p.w ?? 12;
      const y = g.top - p.h;
      pieces.push({ kind: 'slab', x: p.x, y, w, h: g.bottom - y + BURY, material: 'rock' });
    } else {
      pieces.push({ kind: 'island', x: p.x, y: Math.round(groundY(st, p.x + p.w / 2) - p.h), w: p.w, h: 12 });
    }
  }
  return { pieces, covers };
}

/** ステージに足す地形と、敵の並び（出撃位置・こもる・屋根の下に立つ・レベル） */
export interface StoryBattle {
  field: FieldPiece[];
  wind?: number;
  foes: { tankId: TankId; level?: number; stars?: number; x?: number; hold?: boolean; dropFrom?: number }[];
}

/** 魔物のレベル（第1章は 1 のまま。2章からは章ごと） */
export function storyMonsterLevel(id: string): number {
  const ch = Math.max(1, parseInt(id.split('-')[0], 10) || 1);
  return ch === 1 ? 1 : STORY_MONSTER_LEVEL[Math.min(STORY_MONSTER_LEVEL.length, ch) - 1];
}

/**
 * 戦闘に渡すもの。enemies はストーリーのステージの敵（設計の foes と同じ順。英雄はレベルと星つき）。
 * stageId はボス戦なら巣（lair）。
 */
export function storyBattle(id: string, stageId: string, enemies: { id: TankId; level?: number; stars?: number }[]): StoryBattle | undefined {
  const d = STAGE_DESIGN[id];
  if (!d) return undefined;
  const { pieces, covers } = buildField(stageId, d.parts);
  const monLv = storyMonsterLevel(id);
  const foes = d.foes.map((e, i) => {
    const se = enemies[i]?.id === e.id ? enemies[i] : undefined;
    const cover = e.x !== undefined ? covers.find((c) => e.x! >= c.x && e.x! <= c.x + c.w) : undefined;
    return {
      tankId: e.id,
      level: se?.stars !== undefined ? se.level : monLv,
      ...(se?.stars !== undefined ? { stars: se.stars } : {}),
      ...(e.x !== undefined ? { x: e.x } : {}),
      ...(e.hold ? { hold: true } : {}),
      ...(cover ? { dropFrom: cover.y } : {}),
    };
  });
  return { field: pieces, wind: d.wind, foes };
}
