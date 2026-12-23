import { passiveOf } from '../data/passives';
/**
 * 対戦（プレイヤーどうしの3対3・非同期）：守りの編成の写し、相手さがし、守りの記録。DECISIONS 352。
 * 通信は net/pvpBackend.ts。ここは保存データと、届いたデータの検め（他人のデータは信用しない）だけ。
 */
import { Rng } from '../core/rng';
import { PVP } from '../data/pvp';
import { TANKS, TANK_LIST } from '../data/tanks';
import type { TankId } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import type { PilotMods } from '../data/pilots';
import { STAR_MAX, gearById, initialStars, unitById } from './collection';
import type { SaveData } from './collection';
import { traineeOf } from './training';
import { gearSetMods, sanitizeGear, sanitizeInsight } from './gear';
import type { GearItem } from './gear';
import { PROGRESSION, maxLevelFor, unitLevel } from './progression';
import { arenaOf, heroPower, holdAtGate, rankIndex } from './arena';
import type { ArenaHero, ArenaOpponent } from './arena';

/** 守りの英雄1人の写し */
export interface DefenseHero extends ArenaHero {
  skills: Partial<Record<WeaponId | 'passive', number>>;
  gear: GearItem[];
}
/** 守りの編成（サーバーに置く形） */
export interface Defense {
  v: 1;
  name: string;
  points: number;
  power: number;
  heroes: DefenseHero[];
}
/** サーバーから届いた守り（持ち主つき） */
export interface RemoteDefense extends Defense {
  uid: string;
}
/** 守りの記録（だれかが自分の守りに挑んだ結果） */
export interface DefenseLog {
  id: string;
  attackerName: string;
  /** 挑んだ人が勝ったか（false なら守り切った） */
  attackerWon: boolean;
  /** 記録された時刻（ミリ秒） */
  at: number;
  /** 挑んだ人の uid（同じ相手は1日1回だけ数える。DECISIONS 494） */
  attacker?: string;
  /** 反映したポイント（端末に残す記録だけ。同じ相手の2回目以降は 0） */
  pts?: number;
}
/** 対戦の通信まわりの保存（端末だけ） */
export interface PvpSave {
  nickname?: string;
  /** 初期候補と旧セーブの組み合わせ番号 */
  nameA?: number;
  nameB?: number;
  /** 最後に守りを送った時刻（ミリ秒） */
  sentAt?: number;
  /** ここまでの守りの記録は反映済み（ミリ秒） */
  logSeen?: number;
  /** 最近の守りの記録（画面に出す） */
  logs?: DefenseLog[];
  /** その日に数えた相手（uid と日の番号。同じ相手は1日1回だけ。DECISIONS 494） */
  counted?: { u: string; d: number }[];
  /** 「対戦のデータを消す」でオンラインをやめた（もう一度参加するまで送らない・集めない。DECISIONS 494） */
  optOut?: boolean;
}

export function pvpOf(save: SaveData): PvpSave {
  save.pvp ??= {};
  return save.pvp;
}
/** サーバーの対戦データを消したあと：オンラインをやめ、送った・数えた記録を忘れる（DECISIONS 494・675） */
export function markPvpErased(save: SaveData): void {
  const p = pvpOf(save);
  p.optOut = true;
  delete p.sentAt;
  delete p.logSeen;
  delete p.logs;
  delete p.counted;
}
export function sanitizePvp(raw: unknown): PvpSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as PvpSave;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined);
  const out: PvpSave = {};
  if (typeof r.nickname === 'string' && validName(r.nickname)) out.nickname = r.nickname;
  const a = n(r.nameA);
  const b = n(r.nameB);
  if (a !== undefined) out.nameA = a % PVP.nameA.length;
  if (b !== undefined) out.nameB = b % PVP.nameB.length;
  if (n(r.sentAt) !== undefined) out.sentAt = n(r.sentAt);
  if (n(r.logSeen) !== undefined) out.logSeen = n(r.logSeen);
  if (Array.isArray(r.logs)) out.logs = r.logs.map(sanitizeLog).filter((l): l is DefenseLog => !!l).slice(0, PVP.logKeep);
  if (Array.isArray(r.counted))
    out.counted = r.counted
      .filter((c): c is { u: string; d: number } => !!c && typeof c.u === 'string' && UID_RE.test(c.u) && typeof c.d === 'number' && Number.isFinite(c.d))
      .slice(-PVP.countedKeep);
  if (r.optOut === true) out.optOut = true;
  return out;
}

