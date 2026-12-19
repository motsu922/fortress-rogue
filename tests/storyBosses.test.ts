import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { BOSS_KITS, STORY_BOSS_KITS, storyBossKit } from '../src/data/storyBosses';
import { STORY } from '../src/data/story';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

const units = (id: TankId, kit: boolean): UnitSetup[] => [
  { tankId: 'storm', team: 0, controller: 'ai', name: 'P' },
  { tankId: id, team: 1, controller: 'ai', name: 'E', ...(kit ? { bossKit: storyBossKit(id === 'dragon' ? '3-6' : '1-6', id) } : {}) },
];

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
  it('数値（HP・攻撃・防御）は変えず、わざだけ作り変える', () => {
    const a = new Battle({ seed: 1, stageId: 'lair', mode: 'vsAi', units: units('dragon', false) });
    const b = new Battle({ seed: 1, stageId: 'lair', mode: 'vsAi', units: units('dragon', true) });
    const da = a.defOf(a.tanks[1]);
    const db = b.defOf(b.tanks[1]);
    expect([db.maxHp, db.firepower, db.armor, db.weapons]).toEqual([da.maxHp, da.firepower, da.armor, da.weapons]);
    expect(a.weaponFor(a.tanks[1], 'meteor').warhead.zone).toBeUndefined();
    expect(b.weaponFor(b.tanks[1], 'meteor').warhead.zone?.kind).toBe('fire');
    expect(db.weaponNames?.meteor).toBe('竜星・焦土');
    // 元の定義は変わらない
    expect(TANKS.dragon.weaponNames?.meteor).toBe('竜星落とし');
  });
  it('号令は戦場の仲間ほぼ全員に届く', () => {
    const b = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: units('orc_chief', true) });
    expect(b.weaponFor(b.tanks[1], 'rally').warhead.buff?.radius).toBeGreaterThanOrEqual(200);
  });
  it('ザカールの初登場（3-4）は冥府の兵だけで、竜の群れは今のまま', () => {
    const mk = (stage: string) => new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: [{ tankId: 'storm', team: 0, controller: 'ai', name: 'P' }, { tankId: 'abyss_summoner', team: 1, controller: 'ai', name: 'E', bossKit: storyBossKit(stage, 'abyss_summoner') }] });
    const first = mk('3-4');
    const later = mk('8-6');
    expect(first.weaponFor(first.tanks[1], 'meteor').warhead.turret?.kind).toBe('shadow');
    expect(first.weaponFor(first.tanks[1], 'airstrike').airstrike?.bombs).toBe(5);
    expect(later.weaponFor(later.tanks[1], 'airstrike').airstrike?.bombs).toBe(7);
  });
});
