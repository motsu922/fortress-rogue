/**
 * 戦場の仕掛け（DECISIONS 477）：爆発する樽・崩れる岩棚・跳ね返す結晶の壁・突風の帯・回復の泉・動く浮島・落雷の塔。
 * 置き方はモードごとに決める（ストーリーは部ごとに2つずつ新しい仕掛けが出て、第4部で全部が混ざる。遠征はランダム、
 * 日替わり・大発生イベントは樽を多め、対戦は左右対称）。数値はすべて**仮**（有輝さんの OK 待ち）。値を変えるだけで調整できる。
 */
import type { PropKind, PropSetup } from '../core/types';
import type { WarheadDef } from './weapons';

export const PROPS = {
  /** 爆発する樽：撃つか爆風に巻き込むと大爆発（巻き込んだ人の攻撃として。仲間には当たらない）。樽どうしで誘爆する */
  barrel: { w: 14, h: 18, blast: { damage: 300, blastRadius: 60, craterRadius: 24, craterShape: 'circle', rockPower: 0.6 } satisfies WarheadDef as WarheadDef },
  /** 崩れる岩棚：空中の足場。弾が近くに着くと一度に全部崩れ、上にいる者は落ちる */
  ledge: { w: 78, h: 8, above: 72, hit: 18 },
  /** 結晶の壁：宙に浮く縦長の結晶。弾が当たった面で跳ね返る（壊れない） */
  mirror: { w: 10, h: 62, above: 22 },
  /** 突風の帯：幅 w の帯の中を飛ぶ弾だけ、風速 accel の横風が足される */
  gust: { w: 140, accel: 9 },
  /** 回復の泉：手番の始めに泉の上にいると、最大HPの heal だけ回復 */
  spring: { r: 34, heal: 0.1, w: 52, h: 10 },
  /** 動く浮島：手番ごとに step だけ横へ動き、range の端で折り返す。上に立っている者も一緒に動く */
  drift: { w: 66, h: 10, above: 112, step: 22, range: 96 },
  /** 落雷の塔：period 手番ごとに、塔の r 以内の全員（敵味方とも）に最大HPの damage の雷。1手番前に予告 */
  tower: { w: 16, h: 66, r: 100, damage: 0.12, period: 4 },
};

export const PROP_NAMES: Record<PropKind, string> = {
  barrel: '爆発する樽',
  ledge: '崩れる岩棚',
  mirror: '結晶の壁',
  gust: '突風の帯',
  spring: '回復の泉',
  drift: '動く浮島',
  tower: '落雷の塔',
};

/** ストーリーの部（1〜4）ごとに出てくる仕掛け。前の部の仕掛けも続けて出る */
const STORY_NEW: Record<number, PropKind[]> = { 1: ['barrel', 'ledge'], 2: ['mirror', 'spring'], 3: ['gust', 'drift'], 4: ['tower'] };

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** 決まった種から、0〜1 の数を順に出す（戦闘の乱数とは別。置き方が毎回同じになる） */
function seq(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** 仕掛け1つを置く。樽は2〜3個まとめて置く（誘爆を狙える） */
function place(kind: PropKind, at: number, r: () => number, out: PropSetup[]): void {
  if (kind === 'barrel') {
    const n = r() < 0.5 ? 2 : 3;
    for (let i = 0; i < n; i++) out.push({ kind, at: at + (i - (n - 1) / 2) * 0.022 });
    return;
  }
  if (kind === 'gust') {
    out.push({ kind, at, dir: r() < 0.5 ? -1 : 1 });
    return;
  }
  out.push({ kind, at });
}

/** 置く位置：真ん中寄り（両端の出撃位置から離す）。1つ目は敵側、2つ目は味方側…と交互にして、どちらも使えるように */
function spots(n: number, r: () => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    out.push(0.5 + side * (0.08 + r() * 0.2));
  }
  return out;
}

/**
 * ストーリーのステージの仕掛け。1-1 は覚えることが多いので置かない。
 * 部の初めのステージには、その部で新しく出る仕掛けを必ず入れる。ボス戦は2つまで
 */
