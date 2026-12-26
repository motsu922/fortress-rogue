/**
 * 1章で試す「考えて使う」決まり（DECISIONS 724、数値はすべて仮）。
 * エネルギーのたまり方を半分にし、その分1回の技を重くする。敵は間をおいて大技を構え、答えを求める。
 *  mark（狙い撃ち）：1人を狙う。直前に着弾点が決まる。崩す・スワイプでよける・盾で受ける
 *  roar（咆哮）：全員に届く。崩す・盾で受ける・後の回復を残しておく
 */
export type OmenKind = 'mark' | 'roar' | 'boss';
export const TACTICS = {
  /** 1たまるまでの秒数（ふだんは .6）と、技の威力に掛ける倍率 */
  sec: 1.2, power: 1.55,
  /** ボスの得意技の構えを、技が間に合う長さへ伸ばす */
  bossWindup: 2.6,
} as const;
export const OMEN: Record<OmenKind, { name: string; hint: string; call: string; color: string; time: number; hit: number; need: number }> = {
  // hit：最大HPに対する被害、need：崩すのに必要な技のダメージ（敵の最大HPに対する割合）
  mark: { name: '狙い撃ち', hint: '技で崩すか、スワイプでよけよう', call: '崩す・よける', color: '#ffb02e', time: 3, hit: .85, need: .3 },
  roar: { name: '咆哮', hint: '技で崩すか、盾で受けよう', call: '崩す・盾で受ける', color: '#ff5a4a', time: 3.4, hit: .65, need: .35 },
  boss: { name: '', hint: '技を集めて崩すか、守ろう', call: '', color: '#ff4a3a', time: TACTICS.bossWindup, hit: 0, need: .06 },
};
export const OMEN_RULE = {
  /** 戦いに入ってから最初の大技まで、次の大技までの秒数 */
  first: 2, gap: 3,
  /** 狙い撃ちの着弾点が決まってから当たるまでの秒数と、円の半径 */
  lock: .75, radius: 92,
  /** 足止めの技が1回で崩せる割合。ボスには半分しか効かない */
  bind: 1, bindBoss: .5,
  /** 崩した敵が動けない秒数、その間に受けるダメージの倍率、もらえるエネルギー */
  stun: 2.6, weak: 2, reward: 3,
} as const;
