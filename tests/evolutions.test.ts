import { describe, expect, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import { Rng } from '../src/core/rng';
import { EVOLUTIONS, evolutionPlan, evolvedTiers, evolveWeapon, signatureOf } from '../src/data/evolutions';
import { TANK_LIST } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

const HEROES = TANK_LIST.filter((t) => !t.monster);
const strip = (w: object) => JSON.stringify({ ...w, name: '' });

describe('赤星のわざ進化（DECISIONS 170）', () => {
  it('英雄の全てのわざに「改」があり、固有スキルには「真」もある。進化でわざの中身が変わる', () => {
    for (const t of HEROES) {
      for (const w of t.weapons) {
        expect(EVOLUTIONS[w], `${t.id} ${w}`).toBeDefined();
        const kai = evolveWeapon(WEAPONS[w], 'kai');
        expect(strip(kai), `${w} 改`).not.toBe(strip(WEAPONS[w]));
        expect(kai.name).toContain('改');
      }
      const sig = signatureOf(t);
      expect(EVOLUTIONS[sig]?.shin, `${t.id} 真 ${sig}`).toBeDefined();
      const shin = evolveWeapon(WEAPONS[sig], 'shin');
      expect(strip(shin)).not.toBe(strip(evolveWeapon(WEAPONS[sig], 'kai')));
      expect(shin.name).toContain('真');
    }
  });

  it('赤★2 で1つ目、赤★4 で2つ目、赤★6 で固有スキルが真に', () => {
    const t = HEROES.find((h) => h.id === 'vulcan')!; // normal, thunder, meteor（固有）
    expect(evolutionPlan(t).map((p) => `${p.red}:${p.weapon}:${p.tier}`)).toEqual(['2:normal:kai', '4:thunder:kai', '6:meteor:shin']);
    expect(evolvedTiers(t, 7)).toEqual({});
    expect(evolvedTiers(t, 8)).toEqual({ normal: 'kai' });
    expect(evolvedTiers(t, 10)).toEqual({ normal: 'kai', thunder: 'kai' });
    expect(evolvedTiers(t, 12)).toEqual({ normal: 'kai', thunder: 'kai', meteor: 'shin' });
    // 騎士（固有スキルは突き飛ばし。DECISIONS 438 で誓いの盾が3つ目に）：赤★4 で誓いの盾が改、赤★6 で固有スキルが真
    const g = HEROES.find((h) => h.id === 'guardian')!;
    expect(evolvedTiers(g, 10)).toEqual({ leap: 'kai', oath_shield: 'kai' });
    expect(evolvedTiers(g, 12)).toEqual({ leap: 'kai', oath_shield: 'kai', knock_strike: 'shin' });
  });

  it('戦闘：赤★2 の魔法使いの通常攻撃は2発同時に飛ぶ', () => {
    const shots = (stars: number) => {
      const b = new Battle({ seed: 2, stageId: 'meadow', mode: 'vsAi', units: [
        { tankId: 'vulcan', team: 0, controller: 'human', name: 'A', stars },
        { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'B' },
      ] });
      while (b.phase !== 'aiming') b.step();
      b.activeId = 0;
      b.apply({ type: 'weapon', weaponId: 'normal' });
      b.apply({ type: 'aim', angle: 45 });
      b.apply({ type: 'fire' });
      return b.drainEvents().filter((e) => e.type === 'projectileSpawn').length;
    };
    // 魔法使いの通常攻撃は重弾（もともと2発。DECISIONS 239）。進化で1発増える
    expect(shots(8)).toBe(shots(6) + 1);
  });

  it('全英雄を赤★6 にして、全てのわざを撃っても・AIが戦っても壊れない', () => {
    for (const t of HEROES) {
      for (const w of t.weapons) {
        const b = new Battle({ seed: 5, stageId: 'meadow', mode: 'vsAi', units: [
          { tankId: t.id as TankId, team: 0, controller: 'human', name: 'A', stars: 12 },
          { tankId: 'medic', team: 0, controller: 'human', name: 'C', stars: 12 },
          { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'B' },
        ] });
        for (let i = 0; i < 4000 && b.phase !== 'aiming'; i++) b.step();
        b.activeId = 0;
        const me = b.tanks[0];
        if (t.fieldForm && w === t.weapons[2]) {
          b.zones.push({ kind: t.fieldForm.element, ownerId: 0, id: 300, team: 0,
            x: me.x, y: me.y - 8, radius: 42, turnsLeft: 3, amount: 0 });
        }
        readySkill(me, w);
        expect(b.apply({ type: 'weapon', weaponId: w })).toBe(true);
        b.apply({ type: 'aim', angle: 40 });
        b.apply({ type: 'power', power: 70 });
        b.apply({ type: 'fire' });
        for (let i = 0; i < 8000 && (b.phase as string) !== 'aiming' && (b.phase as string) !== 'over'; i++) b.step();
      }
      // AI 同士で少し戦う
      const bt = new Battle({ seed: 7, stageId: 'meadow', mode: 'vsAi', units: [
        { tankId: t.id as TankId, team: 0, controller: 'ai', difficulty: 'normal', name: 'A', stars: 12 },
        { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'B' },
      ] });
      const rng = new Rng(1);
      for (let k = 0; k < 6 && bt.phase !== 'over'; k++) {
        for (let i = 0; i < 8000 && bt.phase !== 'aiming' && (bt.phase as string) !== 'over'; i++) bt.step();
        if ((bt.phase as string) === 'over') break;
        const p = planAiAction(bt, bt.activeId, 'normal', rng, false);
        if (p.shot) {
          bt.apply({ type: 'weapon', weaponId: p.shot.weaponId });
          bt.apply({ type: 'face', facing: p.shot.facing });
          bt.apply({ type: 'aim', angle: p.shot.angle });
          bt.apply({ type: 'power', power: p.shot.power });
          bt.apply({ type: 'fire' });
        } else bt.apply({ type: 'endTurn' });
        bt.step();
      }
    }
  }, 300000);
});
