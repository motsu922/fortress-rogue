/**
 * 対戦（ランク戦）：ライバルの冒険者パーティ（英雄3人。AIが操作）と戦い、勝つとランクポイントとダイヤ。
 * 相手は種（arena.seed）から決まり、戦うたびに入れ替わる（決定論的）。相手の強さは自分の編成の育ち具合に合わせる。DECISIONS 177。
 */
import { Rng } from '../core/rng';
import type { Difficulty } from '../core/types';
import { TANK_LIST } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { STAR_MAX, initialStars, unitById } from './collection';
import type { SaveData } from './collection';
import { awakening, maxLevelFor, unitLevel } from './progression';
import { giveBag, todayKey } from './shop';
import type { ShopBag } from '../data/shop';

export interface ArenaState {
  points: number;
  best: number;
  wins: number;
  losses: number;
  /** 相手の顔ぶれの種（戦うたび・入れ替えるたびに +1） */
  seed: number;
  /** 無料の手動入れ替えを使用した端末の日付。戦闘後の自動更新とは別。 */
  freeRerollDay?: string;
  /** シーズン（月ごと。'2026-12' の形）。DECISIONS 192 */
  season?: string;
  /** 今シーズンの最高ポイント（シーズン終了の報酬はこのランクで決まる） */
  seasonBest?: number;
  /** 今シーズン、ランク到達の報酬を受け取った一番上のランクの段 */
  rankClaim?: number;
  /** 前のシーズンの結果（対戦の画面で一度だけ知らせる） */
  last?: { season: string; rank: number; reward: ShopBag } | null;
  /** 昇格戦の待ち：このランクの段へ上がる昇格戦に挑める（ポイントはその手前で止まっている）。DECISIONS 464 */
  gate?: number;
}
import { GEAR_MAX_LV } from '../data/gear';
import { GEAR_SLOTS, LEGEND_LIST, gearKindsOf } from '../data/pilots';
import type { PilotMods } from '../data/pilots';
import { gearSetMods, rollGear } from './gear';
import type { GearItem, GearOpt } from './gear';

export interface ArenaHero {
  tankId: TankId;
  level: number;
  stars: number;
  /** 相手の装備（武器・防具・装飾品。ランクに合った装備レベル・レアリティ。DECISIONS 308） */
  gear?: GearItem[];
  insight?: GearOpt;
}
export interface ArenaOpponent {
  name: string;
  /** 0：挑戦しやすい・1：互角・2：格上 */
  tier: number;
  heroes: ArenaHero[];
  power: number;
}

