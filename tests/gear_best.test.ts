import { describe, expect, it } from 'vitest';
import { GEAR_MAIN, isUniqueKey } from '../src/data/gear';
import { GEAR_SLOTS } from '../src/data/pilots';
import type { GearSlot } from '../src/data/pilots';
import { bestGearPlan, equipBest, equipGear, equippedBy, newSave, slotEquip } from '../src/meta/collection';
import { gearScore, gearSlot } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import type { PilotId } from '../src/data/pilots';

/** 装備の「最強」ボタン（DECISIONS 430） */
describe('最強の装備', () => {
  const item = (uid: string, id: PilotId, lv: number, plus = 0): GearItem => ({ uid, id, lv, q: 0.5, opts: [], plus });
  const setup = () => {
    const s = newSave();
    s.gear.push(
      item('w1', 'w_sword', 1),
      item('w2', 'w_dagger', 3),
      item('w3', 'w_axe', 5, 5), // 仲間1が付ける：選ばれない
      item('u1', 'l_scythe', 5, 3), // 伝説の武器
      item('u2', 'l_holy', 5, 3), // 伝説の防具（伝説は1つまで）
      item('a1', 'a_leather', 1),
      item('a2', 'a_plate', 2),
      item('c1', 'mina', 5, 4),
    );
    equipGear(s, 1, 'weapon', 'w3');
    return s;
  };

  it('ほかの枠が付けている物は使わず、伝説は1つまでで、点数の合計が一番高い組み合わせを選ぶ', () => {
    const s = setup();
    const plan = bestGearPlan(s, 0);
    const picked = GEAR_SLOTS.map((p) => s.gear.find((g) => g.uid === plan[p]) ?? null);
    expect(picked.some((g) => g?.uid === 'w3')).toBe(false);
    expect(picked.filter((g) => g && isUniqueKey(GEAR_MAIN[g.id].key)).length).toBeLessThanOrEqual(1);
    // 全部の組み合わせを試した一番と同じ
    const free = s.gear.filter((g) => equippedBy(s, g.uid) < 0 || equippedBy(s, g.uid) === 0);
    const byPart = (p: GearSlot) => [null, ...free.filter((g) => gearSlot(g) === p)];
    let bestSum = -1;
    for (const w of byPart('weapon'))
      for (const a of byPart('armor'))
        for (const c of byPart('accessory')) {
          const set = [w, a, c].filter((g): g is GearItem => !!g);
          if (set.filter((g) => isUniqueKey(GEAR_MAIN[g.id].key)).length > 1) continue;
          bestSum = Math.max(bestSum, set.reduce((t, g) => t + gearScore(g), 0));
        }
    const sum = picked.reduce((t, g) => t + (g ? gearScore(g) : 0), 0);
    expect(sum).toBeCloseTo(bestSum);
  });

  it('付けると枠に反映され、もう一度押しても何も変わらない', () => {
    const s = setup();
    const plan = bestGearPlan(s, 0);
    expect(equipBest(s, 0)).toBeGreaterThan(0);
    for (const p of GEAR_SLOTS) expect(slotEquip(s.team[0], p)).toBe(plan[p]);
    expect(slotEquip(s.team[1], 'weapon')).toBe('w3');
    expect(equipBest(s, 0)).toBe(0);
  });
});
