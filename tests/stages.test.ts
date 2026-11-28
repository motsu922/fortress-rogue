import { describe, expect, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { STAGES } from '../src/data/stages';
import { Material } from '../src/terrain/terrain';
import { generateTerrain } from '../src/terrain/generate';

const setup = (stageId: string, seed: number) => ({
  seed,
  stageId,
  mode: 'vsAi' as const,
  units: [
    { tankId: 'storm' as const, team: 0, controller: 'human' as const, name: 'P' },
    { tankId: 'vulcan' as const, team: 1, controller: 'ai' as const, name: 'E1' },
    { tankId: 'phantom' as const, team: 1, controller: 'ai' as const, name: 'E2' },
  ],
});

describe('stages', () => {
  it('have designed structures (bridges, roofs, pillars, caves) in the terrain', () => {
    for (const st of STAGES) {
      const t = generateTerrain(st);
      for (const sl of st.slabs ?? []) {
        const m = t.get(sl.x + Math.floor(sl.w / 2), sl.y + 1);
        expect(m, `${st.id} slab`).toBe(sl.material === 'wood' ? Material.Wood : sl.material === 'rock' ? Material.Rock : Material.Grass);
      }
      for (const pl of st.pillars ?? []) expect(t.get(pl.x + 1, pl.top + 2), `${st.id} pillar`).toBe(Material.Rock);
      for (const c of st.caves ?? []) expect(t.isSolid(c.x, c.y), `${st.id} cave`).toBe(false);
    }
  });

  for (const st of STAGES) {
    it(`${st.id}: every spawn is grounded and the AI can find a damaging shot`, () => {
      for (const seed of [1, 2, 3]) {
        const b = new Battle(setup(st.id, seed));
        for (const t of b.tanks) {
          expect(t.grounded, `${st.id}/${seed}/${t.name}`).toBe(true);
          expect(t.y).toBeLessThan(st.height);
        }
        const plan = planAiAction(b, b.activeId, 'hard', new Rng(seed), true);
        expect(plan.shot, `${st.id}/${seed}`).not.toBeNull();
        expect(plan.shot!.expectedDamage, `${st.id}/${seed} expected damage`).toBeGreaterThan(0);
      }
    }, 30000);
  }
});