export const ARENA = {
  ranks: [
    { name: 'ブロンズ', min: 0, color: 0xc08050 },
    { name: 'シルバー', min: 100, color: 0xc8d0e0 },
    { name: 'ゴールド', min: 250, color: 0xffc838 },
    { name: 'プラチナ', min: 450, color: 0x7fe8e0 },
    { name: 'ダイヤモンド', min: 700, color: 0x7fe8ff },
    { name: 'レジェンド', min: 1000, color: 0xff7fd0 },
  ],
  /** 相手の3つの強さ：自分の編成の平均とのレベル・覚醒の差（見下ろしはレベル差が効くので小さめ。ランクが上がるほど強くなるのは装備の方。DECISIONS 751）、勝ち負けのポイント、報酬の難しさ */
  /** 相手の装備：装備レベル（ランクの番号 → Lv。挑戦しやすい −1・格上 +1）と、SSR・SR の割合 */
  gear: { lvByRank: [1, 1, 2, 3, 4, 5], tierLv: [-1, 0, 1], ssrBase: 0.05, ssrPerRank: 0.07, sr: 0.3, legendFromRank: 4, legend: 0.2 },
  tiers: [
    { label: '挑戦しやすい', levelOff: -2, awakeOff: 0, win: 12, lose: -8, difficulty: 'normal' as Difficulty },
    { label: '互角', levelOff: 0, awakeOff: 0, win: 20, lose: -10, difficulty: 'normal' as Difficulty },
    { label: '格上', levelOff: 2, awakeOff: 0, win: 32, lose: -12, difficulty: 'hard' as Difficulty },
  ],
  /** 勝ったときのダイヤ：base + ランクの段 × perRank */
  gems: { base: 300, perRank: 100 },
  /** 相手のレア度：SSR は ssrBase + ランクの段 × ssrPerRank、SR は sr、残りは R */
  rarity: { ssrBase: 0.1, ssrPerRank: 0.08, sr: 0.45 },
  /** シーズン終了の報酬（そのシーズンの最高ランク）。DECISIONS 192 */
  seasonRewards: [
    { gems: 300, coins: 3000 },
    { gems: 600, stone: 10 },
    { gems: 1050, stone: 20, book_m: 5 },
    { gems: 1500, gem: 5, book_l: 2 },
    { gems: 2400, gem: 10, book_l: 4 },
    { gems: 3600, gem: 20, book_l: 6 },
  ] as ShopBag[],
  /** シーズン中、そのランクに初めて上がった報酬（ブロンズは無し） */
  rankUpRewards: [{}, { gems: 150 }, { gems: 240, stone: 10 }, { gems: 360, gem: 3 }, { gems: 600, gem: 5 }, { gems: 900, gem: 10 }] as ShopBag[],
  /** シーズンが変わるとポイントはこの割合に（ランクを少し下げて、もう一度のぼる） */
  seasonCarry: 0.5,
  /**
   * 昇格戦（DECISIONS 464）：次のランクの手前でポイントが止まり、門番に勝つと上がれる。
   * 門番は装備が「格上」と同じ、レベルは gateLevel だけ上。顔ぶれは決まっている。負けてもポイントは減らない。
   * 添え字は上がる先のランクの段（1：シルバー 〜 5：レジェンド）。
   */
  gates: [
    null,
    { name: '鉄壁の守り手', line: 'この盾を越えてみせろ', heroes: ['guardian', 'shadow_guard', 'medic'] },
    { name: '森の狩人', line: '狙った獲物は逃さない', heroes: ['elf_archer', 'shadow_hunter', 'frost_witch'] },
    { name: '錬金術師の工房', line: '新しい薬を試させてもらうよ', heroes: ['vulcan_titan', 'powder_alchemist', 'smoke_alchemist'] },
    { name: '竜血の誓い', line: '竜の血にかけて、ここは通さん', heroes: ['crimson_sword', 'dragonblood', 'drax'] },
    { name: '冥府の門', line: '深淵の底まで、ついて来られるか', heroes: ['abyss_knight', 'abyss_summoner', 'marionetta'] },
  ] as ({ name: string; line: string; heroes: TankId[] } | null)[],
  /** 門番のレベル：自分の編成の平均との差（DECISIONS 751） */
  gateLevel: 1,
  /** 昇格戦に勝ったときのダイヤ：ふだんの勝ちの何倍か */
  gateGemsMult: 2,
  names: ['風の旅団', '銀の矢', '紅月の剣', '星屑の魔女団', '鉄血の傭兵', '黄金の杯', '夜明けの盾', '黒猫亭の常連', '森の守り手', '流星騎士団', '灰色の狼', '月下の楽団'],
};

export function sanitizeArena(raw: unknown): ArenaState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ArenaState>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const points = n(r.points);
  const out: ArenaState = { points, best: Math.max(points, n(r.best)), wins: n(r.wins), losses: n(r.losses), seed: n(r.seed) };
  if (typeof r.freeRerollDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.freeRerollDay)) out.freeRerollDay = r.freeRerollDay;
  if (typeof r.season === 'string' && /^\d{4}-\d{2}$/.test(r.season)) {
    out.season = r.season;
    out.seasonBest = Math.max(points, n(r.seasonBest));
    out.rankClaim = Math.min(ARENA.ranks.length - 1, n(r.rankClaim));
  }
  const l = r.last;
  if (l && typeof l === 'object' && typeof l.season === 'string' && l.reward && typeof l.reward === 'object') {
    const reward: ShopBag = {};
    for (const [k, v] of Object.entries(l.reward)) if (typeof v === 'number' && v > 0) (reward as Record<string, number>)[k] = Math.floor(v);
    out.last = { season: l.season, rank: Math.min(ARENA.ranks.length - 1, n(l.rank)), reward };
  }
  // 昇格戦の待ちは、ポイントがちょうどそのランクの手前のときだけ
  const g = n(r.gate);
  if (g >= 1 && g < ARENA.ranks.length && g === rankIndex(points) + 1 && points === ARENA.ranks[g].min - 1) out.gate = g;
  return out;
}

