import { describe, expect, it } from 'vitest';
import { BOSS_KITS, STORY_BOSS_KITS, storyBossKit } from '../src/data/storyBosses';
import { BOSS_ARTS } from '../src/data/bossArts';
import { WEAPONS } from '../src/data/weapons';
import { STORY } from '../src/data/story';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

describe('ストーリーの重要な敵のわざ（DECISIONS 476）', () => {
  it('表の敵はそのステージに出ていて、作り変えるわざを持っている', () => {
    for (const [sid, m] of Object.entries(STORY_BOSS_KITS)) {
      const st = STORY.flatMap((c) => c.stages).find((s) => s.id === sid);
      expect(st, sid).toBeTruthy();
      for (const [tid, kit] of Object.entries(m) as [TankId, keyof typeof BOSS_KITS][]) {
        expect(st!.enemies.some((e) => e.id === tid), `${sid} ${tid}`).toBe(true);
        for (const wid of Object.keys(BOSS_KITS[kit].weapons)) expect(TANKS[tid].weapons, `${sid} ${tid} ${wid}`).toContain(wid);
      }
    }
  });
});

describe('章ボスの広範囲攻撃', () => {
  const stages = STORY.flatMap(c => c.stages).filter(s => s.boss);
  it('全ボスと専用の大技が対応する', () => {
    expect(stages.map(s => s.id)).toEqual(Object.keys(BOSS_ARTS));
    for (const s of stages) expect(s.enemies.some(e => e.id === BOSS_ARTS[s.id].owner)).toBe(true);
  });
  it('12章すべて異なる技構成で、取り巻きや遠征には適用しない', () => {
    expect(new Set(stages.map(s => BOSS_ARTS[s.id].pattern)).size).toBe(12);
    expect(new Set(stages.map(s => storyBossKit(s.id, BOSS_ARTS[s.id].owner))).size).toBe(12);
    expect(storyBossKit('7-6', 'necromancer')).toBeUndefined();
    expect(storyBossKit('7-5', 'hydra')).toBeUndefined();
    expect(BOSS_KITS.gate_hound.weapons.poison!(WEAPONS.poison).warhead.poison).toBeUndefined();
    expect(WEAPONS.poison.warhead.poison).toBeDefined();
  });
});
