/**
 * ストーリーの面ごとの敵の並び（最大6体）。敵を変えるときはここだけを直す（DECISIONS 426・752）。
 * [敵, レベル（英雄の敵だけ）]。取り巻きと中ボスは `meta/valleyStory.ts` が足す。
 */
import type { TankId } from './tanks';

export interface StageFoes {
  foes: [id: TankId, level?: number][];
  /** ★3 の目標の数に足す（手間のかかる面） */
  goalAdd?: number;
}

/** 敵の数の上限 */
export const STORY_MAX_FOES = 6;

/** ★3 の目標の数に掛ける倍率と、下限。秒数にするのは `valleyGoal` */
export const STORY_GOAL_MULT = 3;
export const STORY_GOALS: Record<string, number> = {
  '1-2': 22, '1-4': 38, '1-6': 36, '2-1': 40, '2-2': 67, '2-3': 60, '2-4': 32, '2-6': 47, '5-3': 57,
};

export const STAGE_FOES: Record<string, StageFoes> = {
  // ---- 第1章 ----
  '1-1': { foes: [['goblin_archer'], ['goblin_archer']] },
  '1-2': { foes: [['goblin_archer'], ['goblin_bomber'], ['goblin_shield']] },
  '1-3': { foes: [['goblin_shaman'], ['goblin_archer'], ['goblin_bomber'], ['goblin_shield']] },
  '1-4': { goalAdd: 2, foes: [['orc_warrior'], ['orc_warrior'], ['goblin_shaman'], ['goblin_archer']] },
  '1-5': { foes: [['orc_warrior'], ['goblin_bomber'], ['harpy'], ['goblin_shield']] },
  '1-6': { foes: [['orc_chief'], ['troll'], ['orc_warrior']] },
  // ---- 第2章 ----
  '2-1': { foes: [['crimson_sword', 8], ['elf_archer', 8]] },
  '2-2': { foes: [['skeleton_warrior'], ['skeleton_warrior'], ['wisp'], ['skeleton_warrior']] },
  '2-3': { foes: [['dark_elf_sniper'], ['goblin_archer'], ['wisp'], ['skeleton_warrior']] },
  '2-4': { foes: [['necromancer'], ['skeleton_warrior'], ['skeleton_warrior']] },
  '2-5': { foes: [['troll'], ['orc_warrior'], ['dark_elf_sniper'], ['goblin_shield']] },
  '2-6': { foes: [['hydra'], ['skeleton_warrior'], ['wisp']] },
  // ---- 第3章 ----
  '3-1': { foes: [['harpy'], ['harpy'], ['dark_elf_sniper'], ['goblin_archer']] },
  '3-2': { foes: [['shadow_assassin', 20], ['shadow_hunter', 18], ['dusk_mage', 18], ['wisp']] },
  '3-3': { foes: [['dark_elf_sniper'], ['goblin_shield'], ['troll'], ['wisp'], ['skeleton_warrior']] },
  '3-4': { foes: [['abyss_summoner', 24], ['necromancer'], ['skeleton_warrior'], ['skeleton_warrior'], ['goblin_archer']] },
  '3-5': { foes: [['abyss_knight', 28], ['dark_elf_sniper'], ['necromancer'], ['skeleton_warrior'], ['goblin_shield']] },
  '3-6': { foes: [['dragon'], ['wisp'], ['dark_elf_sniper']] },
  // ---- 第4章 ----
  '4-1': { foes: [['goblin_archer'], ['goblin_shaman'], ['wisp'], ['harpy'], ['goblin_shield']] },
  '4-2': { foes: [['star_princess', 30], ['moon_witch', 28], ['wisp']] },
  '4-3': { foes: [['moon_huntress', 32], ['harpy'], ['harpy'], ['goblin_archer']] },
  '4-4': { foes: [['shadow_guard', 32], ['skeleton_warrior'], ['skeleton_warrior'], ['necromancer'], ['wisp'], ['goblin_bomber']] },
  '4-5': { foes: [['smoke_alchemist', 34], ['necromancer'], ['goblin_shaman'], ['wisp']] },
  '4-6': { foes: [['golem'], ['dark_elf_sniper'], ['troll'], ['goblin_shield'], ['wisp']] },
  // ---- 第5章 ----
  '5-1': { foes: [['time_alchemist', 34], ['powder_alchemist', 32], ['goblin_bomber'], ['goblin_bomber'], ['goblin_archer']] },
  '5-2': { foes: [['gold_alchemist', 36], ['gambler', 34], ['goblin_shield'], ['orc_warrior']] },
  '5-3': { foes: [['magic_marksman', 36], ['dark_elf_sniper'], ['dark_elf_sniper'], ['goblin_archer'], ['harpy']] },
  '5-4': { foes: [['cannon_princess', 38], ['iron_gunner', 36], ['goblin_shield'], ['goblin_bomber'], ['troll']] },
  '5-5': { foes: [['shadow_assassin', 40], ['shadow_hunter', 38], ['wisp'], ['skeleton_warrior']] },
  '5-6': { foes: [['cyclops'], ['orc_chief'], ['goblin_shaman']] },
  // ---- 第6章 ----
  '6-1': { foes: [['saint', 40], ['twilight_priest', 38], ['skeleton_warrior'], ['skeleton_warrior'], ['goblin_archer']] },
  '6-2': { foes: [['storm_dragoon', 42], ['dark_elf_sniper'], ['skeleton_warrior'], ['harpy'], ['harpy'], ['harpy']] },
  '6-3': { foes: [['abyss_summoner', 42], ['necromancer'], ['skeleton_warrior']] },
  '6-4': { foes: [['dragonblood', 44], ['shadow_guard', 42], ['troll'], ['dark_elf_sniper']] },
  '6-5': { foes: [['hood_sword', 46], ['shadow_assassin', 42], ['moon_witch', 42], ['harpy'], ['harpy']] },
  '6-6': { foes: [['dragon'], ['necromancer'], ['dark_elf_sniper']] },
  // ---- 第7章 ----
  '7-1': { foes: [['wisp'], ['skeleton_warrior'], ['skeleton_warrior'], ['necromancer'], ['skeleton_warrior'], ['skeleton_warrior']] },
  '7-2': { foes: [['necromancer'], ['goblin_shaman'], ['wisp'], ['skeleton_warrior'], ['skeleton_warrior']] },
  '7-3': { foes: [['hood_sword', 47], ['shadow_assassin', 46], ['dark_elf_sniper'], ['dark_elf_sniper'], ['harpy']] },
  '7-4': { foes: [['shadow_guard', 46], ['skeleton_warrior'], ['necromancer']] },
  '7-5': { foes: [['dark_elf_sniper'], ['shadow_hunter', 46], ['skeleton_warrior'], ['troll'], ['orc_warrior']] },
  '7-6': { foes: [['hydra'], ['necromancer'], ['dark_elf_sniper'], ['wisp'], ['skeleton_warrior']] },
  // ---- 第8章 ----
  '8-1': { foes: [['necromancer'], ['goblin_shaman'], ['goblin_archer'], ['skeleton_warrior'], ['skeleton_warrior'], ['wisp']] },
  '8-2': { foes: [['dusk_mage', 47], ['goblin_shield'], ['skeleton_warrior'], ['skeleton_warrior'], ['wisp']] },
  '8-3': { foes: [['dark_elf_sniper'], ['goblin_archer'], ['wisp'], ['wisp'], ['harpy']] },
  '8-4': { foes: [['necromancer'], ['shadow_guard', 47], ['skeleton_warrior']] },
  '8-5': { foes: [['shadow_assassin', 48], ['shadow_hunter', 48], ['dark_elf_sniper'], ['wisp'], ['skeleton_warrior']] },
  '8-6': { foes: [['abyss_summoner', 48], ['necromancer'], ['goblin_shaman'], ['skeleton_warrior'], ['skeleton_warrior'], ['wisp']] },
  // ---- 第9章 ----
  '9-1': { foes: [['shadow_guard', 48], ['shadow_guard', 48], ['dark_elf_sniper']] },
  '9-2': { foes: [['necromancer'], ['shadow_hunter', 49], ['skeleton_warrior'], ['skeleton_warrior'], ['wisp']] },
  '9-3': { foes: [['harpy'], ['harpy'], ['dark_elf_sniper'], ['dark_elf_sniper'], ['goblin_archer'], ['wisp']] },
  '9-4': { foes: [['troll'], ['orc_warrior'], ['orc_chief'], ['skeleton_warrior'], ['skeleton_warrior'], ['goblin_archer']] },
  '9-5': { foes: [['shadow_guard', 50], ['skeleton_warrior'], ['necromancer'], ['dark_elf_sniper']] },
  '9-6': { foes: [['abyss_summoner', 50], ['dragon'], ['necromancer']] },
  // ---- 第10章 ----
  '10-1': { foes: [['dragonblood_soldier'], ['dragonblood_soldier'], ['goblin_archer'], ['earth_drake'], ['dragonblood_shaman']] },
  '10-2': { foes: [['dragonblood_shaman'], ['dragon_hunter_archer'], ['goblin_bomber'], ['dragonblood_soldier'], ['earth_drake'], ['dragon_soulfire']] },
  '10-3': { foes: [['frost_witch', 50], ['thunder_wyvern'], ['thunder_wyvern'], ['dragon_hunter_archer']] },
  '10-4': { foes: [['dragonblood_soldier'], ['goblin_shield'], ['earth_drake'], ['dragonblood_soldier']] },
  '10-5': { foes: [['dragonblood', 51], ['dragonblood_soldier'], ['earth_drake'], ['dragonblood_soldier']] },
  '10-6': { foes: [['dragonblood_giant'], ['dragonblood_soldier'], ['goblin_bomber'], ['earth_drake']] },
  // ---- 第11章 ----
  '11-1': { foes: [['dragon_hunter_archer'], ['goblin_archer'], ['thunder_wyvern'], ['thunder_wyvern'], ['dragonblood_shaman']] },
  '11-2': { foes: [['earth_drake'], ['earth_drake'], ['goblin_shield'], ['dragonblood_soldier'], ['dragon_hunter_archer']] },
  '11-3': { foes: [['shadow_hunter', 51], ['dragon_hunter_archer'], ['thunder_wyvern'], ['dragonblood_soldier'], ['thunder_wyvern']] },
  '11-4': { foes: [['dragonblood_chief'], ['dragonblood_shaman'], ['earth_drake'], ['dragonblood_soldier'], ['dragon_hunter_archer']] },
  '11-5': { foes: [['drax', 52], ['dragonblood_soldier'], ['dragon_hunter_archer'], ['dragonblood_soldier']] },
  '11-6': { foes: [['dragonblood_hydra'], ['dragonblood_soldier'], ['goblin_bomber'], ['thunder_wyvern']] },
  // ---- 第12章 ----
  '12-1': { foes: [['dragonbone_warrior'], ['dragonbone_warrior'], ['dragon_soulfire'], ['thunder_wyvern'], ['earth_drake']] },
  '12-2': { foes: [['shadow_guard', 52], ['dragon_soulfire'], ['dragon_soulfire']] },
  '12-3': { foes: [['earth_drake'], ['dragonblood_chief'], ['dragonbone_warrior'], ['dragonbone_warrior'], ['dragon_soulfire'], ['dragonblood_soldier']] },
  '12-4': { foes: [['dragonblood', 53], ['dragonblood_soldier'], ['dragonblood_soldier'], ['dragon_hunter_archer'], ['earth_drake']] },
  '12-5': { foes: [['drax', 53], ['earth_drake'], ['earth_drake'], ['dragonblood_soldier']] },
  '12-6': { foes: [['dragon'], ['dragonblood_soldier'], ['earth_drake'], ['dragonbone_warrior'], ['dragon_soulfire']] },
};
