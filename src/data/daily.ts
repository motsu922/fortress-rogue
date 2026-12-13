/**
 * ログインボーナス（7日でひと回り）と毎日のミッション。DECISIONS 184。
 * 日付は端末の 0 時で変わる（ショップと同じ）。
 */
import type { ShopBag } from './shop';

/** ログインボーナス：ログインした日ごとに1つ進む（続けて来なくても進む）。7日目の次は1日目に戻る */
export const LOGIN_REWARDS: readonly ShopBag[] = [
  { gems: 250 },
  { coins: 2000 },
  { book_m: 5 },
  { stone: 15 },
  { gems: 500 },
  { gem: 5, stone: 10 },
  { gems: 1500, book_l: 2 },
];

export type MissionKind = 'login' | 'win' | 'pull' | 'enhance' | 'ad';
export interface MissionDef {
  id: string;
  name: string;
  kind: MissionKind;
  /** この回数で達成 */
  need: number;
  reward: ShopBag;
}
export const MISSIONS: readonly MissionDef[] = [
  { id: 'm_login', name: 'ログインする', kind: 'login', need: 1, reward: { gems: 300 } },
  { id: 'm_win1', name: '戦闘で1回勝つ', kind: 'win', need: 1, reward: { coins: 1000 } },
  { id: 'm_win3', name: '戦闘で3回勝つ', kind: 'win', need: 3, reward: { gems: 300 } },
  { id: 'm_pull', name: '英雄召喚を1回する', kind: 'pull', need: 1, reward: { stone: 5 } },
  { id: 'm_enhance', name: '英雄か装備を1回強化する', kind: 'enhance', need: 1, reward: { book_m: 2 } },
  { id: 'm_ad', name: 'ショップで広告を1回見る', kind: 'ad', need: 1, reward: { gems: 200 } },
];
/** 全部受け取ると、さらにもらえる */
export const MISSION_ALL_BONUS: ShopBag = { gems: 500 };
