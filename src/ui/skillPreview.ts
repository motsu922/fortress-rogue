import { EVO_MARK, evoName, evolvedTiers, evolutionText, signatureOf } from '../data/evolutions';
import { masteryDescription } from '../data/skillMastery';
import { TANKS, weaponDescription, weaponLabel, type TankDef } from '../data/tanks';
import { makeValleyHero } from '../data/valleyKit';
import { WEAPONS } from '../data/weapons';
import type { HeroUnit } from '../meta/collection';
import { PROGRESSION, skillLevelOf, unitLevel } from '../meta/progression';
import { statSkillText, valleyStats } from './skillInfo';

/** 仲間画面と戦闘中の強化で、同じ装備・覚醒・レベルから今と次の効果を表示する。 */
export function skillPreviews(u: HeroUnit, base: TankDef) {
  const tank = TANKS[u.tank], tiers = evolvedTiers(tank, u.stars);
  const level = unitLevel(u), max = PROGRESSION.skillMax;
  const current = makeValleyHero(base, u.skills, u.stars, level);
  return tank.weapons.map((wid, index) => {
    const lv = skillLevelOf(u, wid), sig = signatureOf(tank) === wid;
    const at = (n: number) => makeValleyHero(base, {...u.skills, [wid]: n}, u.stars, level);
    const full = lv === max ? current : at(max);
    const w = current.kit!.moves[index].w;
    const now = valleyStats(current, index);
    const next = lv === max ? [] : valleyStats(lv + 1 === max ? full : at(lv + 1), index);
    const changed = next.findIndex((v, i) => v !== now[i]);
    const before = now[changed] ?? '追加', after = next[changed] ?? '';
    const prefix = before.match(/^[^0-9]+/)?.[0] ?? '';
    const change = lv === max ? 'MAX' : changed < 0 ? '次 Lv' + (lv + 1)
      : before + ' → ' + (after.startsWith(prefix) ? after.slice(prefix.length) : after);
    const tier = tiers[wid];
    return {
      wid, lv, sig, now, next, change, icon:current.kit!.moves[index].icon,
      name: (sig ? '★' : '') + evoName(weaponLabel(tank, wid, WEAPONS[wid].name), tier),
      perk: full.kit!.moves[index].w.mastery!.label,
      form: wid === 'normal' ? full.kit!.form?.w.mastery?.label : undefined,
      description: () => [
        statSkillText(tank.statSkill, wid),
        masteryDescription(weaponDescription(tank, w), w),
        tier && '【' + EVO_MARK[tier] + '】' + evolutionText(wid, tier, false, tank.id),
      ].filter(Boolean).join('\n'),
    };
  });
}
export type SkillPreview = ReturnType<typeof skillPreviews>[number];
