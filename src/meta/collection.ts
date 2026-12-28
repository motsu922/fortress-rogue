import { passiveOf } from '../data/passives';
import { migrateLegacyXp, sanitizeSkills, skillPointsLeft, skillPointsSpent, soulValue } from './progression';
import { isArtisan } from '../data/workshop';
import { WORKS } from '../data/life';
import { endOldWork, recallWorker, sanitizeLife, type LifeState } from './life';
import { finishArtisanTraining, sanitizeTraining, traineeOf } from './training';
import type { TrainingState } from './training';
import { gearSetBonuses, enhanceRefund, enhanceSpent, gearScore, gearSetMods, gearSlot, rollGear, sanitizeGear, sellPrice } from './gear';
import { GEAR_MAIN, isUniqueKey } from '../data/gear';
import { GEAR_SLOTS } from '../data/pilots';
import { Rng, hashSeed } from '../core/rng';
import { MATERIALS } from '../data/materials';
import type { MaterialId } from '../data/materials';
import type { GearBonuses, GearItem } from './gear';
import type { Rarity } from '../data/tanks';
import type { PilotMods } from '../data/pilots';
import { sanitizeRun } from './expedition';
import { sanitizeStory } from './story';
import { sanitizeTutorial } from './tutorial';
import type { TutorialSave } from './tutorial';
import type { StoryProgress } from './story';
import { sanitizeArena } from './arena';
import { sanitizePvp } from './pvp';
import type { PvpSave } from './pvp';
import { sanitizeShop } from './shop';
import { sanitizeDaily } from './daily';
import type { DailyState } from './daily';
import type { ShopState } from './shop';
import type { ArenaState } from './arena';
import type { EventState } from './events';
import { sanitizeEvent } from './events';
import type { DailyEventState } from './dailyEvents';
import { sanitizeDailyEvent } from './dailyEvents';
import type { CodexState } from './codex';
import { sanitizeCodex } from './codex';
import type { InboxState } from './inbox';
import { sanitizeInbox } from './inbox';
import { sanitizeOrb } from '../data/orb';
import type { OrbState } from '../data/orb';
import type { RunState } from './expedition';
import { sanitizeRewardState } from './expeditionRewards';
import type { ExpeditionRewardState } from './expeditionRewards';
import { GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import type { GearSlot, PilotId } from '../data/pilots';
import { HERO_LIST, RETIRED_TO, TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { LIMIT_BREAK_MAX } from '../combat/loadout';
import type { WeaponId } from '../data/weapons';

export const TEAM_SIZE = 3;

/** 編成の1枠：所持キャラ1体（unit＝個体ID）と装備。tank はその個体の職業（表示・互換用） */
export interface TeamSlot {
  tank: TankId;
  /** 装飾品の種類（表示・互換用）。実体は gear（個体ID） */
  pilot: PilotId | null;
  unit?: string;
  /** 装飾品（個体ID）。武器・防具が入る前からの名前のまま（保存データの互換。DECISIONS 306） */
  gear?: string | null;
  /** 武器（個体ID） */
  weapon?: string | null;
  /** 防具（個体ID） */
  armor?: string | null;
}

/** 編成の枠の、その部位の装備（個体ID） */
export function slotEquip(slot: TeamSlot, part: GearSlot): string | null {
  return (part === 'accessory' ? slot.gear : slot[part]) ?? null;
}
/** その装備を付けている編成の枠（いなければ -1） */
export function equippedBy(save: SaveData, uid: string): number {
  return save.team.findIndex((t) => t.gear === uid || t.weapon === uid || t.armor === uid);
}
/**
 * 編成の枠 i のその部位に装備を付ける（uid が null ならはずす）。
 * 他の枠が付けていた物なら、そちらからはずして付け替える。
 */
export function equipGear(save: SaveData, i: number, part: GearSlot, uid: string | null): void {
  const g = uid ? gearById(save, uid) : undefined;
  if (uid && (!g || gearSlot(g) !== part)) return;
  const set = (t: TeamSlot, v: string | null): TeamSlot =>
    part === 'accessory' ? { ...t, gear: v, pilot: v ? gearById(save, v)!.id : null } : { ...t, [part]: v };
  if (uid) {
    const j = equippedBy(save, uid);
    if (j >= 0 && j !== i) save.team[j] = set(save.team[j], null);
  }
  save.team[i] = set(save.team[i], uid);
}

/**
 * 「最強」ボタン（DECISIONS 430）：編成の枠 i に、部位ごとに一番強い装備を選ぶ。
 * 候補は、ほかの枠が付けていない装備（この枠が今付けている物も含む）。強さは装備の画面の ▲▼ と同じ点数（gearScore）。
 * 伝説の固有効果は1人1つまでしか効かないので、固有効果の装備は多くても1つにして、合計の点数が一番高い組み合わせにする。
 */
export function bestGearPlan(save: SaveData, i: number): Record<GearSlot, string | null> {
  const free = save.gear.filter((g) => {
    const j = equippedBy(save, g.uid);
    return j < 0 || j === i;
  });
  const uniq = (g: GearItem) => isUniqueKey(GEAR_MAIN[g.id].key);
  const slot = save.team[i];
  const tops = new Map<string, { item: GearItem; score: number }>();
  for (const item of free) {
    const part = gearSlot(item);
    const key = part + uniq(item);
    const score = gearScore(item, slot.tank);
    const prev = tops.get(key);
    if (!prev || score > prev.score || (score === prev.score && item.uid === slotEquip(slot, part))) {
      tops.set(key, { item, score });
    }
  }
  let best: Record<GearSlot, GearItem | null> | null = null;
  let bestScore = -Infinity;
  // 固有効果の装備を「どの部位にも付けない」か「1つの部位だけに付ける」かを全部くらべる
  for (const uPart of [null, ...GEAR_SLOTS] as (GearSlot | null)[]) {
    const pick = {} as Record<GearSlot, GearItem | null>;
    let score = 0;
    let ok = true;
    for (const part of GEAR_SLOTS) {
      const top = tops.get(part + (part === uPart));
      const g = top?.item ?? null;
      if (part === uPart && !g) ok = false;
      pick[part] = g;
      score += top?.score ?? 0;
    }
    if (ok && score > bestScore) {
      best = pick;
      bestScore = score;
    }
  }
  const out = {} as Record<GearSlot, string | null>;
  for (const part of GEAR_SLOTS) out[part] = best?.[part]?.uid ?? null;
  return out;
}
/** 「最強」を付ける。付けられる物が無い部位は今のまま。変わった部位の数を返す */
export function equipBest(save: SaveData, i: number): number {
  const plan = bestGearPlan(save, i);
  let changed = 0;
  for (const part of GEAR_SLOTS) {
    const uid = plan[part];
    if (!uid || slotEquip(save.team[i], part) === uid) continue;
    equipGear(save, i, part, uid);
    changed++;
  }
  return changed;
}

/**
 * 英雄は種類ごとに1人。2回目以降に手に入れた分は魂として持つ。
 * 星：入手時は R=★3・SR=★4・SSR=★5。★6 の上は赤星1〜6（stars の 7〜12）。融合の決まりは progression.ts。
 */
export interface HeroUnit {
  isNew?: boolean;
  uid: string;
  tank: TankId;
  xp: number;
  stars: number;
  skills: Partial<Record<WeaponId | 'passive', number>>;
}
/** 星の上限（★6 の上に赤星1〜6 → 6+6） */
export const STAR_MAX = 12;
/** ★の上限（これより上は赤星） */
export const GOLD_STAR_MAX = 6;
/** 入手したときの星（レアリティで決まる） */
export const INITIAL_STARS: Record<'R' | 'SR' | 'SSR', number> = { R: 3, SR: 4, SSR: 5 };
export const initialStars = (tank: TankId): number => INITIAL_STARS[TANKS[tank].rarity];
/** 星の表記：★1〜★6、その上は 赤★1〜赤★6 */
export const starLabel = (stars: number): string => (stars > GOLD_STAR_MAX ? `赤★${stars - GOLD_STAR_MAX}` : `★${stars}`);

/** はじめの仲間 */
export const STARTER_TEAM: TankId[] = ['storm', 'guardian', 'medic'];

/** プレイヤーの所持状況（シリアライズ可能なプレーンオブジェクト） */
export interface SaveData {
  life?: LifeState;
  /** 生活専任の2人。以前の育成値を保持し、以後は生活の腕前に使う。 */
  artisans?: HeroUnit[];
  /** 3台チームの編成 */
  team: TeamSlot[];
  version: 1;
  /** 金貨：強化（装備の強化値）に使う。戦闘・遠征・装備の売却で手に入る */
  coins: number;
  /** ダイヤ：召喚に使う。遠征の踏破・自由戦闘の勝利で手に入る（DECISIONS 175） */
  gems: number;
  /** 職業ごとの所持数（units から作る。入手済みかどうかの判定用） */
  tanks: Partial<Record<TankId, number>>;
  /** 所持キャラ（個体）の一覧 */
  units: HeroUnit[];
  training?: TrainingState;
  /** 英雄別の覚醒素材。所持数が0なら省略する。 */
  souls?: Partial<Record<TankId, number>>;
  /** 練り直し中のキャラの個体（DECISIONS 359）。手持ちには出さずに取っておき、戻したら units へ戻す */
  shelvedUnits?: HeroUnit[];
  /** 次に振る個体ID */
  nextUid: number;
  /** 星の決まりの版（2＝レアリティで初期星・赤星あり） */
  starRule?: number;
  /** 2から累計経験値にLv5以降の加算あり */
  xpRule?: number;
  /** 所持している装備品（1つずつ数値・追加効果が違う） */
  gear: GearItem[];
  nextGearUid: number;
  pilots: Partial<Record<PilotId, number>>;
  pity: Record<BannerId, number>;
  /** 自分で選んだピックアップ（英雄召喚。同じレアリティが出たら半分の確率でこのキャラ。DECISIONS 329） */
  pickup?: TankId;
  /** 戦闘でオート（AI まかせ）にするキャラの個体 uid（キャラごとの手動／オート。DECISIONS 335） */
  autoUnits?: string[];
  selectedTank: TankId;
  selectedPilot: PilotId;
  totalPulls: number;
  battlesWon: number;
  /** 進行中の遠征（無ければ null） */
  run?: RunState | null;
  /** 遠征の踏破数（深度の解放） */
  expeditionsCleared?: number;
  /** 遠征の報酬の記録：連続踏破・伝説の装備の天井・今日の初踏破（DECISIONS 473） */
  expeditionRewards?: ExpeditionRewardState;
  /** はじめての案内（ストーリー1章のチュートリアル。段ごとに 0/1/2。DECISIONS 260） */
  tutorial?: TutorialSave;
  /** ストーリーの★（DECISIONS 176） */
  story?: StoryProgress;
  /** 対戦（ライバル英雄とのランク戦。DECISIONS 177） */
  arena?: ArenaState;
  /** 対戦（プレイヤーどうし）の名前・守りの記録（DECISIONS 352） */
  pvp?: PvpSave;
  /** ショップ（今日の回数・品ぞろえ。DECISIONS 182） */
  shop?: ShopState;
  /** ログインボーナスと毎日のミッション（DECISIONS 184） */
  daily?: DailyState;
  /** 週替わりイベント（DECISIONS 193） */
  event?: EventState;
  limited?: Record<string, EventState>;
  mailReceipts?: string[];
  /** 日替わりの収集イベントの回数（DECISIONS 470） */
  dailyEvent?: DailyEventState;
  /** 図鑑（DECISIONS 194） */
  codex?: CodexState;
  /** お知らせの既読・メールの受け取り（DECISIONS 267） */
  inbox?: InboxState;
  /** オーブの欠片・オーブ・覚醒石・錬成石（DECISIONS 419） */
  orb?: OrbState;
  /** SSR確定召喚券（スターターパック。DECISIONS 421） */
  ssrTickets?: number;
  /** 強化の素材の所持数（書・強化石・輝石。DECISIONS 174） */
  materials: Partial<Record<MaterialId, number>>;
  /** 装備の決まりの版（2＝装備レベル・ランダムオプションの作り直し後。DECISIONS 308） */
  gearRule?: number;
}

/** 装備の決まりの版（これより古い保存データの装備はリセットして、強化に使った素材を全部戻す） */
export const GEAR_RULE = 2;
/** はじめの装備（R・Lv1。種類ごとに決まった中身） */
export const STARTER_GEAR: PilotId[] = ['w_sword', 'a_leather', 'hal'];
export function starterGear(id: PilotId, uid: string): GearItem {
  return rollGear(id, new Rng(hashSeed(`starter:${id}`)), uid, 'R', 1);
}

export function newSave(): SaveData {
  // はじめの3人は職業を分ける（弓使い・騎士・聖職者：撃つ・前で守る・癒やす。魔法使いはストーリー 1-2 で加わる。DECISIONS 244）
  const units: HeroUnit[] = STARTER_TEAM.map((tank, i) => ({ uid: `u${i + 1}`, tank, xp: 0, stars: initialStars(tank), skills: {} }));
  return {
    version: 1,
    team: units.map((u, i) => ({ tank: u.tank, pilot: i === 0 ? 'hal' : null, unit: u.uid, gear: i === 0 ? 'g1' : null })),
    coins: GACHA.startCoins,
    gems: GACHA.startGems,
    tanks: Object.fromEntries(STARTER_TEAM.map((t) => [t, 1])),
    units,
    nextUid: 4,
    starRule: 2,
    xpRule: 2,
    gear: [starterGear('hal', 'g1')],
    nextGearUid: 2,
    pilots: { hal: 1 },
    pity: { pilot: 0, tank: 0 },
    selectedTank: 'storm',
    selectedPilot: 'hal',
    totalPulls: 0,
    battlesWon: 0,
    materials: {},
    gearRule: GEAR_RULE,
  };
}

/** 壊れた/古いデータでも安全に読み込む */
export function sanitizeSave(raw: unknown, now = 0): SaveData {
  const base = newSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  // 旧職業は引き継ぎ先の職業として所持。モンスターは所持できない
  const mapId = (k: string): TankId | null => {
    // 廃止した職業：忍者 → 盗賊、剣士 → 騎士（騎士に統合）
    if (k === 'ninja') k = 'phantom';
    if (k === 'swordsman') k = 'guardian';
    if (!Object.hasOwn(TANKS, k)) return null;
    const id = RETIRED_TO[k as TankId] ?? (k as TankId);
    return TANKS[id].monster || TANKS[id].retired ? null : id;
  };
  let nextUid = Math.max(1, num(r.nextUid, 1));
  const units: HeroUnit[] = [];
  const seen = new Set<string>();
  const mk = (tank: TankId, xp: number, stars: number, skills: HeroUnit['skills'], uid?: string): HeroUnit => {
    let id = typeof uid === 'string' && uid && !seen.has(uid) ? uid : '';
    if (!id) {
      while (seen.has(`u${nextUid}`)) nextUid++;
      id = `u${nextUid++}`;
    }
    seen.add(id);
    const u = { uid: id, tank, xp: Math.max(0, Math.floor(xp)), stars: Math.max(initialStars(tank), Math.min(STAR_MAX, Math.floor(stars))), skills };
    units.push(u);
    return u;
  };
  const shelvedUnits: HeroUnit[] = [];
  if (Array.isArray(r.units)) {
    // 練り直し中のキャラは手持ちから外して取っておく。取っておいた分のうち、戻ったキャラは手持ちへ（DECISIONS 359）
    const former=Array.isArray(r.artisans)?r.artisans.filter(u=>u && isArtisan(u.tank)):[];
    for (const v of [...(r.units as unknown[]), ...former, ...(Array.isArray(r.shelvedUnits) ? (r.shelvedUnits as unknown[]) : [])]) {
      if (!v || typeof v !== 'object') continue;
      const u = v as Partial<HeroUnit>;
      const tank = typeof u.tank === 'string' ? mapId(u.tank) : null;
      if (!tank) continue;
      if (TANKS[tank].shelved) {
        const id = typeof u.uid === 'string' && u.uid && !seen.has(u.uid) ? u.uid : `s${shelvedUnits.length + 1}`;
        seen.add(id);
        shelvedUnits.push({ uid: id, tank, xp: num(u.xp, 0), stars: num(u.stars, initialStars(tank)), skills: sanitizeSkills(u.skills) });
        continue;
      }
      // 星の決まりが古い（★1始まり）データは、覚醒の回数を保ったままレアリティの初期星へ
      const st = r.starRule === 2 ? num(u.stars, 1) : initialStars(tank) + Math.max(0, num(u.stars, 1) - 1);
      const saved = mk(tank, num(u.xp, 0), st, sanitizeSkills(u.skills), u.uid);
      if (u.isNew === true) saved.isNew = true;
    }
  } else {
    // 旧データ：職業ごとの所持数（2以上は限界突破）と経験値・スキル → 1体ずつの個体へ（限界突破の段数＝星-1）
    const heroes = ((r as { heroes?: Record<string, { xp?: number; skills?: unknown }> }).heroes ?? {}) as Record<string, { xp?: number; skills?: unknown }>;
    const best = new Map<TankId, number>();
    for (const [k, v] of Object.entries(r.tanks ?? {})) {
      const id = mapId(k);
      if (id && num(v, 0) > 0) best.set(id, Math.max(best.get(id) ?? 0, num(v, 0)));
    }
    for (const [id, count] of best) {
      const h = heroes[id] ?? {};
      mk(id, num(h.xp, 0), initialStars(id) + Math.min(LIMIT_BREAK_MAX, count - 1), sanitizeSkills(h.skills));
    }
  }
  const souls: NonNullable<SaveData['souls']> = {};
  for (const [key, count] of Object.entries(r.souls ?? {})) {
    const tank = mapId(key);
    if (tank && num(count, 0) > 0) souls[tank] = (souls[tank] ?? 0) + num(count, 0);
  }
  // 旧データの同名は最高の星と最高の経験値を一人に集める。残りの星は旧素材の人数に換算。
  const rawTeam = Array.isArray(r.team) ? r.team : [];
  // スキルポイントを検査する前に変換。再登場を待つ英雄も同じ版で保存する。
  if ((r.xpRule ?? 1) < 2) {
    for (const u of [...units, ...shelvedUnits]) u.xp = migrateLegacyXp(u.xp);
  }
  const aliases = new Map<string, string>();
  const groups = new Map<TankId, HeroUnit[]>();
  for (const u of units) {
    const list = groups.get(u.tank) ?? [];
    list.push(u);
    groups.set(u.tank, list);
  }
  units.length = 0;
  for (const [tank, group] of groups) {
    const [best, ...rest] = group.sort((a, b) => b.stars - a.stars || b.xp - a.xp || skillPointsSpent(b) - skillPointsSpent(a));
    if (rest.length) {
      const active = rawTeam.map(s => group.find(u => u.uid === s?.unit)).find(u => u !== undefined);
      const keep = active ?? best;
      const skills = skillPointsSpent(keep) ? keep.skills : group.find(u => skillPointsSpent(u))?.skills ?? {};
      for (const u of group) aliases.set(u.uid, keep.uid);
      souls[tank] = rest.reduce((sum, u) => sum + soulValue(u), souls[tank] ?? 0);
      units.push({ ...keep, stars: best.stars, xp: group.reduce((xp, u) => Math.max(xp, u.xp), 0), skills });
    } else units.push(best);
  }
  const artisans=units.filter(u=>isArtisan(u.tank));
  for(const u of artisans) units.splice(units.indexOf(u),1);
  // 旧版に1種類しかいなくても、同じキャラを複製せずに3枠を埋める。
  for (const id of STARTER_TEAM) {
    if (id !== 'storm' && units.length >= TEAM_SIZE) break;
    if (!units.some(u => u.tank === id)) mk(id, 0, initialStars(id), {});
  }
  // 装備品：個体の一覧。古いデータ（種類ごとの所持数・限界突破）は1つずつの個体へ（限界突破は数値の良さに）
  let nextGearUid = Math.max(1, num(r.nextGearUid, 1));
  const gear: GearItem[] = [];
  const gearSeen = new Set<string>();
  const addGear = (g: GearItem) => {
    if (gearSeen.has(g.uid)) g = { ...g, uid: '' };
    if (!g.uid) {
      while (gearSeen.has(`g${nextGearUid}`)) nextGearUid++;
      g = { ...g, uid: `g${nextGearUid++}` };
    }
    gearSeen.add(g.uid);
    gear.push(g);
    return g;
  };
  // 装備の作り直し（DECISIONS 308）：古い決まりの装備は全部リセット。強化に使った強化石・輝石は全部戻し、はじめの装備3つを渡す
  const gearReset = r.gearRule !== GEAR_RULE && (Array.isArray(r.gear) || (!!r.pilots && Object.keys(r.pilots).length > 0));
  const refund = { stone: 0, gem: 0 };
  const starter: Partial<Record<GearSlot, string>> = {};
  if (gearReset) {
    for (const v of Array.isArray(r.gear) ? (r.gear as unknown[]) : []) {
      const p = v && typeof v === 'object' ? (v as { plus?: unknown }).plus : 0;
      const spent = enhanceSpent(Math.max(0, Math.min(10, num(p, 0))));
      refund.stone += spent.stone;
      refund.gem += spent.gem;
    }
    for (const id of STARTER_GEAR) {
      const g = addGear({ ...starterGear(id, ''), uid: '' });
      starter[gearSlot(g)] = g.uid;
    }
  } else if (Array.isArray(r.gear)) {
    for (const v of r.gear as unknown[]) {
      const g = sanitizeGear(v);
      if (g) addGear(g);
    }
  }
  if (!gear.some((g) => g.id === 'hal')) addGear({ ...starterGear('hal', ''), uid: '' });
  const pilots = gearCounts(gear);
  const selRaw = r.selectedTank ? mapId(r.selectedTank) : null;
  const selectedTank = selRaw && units.some((u) => u.tank === selRaw) ? selRaw : 'storm';
  const selectedPilot = r.selectedPilot && pilots[r.selectedPilot] ? r.selectedPilot : 'hal';
  const usedGear = new Set<string>();
  // 旧版で重複していた枠だけを補う。後ろの枠で使用中の英雄は先に確保する。
  const team: TeamSlot[] = [];
  const requested = rawTeam.length ? rawTeam : [{ tank: selectedTank, pilot: selectedPilot }];
  const wanted = requested.slice(0, TEAM_SIZE).map(s => {
    const uid = s?.unit && (aliases.get(s.unit) ?? s.unit);
    const tank = s?.tank && mapId(s.tank);
    return units.find(u => u.uid === uid) ?? units.find(u => u.tank === tank);
  });
  const usedUnits = new Set<string>();
  // 専任への移行で空く枠は、採集中の仲間を避けて埋める。
  const assigned=new Set(WORKS.map(k=>r.life?.[k]?.uid));
  const recruits=units.filter(u=>!wanted.includes(u)).sort((a,b)=>Number(assigned.has(a.uid))-Number(assigned.has(b.uid)));
  for (let i = 0; i < TEAM_SIZE; i++) {
    const s = requested[i] ?? {};
    const desired = wanted[i];
    const u = desired && !usedUnits.has(desired.uid) ? desired
      : recruits.find(other=>!usedUnits.has(other.uid))!;
    usedUnits.add(u.uid);
    // 装備：個体ID。古いデータは種類から、まだ使っていないその種類の個体を当てる。部位の違う物は付けない
    // リセットしたときは、1人目にはじめの装備3つを付ける
    const want = (p: GearSlot, v: unknown) => (gearReset ? (i === 0 ? starter[p] : null) : v);
    const accUid = want('accessory', s.gear);
    const g = typeof accUid === 'string' ? gear.find((x) => x.uid === accUid && !usedGear.has(x.uid) && gearSlot(x) === 'accessory') : undefined;
    if (g) {
      usedGear.add(g.uid);
    }
    // 武器・防具（DECISIONS 306）
    const part = (uid: unknown, p: GearSlot): string | null => {
      const x = typeof uid === 'string' ? gear.find((y) => y.uid === uid && !usedGear.has(y.uid) && gearSlot(y) === p) : undefined;
      if (!x) return null;
      usedGear.add(x.uid);
      return x.uid;
    };
    team.push({ tank: u.tank, pilot: g ? g.id : null, unit: u.uid, gear: g ? g.uid : null, weapon: part(want('weapon', s.weapon), 'weapon'), armor: part(want('armor', s.armor), 'armor') });
  }
  const run = sanitizeRun(r.run);
  const story = sanitizeStory(r.story);
  const owned=artisans.length?[...units,...artisans]:units;
  const training = sanitizeTraining(r.training, owned, story);
  // 控えが足りず採集中の人を自動編成した場合も、変更前の担当で最後の収穫を確定する。
  const life = sanitizeLife(r.life, { units:owned, story, team:team.filter(t=>wanted.some(u=>u?.uid===t.unit)) });
  if(life) for(const member of team) if(member.unit) endOldWork(life,member.unit,now);
  for(const u of artisans) {
    if(life) endOldWork(life,u.uid,now);
    if(!training) continue;
    const t=training.heroes.find(h=>h.uid===u.uid);
    if(t && training.slots.includes(u.uid)) finishArtisanTraining(u,t,now);
    training.slots=training.slots.map(id=>id===u.uid?null:id);
    // 閃きは腕前の加点用に記録し、確認待ちの通知は外す。
    if(t) { delete t.fresh; delete t.pending; }
  }
  const expedition=run?.party??[];
  for (const member of expedition) {
    if (member.unitUid) member.unitUid = aliases.get(member.unitUid) ?? member.unitUid;
    if(isArtisan(member.tankId) || artisans.some(u=>u.uid===member.unitUid)) {
      // 遠征の途中でも、マス、残HPの割合、秘宝と装備をそのまま引き継ぐ。
      const sub=units.find(u=>!expedition.some(m=>m.tankId===u.tank));
      if(sub) { member.unitUid=sub.uid; member.tankId=sub.tank; }
    }
  }
  // 決まりの変更でスキルポイントが足りなくなった個体は、振り直し（ポイントを全部戻す）
  for (const u of units) {
    if (u.skills.passive && !passiveOf(TANKS[u.tank])) delete u.skills.passive;
    if (skillPointsLeft(u) < 0) u.skills = {};
  }
  return {
    version: 1,
    team,
    // 通貨の分割より前のデータ（gems が無い）：持っていた金貨は召喚に使うためのものだったので、そのままダイヤへ。金貨は初期の分
    coins: 'gems' in r ? num(r.coins, base.coins) : base.coins,
    gems: 'gems' in r ? num(r.gems, 0) : num(r.coins, base.gems),
    tanks: ownedCounts(units),
    units,
    ...(Object.keys(souls).length ? { souls } : {}),
    ...(artisans.length ? { artisans } : {}),
    ...(shelvedUnits.length ? { shelvedUnits } : {}),
    starRule: 2,
    xpRule: 2,
    gear,
    nextGearUid: Math.max(nextGearUid, ...gear.map((g) => (/^g(\d+)$/.test(g.uid) ? Number(g.uid.slice(1)) + 1 : 1))),
    nextUid: Math.max(nextUid, ...[...seen].map(uid => /^u\d+$/.test(uid) ? Number(uid.slice(1)) + 1 : 1)),
    pilots,
    pity: { pilot: num(r.pity?.pilot, 0), tank: num(r.pity?.tank, 0) },
    pickup: typeof r.pickup === 'string' && HERO_LIST.some((t) => t.id === r.pickup) ? (r.pickup as TankId) : undefined,
    autoUnits: Array.isArray(r.autoUnits) ? [...new Set((r.autoUnits as unknown[]).filter((u): u is string => typeof u === 'string').map(uid => aliases.get(uid) ?? uid).filter(uid => units.some(h => h.uid === uid)))] : undefined,
    selectedTank,
    selectedPilot,
    totalPulls: num(r.totalPulls, 0),
    run,
    expeditionsCleared: num(r.expeditionsCleared, 0),
    expeditionRewards: sanitizeRewardState(r.expeditionRewards),
    tutorial: sanitizeTutorial(r.tutorial),
    battlesWon: num(r.battlesWon, 0),
    materials: withRefund(sanitizeMaterials(r.materials), refund),
    gearRule: GEAR_RULE,
    story,
    ...(training && { training }),
    ...(life && { life }),
    arena: sanitizeArena(r.arena),
    pvp: sanitizePvp(r.pvp),
    shop: sanitizeShop(r.shop),
    daily: sanitizeDaily(r.daily),
    event: sanitizeEvent(r.event),
    ...(r.limited ? { limited: Object.fromEntries(Object.entries(r.limited).filter(([id,v]) => /^[a-f0-9-]{36}$/.test(id) && sanitizeEvent(v)).map(([id,v]) => [id,sanitizeEvent(v)!])) } : {}),
    ...(Array.isArray(r.mailReceipts) ? { mailReceipts: r.mailReceipts.filter(id => typeof id === 'string') } : {}),
    dailyEvent: sanitizeDailyEvent(r.dailyEvent),
    codex: sanitizeCodex(r.codex),
    inbox: sanitizeInbox(r.inbox),
    orb: sanitizeOrb(r.orb),
    ...(num(r.ssrTickets, 0) > 0 ? { ssrTickets: Math.floor(num(r.ssrTickets, 0)) } : {}),
  };
}

function withRefund(m: Partial<Record<MaterialId, number>>, back: { stone: number; gem: number }): Partial<Record<MaterialId, number>> {
  if (back.stone > 0) m.stone = (m.stone ?? 0) + back.stone;
  if (back.gem > 0) m.gem = (m.gem ?? 0) + back.gem;
  return m;
}

/** 素材の所持数の読み戻し（知らない素材・壊れた数は捨てる） */
export function sanitizeMaterials(raw: unknown): Partial<Record<MaterialId, number>> {
  const out: Partial<Record<MaterialId, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(k in MATERIALS) || typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    out[k as MaterialId] = Math.floor(v);
  }
  return out;
}
export function materialCount(save: SaveData, id: MaterialId): number {
  return save.materials?.[id] ?? 0;
}
/** 素材を加える（負の数で減らす。0未満にはならない） */
export function addMaterials(save: SaveData, bag: Partial<Record<MaterialId, number>>): void {
  save.materials ??= {};
  for (const [k, v] of Object.entries(bag) as [MaterialId, number][]) {
    const n = Math.max(0, materialCount(save, k) + Math.floor(v ?? 0));
    if (n > 0) save.materials[k] = n;
    else delete save.materials[k];
  }
}

export function limitBreakOf(count: number | undefined): number {
  return Math.max(0, Math.min(LIMIT_BREAK_MAX, (count ?? 0) - 1));
}

/** 職業ごとの所持数 */
export function ownedCounts(units: HeroUnit[]): Partial<Record<TankId, number>> {
  const out: Partial<Record<TankId, number>> = {};
  for (const u of units) out[u.tank] = (out[u.tank] ?? 0) + 1;
  return out;
}

/** 所持数を個体の一覧から作り直す（個体を増やした・減らした後に呼ぶ） */
export function syncOwned(save: SaveData): void {
  save.tanks = ownedCounts(save.units);
}

/** 装備の種類ごとの所持数 */
export function gearCounts(gear: GearItem[]): Partial<Record<PilotId, number>> {
  const out: Partial<Record<PilotId, number>> = {};
  for (const g of gear) out[g.id] = (out[g.id] ?? 0) + 1;
  return out;
}
/** 装備品を加える（数値・追加効果はくじ） */
export function addGear(save: SaveData, id: PilotId, rng: Rng, rarity?: Rarity, lv = 1): GearItem {
  const g = rollGear(id, rng, `g${save.nextGearUid++}`, rarity, lv);
  g.isNew = true;
  save.gear.push(g);
  save.pilots[id] = (save.pilots[id] ?? 0) + 1;
  return g;
}
export function gearById(save: SaveData, uid: string | null | undefined): GearItem | undefined {
  return uid ? save.gear.find((g) => g.uid === uid) : undefined;
}
/** 編成の枠の装備（武器・防具・装飾品）の補正をまとめた物（何も付けていなければ undefined） */
export function slotGearMods(save: SaveData, slot: TeamSlot): PilotMods | undefined {
  const list = [slot.weapon, slot.armor, slot.gear].map((uid) => gearById(save, uid)).filter((g): g is GearItem => !!g);
  return gearSetMods(list, traineeOf(save, slot.unit)?.insight);
}
/** 編成の枠の装備の効果の合計（表示用） */
export function slotGearBonuses(save: SaveData, slot: TeamSlot): GearBonuses {
  return gearSetBonuses([slot.weapon, slot.armor, slot.gear].map((uid) => gearById(save, uid)).filter((g): g is GearItem => !!g), traineeOf(save, slot.unit)?.insight);
}
/** その個体が今付けている装備の補正（編成に入っていなければ undefined） */
export function unitGearMods(save: SaveData, unitUid: string | undefined): PilotMods | undefined {
  const slot = unitUid ? save.team.find((t) => t.unit === unitUid) : undefined;
  return slot ? slotGearMods(save, slot) : undefined;
}

/** 装備品を売る（装備中・ロック中は売れない） */
export function sellGear(save: SaveData, uid: string): number {
  const g = gearById(save, uid);
  if (!g || g.lock || equippedBy(save, uid) >= 0) return 0;
  const price = sellPrice(g);
  save.gear = save.gear.filter((x) => x.uid !== uid);
  save.pilots = gearCounts(save.gear);
  save.coins += price;
  // 強化した装備は、使った強化石・輝石の半分が戻る
  const back = enhanceRefund(g);
  addMaterials(save, { stone: back.stone, gem: back.gem });
  return price;
}

/** 売却確認の後にも全件を再検査し、対象が変わっていれば何も売らない。 */
export function sellSelectedGear(save: SaveData, ids: readonly string[]): number {
  if (!ids.length || new Set(ids).size !== ids.length) return 0;
  for (const id of ids) {
    const g = gearById(save, id);
    if (!g || g.lock || equippedBy(save, id) >= 0) return 0;
  }
  return ids.reduce((total, id) => total + sellGear(save, id), 0);
}

export function soulCount(save: SaveData, tank: TankId): number {
  return save.souls?.[tank] ?? 0;
}

/** 初回だけ仲間入り。2回目以降は魂を1つ加え、本人を返す。 */
export function addUnit(save: SaveData, tank: TankId): HeroUnit {
  const roster=isArtisan(tank)?(save.artisans??=[]):save.units;
  const hero = roster.find(u => u.tank === tank);
  if (hero) {
    save.souls ??= {};
    save.souls[tank] = soulCount(save, tank) + 1;
    return hero;
  }
  // nextUid は読み込み時に既存の番号より大きくしてあるので重ならない
  const u: HeroUnit = { isNew: true, uid: `u${save.nextUid++}`, tank, xp: 0, stars: initialStars(tank), skills: {} };
  roster.push(u);
  if(!isArtisan(tank)) save.tanks[tank] = 1;
  return u;
}

/** そのキャラ（個体）を戦闘でオートにするか（DECISIONS 335） */
export function isAutoUnit(save: SaveData, uid: string | undefined): boolean {
  return !!uid && !!save.autoUnits?.includes(uid);
}
/** キャラ（個体）ごとの手動／オートを決める */
export function setAutoUnit(save: SaveData, uid: string, on: boolean): void {
  const list = (save.autoUnits ?? []).filter((u) => u !== uid);
  if (on && save.units.some((u) => u.uid === uid)) list.push(uid);
  save.autoUnits = list.length ? list : undefined;
}

export function unitById(save: SaveData, uid: string | undefined): HeroUnit | undefined {
  return uid ? save.units.find((u) => u.uid === uid) : undefined;
}

/** 編成の枠の個体（無ければ同じ職業の最初の個体） */
export function unitOfSlot(save: SaveData, slot: TeamSlot): HeroUnit {
  return unitById(save, slot.unit) ?? save.units.find((u) => u.tank === slot.tank) ?? save.units[0];
}

/** 編成に入っている個体か */
export function inTeam(save: SaveData, uid: string): number {
  return save.team.findIndex((s) => s.unit === uid);
}

/** 装備は枠に残し、編成済みの個体なら元の枠と交換する。手動・オートは個体ごとの設定。 */
export function assignHero(save: SaveData, uid: string, index: number, now = 0): boolean {
  const unit = unitById(save, uid);
  const prev = save.team[index];
  if (!unit || isArtisan(unit.tank) || !prev || prev.unit === uid) return false;
  recallWorker(save, uid, now);
  const from = inTeam(save, uid);
  if (from >= 0) save.team[from] = { ...save.team[from], unit: prev.unit, tank: prev.tank };
  save.team[index] = { ...prev, unit: uid, tank: unit.tank };
  return true;
}

/** すべてのキャラクターを所持状態にする（持っていない職業だけ1体加える） */
export function unlockAllHeroes(save: SaveData): number {
  let added = 0;
  for (const t of HERO_LIST) {
    if (!save.units.some((u) => u.tank === t.id)) {
      addUnit(save, t.id);
      added++;
    }
  }
  return added;
}

