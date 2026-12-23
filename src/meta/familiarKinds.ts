import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';

/**
 * その英雄のわざで呼べる使い魔の種類（戦闘の preload で絵のシートを読むため。DECISIONS 686）。
 * 装備などで後から増えた分は、戦闘が始まってから読む。
 */
export function familiarKindsOf(tankId: TankId): string[] {
  return TANKS[tankId].weapons.flatMap((wid) => {
    const tur = WEAPONS[wid]?.warhead?.turret;
    return tur ? [tur.kind ?? 'cannon'] : [];
  });
}
