import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { UnitSetup } from '../src/core/types';
import { MELEE } from '../src/meta/melee';

// 混戦（12体）の長さを測る（DECISIONS 495）。FFA_SEED・FFA_LOG で1戦ずつ。ふつうの単体テストからは外す
const IDS = ['storm', 'vulcan', 'medic', 'guardian', 'phantom', 'storm'] as const;
it('ffa length', () => {
  const seed = Number(process.env.FFA_SEED ?? 11);
  const log = process.env.FFA_LOG ?? '/dev/stdout';
  const st = seed % 2 ? 'canyon' : 'highland';
  const units: UnitSetup[] = [];
  for (let team = 0; team < 4; team++) for (let i = 0; i < 3; i++) units.push({ tankId: IDS[(team + i + seed) % IDS.length], team, controller: 'ai', difficulty: 'normal', name: `T${team}${i}`, hpMult: 1.3, level: 30 });
  const b = new Battle({ seed, stageId: st, mode: 'vsAi', units, stageScale: Number(process.env.FFA_SCALE ?? MELEE.stageScale), ffa: true, ffaTurns: Number(process.env.FFA_CAP ?? 400), conquest: process.env.FFA_CONQUEST === '1' });
  const rng = new Rng(seed);
  let acts = 0;
  let noshot = 0;
  const t0 = Date.now();
  while (b.phase !== 'over' && acts < Number(process.env.FFA_ACTS ?? 400)) {
    while (b.phase !== 'aiming' && (b.phase as string) !== 'over') b.step();
    if ((b.phase as string) === 'over') break;
    acts++;
    let p = planAiAction(b, b.activeId, 'hard', rng, true);
    if (p.moveTargetX !== null) {
      // 画面の AI と同じく：目標まで歩いてから、その場で狙い直す
      const me = b.tanks[b.activeId];
      const tx = p.moveTargetX;
      b.apply({ type: 'move', dir: tx > me.x ? 1 : -1 });
      let best = Math.abs(tx - me.x);
      let stuck = 0;
      for (let k = 0; k < 600 && b.phase === 'aiming'; k++) {
        b.step();
        const d = Math.abs(tx - me.x);
        if (d < 4 || (me.x - tx) * Math.sign(tx - me.x) > 0) break;
        if (d < best - 0.5) (best = d), (stuck = 0);
        else if (++stuck > 40) break;
      }
      b.apply({ type: 'move', dir: 0 });
      for (let k = 0; k < 200 && b.phase === 'aiming' && !me.grounded; k++) b.step();
      if (b.phase !== 'aiming') continue;
      p = planAiAction(b, b.activeId, 'hard', rng, false);
    }
    if (p.shot) {
      b.apply({ type: 'weapon', weaponId: p.shot.weaponId });
      b.apply({ type: 'face', facing: p.shot.facing });
      b.apply({ type: 'aim', angle: p.shot.angle });
      b.apply({ type: 'power', power: p.shot.power });
      b.apply({ type: 'fire' });
    } else {
      noshot++;
      b.apply({ type: 'endTurn' });
    }
    b.step();
    if (acts % 20 === 0) appendFileSync(log, `${seed} turn ${b.turn} acts ${acts} noshot ${noshot} x ${[0, 1, 2, 3].map((tm) => Math.round(b.tanks.filter((t) => t.team === tm && t.alive).reduce((a, t, _i, arr) => a + t.x / arr.length, 0))).join('/')} W ${b.terrain.width} alive ${[0, 1, 2, 3].map((tm) => b.tanks.filter((t) => t.team === tm && t.alive).length).join('')} ${JSON.stringify(b.placements)} sc ${JSON.stringify(b.scores)} own ${b.bases.map((q) => q.owner).join(',')} ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
  }
  appendFileSync(log, `END ${seed} ${st} turn ${b.turn} acts ${acts} ${b.phase} ${JSON.stringify(b.placements)} sc ${JSON.stringify(b.scores)} bases ${b.bases.map((q) => `${q.x},${q.y}`).join(" ")}\n`);
}, 3600000);
