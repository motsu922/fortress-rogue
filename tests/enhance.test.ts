import { mainStep, optStep } from '../src/meta/gear';
import { describe, expect, it } from 'vitest';
import { MATERIAL_DROP, MATERIALS } from '../src/data/materials';
import { addMaterials, materialCount, newSave, sanitizeSave, sellGear } from '../src/meta/collection';
import { battleMaterials, booksToCap, canEnhanceGear, enhanceGear, planBooks, useBooks } from '../src/meta/enhance';
import { enhanceCost, enhanceSpent, gearMods, mainValue, sanitizeGear } from '../src/meta/gear';
import { maxLevel, unitLevel, xpForLevel } from '../src/meta/progression';

describe('強化の素材', () => {
  it('戦闘の素材は種で決まり、勝ちの方が多く、ボス・強敵で増える', () => {
    const a = battleMaterials(123, { win: true, difficulty: 'normal', kills: 3 });
    expect(battleMaterials(123, { win: true, difficulty: 'normal', kills: 3 })).toEqual(a);
    const total = (b: Record<string, number | undefined>) => Object.values(b).reduce((x: number, v) => x + (v ?? 0), 0);
    expect(total(a)).toBeGreaterThan(total(battleMaterials(123, { win: false, difficulty: 'normal', kills: 3 })));
    const boss = battleMaterials(123, { win: true, difficulty: 'normal', kills: 3, boss: true });
    expect(boss.book_l).toBeGreaterThanOrEqual(MATERIAL_DROP.boss.book_l!);
    const elite = battleMaterials(123, { win: true, difficulty: 'normal', kills: 3, elite: true });
    expect((elite.gem ?? 0)).toBeGreaterThanOrEqual(MATERIAL_DROP.elite.gem!);
  });
  it('セーブに素材が残り、壊れた値は捨てる', () => {
    const s = newSave();
    addMaterials(s, { stone: 5, book_s: 2 });
    addMaterials(s, { stone: -7 });
    expect(materialCount(s, 'stone')).toBe(0);
    const back = sanitizeSave({ ...JSON.parse(JSON.stringify(s)), materials: { book_s: 2, junk: 4, gem: -1, book_m: 'x' } });
    expect(back.materials).toEqual({ book_s: 2 });
  });
});

describe('英雄の強化（書）', () => {
  it('おまかせの予告で消費せず、小さい書から上限に届く冊数だけ使う', () => {
    const s = newSave();
    const u = s.units[0];
    const cap = xpForLevel(maxLevel(u));
    u.xp = cap - 400;
    s.materials = { book_s: 1, book_l: 4 };
    const plan = planBooks(s, u);
    expect(plan).toEqual({ items: [{ book: 'book_s', count: 1 }, { book: 'book_l', count: 1 }], total: 2, xp: 400 });
    expect(s.materials).toEqual({ book_s: 1, book_l: 4 });
    expect(u.xp).toBe(cap - 400);
    for (const { book, count } of plan.items) useBooks(s, u, book, count);
    expect(u.xp).toBe(cap);
    expect(materialCount(s, 'book_l')).toBe(3);
    expect(planBooks(s, u)).toEqual({ items: [], total: 0, xp: 0 });
  });
  it('書で経験値が入り、最大レベルで止まって余りの書は使わない', () => {
    const s = newSave();
    const u = s.units[0];
    addMaterials(s, { book_l: 50, book_s: 3 });
    const r = useBooks(s, u, 'book_s', 1);
    expect(r.used).toBe(1);
    expect(u.xp).toBe(MATERIALS.book_s.xp);
    const need = booksToCap(u, 'book_l');
    const r2 = useBooks(s, u, 'book_l', 999);
    expect(r2.used).toBe(need);
    expect(unitLevel(u)).toBe(maxLevel(u));
    expect(u.xp).toBe(xpForLevel(maxLevel(u)));
    expect(materialCount(s, 'book_l')).toBe(50 - need);
    expect(useBooks(s, u, 'book_s', 1).used).toBe(0);
  });
});

describe('装備品の強化', () => {
  it('強化値で主効果・追加効果が伸び、素材と金貨を使う', () => {
    const s = newSave();
    const g = s.gear[0];
    g.opts = [{ k: 'hp', q: 0.5 }];
    const base = mainValue(g);
    const baseMods = gearMods(g);
    expect(canEnhanceGear(s, g.uid)).toBe(false);
    addMaterials(s, { stone: 100, gem: 100 });
    s.coins = 100000;
    for (let i = 1; i <= 10; i++) expect(enhanceGear(s, g.uid)).toBe(i);
    expect(enhanceGear(s, g.uid)).toBeNull();
    expect(enhanceCost(g)).toBeNull();
    // +1 ごとに決まった量を足す（絶対値。DECISIONS 331）
    expect(mainValue(g)).toBeCloseTo(base + mainStep(g.id) * 10, 6);
    expect(gearMods(g).hpMult! - 1).toBeCloseTo(baseMods.hpMult! - 1 + optStep('hp') * 10, 6);
    const spent = enhanceSpent(10);
    expect(materialCount(s, 'stone')).toBe(100 - spent.stone);
    expect(materialCount(s, 'gem')).toBe(100 - spent.gem);
    expect(spent.gem).toBeGreaterThan(0);
  });
  it('+6からは輝石が要る', () => {
    const s = newSave();
    const g = s.gear[0];
    g.plus = 5;
    expect(enhanceCost(g)!.gem).toBe(1);
    addMaterials(s, { stone: 100 });
    s.coins = 10000;
    expect(canEnhanceGear(s, g.uid)).toBe(false);
    g.plus = 4;
    expect(enhanceCost(g)!.gem).toBe(0);
    expect(canEnhanceGear(s, g.uid)).toBe(true);
  });
  it('売ると強化石の半分が戻り、強化値は読み戻しで保たれる', () => {
    const s = newSave();
    s.gear.push({ uid: 'gx', id: 'hal', lv: 1, q: 0.4, opts: [], plus: 8 });
    expect(sanitizeGear({ uid: 'gx', id: 'hal', lv: 1, q: 0.4, opts: [], plus: 99 })!.plus).toBe(10);
    expect(sanitizeGear({ uid: 'gx', id: 'hal', lv: 1, q: 0.4, opts: [] })!.plus).toBeUndefined();
    sellGear(s, 'gx');
    expect(materialCount(s, 'stone')).toBe(Math.floor(enhanceSpent(8).stone / 2));
  });
});
