import { describe, expect, it } from 'vitest';
import { GEM_PRODUCTS } from '../src/data/shop';
import { LEGAL, legalPlaceholders } from '../src/data/legal';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { pull } from '../src/meta/gacha';
import { buyPack, grantGemProduct, paidGems, shopOf } from '../src/meta/shop';
import { Rng } from '../src/core/rng';

const D1 = '2026-12-04';
const D2 = '2026-12-05';

describe('有償ダイヤと購入の受け取り（DECISIONS 299）', () => {
  it('値段の分は有償、はじめての2倍とおまけは無償', () => {
    const s = newSave();
    const p = GEM_PRODUCTS[1];
    grantGemProduct(s, D1, p.id, 'tx1');
    expect(paidGems(s)).toBe(p.gems);
    grantGemProduct(s, D1, p.id, 'tx2');
    expect(paidGems(s)).toBe(p.gems * 2);
  });

  it('同じ取引は二度受け取らない（起動時の受け取り直しと重なっても）', () => {
    const s = newSave();
    const g0 = s.gems;
    const n = grantGemProduct(s, D1, GEM_PRODUCTS[0].id, 'same');
    expect(n).toBeGreaterThan(0);
    expect(grantGemProduct(s, D2, GEM_PRODUCTS[0].id, 'same')).toBe(0);
    expect(s.gems).toBe(g0 + n);
  });

  it('使うのは無償から。足りない分だけ有償が減る', () => {
    const s = newSave();
    s.gems = 0;
    grantGemProduct(s, D1, GEM_PRODUCTS[0].id, 'a'); // 1000×2 = 2000（有償 1000・無償 1000。DECISIONS 419）
    expect(s.gems).toBe(2000);
    expect(pull(s, 'tank', 1, new Rng(1))).not.toBeNull(); // 単発（無償の分で足りる）
    expect(paidGems(s)).toBe(Math.min(1000, s.gems));
    s.gems = 100; // 無償を使い切って有償にくい込む
    pull(s, 'tank', 1, new Rng(2));
    expect(paidGems(s)).toBeLessThanOrEqual(s.gems);
  });

  it('日をまたいでも、保存を読み直しても有償の残りと取引の記録は残る', () => {
    const s = newSave();
    grantGemProduct(s, D1, GEM_PRODUCTS[2].id, 'keep');
    shopOf(s, D2);
    const r = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(paidGems(r)).toBe(GEM_PRODUCTS[2].gems);
    expect(grantGemProduct(r, D2, GEM_PRODUCTS[2].id, 'keep')).toBe(0);
  });

  it('強化パックで使っても有償は持っているダイヤを超えない', () => {
    const s = newSave();
    s.gems = 0;
    grantGemProduct(s, D1, GEM_PRODUCTS[0].id, 'b');
    s.gems = 150;
    buyPack(s, D1, 'pack_books');
    expect(paidGems(s)).toBeLessThanOrEqual(s.gems);
  });
});

describe('法律の表示（DECISIONS 299）', () => {
  it('4つの文書があり、どれも中身がある', () => {
    for (const id of ['tokushoho', 'shikin', 'privacy', 'terms'] as const) {
      expect(LEGAL[id].title.length).toBeGreaterThan(0);
      expect(LEGAL[id].sections.length).toBeGreaterThan(3);
    }
  });
  it('運営者の情報で未記入の所を一覧にできる（公開前のチェック。npm run release:check）', () => {
    expect(Array.isArray(legalPlaceholders())).toBe(true);
  });
});
