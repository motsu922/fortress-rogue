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

// DECISIONS 557。レア度や人数枠を採点に使わない。各編成の測定は従来の総合点を継続。
export interface PartyResult { win: boolean; hp: number; turns: number; share: number }

export function partyTierScore(common: PartyResult[], synergy: PartyResult[]) {
  if (!common.length || !synergy.length) throw Error('共通編成と得意編成の両方を測定してください');
  const measure = (rows: PartyResult[]) => {
    const won = rows.filter(r => r.win);
    const n = Math.max(1, won.length);
    return tierScore(won.length / rows.length, won.reduce((v, r) => v + r.hp, 0) / n, won.reduce((v, r) => v + r.turns, 0) / n);
  };
  const base = measure(common), pair = measure(synergy);
  const all = [...common, ...synergy];
  // 3人の分担。独占を強く評価しすぎないよう逓減。3人均等で約70点、1人で半分なら87.5点。
  const share = all.reduce((s, r) => s + r.share, 0) / all.length;
  const contribution = 100 * (1 - (1 - Math.min(1, Math.max(share, 0))) ** 3);
  const score = base * 0.5 + pair * 0.3 + contribution * 0.2;
  return { score, base, pair, share, contribution, tier: partyTier(score) };
}

export function partyTier(score: number) {
  return score >= 75 ? 'SS' : score >= 64 ? 'S' : score >= 60 ? 'A' : score >= 53 ? 'B' : score >= 46 ? 'C' : 'D';
}
