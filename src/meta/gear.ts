/**
 * 装備品の個体（1つずつ数値が違う）。主効果は幅の中のどこか（q：0〜1）、追加効果はランダムで0〜2個。
 * 乱数は注入（ガチャと同じ Rng）。戦闘には効果を PilotMods にして渡す（UnitSetup.gearMods）。
 */
import { GEAR_KEY, GEAR_MAIN, GEAR_SELL, GEAR_SLOT_STAT, GEAR_STAT_COUNT, GEAR_STAT_KEYS, GEAR_STAT_LABEL, GEAR_STAT_RANGE, GEAR_SUB, GEAR_SUB_COUNT, GEAR_SUB_WEIGHT } from '../data/gear';
import type { GearKey, GearStatKey } from '../data/gear';
import { Rng, hashSeed } from '../core/rng';
import { GEAR_ENHANCE } from '../data/materials';
import { PILOTS } from '../data/pilots';
import type { GearSlot, PilotId, PilotMods } from '../data/pilots';
import type { Rarity } from '../data/tanks';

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
  /** 強化値（+0〜+10。強化石・輝石で上げる。DECISIONS 174） */
  plus?: number;
  /** 基礎ステータスの上昇（1種類以上。量はレアリティと q で決まる。DECISIONS 258） */
  stats?: GearStat[];
}
export interface GearStat {
  k: GearStatKey;
  /** 幅の中の位置 0〜1 */
  q: number;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** 装備の部位（武器・防具・装飾品。DECISIONS 306） */
export function gearSlot(g: { id: PilotId }): GearSlot {
  return PILOTS[g.id].slot;
}

/** 強化値（+0〜+10） */
export function gearPlus(g: GearItem): number {
  return Math.max(0, Math.min(GEAR_ENHANCE.max, Math.floor(g.plus ?? 0)));
}
/** 強化値による倍率（主効果・追加効果） */
export function plusMainMult(plus: number): number {
  return 1 + GEAR_ENHANCE.mainPerPlus * plus;
}
export function plusSubMult(plus: number): number {
  return 1 + GEAR_ENHANCE.subPerPlus * plus;
}
/** 主効果の量（強化値 plus を指定すると、その強化値のときの量） */
export function mainValue(g: GearItem, plus: number = gearPlus(g)): number {
  const m = GEAR_MAIN[g.id];
  return (m.min + (m.max - m.min) * g.q) * plusMainMult(plus);
}
/** 追加効果の量（plus：その装備の強化値） */
export function subValue(s: GearSub, plus = 0): number {
  const r = GEAR_SUB[s.k as keyof typeof GEAR_SUB];
  return r ? (r.min + (r.max - r.min) * s.q) * plusSubMult(plus) : 0;
}

/** 基礎ステータスの量（その装備のレアリティの幅の中の q の位置。強化値で主効果と同じだけ伸びる） */
export function statValue(g: GearItem, st: GearStat, plus: number = gearPlus(g)): number {
  const [lo, hi] = GEAR_STAT_RANGE[gearRarity(g)][st.k];
  return (lo + (hi - lo) * st.q) * plusMainMult(plus);
}
/** 基礎ステータスの表記（例：防御力 +6%） */
export function statText(g: GearItem, st: GearStat, plus: number = gearPlus(g)): string {
  return `${GEAR_STAT_LABEL[st.k]} +${Math.round(statValue(g, st, plus) * 100)}%`;
}
/** 基礎ステータスのくじ：レアリティの数だけ、違う種類を選ぶ。武器は1つ目が必ず攻撃力、防具は防御力 */
export function rollStats(rarity: Rarity, rng: Rng, slot: GearSlot = 'accessory'): GearStat[] {
  const pool = [...GEAR_STAT_KEYS];
  const out: GearStat[] = [];
  const fixed = GEAR_SLOT_STAT[slot];
  if (fixed) {
    pool.splice(pool.indexOf(fixed), 1);
    out.push({ k: fixed, q: round(rng.next(), 3) });
  }
  while (out.length < GEAR_STAT_COUNT[rarity] && pool.length) {
    const k = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
    out.push({ k, q: round(rng.next(), 3) });
  }
  return out;
}
/** 基礎ステータスの無い（古い）個体に、uid から決まるものを付ける */
export function withStats(g: GearItem): GearItem {
  if (g.stats && g.stats.length) return g;
  return { ...g, stats: rollStats(gearRarity(g), new Rng(hashSeed(`stats:${g.uid}:${g.id}`)), gearSlot(g)) };
}

/** 次の強化（+p → +p+1）の費用。最大なら null */
export function enhanceCost(g: GearItem): { stone: number; gem: number; coins: number } | null {
  const p = gearPlus(g);
  if (p >= GEAR_ENHANCE.max) return null;
  return { stone: GEAR_ENHANCE.stoneBase + p, gem: Math.max(0, p - (GEAR_ENHANCE.gemFrom - 1)), coins: GEAR_ENHANCE.coinPerPlus * (p + 1) };
}
/** これまでに使った強化石・輝石（売ったときの払い戻しに） */
export function enhanceSpent(plus: number): { stone: number; gem: number } {
  let stone = 0;
  let gem = 0;
  for (let p = 0; p < plus; p++) {
    stone += GEAR_ENHANCE.stoneBase + p;
    gem += Math.max(0, p - (GEAR_ENHANCE.gemFrom - 1));
  }
  return { stone, gem };
}
/** 売ったときに戻る素材 */
export function enhanceRefund(g: GearItem): { stone: number; gem: number } {
  const s = enhanceSpent(gearPlus(g));
  return { stone: Math.floor(s.stone * GEAR_ENHANCE.refund), gem: Math.floor(s.gem * GEAR_ENHANCE.refund) };
}

/** 効果の量の表記（例：移動エネルギー +28%、照準の自動補正 ±4.0°、弱点の倍率 +0.40） */
export function effectText(k: GearKey, v: number): string {
  const d = GEAR_KEY[k];
  const label = d.cls ? `【${d.cls}】${d.label}` : d.label;
  if (d.unit === '%') return `${label} ${d.sign}${Math.round(v * 100)}%`;
  if (d.unit === 'deg') return `${label} ±${v.toFixed(1)}°`;
  if (d.unit === 'int') return `${label} ${d.sign}${Math.round(v)}`;
  return `${label} ${d.sign}${v.toFixed(2)}`;
}
export function mainText(g: GearItem, plus: number = gearPlus(g)): string {
  return effectText(GEAR_MAIN[g.id].key, mainValue(g, plus));
}
/** 追加効果の表記（その装備の強化値で） */
export function subText(g: GearItem, s: GearSub, plus: number = gearPlus(g)): string {
  return effectText(s.k, subValue(s, plus));
}
/** 名前に付ける強化値（+0 は空） */
export function plusLabel(g: GearItem): string {
  const p = gearPlus(g);
  return p > 0 ? ` +${p}` : '';
}
/** 短い表記（カード用）：主効果の数字だけ */
export function mainShort(g: GearItem): string {
  const k = GEAR_MAIN[g.id].key;
  const v = mainValue(g);
  const d = GEAR_KEY[k];
  return d.unit === '%' ? `${d.sign}${Math.round(v * 100)}%` : d.unit === 'deg' ? `±${v.toFixed(1)}°` : `${d.sign}${v.toFixed(2)}`;
}

/**
 * 強さ（0〜1）：主効果の位置と追加効果の出来・数で決まる。追加効果が無ければ最大0.5、2つ付けば1まで。
 * レアリティはこの強さで決まる（装備の種類では決まらない）：SSR 0.75以上、SR 0.45以上、それ未満は R。
 */
export function gearScore(g: GearItem): number {
  return g.q * 0.5 + g.subs.reduce((a, s) => a + s.q, 0) * 0.25;
}
export const GEAR_RARITY_MIN = { SR: 0.45, SSR: 0.75 } as const;
export function gearRarity(g: GearItem): Rarity {
  const s = gearScore(g);
  return s >= GEAR_RARITY_MIN.SSR ? 'SSR' : s >= GEAR_RARITY_MIN.SR ? 'SR' : 'R';
}

/**
 * 新しい個体を作る。rarity を指定すると、強さがそのレアリティの幅に入るまでくじを引き直す（決定論的）。
 * 追加効果の数：R 0〜1、SR 1〜2、SSR 2。
 */
export function rollGear(id: PilotId, rng: Rng, uid: string, rarity?: Rarity): GearItem {
  const want = rarity ?? 'R';
  const [lo, hi] = GEAR_SUB_COUNT[want];
  let best: GearItem | null = null;
  const target = want === 'SSR' ? 0.9 : want === 'SR' ? 0.6 : 0.2;
  for (let tries = 0; tries < 200; tries++) {
    const g = rollOnce(id, rng, uid, lo + (hi > lo && rng.next() < 0.5 ? 1 : 0));
    if (!rarity || gearRarity(g) === want) return { ...g, stats: rollStats(gearRarity(g), rng, gearSlot(g)) };
    if (!best || Math.abs(gearScore(g) - target) < Math.abs(gearScore(best) - target)) best = g;
  }
  return { ...best!, stats: rollStats(gearRarity(best!), rng, gearSlot(best!)) };
}

function rollOnce(id: PilotId, rng: Rng, uid: string, n: number): GearItem {
  const q = round(rng.next(), 3);
  const pool = (Object.keys(GEAR_SUB) as GearKey[]).filter((k) => k !== GEAR_MAIN[id].key);
  const subs: GearSub[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    // 重み付きのくじ（職業のシナジーは出にくい）
    const w = pool.map((k) => GEAR_SUB_WEIGHT[k] ?? 1);
    let r = rng.next() * w.reduce((a, b) => a + b, 0);
    let idx = 0;
    while (idx < pool.length - 1 && r >= w[idx]) r -= w[idx++];
    const k = pool.splice(idx, 1)[0];
    subs.push({ k, q: round(rng.next(), 3) });
  }
  return { uid, id, q, subs };
}

/** 効果の合計（主効果＋追加効果。同じ種類は足す） */
export function gearBonuses(g: GearItem): Partial<Record<GearKey, number>> {
  const out: Partial<Record<GearKey, number>> = {};
  const plus = gearPlus(g);
  out[GEAR_MAIN[g.id].key] = mainValue(g, plus);
  for (const s of g.subs) out[s.k] = (out[s.k] ?? 0) + subValue(s, plus);
  return out;
}

/** 戦闘で使う補正（effectiveTankDef が使う形） */
export function gearMods(g: GearItem): PilotMods {
  const b = gearBonuses(g);
  const m: PilotMods = {};
  if (b.hp) m.hpMult = 1 + b.hp;
  if (b.atk) m.firepowerMult = 1 + b.atk;
  if (b.def) m.armorMult = Math.max(0.3, 1 - b.def);
  if (b.spd) m.delayMult = 1 / (1 + b.spd);
  if (b.move) m.moveRangeMult = 1 + b.move;
  if (b.guide) m.guideMult = 1 + b.guide;
  if (b.wind) m.windScale = Math.max(0.3, 1 - b.wind);
  if (b.weak) m.weakPointBonus = b.weak;
  if (b.crater) m.craterMult = 1 + b.crater;
  if (b.hookCost) m.hookCostMult = Math.max(0.3, 1 - b.hookCost);
  if (b.aim) m.aimAssistDeg = b.aim;
  if (b.hookRange) m.hookRangeMult = 1 + b.hookRange;
  if (b.support) m.supportMult = 1 + b.support;
  if (b.c_guard) m.interceptMult = 1 + b.c_guard;
  if (b.c_archer) m.shotPadAdd = b.c_archer;
  if (b.c_mage) m.homingRangeMult = 1 + b.c_mage;
  if (b.c_alch) m.markBonusAdd = b.c_alch;
  if (b.c_gun) m.gunDelayCut = b.c_gun;
  if (b.c_thief) m.refundMoveAdd = b.c_thief;
  if (b.c_cleric) m.healHaste = b.c_cleric;
  // 基礎ステータス（DECISIONS 258）
  const plus = gearPlus(g);
  for (const st of g.stats ?? []) {
    const v = statValue(g, st, plus);
    if (st.k === 'hp') m.hpMult = (m.hpMult ?? 1) * (1 + v);
    else if (st.k === 'atk') m.firepowerMult = (m.firepowerMult ?? 1) * (1 + v);
    else if (st.k === 'def') m.armorMult = (m.armorMult ?? 1) * (1 - v);
    else m.delayMult = (m.delayMult ?? 1) / (1 + v);
  }
  return m;
}

/** 何もかけない補正の初期値（掛け算する物は 1、足し算する物は 0） */
const MULT_KEYS = ['hpMult', 'firepowerMult', 'delayMult', 'moveRangeMult', 'craterMult', 'windScale', 'hookRangeMult', 'hookCostMult', 'guideMult', 'supportMult', 'interceptMult', 'homingRangeMult', 'armorMult'] as const;
const ADD_KEYS = ['weakPointBonus', 'aimAssistDeg', 'shotPadAdd', 'markBonusAdd', 'pierceBonusAdd', 'gunDelayCut', 'refundMoveAdd', 'healHaste'] as const;
/**
 * いくつかの装備（武器・防具・装飾品）の補正を1つにまとめる：倍率は掛け、加算は足す。
 * 下限のある物（受ける風・フックの消費・受けるダメージ）は1つの装備のときと同じく 0.3 まで。
 */
export function mergeMods(list: readonly PilotMods[]): PilotMods | undefined {
  if (list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  const out: PilotMods = {};
  for (const m of list) {
    for (const k of MULT_KEYS) if (m[k] !== undefined) out[k] = (out[k] ?? 1) * m[k]!;
    for (const k of ADD_KEYS) if (m[k] !== undefined) out[k] = (out[k] ?? 0) + m[k]!;
  }
  for (const k of ['windScale', 'hookCostMult', 'armorMult'] as const) if (out[k] !== undefined) out[k] = Math.max(0.3, out[k]!);
  return out;
}

export function sellPrice(g: GearItem): number {
  return GEAR_SELL[gearRarity(g)];
}

/** 読み戻し：壊れた値を捨てる */
export function sanitizeGear(raw: unknown): GearItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<GearItem>;
  if (typeof r.uid !== 'string' || !r.id || !(r.id in PILOTS)) return null;
  const q01 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5);
  const subs = Array.isArray(r.subs) ? r.subs.filter((s): s is GearSub => !!s && typeof s === 'object' && typeof s.k === 'string' && s.k in GEAR_SUB && s.k !== GEAR_MAIN[r.id!].key).slice(0, 2).map((s) => ({ k: s.k, q: q01(s.q) })) : [];
  const plus = typeof r.plus === 'number' && Number.isFinite(r.plus) ? Math.max(0, Math.min(GEAR_ENHANCE.max, Math.floor(r.plus))) : 0;
  const seen = new Set<string>();
  const stats = Array.isArray(r.stats)
    ? r.stats.filter((s): s is GearStat => !!s && typeof s === 'object' && (GEAR_STAT_KEYS as string[]).includes(s.k) && !seen.has(s.k) && !!seen.add(s.k)).slice(0, 3).map((s) => ({ k: s.k, q: q01(s.q) }))
    : [];
  const g: GearItem = { uid: r.uid, id: r.id, q: q01(r.q), subs, ...(r.lock ? { lock: true } : {}), ...(plus > 0 ? { plus } : {}), ...(stats.length ? { stats } : {}) };
  // 基礎ステータスの無い古い個体には、uid から決まるものを付ける
  return withStats(g);
}