/** 自分の名前（はじめは種から決める） */
export function playerName(save: SaveData): string {
  const p = pvpOf(save);
  if (p.nickname && validName(p.nickname)) return p.nickname;
  if (p.nameA === undefined || p.nameB === undefined) {
    const rng = new Rng((0x5eed ^ Math.imul(save.nextUid + 7, 0x9e3779b1) ^ save.totalPulls) >>> 0);
    p.nameA = rng.int(0, PVP.nameA.length - 1);
    p.nameB = rng.int(0, PVP.nameB.length - 1);
  }
  return PVP.nameA[p.nameA] + PVP.nameB[p.nameB];
}
/** 名前を次の組み合わせに（前半・後半のどちらか） */
export function cycleName(save: SaveData, part: 'a' | 'b'): string {
  playerName(save);
  const p = pvpOf(save);
  if (part === 'a') p.nameA = ((p.nameA ?? 0) + 1) % PVP.nameA.length;
  else p.nameB = ((p.nameB ?? 0) + 1) % PVP.nameB.length;
  return playerName(save);
}

/** 今の編成（3人・装備・スキル）を守りの写しに */
export function buildDefense(save: SaveData): Defense | null {
  const heroes: DefenseHero[] = [];
  for (const slot of save.team) {
    const u = unitById(save, slot.unit);
    if (!u) continue;
    const gear = [slot.weapon, slot.armor, slot.gear].map((g) => gearById(save, g)).filter((g): g is GearItem => !!g);
    const insight = traineeOf(save, u.uid)?.insight;
    heroes.push({ tankId: u.tank, ...(insight && { insight: { ...insight } }), level: unitLevel(u), stars: u.stars, skills: { ...u.skills }, gear: gear.map((g) => ({ ...g, opts: g.opts.map((o) => ({ ...o })) })) });
  }
  if (heroes.length !== 3) return null;
  return { v: 1, name: playerName(save), points: arenaOf(save).points, power: heroes.reduce((a, h) => a + heroPower(h), 0), heroes };
}

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : null);

/** 届いた守りを検める（形が違う・ありえない値なら null）。他のプレイヤーのデータなので必ず通す */
export function sanitizeDefense(raw: unknown): Defense | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Defense>;
  if (r.v !== 1 || !Array.isArray(r.heroes) || r.heroes.length !== 3) return null;
  const name = typeof r.name === 'string' && validName(r.name) ? r.name : null;
  const points = num(r.points, 0, 100000);
  if (!name || points === null) return null;
  const used = new Set<TankId>();
  const heroes: DefenseHero[] = [];
  for (const h of r.heroes as Partial<DefenseHero>[]) {
    if (!h || typeof h !== 'object' || typeof h.tankId !== 'string') return null;
    const def = TANKS[h.tankId as TankId];
    // 手に入るキャラだけ（モンスター・ボスは不可）。同じキャラは1人まで
    if (!def || def.monster || def.boss || used.has(def.id) || !TANK_LIST.some((t) => t.id === def.id)) return null;
    used.add(def.id);
    const stars = num(h.stars, initialStars(def.id), STAR_MAX);
    const level = num(h.level, 1, maxLevelFor(stars ?? STAR_MAX));
    if (stars === null || level === null) return null;
    const skills: Partial<Record<WeaponId | 'passive', number>> = {};
    if (h.skills && typeof h.skills === 'object')
      for (const [w, l] of Object.entries(h.skills)) {
        const lv = num(l, 1, PROGRESSION.skillMax);
        if (w === 'passive' && passiveOf(def) && lv !== null) skills.passive = lv;
        else if (def.weapons.includes(w as WeaponId) && lv !== null) skills[w as WeaponId] = lv;
      }
    const gear: GearItem[] = [];
    if (Array.isArray(h.gear))
      for (const g of h.gear.slice(0, 3)) {
        const s = sanitizeGear(g);
        if (s) gear.push(s);
      }
    const insight = sanitizeInsight(h.insight, def.id);
    heroes.push({ tankId: def.id, level, stars, skills, gear, ...(insight && { insight }) });
  }
  return { v: 1, name, points, power: heroes.reduce((a, h) => a + heroPower(h), 0), heroes };
}
/** 名前は組み合わせのどれか（自由な文字は受け取らない） */
export function validName(s: string): boolean {
  return /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々A-Za-z0-9Ａ-Ｚａ-ｚ０-９・_]{1,10}$/u.test(s)
    && !/^[・_]+$/.test(s) && !/(運営|公式|管理者|admin|official)/i.test(s.normalize('NFKC'));
}
export function sanitizeLog(raw: unknown): DefenseLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<DefenseLog>;
  if (typeof r.id !== 'string' || typeof r.attackerName !== 'string' || !validName(r.attackerName) || typeof r.attackerWon !== 'boolean') return null;
  const at = num(r.at, 0, Number.MAX_SAFE_INTEGER);
  if (at === null) return null;
  const out: DefenseLog = { id: r.id.slice(0, 64), attackerName: r.attackerName, attackerWon: r.attackerWon, at };
  if (typeof r.attacker === 'string' && UID_RE.test(r.attacker)) out.attacker = r.attacker;
  const pts = num(r.pts, -1000, 1000);
  if (pts !== null) out.pts = pts;
  return out;
}

