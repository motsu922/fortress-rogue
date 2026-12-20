import type { Battle } from '../core/battle';
import type { TankState } from '../core/types';

/** 手動操作で開花を選ぶと、敵ごとに威力を決める弱体数を表示。種は回復用。 */
export function flowerHint(b: Battle, owner: TankState, target: TankState): string {
  if (owner.defId !== 'flower_fairy' || !target.alive || target.dormant) return '';
  if (owner.weaponId === 'repair') {
    if (owner !== target) return '';
    const pct = Math.round(100 * b.flowerHealBonus(owner));
    return pct > 0 ? `回復＋${pct}%` : '';
  }
  if (target.team === owner.team || (target.hidden ?? 0) > 0) return '';
  if (owner.weaponId === 'bloom') return `弱体×${b.bloomDebuffs(target)}`;
  const seeds = target.flowerSeeds?.[owner.team] ?? 0;
  return seeds ? `種×${seeds}` : '';
}
