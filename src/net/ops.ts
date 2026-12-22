import { activeOps, campaignValid, type Campaign } from '../meta/liveOps';

const project = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const base =
  import.meta.env.DEV && project === 'demo-arch' ? 'http://127.0.0.1:8197' : 'https://firestore.googleapis.com';
const key = 'ac.ops.' + project;
let rows: Campaign[] = [];
let next = 0;
let pending: Promise<void> | undefined;
function parse(raw: string) {
  const data = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(campaignValid)) throw Error('Invalid schedule');
  rows = data;
}
try {
  parse(localStorage.getItem(key) ?? '[]');
} catch {
  /* 初回または保存不可 */
}
export const campaigns = () => rows;
export const liveOps = () => activeOps(rows, Date.now());
export const enabledOps = !!project;
export function syncOps() {
  if (pending) return pending;
  if (!project || Date.now() < next) return Promise.resolve();
  pending = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);
    try {
      const res = await fetch(base + '/v1/projects/' + project + '/databases/(default)/documents/opsPublic/live', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok && res.status !== 404) throw Error('offline');
      const raw = res.status === 404 ? '[]' : (await res.json()).fields.payload.stringValue;
      parse(raw);
      next = Date.now() + 300000;
      localStorage.setItem(key, raw);
    } catch {
      next = Date.now() + 60000;
    } finally {
      clearTimeout(timeout);
    }
  })().finally(() => {
    pending = undefined;
  });
  return pending;
}
