import { describe, expect, it } from 'vitest';
import { AD_GEMS, DAILY, FIRST_BUY_MULT, GEM_PRODUCTS, PACKS } from '../src/data/shop';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { buyDaily, buyPack, claimAdGems, dailyLineup, grantGemProduct, packLeft, sanitizeShop, shopOf, todayKey, upgradeDaily } from '../src/meta/shop';

const D1 = '2026-12-04';
const D2 = '2026-12-05';

describe('ショップ（DECISIONS 182）', () => {
  it('日付は手元の日付で YYYY-MM-DD', () => {
    expect(todayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('広告のダイヤは1日の回数まで。日が変わると戻る', () => {
    const s = newSave();
    const g0 = s.gems;
    for (let i = 0; i < AD_GEMS.perDay; i++) expect(claimAdGems(s, D1)).toBe(AD_GEMS.amount);
    expect(claimAdGems(s, D1)).toBe(0);
    expect(s.gems).toBe(g0 + AD_GEMS.amount * AD_GEMS.perDay);
    expect(claimAdGems(s, D2)).toBe(AD_GEMS.amount);
  });

  it('ダイヤの購入：はじめての商品は2倍、2回目からはふつう。記録は日をまたいでも残る', () => {
    const s = newSave();
    const p = GEM_PRODUCTS[1];
    expect(grantGemProduct(s, D1, p.id)).toBe(p.gems * FIRST_BUY_MULT + p.bonus);
    expect(grantGemProduct(s, D2, p.id)).toBe(p.gems + p.bonus);
    expect(grantGemProduct(s, D2, 'nope')).toBe(0);
  });

  it('強化パック：ダイヤを払って中身を受け取る。1日の回数・ダイヤ不足では買えない', () => {
    const s = newSave();
    const p = PACKS.find((q) => q.id === 'pack_stone')!;
    s.gems = p.price * 10;
    const c0 = s.coins;
    for (let i = 0; i < p.perDay; i++) expect(buyPack(s, D1, p.id)).toBe(true);
    expect(buyPack(s, D1, p.id)).toBe(false);
    expect(packLeft(s, D1, p.id)).toBe(0);
    expect(s.materials.stone).toBe(p.items.stone! * p.perDay);
    expect(s.coins).toBe(c0 + p.items.coins! * p.perDay);
    expect(s.gems).toBe(p.price * (10 - p.perDay));
    s.gems = 0;
    expect(buyPack(s, D2, p.id)).toBe(false);
  });

  it('日替わり：日付で決まる6品。ランクを上げると品物はそのままで、数が増え安くなり装備が良くなる', () => {
    const a = dailyLineup(D1, 0);
    expect(a).toHaveLength(DAILY.slots);
    expect(dailyLineup(D1, 0)).toEqual(a);
    expect(dailyLineup(D2, 0)).not.toEqual(a);
    const b = dailyLineup(D1, 2);
    for (let i = 0; i < a.length; i++) {
      expect(b[i].kind).toBe(a[i].kind);
      if (a[i].kind === 'mat' && b[i].kind === 'mat') {
        expect((b[i] as { id: string }).id).toBe((a[i] as { id: string }).id);
        expect((b[i] as { n: number }).n).toBeGreaterThan((a[i] as { n: number }).n);
      }
    }
    // 最上位のランクでは R の装備は並ばない
    for (let d = 1; d <= 28; d++) for (const it of dailyLineup(`2026-02-${String(d).padStart(2, '0')}`, 2)) if (it.kind === 'gear') expect(it.rarity).not.toBe('R');
  });

  it('日替わり：広告でランクは最大まで。買うと1回だけ・装備は手に入る', () => {
    const s = newSave();
    s.coins = 100000;
    s.gems = 10000;
    expect(upgradeDaily(s, D1)).toBe(true);
    expect(upgradeDaily(s, D1)).toBe(true);
    expect(upgradeDaily(s, D1)).toBe(false);
    expect(shopOf(s, D1).grade).toBe(DAILY.maxGrade);
    const n0 = s.gear.length;
    const r = buyDaily(s, D1, 0);
    expect(r.ok).toBe(true);
    expect(r.gear).toBeTruthy();
    expect(s.gear.length).toBe(n0 + 1);
    expect(buyDaily(s, D1, 0).ok).toBe(false);
    const sp = dailyLineup(D1, DAILY.maxGrade)[5];
    const g0 = s.gems;
    expect(buyDaily(s, D1, 5).ok).toBe(true);
    expect(s.gems).toBe(g0 - sp.price);
    // 次の日はランクも買った記録も戻る
    expect(shopOf(s, D2).grade).toBe(0);
    expect(shopOf(s, D2).bought).toEqual([]);
  });

  it('お金が足りなければ買えず、何も減らない', () => {
    const s = newSave();
    s.coins = 0;
    s.gems = 0;
    expect(buyDaily(s, D1, 0).ok).toBe(false);
    expect(s.gear.length).toBe(newSave().gear.length);
  });

  it('読み戻し：壊れた値を捨てる', () => {
    expect(sanitizeShop(null)).toBeUndefined();
    const sh = sanitizeShop({ day: 'x', adGems: 99, grade: -3, bought: [1, 1, 9, 'a'], packs: { pack_books: 99, zzz: 1 }, firstBuy: ['gems_120', 'bad'] })!;
    expect(sh.day).toBe('');
    expect(sh.adGems).toBe(AD_GEMS.perDay);
    expect(sh.grade).toBe(0);
    expect(sh.bought).toEqual([1]);
    expect(sh.packs.pack_books).toBe(3);
    expect(sh.firstBuy).toEqual(['gems_120']);
    const raw = { ...newSave(), shop: { day: D1, adGems: 2, grade: 1, bought: [0], packs: {}, firstBuy: [] } };
    expect(sanitizeSave(JSON.parse(JSON.stringify(raw))).shop?.adGems).toBe(2);
  });
});
