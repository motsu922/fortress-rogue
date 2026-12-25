import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { newSave } from '../src/meta/collection';
import { applyBattleResult, applyRest, applyTreasure, chooseBlessing, chooseRelic, canHoldRelic, leaveShop, newRun, openEvent, openShop, reachable, resolveEvent, type RunState } from '../src/meta/expedition';
import { xpForLevel } from '../src/meta/progression';
import { expeditionValleyStage } from '../src/meta/valleyModes';

const ON = process.env.VALLEY_SIM === '1';
it.skipIf(!ON)('expedition valley sim', () => {
  const out: string[] = [];
  for (const lv of [15, 25, 35]) for (let trial = 0; trial < 6; trial++) {
    const save = newSave();
    for (const u of save.units) u.xp = xpForLevel(lv);
    let run: RunState = newRun(1000 + trial, save.team.map(t => ({ tankId: t.tank, pilotId: t.pilot, unitUid: t.unit })), 1);
    save.run = run;
    const log: string[] = [];
    for (let step = 0; step < 30 && !run.over; step++) {
      if (run.relicPick) { const id = run.relicPick.choices[0]; const m = run.party.findIndex((_, i) => canHoldRelic(run, i, id)); run = chooseRelic(run, m >= 0 ? id : null, m); continue; }
      if (run.pending) { run = chooseBlessing(run, run.pending.choices[0]); continue; }
      if (run.shop) { run = leaveShop(run); continue; }
      if (run.event) { run = resolveEvent(run, 0); continue; }
      const next = reachable(run).map(id => run.nodes[id]);
      const n = next.find(x => x.kind === 'rest' && run.party.some(m => m.hp < .6)) ?? next[trial % next.length];
      if (n.kind === 'rest') { run = applyRest(run, n.id); log.push('R'); continue; }
      if (n.kind === 'treasure') { run = applyTreasure(run, n.id); log.push('T'); continue; }
      if (n.kind === 'shop') { run = openShop(run, n.id); log.push('S'); continue; }
      if (n.kind === 'event') { run = openEvent(run, n.id); log.push('E'); continue; }
      const { stage, members } = expeditionValleyStage(save, run, n.id);
      const g = new ScrollBattle(true, stage);
      for (let t = 0; t < 200 / FIXED_DT && g.state === 'play'; t++) { g.step(); g.events.length = 0; }
      const hp = members.map((member, i) => ({ member, ratio: g.heroes[i].hp > 0 ? g.heroes[i].hp / g.heroes[i].maxHp : 0 }));
      run = applyBattleResult(run, { nodeId: n.id, win: g.state === 'won', hp });
      log.push(`${n.kind[0].toUpperCase()}${n.floor}:${g.state === 'won' ? 'w' : 'L'}${Math.round(g.time)}s/${Math.round(hp.reduce((a, h) => a + h.ratio, 0) / hp.length * 100)}%`);
    }
    out.push(`Lv${lv} #${trial} ${run.over ?? 'stuck'} ${log.join(' ')}`);
  }
  writeFileSync('/home/claude/sim/expedition.txt', out.join('\n') + '\n');
}, 600000);
