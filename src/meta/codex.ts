// 旧図鑑の記録は既存セーブの読み書きにのみ使用する。
import { PILOT_LIST } from '../data/pilots';
import { HERO_LIST, MONSTER_LIST } from '../data/tanks';
import type { TankId } from '../data/tanks';

export interface CodexState {
  /** 手に入れたことのある英雄・装備の id */
  heroes: string[];
  gear: string[];
  /** 魔物を倒した数（種類ごと） */
  kills: Partial<Record<TankId, number>>;
  /** 受け取った節目（'hero:5' の形） */
  claimed: string[];
}

const str = (v: unknown, ok: Set<string>) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ok.has(x)))] : []);
const HERO_IDS = new Set(HERO_LIST.map((t) => t.id as string));
const GEAR_IDS = new Set(PILOT_LIST.map((p) => p.id as string));
const MONSTER_IDS = new Set(MONSTER_LIST.map((t) => t.id as string));

export function sanitizeCodex(raw: unknown): CodexState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<CodexState>;
  const kills: Partial<Record<TankId, number>> = {};
  if (r.kills && typeof r.kills === 'object') for (const [k, v] of Object.entries(r.kills)) if (MONSTER_IDS.has(k) && typeof v === 'number' && v > 0) kills[k as TankId] = Math.floor(v);
  const claimed = Array.isArray(r.claimed) ? [...new Set(r.claimed.filter((x): x is string => typeof x === 'string' && /^(hero|gear|monster):(\d+|all)$/.test(x)))] : [];
  return { heroes: str(r.heroes, HERO_IDS), gear: str(r.gear, GEAR_IDS), kills, claimed };
}
