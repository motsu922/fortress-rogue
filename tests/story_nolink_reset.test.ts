import { describe, expect, it } from 'vitest';
import { GACHA } from '../src/data/gacha';
import { TANKS } from '../src/data/tanks';
import { resetSave, save } from '../src/meta/store';
import { checkSpend, spendInfo } from '../src/meta/spendLimit';

describe('データをリセット（DECISIONS 435）', () => {
  it('進み具合とダイヤを消し、買い物の記録だけ残す', () => {
    save.gems = 99999;
    save.coins = 12345;
    save.battlesWon = 50;
    save.story = { cleared: { '1-1': 3 } } as unknown as typeof save.story;
    save.shop = { day: '2026-12-13', adGems: 2, adDouble: 1, grade: 1, bought: [0], packs: {}, firstBuy: ['gems_120'], paid: 500, tx: ['t1'], starter: true };
    resetSave();
    expect(save.gems).toBe(GACHA.startGems);
    expect(save.coins).toBe(GACHA.startCoins);
    expect(save.battlesWon).toBe(0);
    expect(save.story).toBeUndefined();
    expect(save.shop?.paid).toBe(0);
    expect(save.shop?.adGems).toBe(0);
    expect(save.shop?.tx).toEqual(['t1']);
    expect(save.shop?.firstBuy).toEqual(['gems_120']);
    expect(save.shop?.starter).toBe(true);
  });
  it('年齢と今月使った金額は残り、リセットしても月の課金上限は戻らない', () => {
    const day = '2026-12-20';
    save.shop = { day, adGems: 0, adDouble: 0, grade: 0, bought: [], packs: {}, firstBuy: [], paid: 0, tx: [], birth: '2014-05', spendMonth: '2026-12', spent: 4800 };
    const before = spendInfo(save, day);
    expect(before.cap).toBe(5000);
    expect(before.left).toBe(200);
    resetSave();
    expect(save.shop?.birth).toBe('2014-05');
    expect(save.shop?.spendMonth).toBe('2026-12');
    expect(save.shop?.spent).toBe(4800);
    expect(spendInfo(save, day)).toEqual(before);
    expect(checkSpend(save, day, 610)).toBe('over');
  });
  it('年齢を聞く前・課金の無い記録なら、無い項目は増やさない', () => {
    save.shop = { day: '2026-12-20', adGems: 0, adDouble: 0, grade: 0, bought: [], packs: {}, firstBuy: [], paid: 0, tx: [] };
    resetSave();
    expect(save.shop?.birth).toBeUndefined();
    expect(save.shop?.spendMonth).toBeUndefined();
    expect(save.shop?.spent).toBeUndefined();
  });
});

describe('ミャオの後衛狩り（DECISIONS 437）', () => {
  it('近接でない敵への跳び掛かりは1.8倍で、ほかのキャラには付かない', () => {
    expect(TANKS.cat_blades.rangedHunt).toBe(1.8);
    expect(Object.values(TANKS).filter((d) => d.rangedHunt).map((d) => d.id)).toEqual(['cat_blades']);
  });
});
