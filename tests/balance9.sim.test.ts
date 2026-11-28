import { describe, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { TANK_LIST } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

/** 全9機体の総当たり（BALANCE=1 のときのみ実行）：各機体の勝率と武器使用率 */
const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('balance all tanks', () => {
  it('round robin', () => {
    const ids = TANK_LIST.map((t) => t.id);
    const wins: Record<string, number> = {};
    const games: Record<string, number> = {};
    const used: Record<string, Record<string, number>> = {};
    const N = Number(process.env.BALANCE_N ?? 2);
    const stages = ['canyon', 'sky', 'highland', 'fortress'];
    let g = 0;
    for (const a of ids)
      for (const b of ids) {
        if (a === b) continue;
        for (let s = 0; s < N; s++) {
          const seed = 500 + g++;
          const bt = new Battle({ seed, stageId: stages[seed % 4], mode: 'vsAi', units: [
            { tankId: a as TankId, team: 0, controller: 'ai', name: 'A' },
            { tankId: b as TankId, team: 1, controller: 'ai', name: 'B' },
          ] });
          const rng = new Rng(seed);
          for (let k = 0; k < 120 && bt.phase !== 'over'; k++) {
            while (bt.phase !== 'aiming' && (bt.phase as string) !== 'over') bt.step();
            if ((bt.phase as string) === 'over') break;
            const me = bt.active!;
            const p = planAiAction(bt, me.id, 'normal', rng, false);
            if (p.shot) {
              used[me.defId] ??= {};
              used[me.defId][p.shot.weaponId] = (used[me.defId][p.shot.weaponId] ?? 0) + 1;
              bt.apply({ type: 'weapon', weaponId: p.shot.weaponId });
              bt.apply({ type: 'face', facing: p.shot.facing });
              bt.apply({ type: 'aim', angle: p.shot.angle });
              bt.apply({ type: 'power', power: p.shot.power });
              bt.apply({ type: 'fire' });
            } else bt.apply({ type: 'endTurn' });
            bt.step();
          }
          games[a] = (games[a] ?? 0) + 1;
          games[b] = (games[b] ?? 0) + 1;
          if (bt.result === 'victory') wins[a] = (wins[a] ?? 0) + 1;
          else wins[b] = (wins[b] ?? 0) + 1;
        }
      }
    const lines = ids.map((id) => `${id.padEnd(17)} ${(((wins[id] ?? 0) / games[id]) * 100).toFixed(0).padStart(3)}%  ${JSON.stringify(used[id])}`);
    throw new Error('\n' + lines.join('\n'));
  }, 1_800_000);
});
