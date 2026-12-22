import { describe, expect, it } from 'vitest';
import { Battle, barrelGeometry } from '../src/core/battle';
import { simulateShot, spawnShot } from '../src/combat/shot';

// DECISIONS 648：「予測の軌道通りに飛ばない」の確認。狙いの線（BattleScene の予測と同じ作り方）と、
// 実際に放った弾の通り道が、着弾まで同じであること（エイムアシストが曲げない、敵から遠い弾で比べる）。
function shot(angle: number, power: number) {
  const b = new Battle({ seed: 5, stageId: 'meadow', mode: 'vsAi', atb: true, units: [
    { tankId: 'storm', team: 0, controller: 'human', name: 'A' },
    { tankId: 'orc_warrior', team: 1, controller: 'ai', name: 'E' },
  ] });
  for (let n = 0; !(b.phase === 'aiming' && b.active?.team === 0) && n < 200_000; n++) {
    b.drainEvents();
    if (b.phase === 'aiming' && b.active?.team !== 0) b.apply({ type: 'endTurn' });
    b.step();
  }
  const a = b.active!;
  b.apply({ type: 'weapon', weaponId: 'normal' });
  b.apply({ type: 'aim', angle });
  b.apply({ type: 'power', power });
  const sw = b.weaponFor(a, a.weaponId);
  const geo = barrelGeometry(a);
  let pid = 1;
  const p = spawnShot(sw, geo.muzzleX, geo.muzzleY, a.angle, a.power, a.facing, a.id, b.defOf(a).windScale ?? 1, () => pid++);
  const env = b.env();
  const predicted = simulateShot({ ...env, tanks: env.tanks.map((t) => ({ ...t, assist: false })) }, p, true, 1).paths[0];
  b.apply({ type: 'fire' });
  const actual: { x: number; y: number }[] = [];
  for (let k = 0; b.phase === 'flight' && k < 20_000; k++) {
    const pr = b.projectiles[0];
    if (pr) actual.push({ x: pr.x, y: pr.y });
    b.step();
  }
  return { predicted, actual };
}

describe('狙いの線と実際の弾', () => {
  for (const [angle, power] of [[45, 70], [30, 90], [60, 50], [20, 100]]) {
    it(`角度${angle}°・強さ${power}：着弾までの通り道が一致`, () => {
      const { predicted, actual } = shot(angle, power);
      expect(predicted.length).toBeGreaterThan(20);
      // 予測の線は着弾で終わる。そこまでの各点が、実際の弾と同じ位置
      for (let i = 0; i < predicted.length - 1; i++) {
        expect(Math.hypot(predicted[i].x - actual[i].x, predicted[i].y - actual[i].y)).toBeLessThan(0.5);
      }
    });
  }
});
