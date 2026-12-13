/**
 * 図鑑：英雄・装備・魔物を集めた数の節目でもらえる報酬。最後の節目は「全部」。DECISIONS 194。
 */
import type { ShopBag } from './shop';

export type CodexKind = 'hero' | 'gear' | 'monster';
export interface CodexMilestone {
  /** この数を集めたら（'all' はその種類の全部） */
  need: number | 'all';
  reward: ShopBag;
}
export const CODEX_KINDS: readonly { kind: CodexKind; label: string; unit: string }[] = [
  { kind: 'hero', label: '英雄', unit: '人' },
  { kind: 'gear', label: '装備', unit: '種' },
  { kind: 'monster', label: '魔物', unit: '種' },
];
export const CODEX_MILESTONES: Record<CodexKind, readonly CodexMilestone[]> = {
  hero: [
    { need: 5, reward: { gems: 150 } },
    { need: 10, reward: { gems: 300 } },
    { need: 15, reward: { gems: 450, stone: 10 } },
    { need: 20, reward: { gems: 600, book_m: 5 } },
    { need: 25, reward: { gems: 900, gem: 3 } },
    { need: 30, reward: { gems: 1200, book_l: 2 } },
    { need: 35, reward: { gems: 1500, gem: 5 } },
    { need: 'all', reward: { gems: 3000, gem: 10, book_l: 5 } },
  ],
  gear: [
    { need: 4, reward: { gems: 150, stone: 10 } },
    { need: 8, reward: { gems: 300, stone: 20 } },
    { need: 12, reward: { gems: 450, stone: 30 } },
    { need: 16, reward: { gems: 600, gem: 3 } },
    { need: 'all', reward: { gems: 900, gem: 5 } },
  ],
  /** 魔物は「1体でも倒した」種類の数 */
  monster: [
    { need: 4, reward: { gems: 90, coins: 2000 } },
    { need: 8, reward: { gems: 180, book_m: 3 } },
    { need: 12, reward: { gems: 300, stone: 15 } },
    { need: 'all', reward: { gems: 900, gem: 5 } },
  ],
};
