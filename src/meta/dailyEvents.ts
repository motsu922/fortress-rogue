/**
 * 日替わりの収集イベントの記録と計算（Phaser なし・純粋な関数）。DECISIONS 470。
 * 日付は 'YYYY-MM-DD'（端末の0時で変わる。todayKey）。
 */
import { DAILY_EVENT, DAILY_EVENTS, DAILY_EVENT_KINDS, DAILY_EVENT_TIERS } from '../data/dailyEvents';
import type { DailyEventKind } from '../data/dailyEvents';
import type { ShopBag } from '../data/shop';
import { MOBS } from '../data/swarm';
import type { MobKind } from '../data/swarm';
import type { TankId } from '../data/tanks';
import type { SaveData } from './collection';
import { giveBag, todayKey } from './shop';

export interface DailyEventState {
  /** この日の記録 */
  day: string;
  /** 今日入った回数 */
  used: number;
  /** 今日、広告で足した回数 */
  ads: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function sanitizeDailyEvent(raw: unknown): DailyEventState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0);
  return {
    day: typeof r.day === 'string' && DAY_RE.test(r.day) ? r.day : '',
    used: int(r.used, 99),
    ads: int(r.ads, DAILY_EVENT.adPerDay),
  };
}

/** 今日の記録（日が変わっていれば戻す） */
export function dailyEventOf(save: SaveData, day: string = todayKey()): DailyEventState {
  if (!save.dailyEvent || save.dailyEvent.day !== day) save.dailyEvent = { day, used: 0, ads: 0 };
  return save.dailyEvent;
}

/** 今日開いているイベント（土日は全部） */
export function dailyEventKinds(d: Date = new Date()): DailyEventKind[] {
  const k = DAILY_EVENT.week[d.getDay()];
  return k ? [k] : [...DAILY_EVENT_KINDS];
}

/** 今日あと何回入れるか */
export function dailyEventLeft(save: SaveData, day: string = todayKey()): number {
  const st = dailyEventOf(save, day);
  return Math.max(0, DAILY_EVENT.perDay + st.ads - st.used);
}
/** 今日あと何回、広告で回数を足せるか */
export function dailyEventAdLeft(save: SaveData, day: string = todayKey()): number {
  return Math.max(0, DAILY_EVENT.adPerDay - dailyEventOf(save, day).ads);
}
/** 広告を見終えた：回数を1つ足す（今日の分を使い切っていれば false） */
export function addDailyEventAd(save: SaveData, day: string = todayKey()): boolean {
  if (dailyEventAdLeft(save, day) <= 0) return false;
  dailyEventOf(save, day).ads++;
  return true;
}
/** 入場：回数を1つ使う（残っていなければ false。負けても戻らない） */
export function spendDailyEvent(save: SaveData, day: string = todayKey()): boolean {
  if (dailyEventLeft(save, day) <= 0) return false;
  dailyEventOf(save, day).used++;
  return true;
}

export interface DailyEventEnemy {
  tankId: TankId;
  mob: MobKind;
  wave: number;
  mobScale: number;
  splitFrom?: number;
}

/** 戦闘の敵の並び：群れが DAILY_EVENT.waves 波。宝箱（ミミック）は波に分けて置く */
export function dailyEventEnemies(kind: DailyEventKind, tier: number): DailyEventEnemy[] {
  const ev = DAILY_EVENTS[kind];
  const t = DAILY_EVENT_TIERS[tier] ?? DAILY_EVENT_TIERS[0];
  const out: DailyEventEnemy[] = [];
  const push = (mob: MobKind, wave: number) => {
    out.push({ tankId: MOBS[mob].look, mob, wave, mobScale: t.mobScale });
    // 分かれる雑魚（キングスライム）：子を親のすぐ後ろに（親が倒れるまで出てこない）
    const sp = MOBS[mob].split;
    if (sp) for (let j = 1; j <= sp.count; j++) out.push({ tankId: MOBS[sp.kind].look, mob: sp.kind, wave, mobScale: t.mobScale, splitFrom: -j });
  };
  const mimics = ev.mimics?.[tier] ?? 0;
  let k = 0;
  for (let w = 0; w < DAILY_EVENT.waves; w++) {
    // 最後の波ほど少し多い
    const n = t.perWave + (w === DAILY_EVENT.waves - 1 ? 1 : 0);
    for (let i = 0; i < n; i++) push(ev.mobs[k++ % ev.mobs.length], w);
    // ミミックは波ごとに順に配る（2体なら1波目・2波目）
    for (let m = w; m < mimics; m += DAILY_EVENT.waves) push('mimic', w);
    // 宝晶の大発生（DECISIONS 478）：強い段は最後の波に晶王竜（子分のトカゲつき）
    if (ev.kingFrom !== undefined && tier >= ev.kingFrom && w === DAILY_EVENT.waves - 1) {
      push('crystal_king', w);
      const calls = MOBS.crystal_king.rare?.calls;
      if (calls) for (let j = 0; j < calls.count; j++) push(calls.kind, w);
    }
  }
  return out;
}

/** 倒した数と全体の数（宝箱と、分かれて出てくる子は数えない） */
export function dailyEventKills(tanks: readonly { team: number; alive: boolean; dormant?: boolean; splitParent?: number; mob?: { kind: MobKind } }[]): { killed: number; total: number } {
  const counted = tanks.filter((t) => t.team !== 0 && t.splitParent === undefined && !(t.mob && MOBS[t.mob.kind].treasure));
  return { killed: counted.filter((t) => !t.alive && !t.dormant).length, total: counted.length };
}

/** 報酬：勝てば満額、負けたら倒した割合（切り捨て） */
export function dailyEventPayout(kind: DailyEventKind, tier: number, win: boolean, killed: number, total: number): ShopBag {
  const full = DAILY_EVENTS[kind].reward[tier] ?? {};
  const ratio = win ? 1 : total > 0 ? Math.max(0, Math.min(1, killed / total)) : 0;
  const out: ShopBag = {};
  for (const [k, n] of Object.entries(full) as [keyof ShopBag, number][]) {
    const v = Math.floor(n * ratio);
    if (v > 0) out[k] = v;
  }
  return out;
}

/** 結果を記録（入場で回数を払った戦闘だけ）。受け取った報酬 */
export function recordDailyEvent(save: SaveData, kind: DailyEventKind, tier: number, win: boolean, killed: number, total: number): ShopBag {
  const bag = dailyEventPayout(kind, tier, win, killed, total);
  giveBag(save, bag);
  return bag;
}
