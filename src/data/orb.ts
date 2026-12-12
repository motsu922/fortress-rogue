/**
 * オーブの欠片（DECISIONS 419）。
 * 赤★6（星の上限）まで育て切ったキャラが召喚でまた出たら、手持ちに増やさずにオーブの欠片に変える。
 * 欠片100個でオーブ1つ。オーブは覚醒石（SSRの同名1体の代わり）や錬成石（装備の再抽選）に変えられる。
 * Phaser にも保存データの型にも依存しない（保存データの読み戻しからも使うため）。
 */
import type { Rarity } from './tanks';

export const ORB = {
  /** 溢れた1体で手に入る欠片の数 */
  shards: { R: 1, SR: 5, SSR: 30 } as Record<Rarity, number>,
  /** オーブ1つに要る欠片 */
  shardsPerOrb: 100,
  /** 覚醒石1つに要るオーブ */
  orbsPerAwaken: 2,
  /** オーブ1つでできる錬成石 */
  reforgePerOrb: 3,
  /** 装備の再抽選に要る錬成石（値だけ／オプションの種類と値） */
  reforgeCost: { values: 1, options: 2 },
} as const;

export interface OrbState {
  /** オーブの欠片 */
  shards: number;
  /** オーブ */
  orbs: number;
  /** 覚醒石 */
  awaken: number;
  /** 錬成石 */
  reforge: number;
  /** 溢れたキャラを欠片に変えない（設定で切る） */
  off?: boolean;
  /** 前からいた溢れたキャラを一度だけ欠片に変えた */
  migrated?: boolean;
  /** 一度だけの変換で出すお知らせ（変えた体数と欠片。見せたら消す） */
  notice?: { units: number; shards: number };
}

export function sanitizeOrb(raw: unknown): OrbState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<OrbState>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const out: OrbState = { shards: n(r.shards), orbs: n(r.orbs), awaken: n(r.awaken), reforge: n(r.reforge) };
  if (r.off) out.off = true;
  if (r.migrated) out.migrated = true;
  if (r.notice && typeof r.notice === 'object' && n(r.notice.units) > 0) out.notice = { units: n(r.notice.units), shards: n(r.notice.shards) };
  return out;
}
