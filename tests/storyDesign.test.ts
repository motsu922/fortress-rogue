import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { STORY_STAGES, storyStage } from '../src/data/story';
import { STORY_HEROES, STORY_KEYS, STORY_MAX_FOES, STAGE_DESIGN, storyBattle } from '../src/data/storyDesign';
import { getStage } from '../src/data/stages';
import { isSwarmStage } from '../src/data/swarm';
import { TANKS } from '../src/data/tanks';

const order = STORY_STAGES.map((s) => s.id);
const bossStage = (id: string) => {
  const s = storyStage(id)!;
  return s.boss && TANKS[s.enemies[0].id]?.boss ? 'lair' : s.stageId;
};
function build(id: string, seed = 7) {
  const s = storyStage(id)!;
  const stageId = bossStage(id);
  const sb = storyBattle(id, stageId, s.enemies)!;
  const units: UnitSetup[] = [
    ...(['storm', 'guardian', 'medic'] as const).map((t, i) => ({ tankId: t, team: 0, controller: 'ai' as const, name: `P${i}`, level: 10 })),
    ...sb.foes.map((e, i) => ({ ...e, team: 1, controller: 'ai' as const, name: `E${i}` })),
  ];
  return { b: new Battle({ seed, stageId, mode: 'vsAi', units, atb: true, playerFirst: true, field: sb.field, wind: sb.wind }), sb };
}

describe('ストーリーのステージの作り（DECISIONS 426）', () => {
  it('全ステージに作りがあり、群れは出ない', () => {
    for (const s of STORY_STAGES) {
      expect(STAGE_DESIGN[s.id], s.id).toBeTruthy();
      expect(isSwarmStage(s.id), s.id).toBe(false);
    }
  });

  it('敵は最大6体。ステージの敵の並びは作りのとおり', () => {
    for (const s of STORY_STAGES) {
      expect(s.enemies.length, s.id).toBeLessThanOrEqual(STORY_MAX_FOES);
      expect(s.enemies.map((e) => e.id)).toEqual(STAGE_DESIGN[s.id].foes.map((f) => f.id));
      for (const e of s.enemies) expect(TANKS[e.id], `${s.id} ${e.id}`).toBeTruthy();
    }
  });

  it('必須のかぎは、その時までにストーリーで仲間になる誰かで解ける', () => {
    for (const s of STORY_STAGES) {
      const d = STAGE_DESIGN[s.id];
      if (!d.must) continue;
      const have = STORY_HEROES.filter((h) => !h.after || order.indexOf(h.after) < order.indexOf(s.id)).map((h) => h.id);
      const ok = d.keys.some((k) => STORY_KEYS[k].heroes.some((id) => have.includes(id)));
      expect(ok, s.id).toBe(true);
    }
  });

  it('ラッキは 5-2 のあとで仲間に', () => {
    expect(storyStage('5-2')!.joins).toBe('gambler');
  });

  it('敵はステージの中に立ち、こもる敵は動かない。屋根の下の敵は屋根より下', () => {
    for (const s of STORY_STAGES) {
      const { b, sb } = build(s.id);
      const W = getStage(bossStage(s.id)).width;
      b.tanks.forEach((t, i) => {
        expect(t.x, `${s.id} ${t.defId}`).toBeGreaterThan(0);
        expect(t.x, `${s.id} ${t.defId}`).toBeLessThan(W);
        expect(t.y, `${s.id} ${t.defId}`).toBeLessThan(b.terrain.height - 20);
        const f = sb.foes[i - 3];
        if (f?.dropFrom !== undefined) expect(t.y, `${s.id} ${t.defId}`).toBeGreaterThan(f.dropFrom);
        if (f?.hold) expect(t.hold).toBe(true);
      });
    }
  });

  it('こもる敵は歩かない', () => {
    const { b } = build('1-4');
    const t = b.tanks.find((u) => u.hold)!;
    const x0 = t.x;
    for (let i = 0; i < 20_000 && b.phase !== 'over'; i++) b.step();
    expect(Math.abs(t.x - x0)).toBeLessThan(2);
  });

  it('強い風のステージは、風が変わらない', () => {
    const { b } = build('5-3');
    expect(b.wind).toBe(-10);
    for (let i = 0; i < 20_000 && b.phase !== 'over'; i++) b.step();
    expect(b.wind).toBe(-10);
  });

  it('地形を足すと、毎回同じ所に立つ（左右反転しない）。足した砦は岩・土で埋まっている', () => {
    const a = build('2-4', 1);
    const c = build('2-4', 99);
    const fixed = (r: typeof a) => r.b.tanks.filter((_, i) => r.sb.foes[i - 3]?.x !== undefined).map((t) => Math.round(t.x));
    expect(fixed(a).length).toBeGreaterThan(0);
    expect(fixed(a)).toEqual(fixed(c));
    for (const p of a.sb.field) expect(a.b.terrain.isSolid(p.x + 2, p.y + 2)).toBe(true);
  });
});
