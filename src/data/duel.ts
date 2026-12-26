/**
 * 対戦（見下ろし・オート専用。DECISIONS 751）。英雄どうしが戦うための決まり。数値は tools/balance/duel.ts で測って決めた。
 */
export const DUEL = {
  /** 戦場の幅。両チームは左右対称に並ぶ */
  field: 1422,
  /** 英雄が英雄に与えるダメージの倍率。敵よりHPが低いので、魔物相手のままだと一瞬で決着する */
  hit: .95,
  /** 動きを封じる効果（凍結・眠り・拘束・スタン・鈍足）が続く長さの倍率 */
  grip: .6,
  /** 決着までの上限（秒）。過ぎたら、残りHPの割合が高い方の勝ち */
  limit: 90,
  /** この秒数を過ぎると激戦：1秒ごとにダメージが each ずつ増え、回復と盾が同じだけ弱まる */
  rage: { from: 30, each: .04 },
} as const;
/** 激戦の倍率（1から） */
export const duelRage = (time: number) => 1 + Math.max(0, time - DUEL.rage.from) * DUEL.rage.each;
