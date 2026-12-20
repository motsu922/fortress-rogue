import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveRevision, storageQueue } from '../src/platform/native';
import { setStorageHook } from '../src/platform/storageHook';
import { grantPurchase } from '../src/ui/purchases';
import { save } from '../src/meta/store';

afterEach(() => {
  vi.unstubAllGlobals();
  setStorageHook(null);
});

describe('セーブと購入の受け取り', () => {
  it('壊れたデータ、従来の保存、新しい保存を区別する', () => {
    expect(saveRevision(null)).toBe(-1);
    expect(saveRevision('{')).toBe(-1);
    expect(saveRevision('[]')).toBe(-1);
    expect(saveRevision('{"gems":10}')).toBe(0);
    expect(saveRevision('{"revision":12}')).toBe(12);
  });

  it('連続保存をまとめ、前の書き込みが完了した後に次を反映する', async () => {
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    const order: string[] = [];
    const q = storageQueue(async (k, v) => {
      if (v === '2') await hold;
      order.push(k + v);
    });
    q.queue('save', '1');
    q.queue('save', '2');
    const first = q.flush();
    q.queue('save', '3');
    const second = q.flush();
    await Promise.resolve();
    expect(order).toEqual([]);
    release();
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(order).toEqual(['save2', 'save3']);
  });

  it('書き込み失敗後も次の保存を受け付ける', async () => {
    const write = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined);
    const q = storageQueue(write);
    q.queue('save', '1');
    expect(await q.flush()).toBe(false);
    q.queue('save', '2');
    expect(await q.flush()).toBe(true);
  });

  it('保存失敗時は取引を完了させず、再取得時は二重に付与せず保存し直す', async () => {
    const store = vi.fn().mockImplementationOnce(() => { throw new Error('full'); });
    vi.stubGlobal('localStorage', { setItem: store });
    const mirror = vi.fn();
    setStorageHook(mirror);
    const before = save.gems;
    expect(await grantPurchase('unknown', 'invalid')).toBe(false);
    expect(await grantPurchase('gems_120', 'test-transaction')).toBe(false);
    const after = save.gems;
    expect(after).toBeGreaterThan(before);
    expect(await grantPurchase('gems_120', 'test-transaction')).toBe(true);
    expect(save.gems).toBe(after);
    expect(mirror).toHaveBeenCalledTimes(2);
    expect(store).toHaveBeenCalledTimes(2);
    expect(saveRevision(mirror.mock.calls[1][1])).toBeGreaterThan(saveRevision(mirror.mock.calls[0][1]));
  });
});
