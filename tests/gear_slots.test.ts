import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { effectiveTankDef } from '../src/combat/loadout';
import { GEAR_SLOTS, PILOTS, gearKindsOf } from '../src/data/pilots';
import { equipGear, equippedBy, newSave, sanitizeSave, sellGear, slotEquip, slotGearMods } from '../src/meta/collection';
import { rollDrop } from '../src/meta/drops';
import { gearBonuses, gearMods, gearSlot, rollGear } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import { TANKS } from '../src/data/tanks';

/** 武器・防具・装飾品の3部位（DECISIONS 306） */
describe('gear slots', () => {
  it('every gear kind has a slot, and each slot has several kinds', () => {
    for (const p of Object.values(PILOTS)) expect(GEAR_SLOTS).toContain(p.slot);
    for (const s of GEAR_SLOTS) expect(gearKindsOf(s).length).toBeGreaterThanOrEqual(4);
  });

  it('defense and speed main effects reach the battle stats', () => {
    const plate: GearItem = { uid: 'p', id: 'a_plate', lv: 1, q: 1, opts: [] };
    const dagger: GearItem = { uid: 'd', id: 'w_dagger', lv: 1, q: 1, opts: [] };
    // 防具は基礎性能の防御力 ＋ 主効果の防御力（足し算）。数値で足す：0.12 → +60（DECISIONS 386）
    expect(gearMods(plate).defenseAdd).toBe(60);
    const pd = effectiveTankDef('storm', undefined, 0, 0, gearMods(plate));
    expect(pd.defense).toBe(TANKS.storm.defense! + 60);
    expect(pd.armor).toBeCloseTo(500 / (500 + TANKS.storm.defense! + 60));
    // 武器は基礎性能の攻撃力 3%
    expect(gearMods(dagger).firepowerMult).toBeCloseTo(1.03);
    expect(gearMods(dagger).delayMult).toBeCloseTo(1 / 1.09);
    const d = effectiveTankDef('storm', undefined, 0, 0, gearMods(dagger));
    expect(d.delayMult).toBeLessThan(TANKS.storm.delayMult);
  });

  it('equips one item per slot, moves items between heroes and blocks selling while worn', () => {
    const s = newSave();
    const w = rollGear('w_sword', new Rng(1), 'gw', 'SR');
    const a = rollGear('a_dragon', new Rng(2), 'ga', 'SR');
    s.gear.push(w, a);
    // 部位の違う所には付かない
    equipGear(s, 0, 'armor', 'gw');
    expect(s.team[0].armor ?? null).toBeNull();
    equipGear(s, 0, 'weapon', 'gw');
    equipGear(s, 0, 'armor', 'ga');
    expect(slotEquip(s.team[0], 'weapon')).toBe('gw');
    expect(slotEquip(s.team[0], 'armor')).toBe('ga');
    expect(sellGear(s, 'gw')).toBe(0);
    // 3つの補正がまとまる
    const m = slotGearMods(s, s.team[0])!;
    const acc = s.team[0].gear ? gearBonuses(s.gear.find((g) => g.uid === s.team[0].gear)!) : {};
    // 同じ効果は部位をまたいで足し算（DECISIONS 308）
    expect(m.hpMult ?? 1).toBeCloseTo(1 + (gearBonuses(a).hp ?? 0) + (gearBonuses(w).hp ?? 0) + (acc.hp ?? 0));
    // 別の仲間へ付け替えると、前の仲間からはずれる
    equipGear(s, 1, 'weapon', 'gw');
    expect(equippedBy(s, 'gw')).toBe(1);
    expect(s.team[0].weapon).toBeNull();
    equipGear(s, 1, 'weapon', null);
    expect(equippedBy(s, 'gw')).toBe(-1);
    expect(sellGear(s, 'gw')).toBeGreaterThan(0);
  });

  it('save data keeps weapon/armor and drops uids in the wrong slot or used twice', () => {
    const units = [{ uid: 'u0', tank: 'storm', xp: 0, stars: 3, skills: {} }, { uid: 'u1', tank: 'guardian', xp: 0, stars: 3, skills: {} }];
    const gear = [
      { uid: 'g1', id: 'hal', lv: 1, q: 0.5, opts: [] },
      { uid: 'g2', id: 'w_bow', lv: 1, q: 0.5, opts: [] },
      { uid: 'g3', id: 'a_robe', lv: 1, q: 0.5, opts: [] },
    ];
    const s = sanitizeSave({
      version: 1, coins: 0, gems: 0, units, gear, materials: {}, gearRule: 2,
      team: [
        { tank: 'storm', unit: 'u0', gear: 'g2', weapon: 'g2', armor: 'g1' },
        { tank: 'guardian', unit: 'u1', gear: 'g1', weapon: 'g2', armor: 'g3' },
      ],
    });
    // 武器を装飾品の所には付けない・装飾品を防具の所には付けない
    expect(s.team[0].gear).toBeNull();
    expect(s.team[0].weapon).toBe('g2');
    expect(s.team[0].armor).toBeNull();
    expect(s.team[1].gear).toBe('g1');
    expect(s.team[1].weapon).toBeNull(); // もう使われている
    expect(s.team[1].armor).toBe('g3');
  });

  it('drops come from all three slots', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const d = rollDrop(1234, i, 'hard', true, 0, 0)!;
      seen.add(gearSlot(d));
    }
    expect([...seen].sort()).toEqual(['accessory', 'armor', 'weapon']);
  });
});