/** 今のシーズン（端末の暦の月） */
export function seasonKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
/** シーズンの名前（「12月シーズン」） */
export function seasonName(key: string): string {
  return `${Number(key.slice(5))}月シーズン`;
}
/** シーズンの残り日数（今日を含む） */
export function seasonDaysLeft(d: Date = new Date()): number {
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((end.getTime() - today.getTime()) / 86400000);
}

/**
 * シーズンの切り替え：月が変わっていたら、前のシーズンの最高ランクで報酬を渡し、ポイントを半分に。
 * 初めて（シーズンの記録が無い）なら今のシーズンを始めるだけ。渡した報酬を返す（無ければ null）。
 */
export function ensureSeason(save: SaveData, key: string = seasonKey()): { season: string; rank: number; reward: ShopBag } | null {
  const st = arenaOf(save);
  if (st.season === key) return null;
  if (!st.season) {
    st.season = key;
    st.seasonBest = st.points;
    st.rankClaim = rankIndex(st.points);
    return null;
  }
  const rank = rankIndex(Math.max(st.points, st.seasonBest ?? 0));
  const reward = { ...ARENA.seasonRewards[rank] };
  giveBag(save, reward);
  const done = { season: st.season, rank, reward };
  st.last = done;
  st.points = Math.floor(st.points * ARENA.seasonCarry);
  delete st.gate;
  st.season = key;
  st.seasonBest = st.points;
  st.rankClaim = rankIndex(st.points);
  return done;
}
export function arenaOf(save: SaveData): ArenaState {
  save.arena ??= sanitizeArena(null);
  return save.arena;
}

/** ランクの段（0〜） */
export function rankIndex(points: number): number {
  let i = 0;
  ARENA.ranks.forEach((r, k) => {
    if (points >= r.min) i = k;
  });
  return i;
}
export function rankOf(points: number) {
  return ARENA.ranks[rankIndex(points)];
}
/** 次のランクまでのポイント（最上位なら null） */
export function nextRank(points: number): { name: string; need: number } | null {
  const n = ARENA.ranks[rankIndex(points) + 1];
  return n ? { name: n.name, need: n.min - points } : null;
}

/** 戦力（目安）：レベル＋覚醒×5 を3人分 */
export function heroPower(h: ArenaHero): number {
  return h.level + (h.stars - initialStars(h.tankId)) * 5 + ({ R: 0, SR: 6, SSR: 12 } as Record<Rarity, number>)[TANK_LIST.find((t) => t.id === h.tankId)?.rarity ?? 'R'];
}
/** 自分の編成の育ち具合（平均レベル・平均覚醒）と戦力 */
export function teamStrength(save: SaveData): { level: number; awake: number; power: number } {
  const us = save.team.map((s) => unitById(save, s.unit)).filter((u): u is NonNullable<typeof u> => !!u);
  if (!us.length) return { level: 1, awake: 0, power: 0 };
  const level = us.reduce((a, u) => a + unitLevel(u), 0) / us.length;
  const awake = us.reduce((a, u) => a + awakening(u), 0) / us.length;
  const power = us.reduce((a, u) => a + heroPower({ tankId: u.tank, level: unitLevel(u), stars: u.stars }), 0);
  return { level, awake, power };
}

