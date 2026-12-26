/**
 * 見下ろし戦闘のボスの技の回し方（DECISIONS 717、数値は仮）。
 * 技ごとに予備動作（構え）と予告の形を変え、見て覚えれば避け方がわかるようにする。
 * - sig：その章の得意技（BOSS_ARTS の予告の円）。体を起こし、得意技の色で光る。
 * - charge：身を低くして後ろへ引く → 赤い帯の上を突進。帯から横へ出れば当たらない。
 * - sweep：体をひねって力をためる → 周りをまとめて薙ぎ払う。円の外へ移動するか、スワイプで回避。
 * - volley：頭上に石を集める → 味方の足元に円が出て、少し遅れて降る。円から出る。
 * - summon：体を震わせて吠える → 手下を2体呼ぶ。
 * HP が半分を切ると怒り、得意技を続けて2回使う形が加わり、技の間が短くなる。
 */
export type BossMove = 'sig' | 'charge' | 'sweep' | 'volley' | 'summon';

export const BOSS_MOVE: Record<BossMove, { windup: number; name: string; hint: string; color: string; power: number }> = {
  sig: { windup: 1.55, name: '', hint: '守りと回復の技を準備', color: '#ff4a3a', power: 3 },
  charge: { windup: 1.05, name: '突進', hint: '「遠くから」はよけやすい', color: '#ff9a2e', power: 2.6 },
  sweep: { windup: 1.3, name: '薙ぎ払い', hint: '「遠くから」で離れよう', color: '#ffd64a', power: 2.6 },
  volley: { windup: 1.2, name: '落石', hint: '回復の技を準備', color: '#c58cff', power: 2.1 },
  summon: { windup: 1.1, name: '呼び出し', hint: '手下が来る。範囲の技を準備', color: '#74e6ff', power: 0 },
};

/** 技の順番。sweep が得意技のボスは薙ぎ払いを重ねない。 */
export function bossRotation(signatureIsSweep: boolean, enraged: boolean): BossMove[] {
  const base: BossMove[] = signatureIsSweep
    ? ['sig', 'charge', 'volley', 'sig', 'summon']
    : ['sig', 'charge', 'sweep', 'volley', 'sig', 'summon'];
  return enraged ? [...base.slice(0, 3), 'sig', 'sig', ...base.slice(3)] : base;
}

/** 技と技の間（秒）。怒ると短くなる。 */
export const BOSS_GAP = { calm: 3.2, enraged: 2.3, first: 2.25 } as const;
