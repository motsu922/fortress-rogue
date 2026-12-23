/**
 * 装備品の個体（DECISIONS 308：装備の作り直し）。
 * 1つの装備 ＝ 基礎性能（部位×装備レベル）＋ 主効果（幅の中の位置 q）＋ ランダムオプション 1〜3個（それぞれ q）。
 * 数値はすべて「Lv1 の幅 × 装備レベルの倍率 × 強化の倍率」。レアリティは保存せず、強さの点数（値×係数の合計）から決める。
 * 戦闘には3部位の効果を足し算でまとめ、上限をかけてから PilotMods にして渡す（UnitSetup.gearMods）。
 */
import { TRAINING } from '../data/training';
import { GEAR_BASE, GEAR_CAP, GEAR_DEF_POINTS, GEAR_KEY, GEAR_LV_MULT, GEAR_MAIN, isUniqueKey, GEAR_MAX_LV, GEAR_OPT, GEAR_OPT_COUNT, GEAR_RARITY_MIN, GEAR_SELL, GEAR_SLOT_INDEX, mainCoef, optCoef } from '../data/gear';
import type { GearKey, GearOptKey } from '../data/gear';
import { Rng } from '../core/rng';
import { GEAR_ENHANCE } from '../data/materials';
import { PILOTS } from '../data/pilots';
import type { GearFx, GearSlot, PilotId, PilotMods } from '../data/pilots';
import type { Rarity, TankId } from '../data/tanks';
import { TANKS } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { gearKeyActive } from '../combat/loadout';

export { GEAR_RARITY_MIN };