/** 相手のレベル（1〜いちばん高い上限） */
function arenaLevel(level: number): number {
  return Math.max(1, Math.min(maxLevelFor(STAR_MAX), Math.round(level)));
}
/** 今の相手3組（挑戦しやすい・互角・格上） */
export function arenaOpponents(save: SaveData): ArenaOpponent[] {
  const st = arenaOf(save);
  const me = teamStrength(save);
  const rank = rankIndex(st.points);
  const rng = new Rng((0x41e4a ^ Math.imul(st.seed + 1, 0x9e3779b1)) >>> 0);
  const names = [...ARENA.names];
  return ARENA.tiers.map((t, tier) => {
    const used = new Set<TankId>();
    const heroes: ArenaHero[] = [];
    for (let i = 0; i < 3; i++) {
      const r = rng.next();
      const ssr = ARENA.rarity.ssrBase + rank * ARENA.rarity.ssrPerRank + (tier === 2 ? 0.1 : 0);
      const rarity: Rarity = r < ssr ? 'SSR' : r < ssr + ARENA.rarity.sr ? 'SR' : 'R';
      const pool = TANK_LIST.filter((d) => d.rarity === rarity && !used.has(d.id));
      const def = rng.pick(pool.length ? pool : TANK_LIST.filter((d) => !used.has(d.id)));
      used.add(def.id);
      const level = arenaLevel(me.level + t.levelOff + rng.int(-1, 1));
      const stars = Math.max(initialStars(def.id), Math.min(STAR_MAX, initialStars(def.id) + Math.max(0, Math.round(me.awake + t.awakeOff))));
      heroes.push({ tankId: def.id, level, stars });
    }
    // 装備は別の乱数で（英雄の顔ぶれを変えないように）
    const grng = new Rng((0x6ea2 ^ Math.imul(st.seed + 1, 0x85ebca6b) ^ Math.imul(tier + 1, 0x27d4eb2f)) >>> 0);
    for (const h of heroes) h.gear = arenaGear(grng, rank, tier);
    const name = names.splice(rng.int(0, names.length - 1), 1)[0];
    return { name, tier, heroes, power: heroes.reduce((a, h) => a + heroPower(h), 0) };
  });
}

/** 相手1人分の装備（部位ごとに1つ） */
export function arenaGear(rng: Rng, rank: number, tier: number): GearItem[] {
  const G = ARENA.gear;
  const lv = Math.max(1, Math.min(GEAR_MAX_LV, G.lvByRank[Math.max(0, Math.min(G.lvByRank.length - 1, rank))] + (G.tierLv[tier] ?? 0)));
  const items = GEAR_SLOTS.map((slot, i) => {
    const kinds = gearKindsOf(slot);
    const id = kinds[rng.int(0, kinds.length - 1)].id;
    const r = rng.next();
    const ssr = G.ssrBase + G.ssrPerRank * rank + (tier === 2 ? 0.1 : 0);
    const rarity: Rarity = r < ssr ? 'SSR' : r < ssr + G.sr ? 'SR' : 'R';
    return rollGear(id, rng, `arena${i}`, rarity, lv);
  });
  // ダイヤモンド以上は、ときどき伝説の装備を1つ（その部位の物と入れ替え。DECISIONS 316）。下のランクのくじは変わらない
  if (rank >= G.legendFromRank && rng.next() < G.legend) {
    const p = LEGEND_LIST[rng.int(0, LEGEND_LIST.length - 1)];
    const i = GEAR_SLOTS.indexOf(p.slot);
    items[i] = rollGear(p.id, rng, `arena${i}`, 'SSR', lv);
  }
  return items;
}
/** 相手の英雄の装備の補正（戦闘に渡す形） */
export function arenaHeroMods(h: ArenaHero): PilotMods | undefined {
  return gearSetMods(h.gear ?? [], h.insight);
}

export function freeArenaReroll(save: SaveData, day = todayKey()): boolean {
  return save.arena?.freeRerollDay !== day;
}

export function rerollArena(save: SaveData, watched = false, day = todayKey()): boolean {
  const st = arenaOf(save);
  if (!watched && !freeArenaReroll(save, day)) return false;
  if (!watched) st.freeRerollDay = day;
  st.seed++;
  return true;
}

/** 結果を記録：ポイントの増減とダイヤ。相手は入れ替わる */
export function recordArena(save: SaveData, tier: number, win: boolean, key: string = seasonKey()): { delta: number; gems: number; points: number; rankUp: boolean; rankReward: ShopBag | null } {
  ensureSeason(save, key);
  const st = arenaOf(save);
  const t = ARENA.tiers[Math.max(0, Math.min(ARENA.tiers.length - 1, tier))];
  const before = rankIndex(st.points);
  const p0 = st.points;
  st.points += win ? t.win : Math.max(-st.points, t.lose);
  holdAtGate(st, before);
  const delta = st.points - p0;
  st.best = Math.max(st.best, st.points);
  if (win) st.wins++;
  else st.losses++;
  st.seed++;
  const gems = win ? ARENA.gems.base + before * ARENA.gems.perRank : 0;
  save.gems += gems;
  st.seasonBest = Math.max(st.seasonBest ?? 0, st.points);
  return { delta, gems, points: st.points, ...claimRankUp(save, before) };
}

