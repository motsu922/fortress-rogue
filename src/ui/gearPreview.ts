import { effectiveTankDef } from '../combat/loadout';
import { applyLevel } from '../core/battle';
import { swellDef } from '../data/growth';
import { speedOf } from '../data/turns';
import type { GearSlot } from '../data/pilots';
import { slotGearMods, unitOfSlot } from '../meta/collection';
import type { SaveData, TeamSlot } from '../meta/collection';
import { previewSlot } from '../meta/gearCompare';
import { awakening, unitLevel } from '../meta/progression';
import { atkValue } from './skillInfo';

export const STAT_NAMES = ['HP', '攻撃', '防御', '素早さ', '移動'];

/** 編成と戦利品の両方で、装備の合算・上限・覚醒・レベルを適用した戦闘値を比較。 */
export function gearPreview(save: SaveData, slot: TeamSlot, part: GearSlot, nextUid: string | null) {
  const u = unitOfSlot(save, slot);
  const stats = (s: TeamSlot) => {
    const eff = swellDef(applyLevel(effectiveTankDef(u.tank, s.pilot ?? undefined, awakening(u), 0, slotGearMods(save, s), u.skills.passive), unitLevel(u)), unitLevel(u));
    return [eff.maxHp, atkValue(eff.firepower), eff.defense ?? 0, speedOf(eff), eff.moveRange];
  };
  const now = stats(slot);
  const next = nextUid ? stats(previewSlot(save, slot, part, nextUid)) : now;
  return { now, next };
}
