import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { styledWeapons } from '../src/data/basicStyles';
import { signatureOf } from '../src/data/evolutions';
import { TANKS } from '../src/data/tanks';
import { speedOf } from '../src/data/turns';
import { WEAPONS } from '../src/data/weapons';

/**
 * tier 表のページ用に、キャラの性能・わざを JSON に書き出す（TIER_EXPORT=出力先 のときだけ）。
 *   TIER_EXPORT=chars.json npx vitest run tests/tier_export.sim.test.ts
 */
const NOT_PLAYABLE = new Set(['shadow_guard', 'abyss_summoner', 'drax']);
const run = process.env.TIER_EXPORT ? describe : describe.skip;
run('tier export', () => {
  it('export', () => {
    const out = Object.values(TANKS)
      .filter((t) => !t.monster && !t.retired && !t.boss && !NOT_PLAYABLE.has(t.id))
      .map((t) => {
        const eff = effectiveTankDef(t.id);
        const ws = styledWeapons(t, WEAPONS, WEAPONS);
        const sig = signatureOf(t);
        return {
          id: t.id, rarity: t.rarity ?? 'R', name: t.name, epithet: t.epithet ?? '', role: t.role ?? '', base: t.base ?? t.id,
          description: t.description ?? '', trait: t.trait ?? null,
          hp: eff.maxHp, atk: +eff.firepower.toFixed(2), speed: speedOf(eff), move: eff.moveRange,
          skills: t.weapons.map((w) => {
            const d = ws[w] ?? WEAPONS[w];
            return { id: w, name: t.weaponNames?.[w] ?? d.name, desc: d.description, cd: d.cooldownTurns ?? 0, sig: w === sig };
          }),
        };
      });
    writeFileSync(process.env.TIER_EXPORT!, JSON.stringify(out, null, 1));
  });
});
