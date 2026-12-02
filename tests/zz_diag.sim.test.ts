// AI の診断：わざごとの最高点を手番ごとに出す。DIAG=キャラID npx vitest run tests/zz_diag.sim.test.ts
import { it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_ATTACKERS, ENEMY_SUPPORTS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { AiController } from '../src/ui/aiController';
import { searchShots, AI_PROFILES } from '../src/ai/ai';
import { Rng } from '../src/core/rng';

(process.env.DIAG ? it : it.skip)('diag', () => {
  const who = (process.env.DIAG ?? 'dusk_mage') as TankId;
  for (const sd of [5000, 5001, 5002]) {
    const foes: TankId[] = [ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_ATTACKERS[(sd * 7 + 3) % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
    const units: UnitSetup[] = [
      ...([who, 'guardian', 'vulcan'] as TankId[]).map((id, i) => ({ tankId: id, team: 0, controller: 'ai' as const, difficulty: 'hard' as const, name: `P${i}` })),
      ...foes.map((f, i) => ({ tankId: f, team: 1, controller: 'ai' as const, difficulty: 'hard' as const, name: `E${i}` })),
    ];
    const b = new Battle({ seed: sd, stageId: ['canyon', 'sky', 'highland', 'fortress'][sd % 4], mode: 'vsAi', units });
    const ai = new AiController(b);
    let turns = 0, g = 0, mine = 0;
    while (b.phase !== 'over' && g++ < 200000 && mine < 4) {
      for (const e of b.drainEvents()) if (e.type === 'turnStart') {
        turns++;
        if (e.unitId === 0 && b.phase === 'aiming') {
          mine++;
          const shots = searchShots(b, b.tanks[0], AI_PROFILES.hard, new Rng(1));
          const best: Record<string, string> = {};
          for (const s of shots) if (!best[s.weaponId]) best[s.weaponId] = `${s.score.toFixed(0)}(${s.expectedDamage.toFixed(0)})`;
          console.log(sd, 'turn', turns, JSON.stringify(best));
        }
        ai.begin(e.unitId);
      }
      if (b.phase === 'aiming') ai.update(FIXED_DT);
      b.step();
    }
  }
}, 600000);
