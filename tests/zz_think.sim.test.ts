import { appendFileSync } from 'node:fs';
import { describe, it } from 'vitest';
const log = (m: string) => appendFileSync(process.env.THINK_OUT ?? '/tmp/think_out.txt', m + '\n');
import { AiController } from '../src/ui/aiController';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { STORY } from '../src/data/story';
import { STORY_ENEMY_DAMAGE, storyBattle } from '../src/data/storyDesign';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { initialStars } from '../src/meta/collection';

/**
 * 敵の考える時間（計算時間）を測る。THINK_SIM=1 のときのみ。
 *   THINK_SIM=1 THINK_IDS=7-1,9-6 npx vitest run tests/zz_think.sim.test.ts
 * 1手番ぶん考えるのにかかった計算時間（ミリ秒、この機械）と、そのときの敵味方の人数。
 */
const run = process.env.THINK_SIM === '1' ? describe : describe.skip;
run('think time', () => {
  it('measure', () => {
    const ids = (process.env.THINK_IDS ?? '7-1,7-6,8-4,9-1,9-6,4-3,6-6').split(',');
    const all: number[] = [];
    for (const ch of STORY) for (const st of ch.stages) {
      if (!ids.includes(st.id)) continue;
      const bossStage = st.boss && TANKS[st.enemies[0].id]?.boss;
      const stageId = bossStage ? 'lair' : st.stageId;
      const sb = storyBattle(st.id, stageId, st.enemies)!;
      const foes: UnitSetup[] = sb.foes.map((e, i) => ({ ...e, team: 1, controller: 'ai', difficulty: st.difficulty, firepowerMult: ENEMY_DAMAGE[st.difficulty] * STORY_ENEMY_DAMAGE, noExecute: true, name: `E${i}`, ...(e.stars ? { tankLimitBreak: Math.max(0, e.stars - initialStars(e.tankId)) } : {}) }));
      const team: TankId[] = ['guardian', 'medic', 'vulcan'];
      const mine: UnitSetup[] = team.map((id, i) => ({ tankId: id, team: 0, controller: 'ai', difficulty: 'normal', name: `P${i}`, level: 50, stars: initialStars(id) }));
      const b = new Battle({ seed: 4242, stageId, mode: 'vsAi', units: [...mine, ...foes], atb: true, playerFirst: true, field: sb.field, wind: sb.wind });
      const ai = new AiController(b);
      const times: number[] = [];
      let cur = -1;
      let guard = 0;
      let turns = 0;
      while (b.phase !== 'over' && turns < 30 && guard++ < 200_000) {
        for (const e of b.drainEvents()) if (e.type === 'turnStart') {
          if (cur >= 0 && b.tanks[cur].team === 1) times.push(ai.lastThinkMs);
          cur = e.unitId;
          turns++;
          ai.begin(e.unitId);
        }
        if (b.phase === 'aiming') ai.update(FIXED_DT);
        b.step();
      }
      times.sort((a, c) => a - c);
      all.push(...times);
      const avg = times.reduce((a, c) => a + c, 0) / Math.max(1, times.length);
      log(`${st.id} ${st.difficulty} 敵${foes.length} 敵の手番${times.length} 平均${avg.toFixed(0)}ms 中央${(times[times.length >> 1] ?? 0).toFixed(0)} 最大${(times[times.length - 1] ?? 0).toFixed(0)}`);
    }
    all.sort((a, c) => a - c);
    log(`全体 平均${(all.reduce((a, c) => a + c, 0) / all.length).toFixed(0)}ms 最大${all[all.length - 1].toFixed(0)}`);
  }, 1_800_000);
});
