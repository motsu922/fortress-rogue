import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { STARTER_PACK, STORE_PRODUCT_IDS, storeItem } from '../src/data/shop';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { pull, pullWithTicket } from '../src/meta/gacha';
import { grantGemProduct, paidGems, starterAvailable } from '../src/meta/shop';

const D1 = '2026-12-13';
const D2 = '2026-12-14';

describe('スターターパック（DECISIONS 421）', () => {
  it('¥100・ストアの商品に入っている', () => {
    expect(storeItem('starter_pack')).toEqual({ name: 'スターターパック', yen: 100 });
    expect(STORE_PRODUCT_IDS).toContain('starter_pack');
  });

  it('買うとダイヤ3000（有償）・SSR確定召喚券1・素材と金貨。1回買うとショップから消える（日をまたいでも、読み直しても）', () => {
    const s = newSave();
    s.gems = 0;
    const coins = s.coins;
    expect(starterAvailable(s)).toBe(true);
    expect(grantGemProduct(s, D1, STARTER_PACK.id, 'tx1')).toBe(3000);
    expect(s.gems).toBe(3000);
    expect(paidGems(s)).toBe(3000);
    expect(s.ssrTickets).toBe(1);
    expect(s.coins).toBe(coins + 5000);
    expect(s.materials).toMatchObject({ book_l: 3, book_m: 6, stone: 20 });
    expect(starterAvailable(s)).toBe(false);
    expect(grantGemProduct(s, D1, STARTER_PACK.id, 'tx1')).toBe(0); // 同じ取引は二度受け取らない
    pull(s, 'tank', 1, new Rng(1)); // 日が変わっても消えない
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.ssrTickets).toBe(1);
    expect(starterAvailable(back)).toBe(false);
    expect(back.shop!.day).toBe(D1);
    grantGemProduct(back, D2, 'gems_120', 'tx2');
    expect(starterAvailable(back)).toBe(false);
  });

  it('SSR確定召喚券：SSRが1体必ず出る。ダイヤも天井の数も使わない', () => {
    const s = newSave();
    expect(pullWithTicket(s, new Rng(1))).toBeNull();
    for (let k = 0; k < 50; k++) {
      s.ssrTickets = 1;
      const gems = s.gems;
      const pity = s.pity.tank;
      const n = s.units.length;
      const r = pullWithTicket(s, new Rng(k))!;
      expect(r.rarity).toBe('SSR');
      expect(s.gems).toBe(gems);
      expect(s.pity.tank).toBe(pity);
      expect(s.units.length).toBe(n + (r.isNew ? 1 : 0));
      if (!r.isNew) expect(r.soulTotal).toBeGreaterThan(0);
      expect(s.ssrTickets).toBeUndefined();
    }
  });
});
