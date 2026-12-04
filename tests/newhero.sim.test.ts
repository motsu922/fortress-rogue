import { appendFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { TankId } from '../src/data/tanks';

/** 新キャラ（アネモネ・ハルモニア）を同じレアリティのキャラと3対3で比べる（BALANCE=1 のときのみ）。DECISIONS 195 */
const run = process.env.BALANCE === '1' ? describe : describe.skip;

function team3(x: TankId, y: TankId, seed: number, stageId: string) {
  const mates: TankId[] = ['storm', 'guardian'];
  const bt = new Battle({ seed, stageId, mode: 'vsAi', units: [
    ...[x, ...mates].map((tankId, i) => ({ tankId, team: 0, controller: 'ai' as const, name: `A${i}` })),
    ...[y, ...mates].map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, name: `B${i}` })),
  ] });
  const rng = new Rng(seed);
  for (let k = 0; k < 200 && bt.phase !== 'over'; k++) {
    while (bt.phase !== 'aiming' && (bt.phase as string) !== 'over') bt.step();
    if ((bt.phase as string) === 'over') break;
    const p = planAiAction(bt, bt.activeId, 'normal', rng, false);
    let ok = false;
    if (p.shot) {
      bt.apply({ type: 'weapon', weaponId: p.shot.weaponId });
      bt.apply({ type: 'face', facing: p.shot.facing });
      bt.apply({ type: 'aim', angle: p.shot.angle });
      bt.apply({ type: 'power', power: p.shot.power });
      ok = bt.apply({ type: 'fire' });
    }
    if (!ok) bt.apply({ type: 'endTurn' });
    bt.step();
  }
  const used: Record<string, number> = {};
  for (const e of bt.eventLog) if (e.type === 'fire' && e.unitId === 0) used[e.weaponId] = (used[e.weaponId] ?? 0) + 1;
  const casts = bt.eventLog.filter((e) => e.type === 'status' && e.kind === 'encore' && e.sourceId === 0).length;
  const shots = bt.eventLog.filter((e) => e.type === 'turret' && e.state === 'shot' && e.ownerId === 0).length;
  return { win: bt.result === 'victory', used, casts, shots, dealt: bt.tanks[0].stats.damageDealt };
}

run('new heroes', () => {
  it('vs peers', () => {
    const pairs = (process.env.PAIRS ?? 'anemone:smoke_alchemist,anemone:iron_gunner,anemone:time_alchemist,harmonia:saint,harmonia:flower_fairy,harmonia:moon_witch').split(',').map((p) => p.split(':') as [TankId, TankId]);
    const N = Number(process.env.BALANCE_N ?? 8);
    for (const [x, y] of pairs) {
      let w = 0;
      let dealt = 0;
      let casts = 0;
      let shots = 0;
      const used: Record<string, number> = {};
      for (let s = 0; s < N; s++) {
        const r = team3(x, y, 700 + s, ['canyon', 'sky', 'highland', 'fortress'][s % 4]);
        if (r.win) w++;
        dealt += r.dealt;
        casts += r.casts;
        shots += r.shots;
        for (const [k, v] of Object.entries(r.used)) used[k] = (used[k] ?? 0) + v;
      }
      const line = `${x} vs ${y}: win ${w}/${N}  dealt/battle ${(dealt / N).toFixed(0)}  encore ${casts} turretShots ${shots} used ${JSON.stringify(used)}`;
      console.log(line);
      if (process.env.SIM_OUT) appendFileSync(process.env.SIM_OUT, line + '\n');
    }
  }, 900000);
});
