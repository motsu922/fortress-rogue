import { Rng } from '../core/rng';
import { TRAINING } from '../data/training';
import type { HeroUnit, SaveData } from './collection';
import { insightKeys, sanitizeInsight } from './gear';
import type { GearOpt } from './gear';
import { giveXp, maxLevel, xpForLevel } from './progression';

/** 経験値の端数・抽選までの残り時間・効果は枠を外しても本人に残す。 */
export interface Trainee {
  uid: string;
  updatedAt: number;
  fraction: number;
  seed: number;
  waitMs: number;
  insight?: GearOpt;
  pending?: GearOpt;
  fresh?: boolean;
}
export interface TrainingState {
  slots: (string | null)[];
  heroes: Trainee[];
}

export function trainingSlots(save: Pick<SaveData, 'story'>): number {
  const locked = TRAINING.unlock.findIndex(id => id && !save.story?.stars[id]);
  return locked < 0 ? TRAINING.unlock.length : locked;
}

export function traineeOf(save: SaveData, uid?: string): Trainee | undefined {
  return save.training?.heroes.find(h => h.uid === uid);
}

export function trainingNotice(save: SaveData): number {
  return save.training?.heroes.filter(h => h.fresh || h.pending).length ?? 0;
}

/** 毎時独立抽選の初当たりまでの時間。長期放置でも一度で算出し、開く回数に左右されない。 */
function waitForInsight(rng: Rng): number {
  return (1 + Math.floor(Math.log1p(-rng.next()) / Math.log1p(-TRAINING.chance))) * TRAINING.intervalMs;
}

export function trainingTimeLeft(u: HeroUnit, h: Trainee, level = maxLevel(u)): number {
  const remaining = xpForLevel(Math.min(level, maxLevel(u))) - u.xp;
  return Math.max(0, Math.ceil((remaining * TRAINING.toLevel30Ms - h.fraction) / xpForLevel(30)));
}

/** 更新時刻を戻さない。上限までに使った時間は閃きの抽選に含めない。 */
function settle(u: HeroUnit, h: Trainee, now: number): void {
  if (now <= h.updatedAt) return;
  let ms = now - h.updatedAt;
  h.updatedAt = now;
  const growthMs = Math.min(ms, trainingTimeLeft(u, h));
  if (growthMs) {
    const n = growthMs * xpForLevel(30) + h.fraction;
    giveXp(u, Math.floor(n / TRAINING.toLevel30Ms));
    h.fraction = n % TRAINING.toLevel30Ms;
    ms -= growthMs;
  }
  if (u.xp < xpForLevel(maxLevel(u))) return;
  h.fraction = 0;
  // 初回は自動で習得。次の候補が来たら、選ぶまで抽選を止める。長期放置でも最大2回。
  while (!h.pending && ms >= h.waitMs) {
    ms -= h.waitMs;
    const rng = new Rng(h.seed);
    const roll = { k: rng.pick(insightKeys(u.tank)), q: rng.next() };
    if (h.insight) h.pending = roll;
    else {
      h.insight = roll;
      h.fresh = true;
    }
    h.waitMs = waitForInsight(rng);
    h.seed = rng.state;
  }
  if (!h.pending) h.waitMs -= ms;
}

export function advanceTraining(save: SaveData, now: number): boolean {
  if (!save.training || !Number.isSafeInteger(now) || now < 0) return false;
  let changed = false;
  for (const uid of save.training.slots.slice(0, trainingSlots(save))) {
    if (!uid) continue;
    const u = save.units.find(t => t.uid === uid);
    const h = traineeOf(save, uid);
    if (!u || !h) continue;
    const wasNew = h.fresh, hadChoice = h.pending, xp = u.xp;
    settle(u, h, now);
    if (u.xp !== xp || h.fresh !== wasNew || h.pending !== hadChoice) changed = true;
  }
  return changed;
}

/** null で終了。交代前に前の英雄の分を精算する。抽選の種は初回だけ使う。 */
export function setTraining(save: SaveData, slot: number, uid: string | null, now: number, seed: number): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= trainingSlots(save) || !Number.isSafeInteger(now) || now < 0) return false;
  if (uid !== null && (!save.units.some(u => u.uid === uid) || save.training?.slots.includes(uid))) return false;
  if (!uid && !save.training?.slots[slot]) return false;
  advanceTraining(save, now);
  const state = save.training ??= { slots: TRAINING.unlock.map(() => null), heroes: [] };
  state.slots[slot] = uid;
  if (uid) {
    const h = traineeOf(save, uid);
    if (h) h.updatedAt = Math.max(now, h.updatedAt);
    else {
      const rng = new Rng(seed);
      state.heroes.push({ uid, updatedAt: now, fraction: 0, waitMs: waitForInsight(rng), seed: rng.state });
    }
  }
  return true;
}

export function decideInsight(save: SaveData, uid: string, replace: boolean, now: number): boolean {
  const h = traineeOf(save, uid);
  if (!h?.pending || !Number.isSafeInteger(now) || now < 0) return false;
  advanceTraining(save, now);
  if (replace) h.insight = h.pending;
  delete h.pending;
  delete h.fresh;
  return true;
}

export function sanitizeTraining(raw: unknown, units: HeroUnit[], story: SaveData['story']): TrainingState | undefined {
  if (!raw || typeof raw !== 'object') return;
  const r = raw as Partial<TrainingState>;
  if (!Array.isArray(r.heroes) || !Array.isArray(r.slots)) return;
  const heroes: Trainee[] = [];
  for (const v of r.heroes) {
    const u = units.find(unit => unit.uid === v?.uid);
    if (!u || heroes.some(h => h.uid === u.uid)) continue;
    if (!Number.isSafeInteger(v.updatedAt) || v.updatedAt < 0 || !Number.isSafeInteger(v.seed)) continue;
    const insight = sanitizeInsight(v.insight, u.tank);
    const pending = insight && sanitizeInsight(v.pending, u.tank);
    heroes.push({
      uid: u.uid, updatedAt: v.updatedAt, seed: v.seed >>> 0,
      fraction: Number.isSafeInteger(v.fraction) && v.fraction >= 0 && v.fraction < TRAINING.toLevel30Ms ? v.fraction : 0,
      waitMs: Number.isSafeInteger(v.waitMs) && v.waitMs > 0 ? v.waitMs : waitForInsight(new Rng(v.seed)),
      ...(insight && { insight }), ...(pending && { pending }), ...(insight && v.fresh === true && { fresh: true }),
    });
  }
  const slots = TRAINING.unlock.map((_, i) => {
    const uid = r.slots![i];
    return uid && i < trainingSlots({ story }) && r.slots!.indexOf(uid) === i && heroes.some(h => h.uid === uid) ? uid : null;
  });
  return heroes.length ? { slots, heroes } : undefined;
}
