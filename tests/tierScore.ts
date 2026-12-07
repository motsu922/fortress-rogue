/**
 * tier の総合点（DECISIONS 291）。
 * 「チームの与ダメ」は勝つまでに与えた合計なので、敵のHPで頭打ちになり、早く勝つほど低く出る。
 * そこで、勝ち（いちばん大事）・勝ったときの残りHP（楽に勝てたか）・決着の速さ（何手番で勝てたか）で点を付ける。
 *   総合 = 60 × 勝率 + 20 × 勝ったときの残りHP（0〜1）+ 20 × 速さ
 *   速さ = (15 − 勝つまでの手番) / 10 を 0〜1 に収める（5手番以下で満点・15手番以上で0）
 */
export const TIER_WEIGHTS = { win: 60, hp: 20, speed: 20, fastTurns: 5, slowTurns: 15 } as const;

export function tierScore(winRate: number, hpAtWin: number, turnsToWin: number): number {
  const w = TIER_WEIGHTS;
  const speed = turnsToWin > 0 ? Math.max(0, Math.min(1, (w.slowTurns - turnsToWin) / (w.slowTurns - w.fastTurns))) : 0;
  return w.win * winRate + w.hp * Math.max(0, Math.min(1, hpAtWin)) + w.speed * speed;
}
