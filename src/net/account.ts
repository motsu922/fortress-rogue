/**
 * アカウントを削除（DECISIONS 683）で使う、3つの削除の実体。どれも今までの削除の関数をそのまま呼ぶ
 * （対戦：pvpBackend の erase、運営メール：mail.ts の eraseInbox、クラウド：cloud.ts の disconnect(true)）。
 * 順番と結果のまとめは meta/accountDelete.ts。
 */
import type { AccountDeleters } from '../meta/accountDelete';
import { cloudLink, persist, save } from '../meta/store';
import { markPvpErased } from '../meta/pvp';
import { SaveError } from '../meta/cloudSave';
import { pvpBackend } from './pvpBackend';
import { enabledOps } from './ops';
import { forgetLetters } from './mailbox';

export function accountDeleters(opts: { cloud: boolean }): AccountDeleters {
  return {
    async cloud() {
      if (!opts.cloud) return 'skipped';
      const cloud = await import('./cloud');
      let uid = await cloud.current();
      if (!uid) {
        // 連携したまま Apple 側でサインアウトされた：もう一度サインインしてから消す
        if (!cloudLink) return 'skipped';
        await cloud.login();
        uid = await cloud.current();
        if (!uid) throw new SaveError('Appleでサインインしてください。');
      }
      // 別のApple Accountで入っているときは、連携しているほうを消せないので止める（クラウドセーブの画面と同じ条件）
      if (cloudLink && cloudLink.uid !== uid) throw new SaveError('連携したApple Accountでサインインし直してください。');
      return (await cloud.disconnect(true)) ? 'appleManual' : 'done';
    },
    async pvp() {
      const be = pvpBackend();
      if (!be) return 'skipped';
      await be.erase();
      // ここで止まっても対戦の画面から作り直されないように、端末でもオンラインをやめておく
      markPvpErased(save);
      persist();
      return 'done';
    },
    async mail() {
      if (!enabledOps) return 'skipped';
      const api = await import('./mail');
      if (!(await api.identity())) {
        forgetLetters();
        return 'skipped';
      }
      await api.eraseInbox(true);
      forgetLetters();
      return 'done';
    },
  };
}
