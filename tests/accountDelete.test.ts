import { describe, expect, it } from 'vitest';
import { deleteAccount, type AccountDeleters, type AccountPart } from '../src/meta/accountDelete';
import { FirebaseBackend } from '../src/net/pvpBackend';

function fakes(fail: Partial<Record<AccountPart, unknown>> = {}, outcome: Partial<Record<AccountPart, 'done' | 'skipped' | 'appleManual'>> = {}) {
  const calls: AccountPart[] = [];
  const make = (id: AccountPart) => async () => {
    calls.push(id);
    if (id in fail) throw fail[id];
    return outcome[id] ?? 'done';
  };
  const deleters: AccountDeleters = { cloud: make('cloud'), pvp: make('pvp'), mail: make('mail') };
  return { calls, deleters, fail };
}

describe('アカウントを削除（DECISIONS 683）', () => {
  it('クラウド→対戦→メールの順に消し、すべて消せたら端末を初期化する', async () => {
    const { calls, deleters } = fakes({}, { mail: 'skipped', cloud: 'appleManual' });
    let resets = 0;
    const seen: string[] = [];
    const r = await deleteAccount(deleters, { resetLocal: () => resets++, onProgress: (s) => seen.push(`${s.cloud.status}/${s.pvp.status}/${s.mail.status}`) });
    expect(calls).toEqual(['cloud', 'pvp', 'mail']);
    expect(r.complete).toBe(true);
    expect(r.reset).toBe(true);
    expect(resets).toBe(1);
    expect(r.parts.cloud).toEqual({ status: 'done', appleManual: true });
    expect(r.parts.mail.status).toBe('skipped');
    expect(seen[0]).toBe('running/waiting/waiting');
    expect(seen.at(-1)).toBe('done/done/skipped');
  });

  it('1つ失敗しても残りは続け、端末は初期化しない。やり直しは失敗した部分だけ', async () => {
    const offline = new Error('offline');
    const f = fakes({ pvp: offline });
    let resets = 0;
    const first = await deleteAccount(f.deleters, { resetLocal: () => resets++ });
    expect(f.calls).toEqual(['cloud', 'pvp', 'mail']);
    expect(first.complete).toBe(false);
    expect(first.reset).toBe(false);
    expect(resets).toBe(0);
    expect(first.parts.pvp).toEqual({ status: 'failed', error: offline });

    delete f.fail.pvp;
    f.calls.length = 0;
    const second = await deleteAccount(f.deleters, { resetLocal: () => resets++, previous: first.parts });
    expect(f.calls).toEqual(['pvp']);
    expect(second.complete).toBe(true);
    expect(resets).toBe(1);
  });

  it('Appleの確認をやめた（cancelled）ときも、対戦とメールは消す', async () => {
    const f = fakes({ cloud: { code: 'cancelled' } });
    const r = await deleteAccount(f.deleters, { resetLocal: () => undefined });
    expect(r.parts.cloud.status).toBe('failed');
    expect(r.parts.pvp.status).toBe('done');
    expect(r.parts.mail.status).toBe('done');
    expect(r.reset).toBe(false);
  });
});

describe('対戦のアカウント削除が「ログインし直し」を求められたとき（DECISIONS 683）', () => {
  const setup = (deleteError: string) => {
    const store = new Map<string, string>([['archchronicle.pvp.auth', JSON.stringify({ uid: 'u1', refreshToken: 'R' })]]);
    const be = new FirebaseBackend(
      { apiKey: 'k', projectId: 'p' },
      async (url) => {
        if (url.includes('accounts:delete')) return { ok: false, status: 400, json: async () => ({ error: { message: deleteError } }) };
        const json = url.includes('securetoken') ? { user_id: 'u1', id_token: 'T', refresh_token: 'R2', expires_in: '3600' } : url.endsWith(':runQuery') ? [] : {};
        return { ok: true, status: 200, json: async () => json };
      },
      { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) },
      () => 0,
    );
    return { be, store };
  };
  it('古い匿名ログイン：守りは消えているので、端末から忘れて終える', async () => {
    const { be, store } = setup('CREDENTIAL_TOO_OLD_LOGIN_AGAIN');
    await be.erase();
    expect(store.get('archchronicle.pvp.auth')).toBe('');
  });
  it('ほかの失敗（通信など）はそのまま失敗にして、やり直せるようにログイン情報を残す', async () => {
    const { be, store } = setup('INTERNAL');
    await expect(be.erase()).rejects.toThrow(/INTERNAL/);
    expect(store.get('archchronicle.pvp.auth')).not.toBe('');
  });
});