const UID_RE = /^[A-Za-z0-9]{1,128}$/;
/** 日の番号（日本時間の日付。同じ相手を1日1回だけ数えるため） */
export function pvpDay(ms: number): number {
  return Math.floor((ms + 9 * 3600000) / 86400000);
}

/** 守りの英雄の装備の補正 */
export function defenseHeroMods(h: DefenseHero): PilotMods | undefined {
  return gearSetMods(h.gear, h.insight);
}

/** 対戦相手の札（プレイヤーの守りなら uid つき） */
export interface PvpOpponent extends ArenaOpponent {
  uid?: string;
  heroes: (ArenaHero & { skills?: Partial<Record<WeaponId | 'passive', number>> })[];
}

/**
 * 相手さがし：届いた守り（自分の分は除く）を戦力で3つの段（挑戦しやすい・互角・格上）に分け、段ごとに種で1組選ぶ。
 * 足りない段は、今までのAIの相手（fallback）で埋める。
 */
export function pickOpponents(list: readonly RemoteDefense[], myUid: string | null, myPower: number, seed: number, fallback: readonly ArenaOpponent[]): PvpOpponent[] {
  const others = list.filter((d) => d.uid !== myUid);
  const tierOf = (p: number) => (p < myPower * 0.93 ? 0 : p > myPower * 1.07 ? 2 : 1);
  const rng = new Rng((0x7e57 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0);
  const taken = new Set<string>();
  return fallback.map((fb, tier) => {
    const pool = others.filter((d) => tierOf(d.power) === tier && !taken.has(d.uid));
    if (!pool.length) return fb;
    const d = pool[rng.int(0, pool.length - 1)];
    taken.add(d.uid);
    return { name: d.name, tier, power: d.power, uid: d.uid, heroes: d.heroes.map((h) => ({ tankId: h.tankId, level: h.level, stars: h.stars, gear: h.gear, ...(h.insight && { insight: h.insight }), skills: h.skills })) };
  });
}

/**
 * 守りの記録を反映：まだ見ていない記録ごとに、守り切ったら +、破られたら −（0 より下にはしない）。
 * 反映した記録を返す（画面で知らせる）。
 */
export function applyDefenseLogs(save: SaveData, logs: readonly DefenseLog[]): { fresh: DefenseLog[]; delta: number } {
  const p = pvpOf(save);
  const st = arenaOf(save);
  const seen = p.logSeen ?? 0;
  const fresh = logs.filter((l) => l.at > seen).map((l) => ({ ...l })).sort((a, b) => a.at - b.at);
  let delta = 0;
  const counted = p.counted ?? [];
  for (const l of fresh) {
    const p0 = st.points;
    // 同じ相手の記録は、1日（日本時間）に1回だけ数える。勝ち負けを何度も積んでポイントを動かすのを防ぐ（DECISIONS 494）
    const day = pvpDay(l.at);
    if (l.attacker && counted.some((c) => c.u === l.attacker && c.d === day)) {
      l.pts = 0;
      continue;
    }
    if (l.attacker) counted.push({ u: l.attacker, d: day });
    const before = rankIndex(st.points);
    st.points += l.attackerWon ? Math.max(-st.points, PVP.defendLose) : PVP.defendWin;
    // 守りで増えても、次のランクの手前で止まる（昇格戦。DECISIONS 464）
    holdAtGate(st, before);
    l.pts = st.points - p0;
    delta += l.pts;
  }
  // 古い日の分は捨てる（今日と昨日だけ残す）
  const lastDay = fresh.length ? pvpDay(fresh[fresh.length - 1].at) : null;
  p.counted = (lastDay === null ? counted : counted.filter((c) => c.d >= lastDay - 1)).slice(-PVP.countedKeep);
  st.best = Math.max(st.best, st.points);
  st.seasonBest = Math.max(st.seasonBest ?? 0, st.points);
  if (fresh.length) p.logSeen = fresh[fresh.length - 1].at;
  p.logs = [...fresh.reverse(), ...(p.logs ?? [])].filter((l, i, a) => a.findIndex((x) => x.id === l.id) === i).slice(0, PVP.logKeep);
  return { fresh, delta };
}
