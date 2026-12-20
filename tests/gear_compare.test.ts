import { describe, expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { equipBest, equipGear, newSave, slotGearMods } from '../src/meta/collection';
import { baseBonus, gearScore } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import type { PilotId } from '../src/data/pilots';
import { GEAR_MAIN } from '../src/data/gear';
import { betterFreeGear, bestWouldChange, compareRows, gearEffects, previewSlot, rowTrend, strengthFrac, trendArrows } from '../src/meta/gearCompare';

/** 装備の画面の「比べる」計算（DECISIONS 478） */
describe('装備の比較', () => {
  const item = (uid: string, id: PilotId, lv: number, plus = 0, opts: GearItem['opts'] = []): GearItem => ({ uid, id, lv, q: 0.5, opts, plus });

  it('おまかせで本人の職業に効かないオプションを点数に含めない', () => {
    const s = newSave();
    const regular = { ...item('g1', 'hal', 1), q: 0.84 };
    const knight = { ...item('g2', 'hal', 1, 0, [{ k: 'c_guard', q: 0.8 }]), q: 0.62 };
    s.gear = [regular, knight];
    expect(gearScore(regular, 'storm')).toBeGreaterThan(gearScore(knight, 'storm'));
    expect(gearScore(regular, 'guardian')).toBeLessThan(gearScore(knight, 'guardian'));
    equipGear(s, 0, 'accessory', regular.uid);
    expect(bestWouldChange(s, 0)).toBe(false);
    expect(equipBest(s, 0)).toBe(0);
  });

  it('効果は基礎・主効果・オプションを種類ごとにまとめる', () => {
    const g = item('w1', 'w_sword', 3, 2, [{ k: 'boss', q: 0.5 }]);
    const m = gearEffects(g);
    expect(m.has(GEAR_MAIN.w_sword.key)).toBe(true);
    expect(m.has('boss')).toBe(true);
    const b = baseBonus(g);
    if (b) expect(m.has(b.k)).toBe(true);
    expect(gearEffects(undefined).size).toBe(0);
  });

  it('今と選んだ物を同じ効果どうし並べ、今にしか無い効果は選んだ側を 0 にする', () => {
    const worn = item('w1', 'w_sword', 1, 0, [{ k: 'boss', q: 0.5 }]);
    const sel = item('w2', 'w_sword', 5, 3);
    const rows = compareRows(worn, sel, 'storm');
    const main = rows.find((r) => r.k === GEAR_MAIN.w_sword.key)!;
    expect(main.next).toBeGreaterThan(main.now);
    expect(rowTrend(main)).toBe(1);
    const boss = rows.find((r) => r.k === 'boss')!;
    expect(boss.next).toBe(0);
    expect(rowTrend(boss)).toBe(-1);
    // 選んだ物の効果が先に並ぶ
    expect(rows[rows.length - 1].k).toBe('boss');
  });

  it('同じ物を選んでいる時は、今にしか無い行を足さない', () => {
    const g = item('w1', 'w_sword', 1, 0, [{ k: 'boss', q: 0.5 }]);
    const rows = compareRows(g, g, 'storm');
    expect(rows.every((r) => r.now === r.next)).toBe(true);
    expect(rows.map((r) => rowTrend(r))).toEqual(rows.map(() => 0));
  });

  it('強さのゲージは部位で一番強い物が満タン、矢印ははっきり違えば2本', () => {
    const weak = item('w1', 'w_sword', 1);
    const mid = item('w2', 'w_sword', 2);
    const strong = item('w3', 'w_sword', 5, 5);
    const all = [weak, mid, strong, item('a1', 'a_plate', 5, 9)];
    expect(strengthFrac(strong, all)).toBe(1);
    expect(strengthFrac(weak, all)).toBeLessThan(strengthFrac(mid, all));
    expect(trendArrows(strong, weak)).toBe(2);
    expect(trendArrows(weak, strong)).toBe(-2);
    expect(trendArrows(weak, weak)).toBe(0);
    expect(trendArrows(weak, undefined)).toBe(0);
    expect(Math.sign(trendArrows(mid, weak))).toBe(Math.sign(gearScore(mid) - gearScore(weak)));
  });

  it('付けたとしたときの枠は保存データを変えず、能力が上がる', () => {
    const s = newSave();
    s.gear.push(item('w1', 'w_sword', 5, 5));
    const slot = s.team[0];
    const p = previewSlot(s, slot, 'weapon', 'w1');
    expect(p.weapon).toBe('w1');
    expect(s.team[0].weapon ?? null).toBe(null);
    const before = effectiveTankDef(slot.tank, undefined, 0, 0, slotGearMods(s, slot));
    const after = effectiveTankDef(slot.tank, undefined, 0, 0, slotGearMods(s, p));
    expect(after.firepower + after.maxHp).toBeGreaterThan(before.firepower + before.maxHp);
    // 装飾品は種類（pilot）も一緒に
    s.gear.push(item('c1', 'mina', 1));
    expect(previewSlot(s, slot, 'accessory', 'c1').pilot).toBe('mina');
  });

  it('余っている強い装備の合図と、「最強」で替わる物があるか', () => {
    const s = newSave();
    s.gear.push(item('w1', 'w_sword', 1), item('w2', 'w_sword', 5, 5));
    equipGear(s, 0, 'weapon', 'w2');
    expect(betterFreeGear(s, 0, 'weapon')).toBe(false);
    expect(betterFreeGear(s, 0, 'armor')).toBe(false);
    equipGear(s, 0, 'weapon', 'w1');
    expect(betterFreeGear(s, 0, 'weapon')).toBe(true);
    expect(bestWouldChange(s, 0)).toBe(true);
    equipBest(s, 0);
    expect(bestWouldChange(s, 0)).toBe(false);
    expect(betterFreeGear(s, 0, 'weapon')).toBe(false);
  });
});
