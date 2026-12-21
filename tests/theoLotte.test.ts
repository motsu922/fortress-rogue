import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

// テオ（弾の改造）・ロッテ（決闘）。DECISIONS 396
function setup(mine: TankId[], theirs: TankId[]): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Priv = { startTurn: (f: boolean) => void; activeId: number; startDuel: (o: unknown, f: unknown, d: unknown) => void };
function begin(b: Battle, id: number, xs: [number, number][]) {
  for (const [i, x] of xs) { b.tanks[i].x = x; b.tanks[i].y = b.terrain.firstSolidBelow(x, 0); }
  for (const o of b.tanks) o.nextTime = o.id === id ? -1000 : 10_000;
  (b as unknown as Priv).activeId = -1;
  (b as unknown as Priv).startTurn(false);
}

describe('テオ：弾の改造', () => {
  it('召喚に戻っていて、改造薬を2つ持つ', () => {
    expect(HERO_LIST.some((d) => d.id === 'vulcan_titan')).toBe(true);
    expect(TANKS.vulcan_titan.weapons).toEqual(['normal', 'mod_scatter', 'mod_homing']);
    expect(TANKS.vulcan_titan.markOnHit).toBeUndefined();
  });
  it('改造薬を浴びた仲間（自分以外）に、次の一発の改造が付く', () => {
    const b = new Battle(setup(['vulcan_titan', 'storm'], ['orc_warrior']));
    begin(b, 0, [[0, 270], [1, 300], [2, 1200]]);
    readySkill(b.tanks[0], 'mod_scatter');
    expect(b.apply({ type: 'weapon', weaponId: 'mod_scatter' })).toBe(true);
    b.apply({ type: 'face', facing: 1 });
    b.apply({ type: 'aim', angle: 85 });
    b.apply({ type: 'power', power: 35 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    for (let i = 0; i < 3000 && b.phase === 'flight'; i++) b.step();
    expect(b.tanks[1].ammoMod?.parts[0].kind).toBe('scatter');
    expect(b.tanks[0].ammoMod).toBeUndefined();
  });
  it('改造が付いた仲間の次の一発は分かれ、改造は使い切る', () => {
    const b = new Battle(setup(['vulcan_titan', 'storm'], ['orc_warrior']));
    begin(b, 1, [[0, 300], [1, 400], [2, 1200]]);
    b.tanks[1].ammoMod = { parts: [{ kind: 'scatter', value: 3 }], sourceId: 0 };
    b.apply({ type: 'weapon', weaponId: 'normal' });
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 70 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.projectiles[0].scatterPending).toBe(3);
    expect(b.tanks[1].ammoMod).toBeUndefined();
  });
});

describe('ロッテ：決闘', () => {
  it('召喚に戻っていて、決闘の一弾を持つ', () => {
    expect(HERO_LIST.some((d) => d.id === 'phantom_mirage')).toBe(true);
    expect(TANKS.phantom_mirage.weapons).toContain('duel_shot');
    expect(WEAPONS.duel_shot.warhead.duel).toBeTruthy();
  });
  it('相手へ ×2、相手からそれ以外へは ×0.35、ロッテから他・相手からロッテへは等倍', () => {
    const b = new Battle(setup(['phantom_mirage', 'storm'], ['orc_warrior', 'storm']));
    const [lotte, ally, foe, other] = b.tanks;
    const base = { foe: b.incomingMult(lotte, foe), other: b.incomingMult(lotte, other), foeAlly: b.incomingMult(foe, ally), foeLotte: b.incomingMult(foe, lotte) };
    (b as unknown as Priv).startDuel(lotte, foe, WEAPONS.duel_shot.warhead.duel);
    expect(b.incomingMult(lotte, foe)).toBeCloseTo(base.foe * 2);
    expect(b.incomingMult(lotte, other)).toBeCloseTo(base.other);
    expect(b.incomingMult(foe, ally)).toBeCloseTo(base.foeAlly * 0.35);
    expect(b.incomingMult(foe, lotte)).toBeCloseTo(base.foeLotte);
    expect(b.incomingMult(other, ally)).toBeCloseTo(1);
  });
  it('決闘はロッテの手番3回で終わり、どちらかが倒れても終わる', () => {
    const b = new Battle(setup(['phantom_mirage'], ['orc_warrior', 'storm']));
    const [lotte, foe] = b.tanks;
    (b as unknown as Priv).startDuel(lotte, foe, WEAPONS.duel_shot.warhead.duel);
    for (let k = 0; k < 2; k++) { begin(b, 0, []); expect(lotte.duel).toBeTruthy(); }
    begin(b, 0, []);
    expect(lotte.duel).toBeUndefined();
    expect(foe.duel).toBeUndefined();
    (b as unknown as Priv).startDuel(lotte, foe, WEAPONS.duel_shot.warhead.duel);
    foe.hp = 1;
    (b as unknown as { destroy: (t: unknown, c: string) => void }).destroy(foe, 'hp');
    expect(lotte.duel).toBeUndefined();
  });
});
