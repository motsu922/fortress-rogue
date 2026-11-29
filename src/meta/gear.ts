/**
 * 装備品の個体（1つずつ数値が違う）。主効果は幅の中のどこか（q：0〜1）、追加効果はランダムで0〜2個。
 * 乱数は注入（ガチャと同じ Rng）。戦闘には効果を PilotMods にして渡す（UnitSetup.gearMods）。
 */
import type { Rng } from '../core/rng';
import { GEAR_KEY, GEAR_MAIN, GEAR_SELL, GEAR_SUB, GEAR_SUB_COUNT } from '../data/gear';
import type { GearKey } from '../data/gear';
import { PILOTS } from '../data/pilots';
import type { PilotId, PilotMods } from '../data/pilots';

export interface GearSub {
  k: GearKey;
  /** 幅の中の位置 0〜1 */
  q: number;
}
export interface GearItem {
  uid: string;
  id: PilotId;
  /** 主効果の幅の中の位置 0〜1 */
  q: number;
  subs: GearSub[];
  /** ロック（売れない） */
  lock?: boolean;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** 主効果の量 */
export function mainValue(g: GearItem): number {
  const m = GEAR_MAIN[g.id];
  return m.min + (m.max - m.min) * g.q;
}
/** 追加効果の量 */
export function subValue(s: GearSub): number {
  const r = GEAR_SUB[s.k as keyof typeof GEAR_SUB];
  return r ? r.min + (r.max - r.min) * s.q : 0;
}

/** 効果の量の表記（例：移動エネルギー +28%、照準の自動補正 ±4.0°、弱点の倍率 +0.40） */
export function effectText(k: GearKey, v: number): string {
  const d = GEAR_KEY[k];
  if (d.unit === '%') return `${d.label} ${d.sign}${Math.round(v * 100)}%`;
  if (d.unit === 'deg') return `${d.label} ±${v.toFixed(1)}°`;
  return `${d.label} ${d.sign}${v.toFixed(2)}`;
}
export function mainText(g: GearItem): string {
  return effectText(GEAR_MAIN[g.id].key, mainValue(g));
}
/** 短い表記（カード用）：主効果の数字だけ */
export function mainShort(g: GearItem): string {
  const k = GEAR_MAIN[g.id].key;
  const v = mainValue(g);
  const d = GEAR_KEY[k];
  return d.unit === '%' ? `${d.sign}${Math.round(v * 100)}%` : d.unit === 'deg' ? `±${v.toFixed(1)}°` : `${d.sign}${v.toFixed(2)}`;
}

/** 等級：数値の出来（主効果7割・追加効果の平均3割）で S・A・B・C。追加効果の数は別に表示する */
export type GearGrade = 'S' | 'A' | 'B' | 'C';
export function gearScore(g: GearItem): number {
  const sub = g.subs.length ? g.subs.reduce((a, s) => a + s.q, 0) / g.subs.length : g.q;
  return g.q * 0.7 + sub * 0.3 + g.subs.length * 0.001;
}
export function gearGrade(g: GearItem): GearGrade {
  const s = gearScore(g);
  return s >= 0.8 ? 'S' : s >= 0.6 ? 'A' : s >= 0.35 ? 'B' : 'C';
}

/** 新しい個体を作る（主効果の位置と追加効果をくじで決める） */
export function rollGear(id: PilotId, rng: Rng, uid: string): GearItem {
  const q = round(rng.next(), 3);
  const [lo, hi] = GEAR_SUB_COUNT[PILOTS[id].rarity];
  const n = lo + (hi > lo && rng.next() < 0.5 ? 1 : 0);
  const pool = (Object.keys(GEAR_SUB) as GearKey[]).filter((k) => k !== GEAR_MAIN[id].key);
  const subs: GearSub[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const k = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
    subs.push({ k, q: round(rng.next(), 3) });
  }
  return { uid, id, q, subs };
}

/** 効果の合計（主効果＋追加効果。同じ種類は足す） */
export function gearBonuses(g: GearItem): Partial<Record<GearKey, number>> {
  const out: Partial<Record<GearKey, number>> = {};
  out[GEAR_MAIN[g.id].key] = mainValue(g);
  for (const s of g.subs) out[s.k] = (out[s.k] ?? 0) + subValue(s);
  return out;
}

/** 戦闘で使う補正（effectiveTankDef が使う形） */
export function gearMods(g: GearItem): PilotMods {
  const b = gearBonuses(g);
  const m: PilotMods = {};
  if (b.hp) m.hpMult = 1 + b.hp;
  if (b.atk) m.firepowerMult = 1 + b.atk;
  if (b.move) m.moveRangeMult = 1 + b.move;
  if (b.guide) m.guideMult = 1 + b.guide;
  if (b.wind) m.windScale = Math.max(0.3, 1 - b.wind);
  if (b.weak) m.weakPointBonus = b.weak;
  if (b.crater) m.craterMult = 1 + b.crater;
  if (b.hookCost) m.hookCostMult = Math.max(0.3, 1 - b.hookCost);
  if (b.aim) m.aimAssistDeg = b.aim;
  if (b.hookRange) m.hookRangeMult = 1 + b.hookRange;
  if (b.support) m.supportMult = 1 + b.support;
  return m;
}

export function sellPrice(g: GearItem): number {
  return GEAR_SELL[PILOTS[g.id].rarity];
}

/** 読み戻し：壊れた値を捨てる */
export function sanitizeGear(raw: unknown): GearItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<GearItem>;
  if (typeof r.uid !== 'string' || !r.id || !(r.id in PILOTS)) return null;
  const q01 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5);
  const subs = Array.isArray(r.subs) ? r.subs.filter((s): s is GearSub => !!s && typeof s === 'object' && typeof s.k === 'string' && s.k in GEAR_KEY && s.k !== GEAR_MAIN[r.id!].key).slice(0, 2).map((s) => ({ k: s.k, q: q01(s.q) })) : [];
  return { uid: r.uid, id: r.id, q: q01(r.q), subs, ...(r.lock ? { lock: true } : {}) };
}

/** 補正（PilotMods）を読める文に（遠征の詳細など） */
export function modsSummary(m: PilotMods): string[] {
  const out: string[] = [];
  if (m.moveRangeMult) out.push(effectText('move', m.moveRangeMult - 1));
  if (m.hpMult) out.push(effectText('hp', m.hpMult - 1));
  if (m.firepowerMult) out.push(effectText('atk', m.firepowerMult - 1));
  if (m.guideMult) out.push(effectText('guide', m.guideMult - 1));
  if (m.windScale) out.push(effectText('wind', 1 - m.windScale));
  if (m.weakPointBonus) out.push(effectText('weak', m.weakPointBonus));
  if (m.craterMult) out.push(effectText('crater', m.craterMult - 1));
  if (m.hookCostMult) out.push(effectText('hookCost', 1 - m.hookCostMult));
  if (m.aimAssistDeg) out.push(effectText('aim', m.aimAssistDeg));
  if (m.hookRangeMult) out.push(effectText('hookRange', m.hookRangeMult - 1));
  if (m.supportMult) out.push(effectText('support', m.supportMult - 1));
  return out;
}

/** 装備の種類の主効果の幅（ガチャの紹介など） */
export function mainRangeText(id: PilotId): string {
  const m = GEAR_MAIN[id];
  return `${effectText(m.key, m.min)}〜${effectText(m.key, m.max).replace(`${GEAR_KEY[m.key].label} `, '')}`;
}
