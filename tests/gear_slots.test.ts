import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { effectiveTankDef } from '../src/combat/loadout';
import { GEAR_SLOTS, PILOTS, gearKindsOf } from '../src/data/pilots';
import { equipGear, equippedBy, newSave, sanitizeSave, sellGear, slotEquip, slotGearMods } from '../src/meta/collection';
import { rollDrop } from '../src/meta/drops';
import { gearMods, gearSlot, mergeMods, rollGear } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import { TANKS } from '../src/data/tanks';

/** 武器・防具・装飾品の3部位（DECISIONS 306） */
describe('gear slots', () => {
  it('every gear kind has a slot, and each slot has several kinds', () => {
    for (const p of Object.values(PILOTS)) expect(GEAR_SLOTS).toContain(p.slot);
    for (const s of GEAR_SLOTS) expect(gearKindsOf(s).length).toBeGreaterThanOrEqual(4);
  });

  it('weapons always roll attack as the first base stat, armor always rolls defense', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 30; i++) {
      for (const r of ['R', 'SR', 'SSR'] as const) {
        expect(rollGear('w_sword', rng, `w${i}${r}`, r).stats![0].k).toBe('atk');
        expect(rollGear('a_plate', rng, `a${i}${r}`, r).stats![0].k).toBe('def');
        const st = rollGear('hal', rng, `h${i}${r}`, r).stats!;
        expect(new Set(st.map((x) => x.k)).size).toBe(st.length);
      }
    }
  });

  it('defense and speed main effects reach the battle stats', () => {
    const plate: GearItem = { uid: 'p', id: 'a_plate', q: 1, subs: [], stats: [] };
    const dagger: GearItem = { uid: 'd', id: 'w_dagger', q: 1, subs: [], stats: [] };
    expect(gearMods(plate).armorMult).toBeCloseTo(1 - 0.11);
    expect(gearMods(dagger).delayMult).toBeCloseTo(1 / 1.11);
    const d = effectiveTankDef('storm', undefined, 0, 0, gearMods(dagger));
    expect(d.delayMult).toBeLessThan(TANKS.storm.delayMult);
  });

  it('mergeMods multiplies ratios and adds bonuses', () => {
    const m = mergeMods([{ hpMult: 1.1, weakPointBonus: 0.2 }, { hpMult: 1.2, weakPointBonus: 0.3 }, { windScale: 0.5 }, { windScale: 0.5 }])!;
    expect(m.hpMult).toBeCloseTo(1.32);
    expect(m.weakPointBonus).toBeCloseTo(0.5);
    expect(m.windScale).toBeCloseTo(0.3); // 下限
    expect(mergeMods([])).toBeUndefined();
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
    const acc = s.team[0].gear ? gearMods(s.gear.find((g) => g.uid === s.team[0].gear)!) : {};
    expect(m.hpMult).toBeCloseTo((gearMods(a).hpMult ?? 1) * (gearMods(w).hpMult ?? 1) * (acc.hpMult ?? 1));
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
      { uid: 'g1', id: 'hal', q: 0.5, subs: [] },
      { uid: 'g2', id: 'w_bow', q: 0.5, subs: [] },
      { uid: 'g3', id: 'a_robe', q: 0.5, subs: [] },
    ];
    const s = sanitizeSave({
      version: 1, coins: 0, gems: 0, units, gear, materials: {},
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