/**
 * ポイントが増えて次のランクに届いたら、その手前（min − 1）で止めて昇格戦の待ちにする（DECISIONS 464）。
 * 待ちのあいだに負けてポイントが下がったら、待ちは消える（もう一度手前まで上がる）。
 */
export function holdAtGate(st: ArenaState, before: number): void {
  const next = ARENA.ranks[before + 1];
  if (next && st.points >= next.min) {
    st.points = next.min - 1;
    st.gate = before + 1;
  }
  if (st.gate !== undefined && (st.gate !== rankIndex(st.points) + 1 || st.points !== ARENA.ranks[st.gate].min - 1)) delete st.gate;
}
/** 今、昇格戦に挑めるなら上がる先のランクの段（無ければ null） */
export function gateReady(save: SaveData): number | null {
  const st = arenaOf(save);
  return st.gate !== undefined && st.gate === rankIndex(st.points) + 1 && ARENA.gates[st.gate] ? st.gate : null;
}
/** 昇格戦の相手（門番）。強さは「格上」と同じ。装備の乱数は種とは別にランクから決める（何度挑んでも同じ相手） */
export function gateOpponent(save: SaveData, gate: number): ArenaOpponent {
  const g = ARENA.gates[gate]!;
  const me = teamStrength(save);
  const rank = gate - 1;
  const t = ARENA.tiers[2];
  const grng = new Rng((0x9a7e ^ Math.imul(gate + 1, 0x85ebca6b)) >>> 0);
  const heroes: ArenaHero[] = g.heroes.map((id) => ({
    tankId: id,
    level: arenaLevel(me.level + ARENA.gateLevel),
    stars: Math.max(initialStars(id), Math.min(STAR_MAX, initialStars(id) + Math.max(0, Math.round(me.awake + t.awakeOff)))),
    gear: arenaGear(grng, rank, 2),
  }));
  return { name: g.name, tier: 2, heroes, power: heroes.reduce((a, h) => a + heroPower(h), 0) };
}
/** 昇格戦の結果：勝てば上のランクへ（ポイントはそのランクの最低）とダイヤ（ふだんの勝ちの倍）。負けてもポイントは減らない */
export function recordGate(save: SaveData, win: boolean, key: string = seasonKey()): { delta: number; gems: number; points: number; rankUp: boolean; rankReward: ShopBag | null; gate: true } {
  ensureSeason(save, key);
  const st = arenaOf(save);
  const before = rankIndex(st.points);
  const gate = gateReady(save);
  if (win) st.wins++;
  else st.losses++;
  st.seed++;
  if (!win || gate === null) return { delta: 0, gems: 0, points: st.points, rankUp: false, rankReward: null, gate: true };
  const p0 = st.points;
  st.points = ARENA.ranks[gate].min;
  delete st.gate;
  st.best = Math.max(st.best, st.points);
  st.seasonBest = Math.max(st.seasonBest ?? 0, st.points);
  const gems = (ARENA.gems.base + before * ARENA.gems.perRank) * ARENA.gateGemsMult;
  save.gems += gems;
  return { delta: st.points - p0, gems, points: st.points, ...claimRankUp(save, before), gate: true };
}
/** シーズン中、初めて上がったランクの報酬（2段飛びなら両方） */
function claimRankUp(save: SaveData, before: number): { rankUp: boolean; rankReward: ShopBag | null } {
  const st = arenaOf(save);
  const now = rankIndex(st.points);
  let rankReward: ShopBag | null = null;
  for (let k = (st.rankClaim ?? 0) + 1; k <= now; k++) {
    rankReward ??= {};
    for (const [m, v] of Object.entries(ARENA.rankUpRewards[k]) as [string, number][]) (rankReward as Record<string, number>)[m] = ((rankReward as Record<string, number>)[m] ?? 0) + v;
  }
  if (rankReward) {
    giveBag(save, rankReward);
    st.rankClaim = now;
  }
  return { rankUp: now > before, rankReward };
}
