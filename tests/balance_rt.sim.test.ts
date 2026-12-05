import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { battleStageScale } from '../src/data/stages';
import { ENEMY_ATTACKERS, ENEMY_SUPPORTS, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { RealtimeAi } from '../src/ui/realtimeAi';

/**
 * リアルタイム戦闘でのキャラごとの検証（DECISIONS 214）。BALANCE=1 のときのみ実行。
 *   BALANCE=1 BALANCE_N=4 BALANCE_OUT=out.txt npx vitest run tests/balance_rt.sim.test.ts
 * 各キャラ＋同じ2人の仲間（騎士・魔法使い）vs 魔物3体を、全員AIのリアルタイムで戦わせる。
 * 勝率・決着までの秒数・本人の与ダメ（1分あたり）・わざごとの使用回数を出す。BALANCE_ONLY=id1,id2 で絞れる。
 */
const STAGES = ['canyon', 'sky', 'highland', 'fortress'];
const PARTNERS: TankId[] = ['guardian', 'vulcan'];
const LIMIT_SEC = 180;

function play(units: UnitSetup[], seed: number, stageId: string, watch: number) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, realtime: true, stageScale: battleStageScale(units.length, true) });
  const ai = new RealtimeAi(b);
  const used: Record<string, number> = {};
  const orig = b.apply.bind(b);
  b.apply = (c, id) => {
    const ok = orig(c, id);
    if (ok && id === watch && (c.type === 'fire' || c.type === 'hook')) {
      const k = c.type === 'hook' ? 'hook' : b.weaponOf(b.tanks[watch]).id;
      used[k] = (used[k] ?? 0) + 1;
    }
    return ok;
  };
  let dealt = 0;
  let mine = 0;
  let taken = 0;
  let steps = 0;
  const maxSteps = Math.round(LIMIT_SEC / FIXED_DT);
  while (b.phase !== 'over' && steps++ < maxSteps) {
    ai.update(FIXED_DT, -1);
    b.step();
    for (const e of b.drainEvents()) {
      if (e.type !== 'damage') continue;
      const src = b.tanks[e.sourceId];
      const dst = b.tanks[e.unitId];
      if (!src || !dst || src.team === dst.team) continue;
      if (src.team === 0) {
        dealt += e.amount;
        if (src.id === watch) mine += e.amount;
      } else if (dst.id === watch) taken += e.amount;
    }
  }
  const win = b.result === 'victory';
  return { win, sec: steps * FIXED_DT, dealt, mine, taken, used, survived: b.tanks[watch].alive };
}

const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('realtime character balance', () => {
  it('simulate', () => {
    const N = Number(process.env.BALANCE_N ?? 4);
    const only = process.env.BALANCE_ONLY?.split(',');
    const chars = Object.values(TANKS).filter((t) => (only ? only.includes(t.id) : !t.monster && !t.boss) && !t.id.startsWith('shadow_guard'));
    const foe = (process.env.BALANCE_FOE ?? 'normal') as 'normal';
    const lines: string[] = [`== リアルタイム：キャラ＋騎士＋魔法使い vs 魔物3体（敵 ${foe}・${N}戦・${LIMIT_SEC}秒まで） ==`];
    for (const c of chars) {
      let w = 0, sec = 0, dealt = 0, mine = 0, taken = 0, surv = 0;
      const used: Record<string, number> = {};
      for (let s = 0; s < N; s++) {
        const sd = 7000 + s;
        const foes: TankId[] = [ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_ATTACKERS[(sd * 7 + 3) % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
        const units: UnitSetup[] = [
          ...([c.id, ...PARTNERS] as TankId[]).map((id, i) => ({ tankId: id, team: 0, controller: 'ai' as const, difficulty: 'normal' as const, name: `P${i}` })),
          ...foes.map((f, i) => ({ tankId: f, team: 1, controller: 'ai' as const, difficulty: foe, name: `E${i}` })),
        ];
        const r = play(units, sd, STAGES[sd % 4], 0);
        if (r.win) w++;
        if (r.survived) surv++;
        sec += r.sec; dealt += r.dealt; mine += r.mine; taken += r.taken;
        for (const [k, v] of Object.entries(r.used)) used[k] = (used[k] ?? 0) + v;
      }
      const u = [...c.weapons, 'hook'].map((wid) => `${wid}:${used[wid] ?? 0}`).join(' ');
      const dpm = (mine / sec) * 60;
      lines.push(`${(c.rarity ?? '-').padEnd(3)} ${(c.name + '(' + (c.base ?? c.id) + ')').padEnd(20)} 勝率 ${((w / N) * 100).toFixed(0).padStart(3)}%  生存 ${surv}/${N}  決着 ${(sec / N).toFixed(0).padStart(3)}秒  本人与ダメ/分 ${dpm.toFixed(0).padStart(5)}  被ダメ ${(taken / N).toFixed(0).padStart(5)}  チーム ${(dealt / N).toFixed(0).padStart(5)}  | ${u}`);
      console.log(lines[lines.length - 1]);
    }
    const out = '\n' + lines.join('\n');
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, out);
    console.log(out);
  }, 7_200_000);
});
