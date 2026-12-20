import type { TankId } from './tanks';
import { TANKS } from './tanks';

/** tools/art/skill_cinematics.py の Blender 4.5 Cycles で描いた連番。 */
export const SSR_FILMS = {
  glen: 'drake', setsuna: 'wolf', shino: 'moon', flower_fairy: 'flower', firework_maker: 'night',
  abyss_knight: 'abyss', marionetta: 'curtain', harmonia: 'lyre', flag_captain: 'banner',
  storm_dragoon: 'spear', zakar: 'skull', life_mage: 'phoenix', star_princess: 'stars',
  olga: 'tome', seraph_knight: 'wings',
} as const satisfies Partial<Record<TankId, string>>;
export type Film = (typeof SSR_FILMS)[keyof typeof SSR_FILMS] | 'flare' | 'prism';

export function filmOf(id: TankId): Film | undefined {
  const def = TANKS[id];
  if (def.enemyOnly || def.shelved || def.monster) return;
  return def.rarity === 'SSR' ? SSR_FILMS[id as keyof typeof SSR_FILMS] : def.rarity === 'SR' ? 'prism' : 'flare';
}
