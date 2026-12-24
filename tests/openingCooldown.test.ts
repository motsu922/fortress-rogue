import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import { FIXED_DT } from '../src/data/balance';
import { AiController } from '../src/ui/aiController';

function setup(hero: TankId, atb = false): BattleSetup {
  return { seed: 41, stageId: 'meadow', mode: 'vsAi', atb, playerFirst: true, units: [
    { tankId: hero, team: 0, controller: 'human', name: 'A' },
    { tankId: 'storm', team: 1, controller: 'ai', name: 'B' },
  ] };
}

describe('開幕のクールタイム', () => {
  it('全英雄が進化後も各自のわざの待ち時間でスタートする', () => {
    for (const hero of HERO_LIST) {
      const initial = setup(hero.id, true);
      initial.units[0].stars = 12;
      const b = new Battle(initial), a = b.tanks[0];
      for (const id of b.defOf(a).weapons) {
        const turns = b.turnCooldown(b.weaponFor(a, id));
        expect(b.turnCdLeft(a, id), hero.id + '/' + id).toBe(turns);
        expect(b.usable(a, id)).toBe(turns === 0);
      }
    }
  });

  for (const atb of [false, true]) it((atb ? '行動ゲージ' : 'ターン') + '制で本人の手番のみ数え、リプレイでも一致する', () => {
    const initial = setup('storm', atb);
    const b = new Battle(initial);
    const turns = [0, 0];
    for (let i = 0; i < 10000 && Math.min(...turns) < 3; i++) {
      if (b.phase === 'aiming') {
        const a = b.active!, n = turns[a.id]++;
        expect(b.turnCdLeft(a, 'split')).toBe(Math.max(0, 2 - n));
        expect(b.apply({ type: 'weapon', weaponId: 'split' })).toBe(n >= 2);
        expect(b.apply({ type: 'weapon', weaponId: 'bouncer' })).toBe(n >= 1);
        expect(b.apply({ type: 'weapon', weaponId: 'normal' })).toBe(true);
        expect(b.apply({ type: 'endTurn' })).toBe(true);
      }
      b.step();
    }
    expect(Math.min(...turns)).toBe(3);
    const replay = Battle.replay(initial, b.commandLog, b.tick);
    expect(replay.tanks.map(t => t.turnCd)).toEqual(b.tanks.map(t => t.turnCd));
    expect(replay.stateHash()).toBe(b.stateHash());
  });

  it('全技が準備中でも移動と待機ができ、オートの手番も止まらない', () => {
    for (const id of ['flower_fairy', 'twilight_priest', 'iron_gunner'] as const) {
      const b = new Battle(setup(id)), a = b.tanks[0];
      expect(b.activeId).toBe(0);
      // 全員が初手を持つようになったので、待機の検査用に全技を使用直後の状態にする。
      a.turnCd = Object.fromEntries(b.defOf(a).weapons.map(w => [w, 1]));
      expect(b.apply({ type: 'fire' })).toBe(false);
      expect(b.apply({ type: 'move', dir: 1 })).toBe(true);
      expect(b.apply({ type: 'move', dir: 0 })).toBe(true);
      const ai = new AiController(b);
      ai.begin(0);
      for (let i = 0; i < 1200 && b.turn === 1; i++) {
        if (b.phase === 'aiming') ai.update(FIXED_DT);
        b.step();
      }
      expect(a.stats.shots).toBe(0);
      expect(b.turn).toBeGreaterThan(1);
    }
  });
});
