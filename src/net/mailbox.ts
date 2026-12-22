import { mailGeneration, mailResetPending, save } from '../meta/store';
import { enabledOps } from './ops';
import { isNativeApp } from '../platform/native';
import { mailDone, mailItems, type Delivery } from '../meta/mailView';
import { todayKey } from '../meta/shop';
import type { Letter } from './mail';

const allowed =
  enabledOps && (isNativeApp() || (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_PROJECT_ID === 'demo-arch'));
let registered = false;
let cached: Delivery[] = [];
let lastCheck = 0;
export function forgetLetters() {
  registered = false;
  cached = [];
  lastCheck = 0;
}
export function started() {
  return (save.tutorial?.battle ?? 0) > 0 || !!save.story?.stars['1-1'];
}
export function rememberLetters(letters: Letter[]) {
  cached = letters.map((l) => ({ ...l, at: l.at.toMillis(), expiry: l.expiry.toMillis() }));
  lastCheck = Date.now();
  return cached;
}
export function deliveryCount() {
  if (!cached.length) return 0;
  return mailItems(
    save,
    cached.filter((d) => d.expiry > Date.now()),
    todayKey(),
  ).filter((m) => m.deliveryId && !mailDone(save, m)).length;
}
export async function mailboxId() {
  const api = await import('./mail');
  if (mailResetPending && !allowed) return;
  const known = await api.identity();
  if (!mailResetPending && (!allowed || !started() || (registered && known))) return known;
  const uid = await api.register();
  registered = true;
  return uid;
}
let preparing: number | undefined;
export function prepareInbox(home = false) {
  const generation = mailGeneration;
  if (!allowed || (!started() && !mailResetPending) || preparing === generation) return;
  preparing = generation;
  void mailboxId()
    .then(async (uid) => {
      if (!uid || !home || Date.now() - lastCheck < 300000) return;
      const letters = await (await import('./mail')).inbox(uid);
      if (registered && generation === mailGeneration) {
        rememberLetters(letters);
        window.dispatchEvent(new Event('arch-mail-ready'));
      }
    })
    .catch(() => {
      /* オフラインでも案内を進め、次のホーム・メール画面で再試行 */
    })
    .finally(() => {
      if (preparing === generation) preparing = undefined;
    });
}