/** 補正（PilotMods）を読める文に（遠征の詳細など） */
export function modsSummary(m: PilotMods): string[] {
  const out: string[] = [];
  if (m.moveRangeMult) out.push(effectText('move', m.moveRangeMult - 1));
  if (m.hpMult) out.push(effectText('hp', m.hpMult - 1));
  if (m.firepowerMult) out.push(effectText('atk', m.firepowerMult - 1));
  if (m.armorMult) out.push(`防御力 +${Math.round((1 - m.armorMult) * 100)}%`);
  if (m.delayMult) out.push(`素早さ +${Math.round((1 / m.delayMult - 1) * 100)}%`);
  if (m.guideMult) out.push(effectText('guide', m.guideMult - 1));
  if (m.windScale) out.push(effectText('wind', 1 - m.windScale));
  if (m.weakPointBonus) out.push(effectText('weak', m.weakPointBonus));
  if (m.craterMult) out.push(effectText('crater', m.craterMult - 1));
  if (m.hookCostMult) out.push(effectText('hookCost', 1 - m.hookCostMult));
  if (m.aimAssistDeg) out.push(effectText('aim', m.aimAssistDeg));
  if (m.hookRangeMult) out.push(effectText('hookRange', m.hookRangeMult - 1));
  if (m.supportMult) out.push(effectText('support', m.supportMult - 1));
  if (m.interceptMult) out.push(effectText('c_guard', m.interceptMult - 1));
  if (m.shotPadAdd) out.push(effectText('c_archer', m.shotPadAdd));
  if (m.homingRangeMult) out.push(effectText('c_mage', m.homingRangeMult - 1));
  if (m.markBonusAdd) out.push(effectText('c_alch', m.markBonusAdd));
  if (m.gunDelayCut) out.push(effectText('c_gun', m.gunDelayCut));
  if (m.refundMoveAdd) out.push(effectText('c_thief', m.refundMoveAdd));
  if (m.healHaste) out.push(effectText('c_cleric', m.healHaste));
  return out;
}

/** 装備の種類の主効果の幅（ガチャの紹介など） */
export function mainRangeText(id: PilotId): string {
  const m = GEAR_MAIN[id];
  return `${effectText(m.key, m.min)}〜${effectText(m.key, m.max).replace(`${GEAR_KEY[m.key].label} `, '')}`;
}