export interface GearOpt {
  k: GearOptKey;
  /** 幅の中の位置 0〜1 */
  q: number;
}
export interface GearItem {
  isNew?: boolean;
  uid: string;
  id: PilotId;
  /** 装備レベル 1〜5（数値の倍率。落ちた所で決まる） */
  lv: number;
  /** 主効果の幅の中の位置 0〜1 */
  q: number;
  /** ランダムオプション 1〜3個 */
  opts: GearOpt[];
  /** ロック（売れない） */
  lock?: boolean;
  /** 強化値（+0〜+10。強化石・輝石で上げる。DECISIONS 174） */
  plus?: number;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** 装備の部位（武器・防具・装飾品。DECISIONS 306） */
export function gearSlot(g: { id: PilotId }): GearSlot {
  return PILOTS[g.id].slot;
}
/** 装備レベル（1〜5） */
export function gearLv(g: { lv?: number }): number {
  return Math.max(1, Math.min(GEAR_MAX_LV, Math.floor(g.lv ?? 1)));
}
export function lvMult(lv: number): number {
  return GEAR_LV_MULT[Math.max(1, Math.min(GEAR_MAX_LV, Math.floor(lv))) - 1];
}

/** 強化値（+0〜+10） */
export function gearPlus(g: GearItem): number {
  return Math.max(0, Math.min(GEAR_ENHANCE.max, Math.floor(g.plus ?? 0)));
}
/** +1 ごとに足す量（絶対値。DECISIONS 331）：Lv1 の最高値 × 比率を、単位に合わせてきりのいい数に丸める（3% 以上は 1% 刻み） */
export function plusStep(k: GearKey, lv1Max: number, ratio: number): number {
  const v = lv1Max * ratio;
  const unit = GEAR_KEY[k].unit;
  if (unit === 'int') return Math.max(1, Math.round(v));
  if (unit === 'abs') return Math.max(0.01, Math.round(v * 100) / 100);
  // 3% 以上は 1% 刻み、それより小さいものは 0.5% 刻み
  return v >= 0.03 ? Math.round(v * 100 + 1e-9) / 100 : Math.max(0.005, Math.round(v / 0.005 + 1e-9) * 0.005);
}
export function mainStep(id: PilotId): number {
  const m = GEAR_MAIN[id];
  return isUniqueKey(m.key) ? 0 : plusStep(m.key, m.max, GEAR_ENHANCE.mainStep);
}
/** その種類を主効果に持つ装備（無ければ undefined） */
const MAIN_OF_KEY = new Map<GearKey, PilotId>((Object.keys(GEAR_MAIN) as PilotId[]).map((id) => [GEAR_MAIN[id].key, id]));
/** オプションの +1 ごとの量：主効果の強化の量のちょうど半分（DECISIONS 332）。主効果に無い種類は、主効果だった場合の半分 */
export function optStep(k: GearOptKey): number {
  const r = GEAR_OPT[k];
  if (!r) return 0;
  const id = MAIN_OF_KEY.get(k);
  if (id) return mainStep(id) * GEAR_ENHANCE.subStep;
  const v = plusStep(k, r.max, GEAR_ENHANCE.mainStep) * GEAR_ENHANCE.subStep;
  return GEAR_KEY[k].unit === 'int' ? Math.max(1, Math.round(v)) : v;
}

/** 主効果の量（強化値 plus を指定すると、その強化値のときの量） */
export function mainValue(g: GearItem, plus: number = gearPlus(g)): number {
  const m = GEAR_MAIN[g.id];
  // 伝説の装備の固有効果は数値が固定（レベル・強化で伸びない。DECISIONS 316）
  if (isUniqueKey(m.key)) return m.max;
  return (m.min + (m.max - m.min) * g.q) * lvMult(gearLv(g)) + mainStep(g.id) * plus;
}
/** オプションの量 */
export function optValue(o: GearOpt, lv = 1, plus = 0): number {
  const r = GEAR_OPT[o.k];
  return r ? (r.min + (r.max - r.min) * o.q) * lvMult(lv) + optStep(o.k) * plus : 0;
}
/** 基礎性能（武器＝攻撃力・防具＝防御力。装飾品は null） */
export function baseBonus(g: GearItem, plus: number = gearPlus(g)): { k: GearKey; v: number } | null {
  const b = GEAR_BASE[gearSlot(g)];
  return b ? { k: b.key, v: b.value * lvMult(gearLv(g)) + plusStep(b.key, b.value, GEAR_ENHANCE.baseStep) * plus } : null;
}

/** 次の強化（+p → +p+1）の費用。最大なら null */
export function enhanceCost(g: GearItem): { stone: number; gem: number; coins: number } | null {
  const p = gearPlus(g);
  if (p >= GEAR_ENHANCE.max) return null;
  return { stone: GEAR_ENHANCE.stoneBase + p, gem: Math.max(0, p - (GEAR_ENHANCE.gemFrom - 1)), coins: GEAR_ENHANCE.coinPerPlus * (p + 1) };
}
/** これまでに使った強化石・輝石（売ったとき・作り直しの払い戻しに） */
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

/** 効果の名前（職業専用は【職業】付き） */
export function effectLabel(k: GearKey): string {
  const d = GEAR_KEY[k];
  return d.cls ? `【${d.cls}】${d.label}` : d.label;
}
/** 効果の量だけ（例：+28%・+0.40・+20） */
export function effectAmount(k: GearKey, v: number): string {
  const d = GEAR_KEY[k];
  // 10% 未満は小数1けたまで（強化で少し伸びたのが見えるように。DECISIONS 325）
  if (d.unit === '%') {
    const pct = v * 100;
    return `${d.sign}${Math.abs(pct) < 10 ? String(Math.round(pct * 10) / 10) : Math.round(pct)}%`;
  }
  if (d.unit === 'int') return `${d.sign}${Math.round(v)}`;
  if (d.unit === 'def') return `${d.sign}${Math.round(v * GEAR_DEF_POINTS)}`;
  if (d.unit === 'turn') return `${d.sign === '-' ? '−' : '+'}${Math.round(v)}手番`;
  return `${d.sign}${v.toFixed(2)}`;
}
/** 効果の量の表記（例：移動エネルギー +28%、ヘッドショット威力 +0.40） */
export function effectText(k: GearKey, v: number): string {
  return `${effectLabel(k)} ${effectAmount(k, v)}`;
}
export function mainText(g: GearItem, plus: number = gearPlus(g)): string {
  return effectText(GEAR_MAIN[g.id].key, mainValue(g, plus));
}
export function optText(g: GearItem, o: GearOpt, plus: number = gearPlus(g)): string {
  return effectText(o.k, optValue(o, gearLv(g), plus));
}
export function baseText(g: GearItem, plus: number = gearPlus(g)): string | null {
  const b = baseBonus(g, plus);
  return b ? effectText(b.k, b.v) : null;
}
/** 名前に付ける強化値（+0 は空） */
export function plusLabel(g: GearItem): string {
  const p = gearPlus(g);
  return p > 0 ? ` +${p}` : '';
}
/** 短い表記（カード用）：主効果の数字だけ */
export function mainShort(g: GearItem): string {
  return effectAmount(GEAR_MAIN[g.id].key, mainValue(g));
}

/**
 * 強さの点数（レアリティを決める）：主効果の値 × 係数 ＋ Σ オプションの値 × 係数。
 * Lv1・強化前の値で数える（レベルや強化でレアリティは変わらない）。係数は data/gear.ts。
 */
export function gearPower(g: Pick<GearItem, 'id' | 'q' | 'opts'>): number {
  const m = GEAR_MAIN[g.id];
  let s = (m.min + (m.max - m.min) * g.q) * mainCoef(g.id);
  for (const o of g.opts) s += optValue(o) * optCoef(o.k);
  return s;
}
export function gearRarity(g: Pick<GearItem, 'id' | 'q' | 'opts'>): Rarity {
  if (PILOTS[g.id].legend) return 'SSR';
  const s = gearPower(g);
  return s >= GEAR_RARITY_MIN.SSR ? 'SSR' : s >= GEAR_RARITY_MIN.SR ? 'SR' : 'R';
}
/** 並べ替え用の強さ：強さの点数 × 装備レベルの倍率 ＋ 強化で足した量の点数 */
export function gearScore(g: GearItem, tank?: TankId): number {
  // レアリティは個体に固定。編成で使う点数だけ、本人に効かない職業効果を外す。
  const lv = gearLv(g), plus = gearPlus(g);
  const m = GEAR_MAIN[g.id];
  const active = (k: GearKey) => !tank || gearKeyActive(k, tank);
  let score = active(m.key) ? ((m.min + (m.max - m.min) * g.q) * lvMult(lv) + mainStep(g.id) * plus) * mainCoef(g.id) : 0;
  for (const o of g.opts) if (active(o.k)) score += optValue(o, lv, plus) * optCoef(o.k);
  return score;
}

/** その部位のオプションのくじの表（主効果と同じ種類は出ない） */
export function optPool(id: PilotId): { k: GearOptKey; w: number }[] {
  const col = GEAR_SLOT_INDEX[PILOTS[id].slot];
  const main = GEAR_MAIN[id].key;
  return (Object.keys(GEAR_OPT) as GearOptKey[]).filter((k) => k !== main && GEAR_OPT[k].w[col] > 0).map((k) => ({ k, w: GEAR_OPT[k].w[col] }));
}

/**
 * 新しい個体を作る。rarity を指定すると、強さの点数がそのレアリティに入るまでくじを引き直す（決定論的）。
 * オプションの数は 1〜3 のくじ（多いほど強さの点数が上がりやすい）。lv：装備レベル（落ちた所で決まる）。
 */
export function rollGear(id: PilotId, rng: Rng, uid: string, rarity?: Rarity, lv = 1): GearItem {
  const L = Math.max(1, Math.min(GEAR_MAX_LV, Math.floor(lv)));
  let best: GearItem | null = null;
  const target = rarity === 'SSR' ? GEAR_RARITY_MIN.SSR + 4 : rarity === 'SR' ? (GEAR_RARITY_MIN.SR + GEAR_RARITY_MIN.SSR) / 2 : GEAR_RARITY_MIN.SR - 8;
  for (let tries = 0; tries < 300; tries++) {
    const g = rollOnce(id, rng, uid, L);
    if (!rarity || gearRarity(g) === rarity) return g;
    if (!best || Math.abs(gearPower(g) - target) < Math.abs(gearPower(best) - target)) best = g;
  }
  return best!;
}

function rollOnce(id: PilotId, rng: Rng, uid: string, lv: number): GearItem {
  const q = round(rng.next(), 3);
  const [lo, hi] = GEAR_OPT_COUNT;
  const n = lo + Math.floor(rng.next() * (hi - lo + 1));
  const pool = optPool(id);
  const opts: GearOpt[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    let r = rng.next() * pool.reduce((a, p) => a + p.w, 0);
    let idx = 0;
    while (idx < pool.length - 1 && r >= pool[idx].w) r -= pool[idx++].w;
    const k = pool.splice(idx, 1)[0].k;
    opts.push({ k, q: round(rng.next(), 3) });
  }
  return { uid, id, lv, q, opts };
}

export type GearBonuses = Partial<Record<GearKey, number>>;

/** 1つの装備の効果の合計（基礎性能＋主効果＋オプション。同じ種類は足す） */
export function gearBonuses(g: GearItem): GearBonuses {
  const out: GearBonuses = {};
  const plus = gearPlus(g);
  const add = (k: GearKey, v: number) => (out[k] = (out[k] ?? 0) + v);
  const b = baseBonus(g, plus);
  if (b) add(b.k, b.v);
  add(GEAR_MAIN[g.id].key, mainValue(g, plus));
  for (const o of g.opts) add(o.k, optValue(o, gearLv(g), plus));
  return out;
}
/** いくつかの装備（武器・防具・装飾品）の効果を足し算でまとめる */
export function sumBonuses(list: readonly GearBonuses[]): GearBonuses {
  const out: GearBonuses = {};
  for (const b of list) for (const k of Object.keys(b) as GearKey[]) out[k] = (out[k] ?? 0) + b[k]!;
  return out;
}

/**
 * 効果の合計 → 戦闘で使う補正（effectiveTankDef が使う形）。上限はここでかける（GEAR_CAP）。
 * 防御力と瀕死時の軽減は合わせて −40% まで。条件の上乗せ（ボス・状態異常・瀕死・連鎖時・近距離）は戦闘で合計して +40% まで。
 */
export function bonusesToMods(b: GearBonuses): PilotMods {
  const m: PilotMods = {};
  const C = GEAR_CAP;
  if (b.hp) m.hpMult = 1 + Math.min(C.hp, b.hp);
  if (b.atk) m.firepowerMult = 1 + Math.min(C.atk, b.atk);
  const def = Math.min(C.def, b.def ?? 0);
  // 防御力は数値で足す（DECISIONS 386）
  if (def) m.defenseAdd = Math.round(def * GEAR_DEF_POINTS);
  if (b.spd) m.delayMult = 1 / (1 + Math.min(C.spd, b.spd));
  if (b.move) m.moveRangeMult = 1 + Math.min(C.move, b.move);
  if (b.guide) m.guideMult = 1 + Math.min(C.guide, b.guide);
  if (b.wind) m.windScale = 1 - Math.min(C.wind, b.wind);
  if (b.weak) m.weakPointBonus = Math.min(C.weak, b.weak);
  if (b.crater) m.craterMult = 1 + Math.min(C.crater, b.crater);
  if (b.hookCost) m.hookCostMult = 1 - Math.min(C.hookCost, b.hookCost);
  if (b.hookRange) m.hookRangeMult = 1 + Math.min(C.hookRange, b.hookRange);
  if (b.support) m.supportMult = 1 + Math.min(C.support, b.support);
  if (b.c_guard) m.interceptMult = 1 + b.c_guard;
  if (b.c_archer) m.archerHeadAdd = b.c_archer;
  if (b.c_mage) m.homingRangeMult = 1 + b.c_mage;
  if (b.c_alch) m.markBonusAdd = b.c_alch;
  if (b.c_gun) m.gunDelayCut = b.c_gun;
  if (b.c_thief) m.refundMoveAdd = b.c_thief;
  if (b.c_cleric) m.healHaste = b.c_cleric;
  const fx: GearFx = {};
  const set = (k: keyof GearFx, v: number | undefined) => {
    if (v && v > 0) fx[k] = v;
  };
  set('boss', b.boss);
  set('status', b.status);
  set('lowAtk', b.lowAtk);
  set('lowDef', Math.min(C.def - def, b.lowDef ?? 0));
  set('chainDmg', b.chainDmg);
  set('chainPow', Math.min(C.chainPow, b.chainPow ?? 0));
  set('blast', Math.min(C.blast, b.blast ?? 0));
  set('area', Math.min(C.area, b.area ?? 0));
  set('dot', b.dot);
  set('healRecv', Math.min(C.healRecv, b.healRecv ?? 0));
  set('killHeal', Math.min(C.killHeal, b.killHeal ?? 0));
  set('far', Math.min(C.far, b.far ?? 0));
  set('near', b.near);
  // 固有効果（伝説の装備。1人1つまでは activeBonuses で済み）
  set('uDuration', b.u_duration);
  set('uCleanse', b.u_cleanse);
  set('uKillCd', b.u_killCd);
  set('uHeadCd', b.u_headCd);
  set('uHeadStreak', b.u_headStreak);
  if (Object.keys(fx).length) m.fx = fx;
  return m;
}

/** 1つの装備の補正 */
export function gearMods(g: GearItem): PilotMods {
  return bonusesToMods(gearBonuses(g));
}
/** 閃きは装備の追加効果から本人に有効なものを抽選。装備の入れ替えに影響されない。 */
export function insightKeys(tank: TankId): GearOptKey[] {
  const skills = TANKS[tank].weapons.map(id => WEAPONS[id]);
  const shots = skills.filter(w => w.muzzleSpeed > 0 && !w.melee && !w.instant && !w.guard && !w.leap && !w.revive);
  return (Object.keys(GEAR_OPT) as GearOptKey[]).filter(k => {
    switch (k) {
      case 'support': return skills.some(w => w.warhead.heal || w.warhead.buff || w.warhead.zone?.kind === 'heal');
      case 'dot': return skills.some(w => w.warhead.poison || w.warhead.zone?.kind === 'fire' || w.warhead.zone?.kind === 'miasma');
      case 'area': return skills.some(w => w.warhead.zone || w.warhead.pull);
      case 'blast': return shots.some(w => w.warhead.blastRadius > 0 && w.warhead.damage > 0);
      case 'crater': return shots.some(w => w.warhead.craterRadius > 0);
      case 'wind': return shots.some(w => w.windFactor > 0);
      case 'weak':
      case 'chainDmg':
      case 'far': return shots.some(w => w.warhead.damage > 0);
      default: return gearKeyActive(k, tank);
    }
  });
}
export function sanitizeInsight(raw: unknown, tank: TankId): GearOpt | undefined {
  const o = raw as Partial<GearOpt> | undefined;
  return o?.k && insightKeys(tank).includes(o.k) && typeof o.q === 'number' && o.q >= 0 && o.q <= 1
    ? { k: o.k, q: o.q } : undefined;
}
export function insightText(o: GearOpt): string {
  return effectText(o.k, optValue(o, TRAINING.optionLevel));
}
export function gearSetBonuses(items: readonly GearItem[], insight?: GearOpt): GearBonuses {
  const bs = activeBonuses(items);
  if (insight) bs.push({ [insight.k]: optValue(insight, TRAINING.optionLevel) });
  return sumBonuses(bs);
}
/** 3部位と閃きの合計に既存の上限を適用。 */
export function gearSetMods(items: readonly GearItem[], insight?: GearOpt): PilotMods | undefined {
  if (!items.length && !insight) return undefined;
  return bonusesToMods(gearSetBonuses(items, insight));
}
/**
 * 部位ごとの効果。固有効果（伝説の装備）は1人1つまで：武器 → 防具 → 装飾品の順で最初の1つだけ効く（DECISIONS 316）。
 * 効かない方も、基礎性能とオプションは効く。
 */
export function activeBonuses(items: readonly GearItem[]): GearBonuses[] {
  const sorted = [...items].sort((a, b) => GEAR_SLOT_INDEX[gearSlot(a)] - GEAR_SLOT_INDEX[gearSlot(b)]);
  let used = false;
  return sorted.map((g) => {
    const b = gearBonuses(g);
    const k = GEAR_MAIN[g.id].key;
    if (isUniqueKey(k)) {
      if (used) delete b[k];
      used = true;
    }
    return b;
  });
}
/** その装備の固有効果が、一緒に付けている物のせいで効いていないか */
export function uniqueInactive(g: GearItem, items: readonly GearItem[]): boolean {
  if (!isUniqueKey(GEAR_MAIN[g.id].key)) return false;
  const first = [...items].filter((x) => isUniqueKey(GEAR_MAIN[x.id].key)).sort((a, b) => GEAR_SLOT_INDEX[gearSlot(a)] - GEAR_SLOT_INDEX[gearSlot(b)])[0];
  return !!first && first.uid !== g.uid;
}

export function sellPrice(g: GearItem): number {
  return Math.round(GEAR_SELL[gearRarity(g)] * lvMult(gearLv(g)));
}

/** 読み戻し：壊れた値を捨てる（古い形の装備＝装備レベルの無い物は null。作り直しでリセット済み） */
export function sanitizeGear(raw: unknown): GearItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<GearItem>;
  if (typeof r.uid !== 'string' || !r.id || !(r.id in PILOTS)) return null;
  if (typeof r.lv !== 'number' || !Array.isArray(r.opts)) return null;
  const q01 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5);
  const main = GEAR_MAIN[r.id].key;
  const seen = new Set<string>();
  const opts = r.opts
    .filter((o): o is GearOpt => !!o && typeof o === 'object' && typeof o.k === 'string' && o.k in GEAR_OPT && o.k !== main && !seen.has(o.k) && !!seen.add(o.k))
    .slice(0, GEAR_OPT_COUNT[1])
    .map((o) => ({ k: o.k, q: q01(o.q) }));
  const plus = typeof r.plus === 'number' && Number.isFinite(r.plus) ? Math.max(0, Math.min(GEAR_ENHANCE.max, Math.floor(r.plus))) : 0;
  return { uid: r.uid, id: r.id, lv: gearLv(r), q: q01(r.q), opts, ...(r.isNew === true ? { isNew: true } : {}), ...(r.lock ? { lock: true } : {}), ...(plus > 0 ? { plus } : {}) };
}

