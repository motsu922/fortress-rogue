import { describe, it, expect } from 'vitest';
import { newSave } from '../src/meta/collection';
import { shopOf } from '../src/meta/shop';
import { STORY_STAGES } from '../src/data/story';
import { encodeBackup, decodeBackup, prepareTransfer, verifyStamp, SaveError } from '../src/meta/cloudSave';
describe('Apple連携の引き継ぎ（642）', () => {
  it('進行と課金の記録を移すが生年月、世代番号、他人のIDは送らない', () => {
    const game = newSave();
    game.story = { stars: { [STORY_STAGES[0].id]: 3 } };
    game.coins = 7654;
    game.gems = 1234;
    game.mailReceipts = ['letter'];
    game.pvp = { optOut: true, counted: [{ u: 'other-player', d: 2 }] };
    Object.assign(shopOf(game, '2026-12-22'), {
      paid: 123,
      birth: '1991-11',
      tx: ['tx-1'],
      spendMonth: '2026-12',
      spent: 480,
    });
    const payload = encodeBackup(Object.assign(game, { revision: 12, cloud: { uid: 'private-uid', stamp: 'stamp' } }));
    expect(payload).not.toMatch(/1991-11|other-player|private-uid|revision/);
    const saved = decodeBackup(payload);
    expect(saved).toMatchObject({
      coins: 7654,
      gems: 1234,
      story: game.story,
      mailReceipts: ['letter'],
      shop: { paid: 123, tx: ['tx-1'], spent: 480 },
    });
    expect(saved.units.map((u) => u.uid)).toEqual(game.units.map((u) => u.uid));
    expect(saved.gear.map((g) => g.uid)).toEqual(game.gear.map((g) => g.uid));
    expect(prepareTransfer(newSave(), saved).gems).toBe(1234);
  });
  it('端末だけにある決済を上書きしない', () => {
    const local = newSave();
    const shop = shopOf(local, '2026-12-22');
    shop.tx = ['new-purchase'];
    expect(() => prepareTransfer(local, newSave())).toThrow(SaveError);
    expect(local.shop?.tx).toEqual(['new-purchase']);
  });
  it('新規保存、通常更新、他端末での更新と削除を区別する', () => {
    expect(() => verifyStamp(null, null)).not.toThrow();
    expect(() => verifyStamp('a', 'a')).not.toThrow();
    expect(() => verifyStamp('b', 'a')).toThrow(SaveError);
    expect(() => verifyStamp(null, 'a')).toThrow(SaveError);
    expect(() => verifyStamp('a', null)).toThrow(SaveError);
  });
  it('壊れたデータや未対応の形式を初期状態として読み込まない', () => {
    for (const s of [
      '{',
      '{}',
      JSON.stringify({ ...newSave(), version: 2 }),
      JSON.stringify({ ...newSave(), units: [] }),
      JSON.stringify({ ...newSave(), gems: -1 }),
    ])
      expect(() => decodeBackup(s)).toThrow(SaveError);
  });
  it('容量を超えた保存を拒否する', () => {
    expect(() => encodeBackup({ ...newSave(), mailReceipts: ['あ'.repeat(300000)] })).toThrow(SaveError);
  });
});