export function storyProps(storyId: string, boss: boolean): PropSetup[] {
  const [chs, nos] = storyId.split('-');
  const ch = Number(chs);
  const no = Number(nos);
  if (!ch || !no || (ch === 1 && no === 1)) return [];
  const part = Math.min(4, Math.ceil(ch / 3));
  const pool: PropKind[] = [];
  for (let p = 1; p <= part; p++) pool.push(...STORY_NEW[p]);
  const r = seq(hash(`story:${storyId}`));
  const fresh = STORY_NEW[part];
  const n = boss ? 2 : Math.min(3, 1 + Math.floor(r() * 2) + (part >= 3 ? 1 : 0));
  const kinds: PropKind[] = [];
  // 部の最初の章では新しい仕掛けを先に（覚えてもらう）
  if ((ch - 1) % 3 === 0) kinds.push(fresh[(no - 1) % fresh.length]);
  while (kinds.length < n) {
    const k = pool[Math.floor(r() * pool.length)];
    if (!kinds.includes(k) || k === 'barrel') kinds.push(k);
  }
  const out: PropSetup[] = [];
  spots(kinds.length, r).forEach((at, i) => place(kinds[i], at, r, out));
  return out;
}

/** 遠征：深いほど仕掛けが増える（1〜3）。どの仕掛けも出る */
export function expeditionProps(seed: number, depth: number): PropSetup[] {
  const r = seq(hash(`exp:${seed}`));
  const all: PropKind[] = ['barrel', 'ledge', 'mirror', 'gust', 'spring', 'drift', 'tower'];
  const n = Math.min(3, 1 + Math.floor(r() * 2) + (depth >= 6 ? 1 : 0));
  const kinds: PropKind[] = [];
  while (kinds.length < n) {
    const k = all[Math.floor(r() * all.length)];
    if (!kinds.includes(k)) kinds.push(k);
  }
  const out: PropSetup[] = [];
  spots(kinds.length, r).forEach((at, i) => place(kinds[i], at, r, out));
  return out;
}

/** 日替わり・大発生イベント：群れをまとめて吹き飛ばせるよう、樽を多めに（派手に） */
export function swarmEventProps(seed: number): PropSetup[] {
  const r = seq(hash(`swarm:${seed}`));
  const out: PropSetup[] = [];
  place('barrel', 0.6 + r() * 0.08, r, out);
  place('barrel', 0.74 + r() * 0.08, r, out);
  place('barrel', 0.4 - r() * 0.06, r, out);
  out.push({ kind: 'spring', at: 0.3 + r() * 0.08 });
  return out;
}

/** 対戦・週替わりイベント：不公平にならないよう、左右対称に置く（向きで片方が得をする突風は置かない） */
export function mirroredProps(seed: number): PropSetup[] {
  const r = seq(hash(`pvp:${seed}`));
  const kinds: PropKind[] = ['barrel', 'ledge', 'mirror', 'spring'];
  const a = kinds[Math.floor(r() * kinds.length)];
  let b = kinds[Math.floor(r() * kinds.length)];
  if (b === a) b = kinds[(kinds.indexOf(a) + 1) % kinds.length];
  const out: PropSetup[] = [];
  const pa = 0.3 + r() * 0.08;
  const pb = 0.38 + r() * 0.06;
  for (const [k, p] of [[a, pa], [b, pb]] as [PropKind, number][]) {
    if (k === 'barrel') {
      out.push({ kind: k, at: p }, { kind: k, at: p + 0.022 }, { kind: k, at: 1 - p }, { kind: k, at: 1 - p - 0.022 });
    } else out.push({ kind: k, at: p }, { kind: k, at: 1 - p });
  }
  // 真ん中に1つ（どちらにも同じ）：落雷の塔か動く浮島
  if (r() < 0.5) out.push({ kind: r() < 0.5 ? 'tower' : 'drift', at: 0.5 });
  return out;
}