/** 効果の合計を読める文に（遠征の詳細など）。上限がかかる物は上限の値で */
export function bonusSummary(b: GearBonuses): string[] {
  const capped: GearBonuses = { ...b };
  const C = GEAR_CAP;
  if (capped.atk) capped.atk = Math.min(C.atk, capped.atk);
  if (capped.def) capped.def = Math.min(C.def, capped.def);
  for (const k of ['healRecv', 'killHeal', 'blast', 'area'] as const) if (capped[k]) capped[k] = Math.min(C[k], capped[k]!);
  return (Object.keys(GEAR_KEY) as GearKey[]).filter((k) => capped[k]).map((k) => effectText(k, capped[k]!));
}

/** 装備の種類の主効果の幅（Lv1。ガチャ・ショップの紹介など） */
export function mainRangeText(id: PilotId): string {
  const m = GEAR_MAIN[id];
  return `${effectText(m.key, m.min)}〜${effectAmount(m.key, m.max)}`;
}

/**
 * 錬成石で装備を再抽選する（DECISIONS 419）。uid・装備レベル・強化値・鍵はそのまま。
 * values：主効果とオプションの数値だけ引き直す（オプションの種類と数は同じ）。
 * options：オプションの数・種類と、主効果も含めたすべての数値を引き直す。
 * 強さの点数が変わるので、レアリティも変わることがある（伝説の装備はいつも SSR）。
 */
export function rerollGearContent(g: GearItem, rng: Rng, mode: 'values' | 'options'): void {
  if (mode === 'values') {
    g.q = round(rng.next(), 3);
    for (const o of g.opts) o.q = round(rng.next(), 3);
    return;
  }
  const fresh = rollOnce(g.id, rng, g.uid, gearLv(g));
  g.q = fresh.q;
  g.opts = fresh.opts;
}
