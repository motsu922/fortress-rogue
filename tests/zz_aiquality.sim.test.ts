import { appendFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { AI_SPEED, planAiAction } from '../src/ai/ai';
import { AiController } from '../src/ui/aiController';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { STORY } from '../src/data/story';
import { STORY_ENEMY_DAMAGE, storyBattle } from '../src/data/storyDesign';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { initialStars } from '../src/meta/collection';

/**
 * 考える量を減らした AI（DECISIONS 433）が選ぶ一手の良さを、前の細かい探し方と比べる。QUALITY_SIM=1 のときのみ。
 * 戦いを進めながら、敵の手番ごとに同じ局面で両方に考えさせ、選んだ一手の見込みダメージを並べる。
 *   QUALITY_NEW=6,9,5 で新しい側の設定（step,moveStep,maxSpots）、QUALITY_NOMOVE=1 で動かずに撃つ手だけを比べる。
 *   QUALITY_SIM=1 QUALITY_IDS=7-1,9-6 QUALITY_OUT=/tmp/q.txt npx vitest run tests/zz_aiquality.sim.test.ts
 */
const log = (m: string) => appendFileSync(process.env.QUALITY_OUT ?? '/tmp/quality_out.txt', m + '\n');
const run = process.env.QUALITY_SIM === '1' ? describe : describe.skip;
run('ai quality', () => {
  it('compare', () => {
    const ids = (process.env.QUALITY_IDS ?? '7-1,8-4,9-6').split(',');
    const q = process.env.QUALITY_NEW?.split(',').map(Number);
    const now = q ? { step: q[0], moveStep: q[1], maxSpots: q[2], refineTop: q[3] ?? AI_SPEED.refineTop } : { ...AI_SPEED };
    const mv = process.env.QUALITY_NOMOVE !== '1';
    let sumNew = 0, sumOld = 0, n = 0, tNew = 0, tOld = 0;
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
      let guard = 0, turns = 0, sn = 0, so = 0, k = 0;
      while (b.phase !== 'over' && turns < 24 && guard++ < 200_000) {
        for (const e of b.drainEvents()) if (e.type === 'turnStart') {
          turns++;
          if (b.tanks[e.unitId].team === 1 && b.phase === 'aiming') {
            const diff = st.difficulty;
            Object.assign(AI_SPEED, now);
            let t0 = performance.now();
            const pn = planAiAction(b, e.unitId, diff, new Rng(e.unitId * 97 + turns), mv);
            tNew += performance.now() - t0;
            Object.assign(AI_SPEED, { step: 0, moveStep: 0, maxSpots: 99, refineTop: 1 });
            t0 = performance.now();
            const po = planAiAction(b, e.unitId, diff, new Rng(e.unitId * 97 + turns), mv);
            tOld += performance.now() - t0;
            Object.assign(AI_SPEED, now);
            sn += Math.max(0, pn.shot?.expectedDamage ?? 0);
            so += Math.max(0, po.shot?.expectedDamage ?? 0);
            k++;
          }
          ai.begin(e.unitId);
        }
        if (b.phase === 'aiming') ai.update(FIXED_DT);
        b.step();
      }
      log(`${st.id} 敵の手番${k} 見込みダメージ合計 新${sn.toFixed(0)} 前${so.toFixed(0)} 比${(sn / Math.max(1, so) * 100).toFixed(0)}%`);
      sumNew += sn; sumOld += so; n += k;
    }
    log(`全体 ${n}手 新${sumNew.toFixed(0)} 前${sumOld.toFixed(0)} 比${(sumNew / Math.max(1, sumOld) * 100).toFixed(0)}% 計算 新${(tNew / n).toFixed(0)}ms 前${(tOld / n).toFixed(0)}ms`);
  }, 3_600_000);
});
