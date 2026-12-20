/**
 * 装備の画面の「比べる」ための計算（DECISIONS 478）。描画はしない。
 * - 今付けている物と選んだ物の効果を、同じ効果どうし1行に並べる（compareRows）
 * - 選んだ物を付けたらキャラの能力がどう変わるか（previewSlot ＋ 呼び出し側で effectiveTankDef）
 * - 強さを1本のゲージにするときの長さ（strengthFrac）
 * - 編成の装備枠に「もっと強いのが余っている」の合図を出すか（betterFreeGear）・「最強」で何か替わるか（bestWouldChange）
 */
import { gearKeyActive } from '../combat/loadout';
import { GEAR_MAIN, isUniqueKey } from '../data/gear';
import type { GearKey } from '../data/gear';
import type { GearSlot } from '../data/pilots';
import type { TankId } from '../data/tanks';
import { baseBonus, gearLv, gearPlus, gearScore, gearSlot, mainValue, optValue } from './gear';
import type { GearItem } from './gear';
import { bestGearPlan, equippedBy, gearById, slotEquip } from './collection';
import type { SaveData, TeamSlot } from './collection';
import { GEAR_SLOTS } from '../data/pilots';

/** 比べる1行：効果の種類と、今（付けている物）と選んだ物の値。持っていない側は 0 */
export interface CompareRow {
  k: GearKey;
  now: number;
  next: number;
  /** このキャラに効く効果か（職業の仕組みの効果は、持たないキャラには効かない） */
  active: boolean;
  /** 伝説の固有効果（数値でなく「あるか無いか」で比べる） */
  unique: boolean;
}

/** 1つの装備の効果を、種類ごとの値にまとめる（基礎性能・主効果・オプション。同じ種類は足す） */
export function gearEffects(g: GearItem | undefined): Map<GearKey, number> {
  const m = new Map<GearKey, number>();
  if (!g) return m;
  const add = (k: GearKey, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const b = baseBonus(g);
  if (b) add(b.k, b.v);
  add(GEAR_MAIN[g.id].key, mainValue(g));
  const lv = gearLv(g);
  const plus = gearPlus(g);
  for (const o of g.opts) add(o.k, optValue(o, lv, plus));
  return m;
}

/**
 * 今の装備と選んだ装備を並べる行。並びは「選んだ物の順（基礎→主→オプション）」の後に「今の物にしか無い効果」。
 * 選んだ物が今の物と同じ（または今は何も付けていない）ときは、選んだ物の効果だけ（now は 0 か同じ値）。
 */
export function compareRows(worn: GearItem | undefined, sel: GearItem | undefined, tank: TankId): CompareRow[] {
  const a = gearEffects(worn);
  const b = gearEffects(sel);
  const same = !!worn && !!sel && worn.uid === sel.uid;
  const keys: GearKey[] = [...b.keys()];
  if (!same) for (const k of a.keys()) if (!b.has(k)) keys.push(k);
  return keys.map((k) => ({
    k,
    now: a.get(k) ?? 0,
    next: b.get(k) ?? 0,
    active: gearKeyActive(k, tank),
    unique: isUniqueKey(k),
  }));
}

/** 上がる（1）・下がる（-1）・同じ（0）。効かない効果は 0 として比べる */
export function rowTrend(r: CompareRow): -1 | 0 | 1 {
  if (!r.active) return 0;
  const d = r.next - r.now;
  if (Math.abs(d) < 1e-9) return 0;
  return d > 0 ? 1 : -1;
}

/** 選んだ物をその部位に付けたとしたときの編成の枠（はずす＝null）。保存データは変えない */
export function previewSlot(save: SaveData, slot: TeamSlot, part: GearSlot, uid: string | null): TeamSlot {
  if (part === 'accessory') return { ...slot, gear: uid, pilot: uid ? gearById(save, uid)?.id ?? null : null };
  return { ...slot, [part]: uid };
}

/** 強さのゲージの長さ（0〜1）：この部位の持ち物で一番強い物を 1 にする。並べたどの札も同じものさし */
export function strengthFrac(g: GearItem | undefined, all: readonly GearItem[], tank?: TankId): number {
  if (!g) return 0;
  const top = Math.max(1e-9, ...all.filter((x) => gearSlot(x) === gearSlot(g)).map((x) => gearScore(x, tank)));
  return Math.max(0, Math.min(1, gearScore(g, tank) / top));
}

/** 札に出す矢印の数（上は＋、下は−）。差が小さければ 0、はっきり違えば2本 */
export function trendArrows(g: GearItem, worn: GearItem | undefined, tank?: TankId): number {
  if (!worn || worn.uid === g.uid) return 0;
  const a = gearScore(worn, tank);
  const b = gearScore(g, tank);
  const d = b - a;
  if (Math.abs(d) < 0.5) return 0;
  const big = Math.abs(d) >= Math.max(a, b) * 0.25;
  return (d > 0 ? 1 : -1) * (big ? 2 : 1);
}

/** 編成の枠 i のその部位に、だれも付けていない、今の物より強い装備があるか（何も付けていなければ、余りがあれば true） */
export function betterFreeGear(save: SaveData, i: number, part: GearSlot): boolean {
  const worn = gearById(save, slotEquip(save.team[i], part));
  const tank = save.team[i].tank;
  const cur = worn ? gearScore(worn, tank) : -Infinity;
  return save.gear.some((g) => gearSlot(g) === part && equippedBy(save, g.uid) < 0 && gearScore(g, tank) > cur + 0.5);
}

/** 「最強」を押すと、この枠の装備が1つでも替わるか */
export function bestWouldChange(save: SaveData, i: number): boolean {
  const plan = bestGearPlan(save, i);
  return GEAR_SLOTS.some((p) => !!plan[p] && plan[p] !== slotEquip(save.team[i], p));
}
