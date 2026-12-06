import { describe, expect, it } from 'vitest';
import type { MailDef } from '../src/data/inbox';
import { MAIL, NEWS } from '../src/data/inbox';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { claimAllMail, claimMail, isClaimed, mailList, markRead, newsList, unclaimedMailCount, unreadNewsCount } from '../src/meta/inbox';

const mail: MailDef[] = [
  { id: 'a', date: '2026-12-01', from: '運営', title: 'A', body: '', gift: { gems: 100 } },
  { id: 'b', date: '2026-12-05', from: '運営', title: 'B', body: '', gift: { coins: 50, gems: 10 }, until: '2026-12-10' },
  { id: 'c', date: '2026-12-20', from: '運営', title: 'C', body: '', gift: { gems: 1 } },
];

describe('お知らせとメール（DECISIONS 267）', () => {
  it('メールは新しい順。届く前・期限切れ（受け取っていない）は出さない', () => {
    const s = newSave();
    expect(mailList(s, '2026-12-06', mail).map((m) => m.id)).toEqual(['b', 'a']);
    expect(mailList(s, '2026-12-11', mail).map((m) => m.id)).toEqual(['a']);
    expect(mailList(s, '2026-12-21', mail).map((m) => m.id)).toEqual(['c', 'a']);
  });

  it('受け取ると所持に入り、二度は受け取れない。期限切れも受け取れない', () => {
    const s = newSave();
    const g0 = s.gems;
    expect(claimMail(s, 'a', '2026-12-06', mail)).toEqual({ gems: 100 });
    expect(s.gems).toBe(g0 + 100);
    expect(claimMail(s, 'a', '2026-12-06', mail)).toBeNull();
    expect(claimMail(s, 'b', '2026-12-11', mail)).toBeNull();
    // 受け取ったものは期限が過ぎても一覧に残る
    claimMail(s, 'b', '2026-12-06', mail);
    expect(mailList(s, '2026-12-11', mail).map((m) => m.id)).toEqual(['b', 'a']);
  });

  it('まとめて受け取る：合計を返す', () => {
    const s = newSave();
    const g0 = s.gems;
    const c0 = s.coins;
    expect(claimAllMail(s, '2026-12-06', mail)).toEqual({ gems: 110, coins: 50 });
    expect(s.gems).toBe(g0 + 110);
    expect(s.coins).toBe(c0 + 50);
    expect(isClaimed(s, 'b')).toBe(true);
    expect(claimAllMail(s, '2026-12-06', mail)).toEqual({});
  });

  it('未読・未受け取りの数と、保存の読み戻し', () => {
    const s = newSave();
    const day = '2026-12-31';
    expect(unreadNewsCount(s, day)).toBe(newsList(day).length);
    markRead(s, NEWS[0].id);
    expect(unreadNewsCount(s, day)).toBe(newsList(day).length - 1);
    expect(unclaimedMailCount(s, day)).toBe(MAIL.length);
    const r = sanitizeSave(JSON.parse(JSON.stringify({ ...s, inbox: { read: [NEWS[0].id, 5, NEWS[0].id], claimed: 'x' } })));
    expect(r.inbox).toEqual({ read: [NEWS[0].id], claimed: [] });
  });

  it('データ：id は重ならない', () => {
    expect(new Set(NEWS.map((n) => n.id)).size).toBe(NEWS.length);
    expect(new Set(MAIL.map((m) => m.id)).size).toBe(MAIL.length);
  });
});
