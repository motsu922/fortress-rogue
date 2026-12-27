/** 1人分の戦績と、いちばん働いた人（MVP） */

/** 新しく作った戦績の首位に印をつける。 */
export function withMvp(rows: PerformanceRow[]) {
  const score = (r: PerformanceRow) => r.dealt + r.prevented + r.chain + r.healed;
  // 同点は与ダメージ、さらに同点は編成順。
  if (rows.length) {
    const best = rows.reduce((a, b) => score(b) > score(a) || (score(b) === score(a) && b.dealt > a.dealt) ? b : a);
    best.mvp = true;
  }
  return rows;
}

export interface PerformanceRow {
  id: number;
  dealt: number;
  prevented: number;
  chain: number;
  healed: number;
  mvp: boolean;
}
